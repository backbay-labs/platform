"""
Skill Evolution System for PSN (Programmable Skill Network).

Unlike prompt genome evolution which evolves the system prompts,
skill evolution focuses on improving the skill definitions themselves:
1. Track skill performance over time
2. Identify underperforming skills
3. Generate improvement hypotheses
4. Apply targeted repairs
5. Validate improvements

This complements the PSN backlog builder (reactive repair) with
proactive skill improvement (evolution).
"""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


@dataclass
class SkillMetrics:
    """Performance metrics for a single skill."""

    skill_id: str
    invocations: int = 0
    successes: int = 0
    failures: int = 0
    avg_duration_ms: float = 0.0
    error_distribution: dict[str, int] = field(default_factory=dict)
    recent_trend: str = "stable"  # improving, declining, stable
    maturity_score: float = 0.0  # 0-1

    @property
    def success_rate(self) -> float:
        """Compute success rate."""
        if self.invocations == 0:
            return 0.0
        return self.successes / self.invocations

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "skill_id": self.skill_id,
            "invocations": self.invocations,
            "successes": self.successes,
            "failures": self.failures,
            "success_rate": self.success_rate,
            "avg_duration_ms": self.avg_duration_ms,
            "error_distribution": self.error_distribution,
            "recent_trend": self.recent_trend,
            "maturity_score": self.maturity_score,
        }


@dataclass
class SkillEvolutionPlan:
    """A plan for improving a skill."""

    skill_id: str
    current_metrics: SkillMetrics
    improvement_type: str  # "patch", "rewrite", "deprecate"
    priority: float  # 0-1, higher = more urgent

    # Diagnosis
    primary_failure_mode: str | None = None
    secondary_issues: list[str] = field(default_factory=list)

    # Prescribed changes
    yaml_patches: list[dict[str, Any]] = field(default_factory=list)
    example_additions: list[dict[str, str]] = field(default_factory=list)
    validation_improvements: list[str] = field(default_factory=list)

    # Expected outcome
    expected_improvement: float = 0.0  # Expected success rate increase

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "skill_id": self.skill_id,
            "current_success_rate": self.current_metrics.success_rate,
            "improvement_type": self.improvement_type,
            "priority": self.priority,
            "primary_failure_mode": self.primary_failure_mode,
            "secondary_issues": self.secondary_issues,
            "yaml_patches": self.yaml_patches,
            "example_additions": self.example_additions,
            "validation_improvements": self.validation_improvements,
            "expected_improvement": self.expected_improvement,
        }


class SkillPerformanceTracker:
    """
    Tracks skill performance over time.

    Uses the memory DB's invocation_traces table to compute metrics.
    """

    def __init__(self, memory_db_path: Path):
        """Initialize tracker with memory DB path."""
        self.db_path = memory_db_path
        self._conn: sqlite3.Connection | None = None

    def _get_connection(self) -> sqlite3.Connection:
        """Get or create database connection."""
        if self._conn is None:
            if not self.db_path.exists():
                raise FileNotFoundError(f"Memory DB not found: {self.db_path}")
            self._conn = sqlite3.connect(str(self.db_path))
        return self._conn

    def get_skill_metrics(
        self,
        skill_id: str,
        since: datetime | None = None,
    ) -> SkillMetrics:
        """
        Compute metrics for a specific skill.

        Args:
            skill_id: The skill identifier.
            since: Only include invocations after this time.

        Returns:
            SkillMetrics for the skill.
        """
        conn = self._get_connection()
        cursor = conn.cursor()

        # Build query
        if since:
            cursor.execute(
                """
                SELECT success, error, duration_ms
                FROM invocation_traces
                WHERE skill_id = ? AND timestamp > ?
                """,
                (skill_id, since.isoformat()),
            )
        else:
            cursor.execute(
                """
                SELECT success, error, duration_ms
                FROM invocation_traces
                WHERE skill_id = ?
                """,
                (skill_id,),
            )

        rows = cursor.fetchall()

        if not rows:
            return SkillMetrics(skill_id=skill_id)

        # Compute metrics
        invocations = len(rows)
        successes = sum(1 for r in rows if r[0])
        failures = invocations - successes
        durations = [r[2] for r in rows if r[2] is not None]
        avg_duration = sum(durations) / len(durations) if durations else 0.0

        # Error distribution
        error_dist: dict[str, int] = {}
        for row in rows:
            if row[1]:  # Has error
                error_key = str(row[1])[:50]  # Truncate for grouping
                error_dist[error_key] = error_dist.get(error_key, 0) + 1

        # Compute trend (compare recent vs older)
        midpoint = len(rows) // 2
        if midpoint > 5:  # Need enough data
            old_successes = sum(1 for r in rows[:midpoint] if r[0])
            new_successes = sum(1 for r in rows[midpoint:] if r[0])
            old_rate = old_successes / midpoint
            new_rate = new_successes / (len(rows) - midpoint)

            if new_rate > old_rate + 0.1:
                trend = "improving"
            elif new_rate < old_rate - 0.1:
                trend = "declining"
            else:
                trend = "stable"
        else:
            trend = "stable"

        # Maturity score (weighted by recency and consistency)
        maturity = successes / invocations if invocations > 0 else 0.0
        # Boost for consistency (low error variance)
        if len(error_dist) <= 1 and successes > failures:
            maturity = min(1.0, maturity * 1.1)

        return SkillMetrics(
            skill_id=skill_id,
            invocations=invocations,
            successes=successes,
            failures=failures,
            avg_duration_ms=avg_duration,
            error_distribution=error_dist,
            recent_trend=trend,
            maturity_score=maturity,
        )

    def get_all_skill_metrics(
        self,
        since: datetime | None = None,
        min_invocations: int = 3,
    ) -> list[SkillMetrics]:
        """
        Get metrics for all skills with sufficient data.

        Args:
            since: Only include invocations after this time.
            min_invocations: Minimum invocations to include.

        Returns:
            List of SkillMetrics.
        """
        conn = self._get_connection()
        cursor = conn.cursor()

        # Get distinct skill IDs with counts
        if since:
            cursor.execute(
                """
                SELECT skill_id, COUNT(*) as cnt
                FROM invocation_traces
                WHERE timestamp > ?
                GROUP BY skill_id
                HAVING cnt >= ?
                """,
                (since.isoformat(), min_invocations),
            )
        else:
            cursor.execute(
                """
                SELECT skill_id, COUNT(*) as cnt
                FROM invocation_traces
                GROUP BY skill_id
                HAVING cnt >= ?
                """,
                (min_invocations,),
            )

        skill_ids = [row[0] for row in cursor.fetchall()]

        return [self.get_skill_metrics(sid, since) for sid in skill_ids]

    def close(self) -> None:
        """Close database connection."""
        if self._conn:
            self._conn.close()
            self._conn = None


class SkillEvolutionPlanner:
    """
    Generates evolution plans for underperforming skills.

    Uses skill metrics and error analysis to prescribe improvements.
    """

    # Thresholds for improvement triggers
    MATURITY_THRESHOLD = 0.5  # Skills below this need attention
    DECLINING_PRIORITY_BOOST = 0.3  # Boost priority for declining skills
    FREQUENT_ERROR_THRESHOLD = 3  # Errors occurring 3+ times are frequent

    def __init__(self, skills_dir: Path | None = None):
        """
        Initialize planner.

        Args:
            skills_dir: Path to skills directory (for reading YAML definitions).
        """
        self.skills_dir = skills_dir

    def generate_plans(
        self,
        metrics_list: list[SkillMetrics],
        max_plans: int = 10,
    ) -> list[SkillEvolutionPlan]:
        """
        Generate evolution plans for skills needing improvement.

        Args:
            metrics_list: List of skill metrics.
            max_plans: Maximum number of plans to generate.

        Returns:
            Prioritized list of evolution plans.
        """
        plans = []

        for metrics in metrics_list:
            if metrics.maturity_score >= self.MATURITY_THRESHOLD:
                continue  # Skill is healthy

            plan = self._generate_plan_for_skill(metrics)
            if plan:
                plans.append(plan)

        # Sort by priority (descending)
        plans.sort(key=lambda p: p.priority, reverse=True)

        return plans[:max_plans]

    def _generate_plan_for_skill(
        self,
        metrics: SkillMetrics,
    ) -> SkillEvolutionPlan | None:
        """Generate an evolution plan for a single skill."""
        # Determine improvement type based on success rate
        if metrics.success_rate < 0.2:
            improvement_type = "rewrite"
        elif metrics.success_rate < 0.5:
            improvement_type = "patch"
        else:
            improvement_type = "patch"

        # Calculate priority
        priority = 1.0 - metrics.maturity_score
        if metrics.recent_trend == "declining":
            priority = min(1.0, priority + self.DECLINING_PRIORITY_BOOST)

        # Scale by invocation count (more used = higher priority)
        if metrics.invocations >= 10:
            priority = min(1.0, priority * 1.2)

        # Identify primary failure mode
        primary_failure = None
        if metrics.error_distribution:
            primary_failure = max(
                metrics.error_distribution.items(),
                key=lambda x: x[1],
            )[0]

        # Generate prescribed changes
        yaml_patches = []
        example_additions = []
        validation_improvements = []

        if primary_failure:
            # Analyze failure and prescribe fix
            failure_lower = primary_failure.lower()

            if "timeout" in failure_lower:
                yaml_patches.append({
                    "path": "execution.timeout_seconds",
                    "action": "increase",
                    "value": 60,
                })
                validation_improvements.append(
                    "Add progress feedback to prevent timeout perception"
                )

            elif "validation" in failure_lower or "schema" in failure_lower:
                validation_improvements.append(
                    "Add input validation with clearer error messages"
                )
                example_additions.append({
                    "name": "edge_case_example",
                    "description": "Example handling edge case inputs",
                })

            elif "not found" in failure_lower or "missing" in failure_lower:
                yaml_patches.append({
                    "path": "fallback.enabled",
                    "action": "set",
                    "value": True,
                })
                validation_improvements.append(
                    "Add graceful fallback for missing resources"
                )

            elif "permission" in failure_lower or "access" in failure_lower:
                yaml_patches.append({
                    "path": "requirements.permissions",
                    "action": "document",
                    "value": "List required permissions explicitly",
                })

        # Additional patterns based on metrics
        if metrics.avg_duration_ms > 30000:  # >30 seconds
            yaml_patches.append({
                "path": "execution.strategy",
                "action": "set",
                "value": "streaming",
            })

        if len(metrics.error_distribution) > 3:  # Many different errors
            example_additions.append({
                "name": "comprehensive_example",
                "description": "More comprehensive example covering common cases",
            })

        # Calculate expected improvement
        expected_improvement = min(0.3, (1.0 - metrics.success_rate) * 0.5)

        return SkillEvolutionPlan(
            skill_id=metrics.skill_id,
            current_metrics=metrics,
            improvement_type=improvement_type,
            priority=round(priority, 3),
            primary_failure_mode=primary_failure,
            secondary_issues=[
                err for err in metrics.error_distribution.keys()
                if err != primary_failure
            ][:3],
            yaml_patches=yaml_patches,
            example_additions=example_additions,
            validation_improvements=validation_improvements,
            expected_improvement=round(expected_improvement, 3),
        )


class SkillEvolutionExecutor:
    """
    Executes skill evolution plans.

    Can either:
    1. Create Beads issues for manual repair
    2. Generate automated patches (for low-risk changes)
    """

    def __init__(
        self,
        skills_dir: Path,
        beads_path: Path,
    ):
        """
        Initialize executor.

        Args:
            skills_dir: Path to skills directory.
            beads_path: Path to beads issues.jsonl.
        """
        self.skills_dir = skills_dir
        self.beads_path = beads_path

    def execute_plan(
        self,
        plan: SkillEvolutionPlan,
        auto_apply: bool = False,
    ) -> dict[str, Any]:
        """
        Execute an evolution plan.

        Args:
            plan: The evolution plan to execute.
            auto_apply: If True, apply low-risk patches automatically.

        Returns:
            Execution result with status and details.
        """
        result = {
            "skill_id": plan.skill_id,
            "plan_executed": True,
            "issue_created": False,
            "patches_applied": [],
            "errors": [],
        }

        # For rewrite plans, always create an issue
        if plan.improvement_type == "rewrite":
            self._create_repair_issue(plan)
            result["issue_created"] = True
            return result

        # For patch plans, try auto-apply if enabled
        if auto_apply and plan.yaml_patches:
            for patch in plan.yaml_patches:
                try:
                    applied = self._apply_yaml_patch(plan.skill_id, patch)
                    if applied:
                        result["patches_applied"].append(patch)
                except Exception as e:
                    result["errors"].append(str(e))

        # Create issue for remaining work
        if plan.example_additions or plan.validation_improvements:
            self._create_repair_issue(plan)
            result["issue_created"] = True

        return result

    def _apply_yaml_patch(
        self,
        skill_id: str,
        patch: dict[str, Any],
    ) -> bool:
        """Apply a YAML patch to a skill definition."""
        # Find skill YAML file
        yaml_files = list(self.skills_dir.rglob(f"{skill_id}.yaml"))
        if not yaml_files:
            return False

        skill_path = yaml_files[0]

        # For safety, only apply certain low-risk patches
        safe_actions = {"increase", "set"}
        if patch.get("action") not in safe_actions:
            return False

        # Read and modify YAML
        import yaml

        try:
            with open(skill_path) as f:
                content = yaml.safe_load(f)

            path_parts = patch["path"].split(".")
            target = content
            for part in path_parts[:-1]:
                if part not in target:
                    target[part] = {}
                target = target[part]

            final_key = path_parts[-1]
            action = patch["action"]
            value = patch["value"]

            if action == "set":
                target[final_key] = value
            elif action == "increase":
                current = target.get(final_key, 0)
                target[final_key] = current + value

            # Write back
            with open(skill_path, "w") as f:
                yaml.dump(content, f, default_flow_style=False)

            logger.info(
                "skill_patch_applied",
                skill_id=skill_id,
                patch=patch,
            )
            return True

        except Exception as e:
            logger.warning(
                "skill_patch_failed",
                skill_id=skill_id,
                error=str(e),
            )
            return False

    def _create_repair_issue(self, plan: SkillEvolutionPlan) -> str:
        """Create a Beads issue for skill repair."""
        issue_id = f"skill-evo-{plan.skill_id}-{datetime.now().strftime('%Y%m%d%H%M%S')}"

        # Build issue body
        body_parts = [
            "## Skill Evolution Report\n",
            f"**Skill:** {plan.skill_id}",
            f"**Current Success Rate:** {plan.current_metrics.success_rate:.1%}",
            f"**Improvement Type:** {plan.improvement_type}",
            f"**Priority:** {plan.priority:.2f}",
            "",
        ]

        if plan.primary_failure_mode:
            body_parts.extend([
                "### Primary Failure Mode",
                f"```\n{plan.primary_failure_mode}\n```",
                "",
            ])

        if plan.secondary_issues:
            body_parts.extend([
                "### Secondary Issues",
                *[f"- {issue}" for issue in plan.secondary_issues],
                "",
            ])

        if plan.yaml_patches:
            body_parts.extend([
                "### Suggested YAML Changes",
                *[f"- {json.dumps(p)}" for p in plan.yaml_patches],
                "",
            ])

        if plan.example_additions:
            body_parts.extend([
                "### Suggested Examples to Add",
                *[f"- **{e['name']}:** {e['description']}" for e in plan.example_additions],
                "",
            ])

        if plan.validation_improvements:
            body_parts.extend([
                "### Validation Improvements",
                *[f"- {v}" for v in plan.validation_improvements],
                "",
            ])

        body_parts.extend([
            "",
            f"**Expected Improvement:** +{plan.expected_improvement:.1%}",
        ])

        issue_record = {
            "id": issue_id,
            "title": f"[Skill Evolution] {plan.skill_id}: {plan.improvement_type}",
            "body": "\n".join(body_parts),
            "labels": [
                "skill-evolution",
                f"skill:{plan.skill_id}",
                f"priority:{int(plan.priority * 10)}",
            ],
        }

        # Append to beads
        self.beads_path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.beads_path, "a") as f:
            f.write(json.dumps(issue_record) + "\n")

        logger.info(
            "skill_evolution_issue_created",
            issue_id=issue_id,
            skill_id=plan.skill_id,
        )

        return issue_id


def run_skill_evolution(
    memory_db_path: Path,
    skills_dir: Path,
    beads_path: Path,
    since_days: int = 7,
    max_plans: int = 10,
    auto_apply: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    """
    Run the full skill evolution pipeline.

    Args:
        memory_db_path: Path to memory database.
        skills_dir: Path to skills directory.
        beads_path: Path to beads issues.
        since_days: Only consider invocations from last N days.
        max_plans: Maximum evolution plans to generate.
        auto_apply: Auto-apply low-risk patches.
        dry_run: Don't execute plans, just report.

    Returns:
        Pipeline result.
    """
    result = {
        "success": True,
        "skills_analyzed": 0,
        "plans_generated": 0,
        "issues_created": 0,
        "patches_applied": 0,
        "plans": [],
    }

    try:
        # Get metrics
        tracker = SkillPerformanceTracker(memory_db_path)
        since = datetime.now() - timedelta(days=since_days)
        metrics_list = tracker.get_all_skill_metrics(since=since)
        tracker.close()

        result["skills_analyzed"] = len(metrics_list)

        # Generate plans
        planner = SkillEvolutionPlanner(skills_dir)
        plans = planner.generate_plans(metrics_list, max_plans)

        result["plans_generated"] = len(plans)
        result["plans"] = [p.to_dict() for p in plans]

        if dry_run:
            return result

        # Execute plans
        executor = SkillEvolutionExecutor(skills_dir, beads_path)
        for plan in plans:
            exec_result = executor.execute_plan(plan, auto_apply=auto_apply)
            if exec_result.get("issue_created"):
                result["issues_created"] += 1
            result["patches_applied"] += len(exec_result.get("patches_applied", []))

    except Exception as e:
        result["success"] = False
        result["error"] = str(e)
        logger.error("skill_evolution_failed", error=str(e))

    return result


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    parser = argparse.ArgumentParser(description="Run skill evolution pipeline")
    parser.add_argument("--memory-db", type=Path, default=".cyntra/memory/cyntra-mem.db")
    parser.add_argument("--skills-dir", type=Path, default="kernel/src/cyntra/skills")
    parser.add_argument("--beads", type=Path, default=".beads/issues.jsonl")
    parser.add_argument("--since-days", type=int, default=7)
    parser.add_argument("--max-plans", type=int, default=10)
    parser.add_argument("--auto-apply", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    result = run_skill_evolution(
        memory_db_path=args.memory_db,
        skills_dir=args.skills_dir,
        beads_path=args.beads,
        since_days=args.since_days,
        max_plans=args.max_plans,
        auto_apply=args.auto_apply,
        dry_run=args.dry_run,
    )

    print(json.dumps(result, indent=2))
