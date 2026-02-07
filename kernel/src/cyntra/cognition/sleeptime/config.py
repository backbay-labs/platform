"""
Sleeptime Configuration - Settings for background consolidation agent.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


class SleeptimeDefaults:
    """Default values with documentation.

    Centralizes magic numbers for sleeptime configuration.
    All values are documented with rationale.
    """

    # Trigger thresholds
    COMPLETIONS_TRIGGER = 5  # Run after N workcell completions
    IDLE_SECONDS_TRIGGER = 300  # 5 minutes idle before trigger
    FAILURE_STREAK_TRIGGER = 3  # Consecutive failures before analysis

    # Memory block limits
    MAX_BLOCK_SIZE = 8000  # Characters per memory block
    HISTORY_VERSIONS = 10  # Block versions to retain for rollback

    # Processing limits
    MAX_RUNS_PER_BATCH = 20  # Runs to process per consolidation
    MIN_RUNS_FOR_PATTERNS = 5  # Minimum runs before pattern extraction
    PATTERN_MIN_FREQUENCY = 2  # Occurrences needed to count as pattern

    # Agent settings
    AGENT_TIMEOUT_SECONDS = 120  # Quick timeout for background tasks
    AGENT_MAX_TOKENS = 4000  # Limited output for summaries

    # Prompt evolution
    EVOLUTION_CONSOLIDATION_THRESHOLD = 10  # Consolidations before evolution trigger
    EVOLUTION_REFLECTION_DEPTH = "medium"  # quick, medium, deep

    # KernelGen intervals
    KERNELGEN_CHECK_INTERVAL = 21_600  # 6 hours in seconds
    CATALOG_MAX_ENTRIES = 500  # Max entries in catalog
    DISTILL_MAX_ENTRIES = 40  # Max entries after distillation
    DISTILL_MAX_SECTIONS = 6  # Max sections in distilled output

    # KernelGen quality targets
    QUALITY_FLOOR = 0.8  # Minimum quality threshold
    SPEED_TARGET_MS = 900_000  # 15 minutes target
    COST_TARGET_USD = 1.0  # Dollar cost target
    BIAS_SCALE = 12.0  # Scaling factor for bias adjustments


@dataclass
class SleeptimeTriggers:
    """When to trigger sleeptime consolidation."""

    on_workcell_complete: int = SleeptimeDefaults.COMPLETIONS_TRIGGER
    on_idle_seconds: int = SleeptimeDefaults.IDLE_SECONDS_TRIGGER
    on_failure_streak: int = SleeptimeDefaults.FAILURE_STREAK_TRIGGER
    on_schedule: str | None = None  # Cron-like schedule (optional)


@dataclass
class SleeptimeAgent:
    """Which agent to use for sleeptime processing."""

    toolchain: str = "claude"  # Which adapter
    model: str = "haiku"  # Fast/cheap for background work
    timeout_seconds: int = SleeptimeDefaults.AGENT_TIMEOUT_SECONDS
    max_tokens: int = SleeptimeDefaults.AGENT_MAX_TOKENS


@dataclass
class SleeptimeBlocks:
    """Memory block configuration."""

    max_size: int = SleeptimeDefaults.MAX_BLOCK_SIZE
    history_versions: int = SleeptimeDefaults.HISTORY_VERSIONS
    blocks: list[str] = field(
        default_factory=lambda: [
            "failure_modes",
            "successful_patterns",
            "exploration_hints",
            "trap_signatures",
            "genome_patches",
            "kernelgen_catalog",
        ]
    )


@dataclass
class KernelgenConfig:
    """Configuration for the KernelGen intelligence loop."""

    enabled: bool = True
    source_url: str = "https://github.com/flagos-ai/awesome-LLM-driven-kernel-generation"
    readme_url: str = (
        "https://raw.githubusercontent.com/flagos-ai/awesome-LLM-driven-kernel-generation/main/README.md"
    )
    output_dir: Path = field(default_factory=lambda: Path(".cyntra/learned_context/kernelgen"))
    state_dir: Path = field(default_factory=lambda: Path(".cyntra/state"))

    catalog_check_interval_seconds: int = SleeptimeDefaults.KERNELGEN_CHECK_INTERVAL
    metrics_check_interval_seconds: int = SleeptimeDefaults.KERNELGEN_CHECK_INTERVAL
    on_catalog_update: bool = True
    on_metric_regression: bool = True

    catalog_max_entries: int = SleeptimeDefaults.CATALOG_MAX_ENTRIES
    distill_max_entries: int = SleeptimeDefaults.DISTILL_MAX_ENTRIES
    distill_max_sections: int = SleeptimeDefaults.DISTILL_MAX_SECTIONS

    quality_floor: float = SleeptimeDefaults.QUALITY_FLOOR
    speed_target_ms: int = SleeptimeDefaults.SPEED_TARGET_MS
    cost_target_usd: float = SleeptimeDefaults.COST_TARGET_USD
    bias_scale: float = SleeptimeDefaults.BIAS_SCALE
    priority_tag: str = "kernelgen"


@dataclass
class EvolutionConfig:
    """Configuration for automatic prompt evolution."""

    enabled: bool = True
    consolidation_threshold: int = SleeptimeDefaults.EVOLUTION_CONSOLIDATION_THRESHOLD
    reflection_depth: str = SleeptimeDefaults.EVOLUTION_REFLECTION_DEPTH
    evolved_prompts_dir: Path = field(default_factory=lambda: Path(".cyntra/evolved_prompts"))
    frontier_path: Path = field(default_factory=lambda: Path(".cyntra/evolved_prompts/frontier.json"))


@dataclass
class SleeptimeConfig:
    """Main sleeptime configuration."""

    enabled: bool = True
    triggers: SleeptimeTriggers = field(default_factory=SleeptimeTriggers)
    agent: SleeptimeAgent = field(default_factory=SleeptimeAgent)
    blocks: SleeptimeBlocks = field(default_factory=SleeptimeBlocks)
    kernelgen: KernelgenConfig = field(default_factory=KernelgenConfig)
    evolution: EvolutionConfig = field(default_factory=EvolutionConfig)

    # Paths (relative to repo root)
    learned_context_dir: Path = field(default_factory=lambda: Path(".cyntra/learned_context"))
    sleeptime_state_dir: Path = field(default_factory=lambda: Path(".cyntra/sleeptime"))
    runs_dir: Path = field(default_factory=lambda: Path(".cyntra/runs"))
    rollouts_dir: Path = field(default_factory=lambda: Path(".cyntra/rollouts"))

    # Processing limits
    max_runs_per_batch: int = SleeptimeDefaults.MAX_RUNS_PER_BATCH
    min_runs_for_patterns: int = SleeptimeDefaults.MIN_RUNS_FOR_PATTERNS
    pattern_min_frequency: int = SleeptimeDefaults.PATTERN_MIN_FREQUENCY

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> SleeptimeConfig:
        """Create config from dictionary."""
        if not data:
            return cls()

        triggers_data = data.get("triggers", {})
        agent_data = data.get("agent", {})
        blocks_data = data.get("blocks", {})
        kernelgen_data = data.get("kernelgen", {})
        evolution_data = data.get("evolution", {})

        return cls(
            enabled=data.get("enabled", True),
            triggers=SleeptimeTriggers(
                on_workcell_complete=triggers_data.get(
                    "on_workcell_complete", SleeptimeDefaults.COMPLETIONS_TRIGGER
                ),
                on_idle_seconds=triggers_data.get(
                    "on_idle_seconds", SleeptimeDefaults.IDLE_SECONDS_TRIGGER
                ),
                on_failure_streak=triggers_data.get(
                    "on_failure_streak", SleeptimeDefaults.FAILURE_STREAK_TRIGGER
                ),
                on_schedule=triggers_data.get("on_schedule"),
            ),
            agent=SleeptimeAgent(
                toolchain=agent_data.get("toolchain", "claude"),
                model=agent_data.get("model", "haiku"),
                timeout_seconds=agent_data.get(
                    "timeout_seconds", SleeptimeDefaults.AGENT_TIMEOUT_SECONDS
                ),
                max_tokens=agent_data.get("max_tokens", SleeptimeDefaults.AGENT_MAX_TOKENS),
            ),
            blocks=SleeptimeBlocks(
                max_size=blocks_data.get("max_size", SleeptimeDefaults.MAX_BLOCK_SIZE),
                history_versions=blocks_data.get(
                    "history_versions", SleeptimeDefaults.HISTORY_VERSIONS
                ),
                blocks=blocks_data.get(
                    "blocks",
                    [
                        "failure_modes",
                        "successful_patterns",
                        "exploration_hints",
                        "trap_signatures",
                        "genome_patches",
                        "kernelgen_catalog",
                    ],
                ),
            ),
            kernelgen=KernelgenConfig(
                enabled=kernelgen_data.get("enabled", True),
                source_url=kernelgen_data.get(
                    "source_url",
                    "https://github.com/flagos-ai/awesome-LLM-driven-kernel-generation",
                ),
                readme_url=kernelgen_data.get(
                    "readme_url",
                    "https://raw.githubusercontent.com/flagos-ai/awesome-LLM-driven-kernel-generation/main/README.md",
                ),
                output_dir=Path(kernelgen_data.get("output_dir", ".cyntra/learned_context/kernelgen")),
                state_dir=Path(kernelgen_data.get("state_dir", ".cyntra/state")),
                catalog_check_interval_seconds=kernelgen_data.get(
                    "catalog_check_interval_seconds", SleeptimeDefaults.KERNELGEN_CHECK_INTERVAL
                ),
                metrics_check_interval_seconds=kernelgen_data.get(
                    "metrics_check_interval_seconds", SleeptimeDefaults.KERNELGEN_CHECK_INTERVAL
                ),
                on_catalog_update=kernelgen_data.get("on_catalog_update", True),
                on_metric_regression=kernelgen_data.get("on_metric_regression", True),
                catalog_max_entries=kernelgen_data.get(
                    "catalog_max_entries", SleeptimeDefaults.CATALOG_MAX_ENTRIES
                ),
                distill_max_entries=kernelgen_data.get(
                    "distill_max_entries", SleeptimeDefaults.DISTILL_MAX_ENTRIES
                ),
                distill_max_sections=kernelgen_data.get(
                    "distill_max_sections", SleeptimeDefaults.DISTILL_MAX_SECTIONS
                ),
                quality_floor=kernelgen_data.get("quality_floor", SleeptimeDefaults.QUALITY_FLOOR),
                speed_target_ms=kernelgen_data.get(
                    "speed_target_ms", SleeptimeDefaults.SPEED_TARGET_MS
                ),
                cost_target_usd=kernelgen_data.get(
                    "cost_target_usd", SleeptimeDefaults.COST_TARGET_USD
                ),
                bias_scale=kernelgen_data.get("bias_scale", SleeptimeDefaults.BIAS_SCALE),
                priority_tag=kernelgen_data.get("priority_tag", "kernelgen"),
            ),
            evolution=EvolutionConfig(
                enabled=evolution_data.get("enabled", True),
                consolidation_threshold=evolution_data.get(
                    "consolidation_threshold",
                    SleeptimeDefaults.EVOLUTION_CONSOLIDATION_THRESHOLD,
                ),
                reflection_depth=evolution_data.get(
                    "reflection_depth",
                    SleeptimeDefaults.EVOLUTION_REFLECTION_DEPTH,
                ),
                evolved_prompts_dir=Path(
                    evolution_data.get("evolved_prompts_dir", ".cyntra/evolved_prompts")
                ),
                frontier_path=Path(
                    evolution_data.get("frontier_path", ".cyntra/evolved_prompts/frontier.json")
                ),
            ),
            learned_context_dir=Path(data.get("learned_context_dir", ".cyntra/learned_context")),
            sleeptime_state_dir=Path(data.get("sleeptime_state_dir", ".cyntra/sleeptime")),
            runs_dir=Path(data.get("runs_dir", ".cyntra/runs")),
            rollouts_dir=Path(data.get("rollouts_dir", ".cyntra/rollouts")),
            max_runs_per_batch=data.get(
                "max_runs_per_batch", SleeptimeDefaults.MAX_RUNS_PER_BATCH
            ),
            min_runs_for_patterns=data.get(
                "min_runs_for_patterns", SleeptimeDefaults.MIN_RUNS_FOR_PATTERNS
            ),
            pattern_min_frequency=data.get(
                "pattern_min_frequency", SleeptimeDefaults.PATTERN_MIN_FREQUENCY
            ),
        )

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dictionary."""
        return {
            "enabled": self.enabled,
            "triggers": {
                "on_workcell_complete": self.triggers.on_workcell_complete,
                "on_idle_seconds": self.triggers.on_idle_seconds,
                "on_failure_streak": self.triggers.on_failure_streak,
                "on_schedule": self.triggers.on_schedule,
            },
            "agent": {
                "toolchain": self.agent.toolchain,
                "model": self.agent.model,
                "timeout_seconds": self.agent.timeout_seconds,
                "max_tokens": self.agent.max_tokens,
            },
            "blocks": {
                "max_size": self.blocks.max_size,
                "history_versions": self.blocks.history_versions,
                "blocks": self.blocks.blocks,
            },
            "kernelgen": {
                "enabled": self.kernelgen.enabled,
                "source_url": self.kernelgen.source_url,
                "readme_url": self.kernelgen.readme_url,
                "output_dir": str(self.kernelgen.output_dir),
                "state_dir": str(self.kernelgen.state_dir),
                "catalog_check_interval_seconds": self.kernelgen.catalog_check_interval_seconds,
                "metrics_check_interval_seconds": self.kernelgen.metrics_check_interval_seconds,
                "on_catalog_update": self.kernelgen.on_catalog_update,
                "on_metric_regression": self.kernelgen.on_metric_regression,
                "catalog_max_entries": self.kernelgen.catalog_max_entries,
                "distill_max_entries": self.kernelgen.distill_max_entries,
                "distill_max_sections": self.kernelgen.distill_max_sections,
                "quality_floor": self.kernelgen.quality_floor,
                "speed_target_ms": self.kernelgen.speed_target_ms,
                "cost_target_usd": self.kernelgen.cost_target_usd,
                "bias_scale": self.kernelgen.bias_scale,
                "priority_tag": self.kernelgen.priority_tag,
            },
            "evolution": {
                "enabled": self.evolution.enabled,
                "consolidation_threshold": self.evolution.consolidation_threshold,
                "reflection_depth": self.evolution.reflection_depth,
                "evolved_prompts_dir": str(self.evolution.evolved_prompts_dir),
                "frontier_path": str(self.evolution.frontier_path),
            },
            "learned_context_dir": str(self.learned_context_dir),
            "sleeptime_state_dir": str(self.sleeptime_state_dir),
            "runs_dir": str(self.runs_dir),
            "rollouts_dir": str(self.rollouts_dir),
            "max_runs_per_batch": self.max_runs_per_batch,
            "min_runs_for_patterns": self.min_runs_for_patterns,
            "pattern_min_frequency": self.pattern_min_frequency,
        }
