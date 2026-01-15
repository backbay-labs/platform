"""
Task Router - Routes tasks based on cockpit configuration.

Handles:
- Task matching rules
- Toolchain selection
- Model selection
- Speculation decisions
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import structlog

from cyntra.domain.cockpit.schema_v2 import (
    RoutingConfig,
    SpeculationConfig,
    SpeculationThreshold,
    TaskMatcher,
    TaskRoute,
    VoteStrategy,
)

logger = structlog.get_logger()


@dataclass
class TaskContext:
    """Context about a task for routing decisions."""

    id: str
    title: str = ""
    domain: str = ""
    tags: list[str] = field(default_factory=list)
    risk: str = "low"  # low, medium, high
    size: str = "small"  # small, medium, large
    labels: dict[str, str] = field(default_factory=dict)

    @classmethod
    def from_issue(cls, issue: dict) -> TaskContext:
        """Create from a Beads issue."""
        labels = issue.get("labels", {})
        return cls(
            id=issue.get("id", ""),
            title=issue.get("title", ""),
            domain=labels.get("dk_domain", "code"),
            tags=issue.get("tags", []),
            risk=labels.get("dk_risk", "low"),
            size=labels.get("dk_size", "small"),
            labels=labels,
        )


@dataclass
class RoutingDecision:
    """Decision about how to route a task."""

    toolchain: str = "claude"
    model: str | None = None
    speculate: bool = False
    speculate_count: int = 2
    matched_rule: str | None = None

    def to_dict(self) -> dict:
        """Convert to dictionary."""
        return {
            "toolchain": self.toolchain,
            "model": self.model,
            "speculate": self.speculate,
            "speculate_count": self.speculate_count,
            "matched_rule": self.matched_rule,
        }


class TaskRouter:
    """
    Routes tasks to toolchains based on cockpit configuration.

    Supports:
    - Rule-based matching on tags, domain, risk, size
    - Model selection (default, complex, fast)
    - Speculation decisions
    """

    def __init__(self, config: RoutingConfig):
        self.config = config

    def route(self, task: TaskContext) -> RoutingDecision:
        """
        Determine routing for a task.

        Args:
            task: Task context

        Returns:
            RoutingDecision with toolchain, model, speculation settings
        """
        decision = RoutingDecision(
            toolchain=self.config.default_toolchain,
            model=self.config.models.default,
        )

        # Check task routing rules
        for i, route in enumerate(self.config.task_routing):
            if self._matches(task, route.match):
                decision.toolchain = route.toolchain
                decision.model = self._resolve_model(route.model)
                decision.speculate = route.speculate
                decision.speculate_count = route.speculate_count
                decision.matched_rule = f"rule_{i}"

                logger.debug(
                    "task_routing_matched",
                    task_id=task.id,
                    rule_index=i,
                    toolchain=decision.toolchain,
                )
                break

        # Apply speculation threshold if not explicitly set by rule
        if not decision.speculate:
            decision.speculate = self._should_speculate(task)

        # Apply rate limits
        decision = self._apply_limits(decision)

        logger.info(
            "task_routed",
            task_id=task.id,
            toolchain=decision.toolchain,
            model=decision.model,
            speculate=decision.speculate,
            matched_rule=decision.matched_rule,
        )

        return decision

    def _matches(self, task: TaskContext, matcher: TaskMatcher) -> bool:
        """Check if task matches a routing rule."""
        # Check tags
        if matcher.tags:
            if not any(tag in task.tags for tag in matcher.tags):
                return False

        # Check domain
        if matcher.domain and task.domain != matcher.domain:
            return False

        # Check risk
        if matcher.risk and task.risk != matcher.risk:
            return False

        # Check size
        if matcher.size and task.size != matcher.size:
            return False

        return True

    def _resolve_model(self, model: str | None) -> str:
        """Resolve model alias to actual model name."""
        if model is None:
            return self.config.models.default

        # Check if it's an alias
        if model == "default":
            return self.config.models.default
        elif model == "complex":
            return self.config.models.complex
        elif model == "fast":
            return self.config.models.fast

        # Return as-is (assumed to be full model name)
        return model

    def _should_speculate(self, task: TaskContext) -> bool:
        """Determine if speculation should be enabled."""
        if not self.config.speculation.enabled:
            return False

        threshold = self.config.speculation.threshold

        if threshold == SpeculationThreshold.NEVER:
            return False
        elif threshold == SpeculationThreshold.ALWAYS:
            return True
        elif threshold == SpeculationThreshold.LOW:
            return task.risk in ["low", "medium", "high"]
        elif threshold == SpeculationThreshold.MEDIUM:
            return task.risk in ["medium", "high"]
        elif threshold == SpeculationThreshold.HIGH:
            return task.risk == "high"

        return False

    def _apply_limits(self, decision: RoutingDecision) -> RoutingDecision:
        """Apply rate limits to decision."""
        # Limit speculation count
        if decision.speculate:
            max_parallel = self.config.speculation.max_parallel
            decision.speculate_count = min(decision.speculate_count, max_parallel)

        return decision

    def get_speculation_config(self) -> SpeculationConfig:
        """Get speculation configuration."""
        return self.config.speculation

    def explain_routing(self, task: TaskContext) -> str:
        """Generate explanation of routing decision."""
        decision = self.route(task)

        lines = [
            f"# Routing Decision for {task.id}",
            "",
            f"**Toolchain:** {decision.toolchain}",
            f"**Model:** {decision.model}",
            f"**Speculate:** {decision.speculate}",
            "",
            "## Task Context",
            f"- Domain: {task.domain}",
            f"- Tags: {', '.join(task.tags)}",
            f"- Risk: {task.risk}",
            f"- Size: {task.size}",
            "",
            "## Routing Rules",
        ]

        for i, route in enumerate(self.config.task_routing):
            is_matched = decision.matched_rule and i == int(decision.matched_rule.split("_")[1])
            matched = "✓" if is_matched else " "
            matcher = route.match
            conditions = []
            if matcher.tags:
                conditions.append(f"tags={matcher.tags}")
            if matcher.domain:
                conditions.append(f"domain={matcher.domain}")
            if matcher.risk:
                conditions.append(f"risk={matcher.risk}")
            lines.append(f"[{matched}] Rule {i}: {' AND '.join(conditions)} → {route.toolchain}")

        return "\n".join(lines)


class SpeculationManager:
    """
    Manages speculation (parallel execution) for tasks.

    Handles:
    - Deciding how many parallel runs
    - Vote aggregation
    - Result selection
    """

    def __init__(self, config: SpeculationConfig):
        self.config = config

    def should_speculate(self, task: TaskContext, router: TaskRouter) -> bool:
        """Determine if task should use speculation."""
        if not self.config.enabled:
            return False

        decision = router.route(task)
        return decision.speculate

    def get_parallel_count(self, task: TaskContext, router: TaskRouter) -> int:
        """Get number of parallel runs for task."""
        decision = router.route(task)
        if not decision.speculate:
            return 1

        return min(decision.speculate_count, self.config.max_parallel)

    def select_winner(
        self,
        results: list[dict],
        strategy: VoteStrategy | None = None,
    ) -> dict | None:
        """
        Select winning result from multiple speculation runs.

        Args:
            results: List of result dicts with 'passed', 'score', 'time' keys
            strategy: Override strategy (uses config if None)

        Returns:
            Winning result or None if no results
        """
        if not results:
            return None

        strategy = strategy or self.config.vote_strategy

        if strategy == VoteStrategy.BEST_PASSING:
            # First passing result with highest score
            passing = [r for r in results if r.get("passed")]
            if passing:
                return max(passing, key=lambda r: r.get("score", 0))
            # Fall back to best score even if not passing
            return max(results, key=lambda r: r.get("score", 0))

        elif strategy == VoteStrategy.CONSENSUS:
            # Most common result (by hash of key outcomes)
            # Simplified: just return first passing
            passing = [r for r in results if r.get("passed")]
            return passing[0] if passing else results[0]

        elif strategy == VoteStrategy.FASTEST:
            # Fastest passing result
            passing = [r for r in results if r.get("passed")]
            if passing:
                return min(passing, key=lambda r: r.get("time", float("inf")))
            return min(results, key=lambda r: r.get("time", float("inf")))

        return results[0]
