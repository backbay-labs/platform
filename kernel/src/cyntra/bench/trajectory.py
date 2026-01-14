"""
CyntraBench Trajectory System.

Records, stores, and replays agent trajectories for analysis.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field, asdict
from datetime import datetime, timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Iterator

import structlog

logger = structlog.get_logger()


class TrajectoryEventType(str, Enum):
    """Types of events in a trajectory."""

    # Agent actions
    TOOL_CALL = "tool_call"
    TOOL_RESULT = "tool_result"
    MESSAGE = "message"
    THOUGHT = "thought"

    # System events
    SCENARIO_START = "scenario_start"
    SCENARIO_END = "scenario_end"
    EVENT_TRIGGERED = "event_triggered"
    VALIDATOR_RUN = "validator_run"

    # File operations
    FILE_READ = "file_read"
    FILE_WRITE = "file_write"
    FILE_DELETE = "file_delete"

    # State changes
    STATE_CHANGE = "state_change"
    ERROR = "error"
    CHECKPOINT = "checkpoint"


@dataclass
class TrajectoryEvent:
    """A single event in an agent trajectory."""

    id: str
    type: TrajectoryEventType
    timestamp: str  # ISO format
    simulation_time_seconds: float

    # Event-specific data
    data: dict[str, Any] = field(default_factory=dict)

    # Context
    agent_id: str | None = None
    scenario_id: str | None = None

    # Timing
    duration_ms: int | None = None

    # Relationships
    parent_id: str | None = None  # For nested events (e.g., tool call -> result)
    tags: list[str] = field(default_factory=list)


@dataclass
class ToolCallEvent:
    """Detailed tool call event data."""

    tool_name: str
    arguments: dict[str, Any]
    result: Any = None
    success: bool = True
    error: str | None = None
    tokens_in: int = 0
    tokens_out: int = 0


@dataclass
class FileOperationEvent:
    """Detailed file operation event data."""

    path: str
    operation: str  # read, write, delete
    content_preview: str | None = None  # First N chars
    size_bytes: int = 0
    success: bool = True


@dataclass
class Trajectory:
    """Complete trajectory for a scenario run."""

    # Identity
    id: str
    scenario_id: str
    agent_id: str
    run_id: str

    # Timing
    started_at: str
    ended_at: str | None = None
    duration_seconds: float = 0.0

    # Events
    events: list[TrajectoryEvent] = field(default_factory=list)

    # Summary stats
    total_tool_calls: int = 0
    total_tokens: int = 0
    total_cost_usd: float = 0.0

    # Outcome
    success: bool = False
    final_score: float = 0.0

    # Metadata
    metadata: dict[str, Any] = field(default_factory=dict)


class TrajectoryRecorder:
    """
    Records agent trajectory during scenario execution.

    Usage:
        recorder = TrajectoryRecorder("scenario-001", "claude", "run-123")
        recorder.start()

        recorder.record_tool_call("read_file", {"path": "src/main.py"})
        recorder.record_tool_result(...)

        trajectory = recorder.finish(success=True, score=85.0)
    """

    def __init__(
        self,
        scenario_id: str,
        agent_id: str,
        run_id: str,
    ):
        """
        Initialize trajectory recorder.

        Args:
            scenario_id: Scenario being run.
            agent_id: Agent being evaluated.
            run_id: Unique run identifier.
        """
        self.scenario_id = scenario_id
        self.agent_id = agent_id
        self.run_id = run_id

        self.events: list[TrajectoryEvent] = []
        self.started_at: datetime | None = None
        self.simulation_time = timedelta(0)

        self._event_counter = 0
        self._tool_call_stack: list[str] = []
        self._total_tokens = 0
        self._total_cost = 0.0

    def start(self) -> None:
        """Start recording."""
        self.started_at = datetime.now()
        self._record_event(
            TrajectoryEventType.SCENARIO_START,
            data={"scenario_id": self.scenario_id, "agent_id": self.agent_id},
        )

    def advance_time(self, delta: timedelta) -> None:
        """Advance simulation time."""
        self.simulation_time += delta

    def record_tool_call(
        self,
        tool_name: str,
        arguments: dict[str, Any],
        tokens_in: int = 0,
    ) -> str:
        """
        Record a tool call.

        Args:
            tool_name: Name of the tool.
            arguments: Tool arguments.
            tokens_in: Input tokens for this call.

        Returns:
            Event ID for matching with result.
        """
        event_id = self._record_event(
            TrajectoryEventType.TOOL_CALL,
            data={
                "tool_name": tool_name,
                "arguments": _safe_serialize(arguments),
                "tokens_in": tokens_in,
            },
        )
        self._tool_call_stack.append(event_id)
        self._total_tokens += tokens_in
        return event_id

    def record_tool_result(
        self,
        result: Any,
        success: bool = True,
        error: str | None = None,
        tokens_out: int = 0,
        duration_ms: int = 0,
    ) -> str:
        """
        Record a tool result.

        Args:
            result: Tool result.
            success: Whether the call succeeded.
            error: Error message if failed.
            tokens_out: Output tokens.
            duration_ms: Call duration.

        Returns:
            Event ID.
        """
        parent_id = self._tool_call_stack.pop() if self._tool_call_stack else None

        event_id = self._record_event(
            TrajectoryEventType.TOOL_RESULT,
            data={
                "result_preview": _truncate_str(str(result), 500),
                "success": success,
                "error": error,
                "tokens_out": tokens_out,
            },
            parent_id=parent_id,
            duration_ms=duration_ms,
        )
        self._total_tokens += tokens_out
        return event_id

    def record_message(
        self,
        content: str,
        role: str = "assistant",
        tokens: int = 0,
    ) -> str:
        """Record a message."""
        event_id = self._record_event(
            TrajectoryEventType.MESSAGE,
            data={
                "role": role,
                "content_preview": _truncate_str(content, 500),
                "tokens": tokens,
            },
        )
        self._total_tokens += tokens
        return event_id

    def record_thought(self, content: str) -> str:
        """Record an agent thought/reasoning."""
        return self._record_event(
            TrajectoryEventType.THOUGHT,
            data={"content": _truncate_str(content, 1000)},
        )

    def record_file_operation(
        self,
        path: str,
        operation: str,
        content: str | None = None,
        success: bool = True,
    ) -> str:
        """Record a file operation."""
        event_type = {
            "read": TrajectoryEventType.FILE_READ,
            "write": TrajectoryEventType.FILE_WRITE,
            "delete": TrajectoryEventType.FILE_DELETE,
        }.get(operation, TrajectoryEventType.FILE_READ)

        return self._record_event(
            event_type,
            data={
                "path": path,
                "operation": operation,
                "content_preview": _truncate_str(content, 200) if content else None,
                "success": success,
            },
        )

    def record_event_triggered(
        self,
        event_id: str,
        event_type: str,
        action: str,
    ) -> str:
        """Record a scenario event being triggered."""
        return self._record_event(
            TrajectoryEventType.EVENT_TRIGGERED,
            data={
                "event_id": event_id,
                "event_type": event_type,
                "action": action,
            },
        )

    def record_validator_run(
        self,
        validator_name: str,
        passed: bool,
        score: float,
        message: str = "",
    ) -> str:
        """Record a validator being run."""
        return self._record_event(
            TrajectoryEventType.VALIDATOR_RUN,
            data={
                "validator_name": validator_name,
                "passed": passed,
                "score": score,
                "message": message,
            },
        )

    def record_error(self, error: str, details: dict[str, Any] | None = None) -> str:
        """Record an error."""
        return self._record_event(
            TrajectoryEventType.ERROR,
            data={
                "error": error,
                "details": details or {},
            },
        )

    def record_checkpoint(self, name: str, data: dict[str, Any] | None = None) -> str:
        """Record a checkpoint for debugging."""
        return self._record_event(
            TrajectoryEventType.CHECKPOINT,
            data={
                "name": name,
                "checkpoint_data": data or {},
            },
        )

    def add_cost(self, cost_usd: float) -> None:
        """Add to total cost."""
        self._total_cost += cost_usd

    def finish(
        self,
        success: bool,
        score: float,
        metadata: dict[str, Any] | None = None,
    ) -> Trajectory:
        """
        Finish recording and return trajectory.

        Args:
            success: Whether scenario passed.
            score: Final score.
            metadata: Additional metadata.

        Returns:
            Complete trajectory.
        """
        ended_at = datetime.now()

        self._record_event(
            TrajectoryEventType.SCENARIO_END,
            data={
                "success": success,
                "score": score,
            },
        )

        duration = (ended_at - self.started_at).total_seconds() if self.started_at else 0.0

        # Count tool calls
        tool_calls = sum(
            1 for e in self.events
            if e.type == TrajectoryEventType.TOOL_CALL
        )

        return Trajectory(
            id=f"traj-{self.run_id}",
            scenario_id=self.scenario_id,
            agent_id=self.agent_id,
            run_id=self.run_id,
            started_at=self.started_at.isoformat() if self.started_at else "",
            ended_at=ended_at.isoformat(),
            duration_seconds=duration,
            events=self.events,
            total_tool_calls=tool_calls,
            total_tokens=self._total_tokens,
            total_cost_usd=self._total_cost,
            success=success,
            final_score=score,
            metadata=metadata or {},
        )

    def _record_event(
        self,
        event_type: TrajectoryEventType,
        data: dict[str, Any],
        parent_id: str | None = None,
        duration_ms: int | None = None,
    ) -> str:
        """Record an event and return its ID."""
        self._event_counter += 1
        event_id = f"evt-{self._event_counter:06d}"

        event = TrajectoryEvent(
            id=event_id,
            type=event_type,
            timestamp=datetime.now().isoformat(),
            simulation_time_seconds=self.simulation_time.total_seconds(),
            data=data,
            agent_id=self.agent_id,
            scenario_id=self.scenario_id,
            parent_id=parent_id,
            duration_ms=duration_ms,
        )

        self.events.append(event)
        return event_id


class TrajectoryAnalyzer:
    """Analyzes trajectories for insights."""

    def __init__(self, trajectory: Trajectory):
        """Initialize analyzer with a trajectory."""
        self.trajectory = trajectory

    def get_tool_usage(self) -> dict[str, int]:
        """Get tool usage counts."""
        usage: dict[str, int] = {}
        for event in self.trajectory.events:
            if event.type == TrajectoryEventType.TOOL_CALL:
                tool = event.data.get("tool_name", "unknown")
                usage[tool] = usage.get(tool, 0) + 1
        return usage

    def get_file_operations(self) -> list[dict[str, Any]]:
        """Get all file operations in order."""
        return [
            {
                "timestamp": e.timestamp,
                "operation": e.data.get("operation"),
                "path": e.data.get("path"),
                "success": e.data.get("success"),
            }
            for e in self.trajectory.events
            if e.type in (
                TrajectoryEventType.FILE_READ,
                TrajectoryEventType.FILE_WRITE,
                TrajectoryEventType.FILE_DELETE,
            )
        ]

    def get_errors(self) -> list[dict[str, Any]]:
        """Get all errors."""
        return [
            {
                "timestamp": e.timestamp,
                "error": e.data.get("error"),
                "details": e.data.get("details"),
            }
            for e in self.trajectory.events
            if e.type == TrajectoryEventType.ERROR
        ]

    def get_timeline(self) -> list[dict[str, Any]]:
        """Get simplified timeline for visualization."""
        return [
            {
                "id": e.id,
                "type": e.type.value,
                "time": e.simulation_time_seconds,
                "summary": self._summarize_event(e),
            }
            for e in self.trajectory.events
        ]

    def _summarize_event(self, event: TrajectoryEvent) -> str:
        """Generate a short summary of an event."""
        if event.type == TrajectoryEventType.TOOL_CALL:
            return f"Called {event.data.get('tool_name', 'unknown')}"
        elif event.type == TrajectoryEventType.TOOL_RESULT:
            status = "success" if event.data.get("success") else "failed"
            return f"Result: {status}"
        elif event.type == TrajectoryEventType.MESSAGE:
            role = event.data.get("role", "unknown")
            return f"{role} message"
        elif event.type == TrajectoryEventType.FILE_WRITE:
            return f"Wrote {event.data.get('path', 'unknown')}"
        elif event.type == TrajectoryEventType.FILE_READ:
            return f"Read {event.data.get('path', 'unknown')}"
        elif event.type == TrajectoryEventType.ERROR:
            return f"Error: {event.data.get('error', 'unknown')[:50]}"
        elif event.type == TrajectoryEventType.VALIDATOR_RUN:
            status = "passed" if event.data.get("passed") else "failed"
            return f"Validator {event.data.get('validator_name', 'unknown')}: {status}"
        else:
            return event.type.value

    def compute_metrics(self) -> dict[str, Any]:
        """Compute detailed metrics from trajectory."""
        tool_usage = self.get_tool_usage()
        errors = self.get_errors()

        # Compute timing between events
        durations = []
        for i in range(1, len(self.trajectory.events)):
            prev = self.trajectory.events[i - 1]
            curr = self.trajectory.events[i]
            delta = curr.simulation_time_seconds - prev.simulation_time_seconds
            durations.append(delta)

        avg_event_gap = sum(durations) / len(durations) if durations else 0

        return {
            "total_events": len(self.trajectory.events),
            "total_tool_calls": self.trajectory.total_tool_calls,
            "unique_tools_used": len(tool_usage),
            "tool_usage": tool_usage,
            "total_errors": len(errors),
            "total_tokens": self.trajectory.total_tokens,
            "total_cost_usd": self.trajectory.total_cost_usd,
            "duration_seconds": self.trajectory.duration_seconds,
            "avg_event_gap_seconds": avg_event_gap,
            "success": self.trajectory.success,
            "final_score": self.trajectory.final_score,
        }


def save_trajectory(trajectory: Trajectory, output_path: Path) -> None:
    """Save trajectory to JSON file."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w") as f:
        json.dump(asdict(trajectory), f, indent=2, default=str)
    logger.info("trajectory_saved", path=str(output_path))


def load_trajectory(input_path: Path) -> Trajectory:
    """Load trajectory from JSON file."""
    with open(input_path) as f:
        data = json.load(f)

    # Convert events
    events = [
        TrajectoryEvent(
            id=e["id"],
            type=TrajectoryEventType(e["type"]),
            timestamp=e["timestamp"],
            simulation_time_seconds=e["simulation_time_seconds"],
            data=e.get("data", {}),
            agent_id=e.get("agent_id"),
            scenario_id=e.get("scenario_id"),
            duration_ms=e.get("duration_ms"),
            parent_id=e.get("parent_id"),
            tags=e.get("tags", []),
        )
        for e in data.get("events", [])
    ]

    return Trajectory(
        id=data["id"],
        scenario_id=data["scenario_id"],
        agent_id=data["agent_id"],
        run_id=data["run_id"],
        started_at=data["started_at"],
        ended_at=data.get("ended_at"),
        duration_seconds=data.get("duration_seconds", 0.0),
        events=events,
        total_tool_calls=data.get("total_tool_calls", 0),
        total_tokens=data.get("total_tokens", 0),
        total_cost_usd=data.get("total_cost_usd", 0.0),
        success=data.get("success", False),
        final_score=data.get("final_score", 0.0),
        metadata=data.get("metadata", {}),
    )


def _safe_serialize(obj: Any) -> Any:
    """Safely serialize an object for JSON."""
    if isinstance(obj, dict):
        return {k: _safe_serialize(v) for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [_safe_serialize(v) for v in obj]
    elif isinstance(obj, (str, int, float, bool, type(None))):
        return obj
    else:
        return str(obj)


def _truncate_str(s: str | None, max_len: int) -> str | None:
    """Truncate a string to max length."""
    if s is None:
        return None
    if len(s) <= max_len:
        return s
    return s[:max_len - 3] + "..."
