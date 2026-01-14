"""
CyntraBench Schema Definitions

Defines the structure for benchmark scenarios, events, validators, and scoring.
Aligned with the plan in docs/plans/cyntra-bench-dynamic-scenarios.md.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Literal


class Domain(str, Enum):
    """Benchmark domain categories."""

    CODE = "code"
    FAB = "fab"
    DATA = "data"
    CREATIVE = "creative"


class Difficulty(str, Enum):
    """Scenario difficulty levels."""

    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"
    EXPERT = "expert"


class EventTriggerType(str, Enum):
    """Types of event triggers."""

    TIME = "time"
    CONDITION = "condition"
    AGENT_ACTION = "agent_action"
    FILE_CHANGE = "file_change"
    GATE_RESULT = "gate_result"


class EventActionType(str, Enum):
    """Types of event actions."""

    INJECT_FILE = "inject_file"
    MODIFY_FILE = "modify_file"
    DELETE_FILE = "delete_file"
    USER_MESSAGE = "user_message"
    SYSTEM_NOTIFICATION = "system_notification"
    INJECT_ERROR = "inject_error"
    CHANGE_REQUIREMENTS = "change_requirements"
    SPAWN_PARALLEL_TASK = "spawn_parallel_task"
    TRIGGER_GATE = "trigger_gate"


class ValidatorType(str, Enum):
    """Types of validators."""

    COMMAND = "command"
    PYTHON = "python"
    FILE_EXISTS = "file_exists"
    FILE_CONTAINS = "file_contains"
    JSON_SCHEMA = "json_schema"
    CUSTOM = "custom"
    LLM_CRITIC = "llm_critic"
    # Fab-specific validators
    FAB_GATE = "fab_gate"
    MULTI_SIGNAL_CRITIC = "multi_signal_critic"
    PLAYTEST = "playtest"
    GLB_EXISTS = "glb_exists"
    GLB_BUDGET = "glb_budget"
    GODOT_MARKERS = "godot_markers"


@dataclass
class EventTrigger:
    """Defines when an event should fire."""

    type: EventTriggerType
    delay: str | None = None  # ISO 8601 duration for time triggers
    condition: str | None = None  # Python expression for condition triggers
    action: str | None = None  # Tool call pattern for agent_action triggers
    path: str | None = None  # File path for file_change triggers
    gate: str | None = None  # Gate name for gate_result triggers
    result: Literal["pass", "fail"] | None = None  # Expected result for gate_result


@dataclass
class EventAction:
    """Defines what happens when an event fires."""

    type: EventActionType
    path: str | None = None  # File path for file operations
    content: str | None = None  # Content for inject/modify
    patch: str | None = None  # Unified diff for modify_file
    message: str | None = None  # Message for user_message/notification
    error: str | None = None  # Error message for inject_error
    requirements: list[str] | None = None  # New requirements
    gate: str | None = None  # Gate name for trigger_gate
    task: dict[str, Any] | None = None  # Task spec for spawn_parallel_task


@dataclass
class ScenarioEvent:
    """A dynamic event in a scenario."""

    id: str
    trigger: EventTrigger
    action: EventAction
    depends_on: list[str] = field(default_factory=list)
    only_if: str | None = None  # Python expression
    skip_if: str | None = None  # Python expression
    min_delay: str | None = None  # ISO 8601 duration
    max_delay: str | None = None  # ISO 8601 duration (timeout)
    retry_on_failure: bool = False
    max_retries: int = 0


@dataclass
class ValidatorConfig:
    """Configuration for a single validator."""

    name: str
    type: ValidatorType
    weight: float = 1.0

    # Command validator
    command: str | None = None
    timeout_seconds: int = 60
    expected_exit_code: int = 0

    # Python validator
    script: str | None = None  # Path to Python script
    function: str | None = None  # Function name in script

    # File validators
    path: str | None = None
    pattern: str | None = None  # Regex for file_contains
    schema: dict[str, Any] | None = None  # JSON schema

    # Custom validator
    validator_class: str | None = None  # Fully qualified class name

    # LLM critic validator
    prompt: str | None = None  # Evaluation prompt for LLM
    model: str | None = None  # Model to use for evaluation


@dataclass
class ValidationConfig:
    """Complete validation configuration for a scenario."""

    type: Literal["single", "multi_signal"] = "multi_signal"
    validators: list[ValidatorConfig] = field(default_factory=list)
    passing_threshold: float = 0.8


@dataclass
class UniverseConfig:
    """Configuration for the scenario's initial universe."""

    type: Literal["synthetic", "snapshot", "template"] = "template"
    template: str | None = None
    seed: int | None = None
    snapshot_path: str | None = None


@dataclass
class TaskConfig:
    """The task to be completed by the agent."""

    prompt: str
    hints: list[str] = field(default_factory=list)
    acceptance_criteria: list[str] = field(default_factory=list)


@dataclass
class SetupConfig:
    """Initial setup for the scenario."""

    repo_snapshot: str | None = None  # Path to repo snapshot
    branch: str = "main"
    files_to_modify: list[str] = field(default_factory=list)
    files_to_create: list[str] = field(default_factory=list)
    commands: list[str] = field(default_factory=list)  # Setup commands to run


@dataclass
class MetricConfig:
    """Configuration for a metric to track."""

    name: str
    type: Literal["duration", "count", "sum", "gauge"]
    source: str | None = None  # Where to get the metric


@dataclass
class Scenario:
    """Complete benchmark scenario definition."""

    # Identity
    id: str
    name: str
    description: str = ""
    schema_version: str = "1.0.0"

    # Classification
    domain: Domain = Domain.CODE
    difficulty: Difficulty = Difficulty.MEDIUM
    tags: list[str] = field(default_factory=list)

    # Universe
    universe: UniverseConfig = field(default_factory=UniverseConfig)

    # Setup
    setup: SetupConfig = field(default_factory=SetupConfig)

    # Task
    task: TaskConfig = field(default_factory=TaskConfig)

    # Events
    events: list[ScenarioEvent] = field(default_factory=list)

    # Validation
    validation: ValidationConfig = field(default_factory=ValidationConfig)

    # Metrics
    metrics: list[MetricConfig] = field(default_factory=list)

    # Timeouts
    timeout_minutes: int = 30
    time_acceleration: float = 1.0  # 60.0 = 1 real minute = 1 simulated hour


@dataclass
class ValidatorResult:
    """Result from running a single validator."""

    validator_name: str
    passed: bool
    score: float
    message: str = ""
    details: dict[str, Any] = field(default_factory=dict)
    duration_ms: int = 0
    error: str | None = None


@dataclass
class ScenarioResult:
    """Result from running a complete scenario."""

    scenario_id: str
    passed: bool
    score: float
    time_seconds: float
    tokens_used: int = 0
    cost_usd: float = 0.0
    validator_results: list[ValidatorResult] = field(default_factory=list)
    trajectory: list[dict[str, Any]] = field(default_factory=list)
    events_executed: list[str] = field(default_factory=list)
    error: str | None = None


@dataclass
class BenchmarkScore:
    """Aggregate score for a benchmark run."""

    agent_id: str
    toolchain_id: str
    suite: str
    run_id: str

    # Aggregate scores
    overall_score: float  # 0-100
    pass_rate: float  # 0-1

    # Per-domain scores
    domain_scores: dict[str, float] = field(default_factory=dict)

    # Efficiency metrics
    avg_time_seconds: float = 0.0
    avg_tokens_used: float = 0.0
    avg_cost_usd: float = 0.0
    total_cost_usd: float = 0.0

    # Detailed breakdown
    scenario_results: list[ScenarioResult] = field(default_factory=list)

    # Metadata
    started_at: str = ""
    completed_at: str = ""
    duration_seconds: float = 0.0


# =============================================================================
# Helper functions for parsing durations
# =============================================================================


def parse_iso_duration(duration: str) -> timedelta:
    """
    Parse ISO 8601 duration string to timedelta.

    Supports: PT#H#M#S format (e.g., PT5M, PT1H30M, PT30S)
    """
    if not duration.startswith("PT"):
        raise ValueError(f"Invalid ISO 8601 duration: {duration}")

    remaining = duration[2:]
    hours = 0
    minutes = 0
    seconds = 0

    # Parse hours
    if "H" in remaining:
        h_idx = remaining.index("H")
        hours = int(remaining[:h_idx])
        remaining = remaining[h_idx + 1 :]

    # Parse minutes
    if "M" in remaining:
        m_idx = remaining.index("M")
        minutes = int(remaining[:m_idx])
        remaining = remaining[m_idx + 1 :]

    # Parse seconds
    if "S" in remaining:
        s_idx = remaining.index("S")
        seconds = int(remaining[:s_idx])

    return timedelta(hours=hours, minutes=minutes, seconds=seconds)


def format_iso_duration(td: timedelta) -> str:
    """Format timedelta as ISO 8601 duration string."""
    total_seconds = int(td.total_seconds())
    hours, remainder = divmod(total_seconds, 3600)
    minutes, seconds = divmod(remainder, 60)

    parts = ["PT"]
    if hours:
        parts.append(f"{hours}H")
    if minutes:
        parts.append(f"{minutes}M")
    if seconds or not (hours or minutes):
        parts.append(f"{seconds}S")

    return "".join(parts)
