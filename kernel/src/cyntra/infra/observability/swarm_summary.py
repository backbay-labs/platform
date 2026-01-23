"""
SwarmSummary - Aggregates kernel events into visualization primitives.

This module transforms raw kernel events into structured data suitable
for the SwarmWaypoint visualization component.
"""

from __future__ import annotations

import json
import uuid
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from cyntra.infra.observability.events import EventType


def _to_camel_case(snake_str: str) -> str:
    """Convert snake_case to camelCase."""
    components = snake_str.split("_")
    return components[0] + "".join(x.title() for x in components[1:])


def _dict_to_camel(d: dict[str, Any]) -> dict[str, Any]:
    """Convert all keys in dict from snake_case to camelCase."""
    return {_to_camel_case(k): v for k, v in d.items()}


@dataclass
class LatencyEnvelope:
    """Latency percentiles for an episode."""

    p50_ms: int
    p95_ms: int
    max_ms: int

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        return {
            "p50Ms": self.p50_ms,
            "p95Ms": self.p95_ms,
            "maxMs": self.max_ms,
        }


@dataclass
class WorkCategories:
    """Time breakdown by work category."""

    llm: int  # ms spent in LLM calls
    tools: int  # ms spent in tool execution
    external: int  # ms spent in external calls
    gates: int  # ms spent in quality gates

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        return {
            "llm": self.llm,
            "tools": self.tools,
            "external": self.external,
            "gates": self.gates,
        }


@dataclass
class SwarmEpisode:
    """A discrete episode in the swarm timeline."""

    id: str
    kind: str  # "cycle", "workcell", "gates", "speculate"
    start_ms: int
    end_ms: int
    run_id: str | None = None
    cycle_number: int | None = None
    concurrency: int = 1
    latency_envelope: LatencyEnvelope | None = None
    work_categories: WorkCategories | None = None
    risk_flags: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        result: dict[str, Any] = {
            "id": self.id,
            "kind": self.kind,
            "startMs": self.start_ms,
            "endMs": self.end_ms,
            "concurrency": self.concurrency,
            "riskFlags": self.risk_flags,
        }
        if self.run_id is not None:
            result["runId"] = self.run_id
        if self.cycle_number is not None:
            result["cycleNumber"] = self.cycle_number
        if self.latency_envelope is not None:
            result["latencyEnvelope"] = self.latency_envelope.to_dict()
        if self.work_categories is not None:
            result["workCategories"] = self.work_categories.to_dict()
        return result


@dataclass
class FunnelGroup:
    """A group of related runs (e.g., speculate candidates)."""

    id: str
    group_key: str  # e.g., issue_id for speculate groups
    group_type: str  # "speculate", "retry", "parallel"
    member_run_ids: list[str]
    member_count: int
    merge_target: str | None = None  # winning run_id
    exemplar_ids: list[str] = field(default_factory=list)
    start_ms: int = 0
    end_ms: int = 0

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        result: dict[str, Any] = {
            "id": self.id,
            "groupKey": self.group_key,
            "groupType": self.group_type,
            "memberRunIds": self.member_run_ids,
            "memberCount": self.member_count,
            "exemplarIds": self.exemplar_ids,
            "startMs": self.start_ms,
            "endMs": self.end_ms,
        }
        if self.merge_target is not None:
            result["mergeTarget"] = self.merge_target
        return result


@dataclass
class OutlierBeacon:
    """An outlier detection signal."""

    id: str
    type: str  # "slow_p95", "failure", "timeout", "high_cost"
    severity: str  # "warning", "error", "critical"
    episode_ref: str | None = None
    exemplar_ref: str | None = None
    message: str = ""
    value: float = 0.0
    threshold: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        result: dict[str, Any] = {
            "id": self.id,
            "type": self.type,
            "severity": self.severity,
            "message": self.message,
            "value": self.value,
            "threshold": self.threshold,
        }
        if self.episode_ref is not None:
            result["episodeRef"] = self.episode_ref
        if self.exemplar_ref is not None:
            result["exemplarRef"] = self.exemplar_ref
        return result


@dataclass
class ExemplarTraceRef:
    """Reference to a notable trace for drill-down."""

    id: str
    run_id: str
    workcell_id: str
    toolchain: str
    issue_id: str
    label: str  # "fastest", "slowest", "failed", "winner"
    artifact_path: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        result: dict[str, Any] = {
            "id": self.id,
            "runId": self.run_id,
            "workcellId": self.workcell_id,
            "toolchain": self.toolchain,
            "issueId": self.issue_id,
            "label": self.label,
        }
        if self.artifact_path is not None:
            result["artifactPath"] = self.artifact_path
        return result


@dataclass
class SwarmWaypointState:
    """Complete state for SwarmWaypoint visualization."""

    episodes: list[SwarmEpisode] = field(default_factory=list)
    funnel_groups: list[FunnelGroup] = field(default_factory=list)
    outlier_beacons: list[OutlierBeacon] = field(default_factory=list)
    exemplars: list[ExemplarTraceRef] = field(default_factory=list)
    current_time: int = 0  # current timestamp in ms
    is_live: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Convert to camelCase dict for JSON serialization."""
        return {
            "episodes": [e.to_dict() for e in self.episodes],
            "funnelGroups": [f.to_dict() for f in self.funnel_groups],
            "outlierBeacons": [o.to_dict() for o in self.outlier_beacons],
            "exemplars": [e.to_dict() for e in self.exemplars],
            "currentTime": self.current_time,
            "isLive": self.is_live,
        }

    def to_json(self) -> str:
        """Convert to JSON string."""
        return json.dumps(self.to_dict())


class SwarmSummaryBuilder:
    """
    Builds SwarmWaypointState from kernel events.

    Aggregates events from .cyntra/logs/events.jsonl into
    visualization primitives.
    """

    def __init__(self, events_path: Path | None = None) -> None:
        """
        Initialize builder.

        Args:
            events_path: Path to events.jsonl file. If None, must call load_events manually.
        """
        self.events_path = events_path
        self.events: list[dict[str, Any]] = []
        self._base_timestamp: int | None = None

    def load_events(self, limit: int = 10000) -> None:
        """Load events from the events file with memory efficiency."""
        if self.events_path is None or not self.events_path.exists():
            self.events = []
            return

        # Use deque with maxlen to automatically discard old events
        events_deque: deque[dict[str, Any]] = deque(maxlen=limit)

        with open(self.events_path) as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        events_deque.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue

        self.events = list(events_deque)

        # Set base timestamp from first event
        if self.events:
            first_ts = self._parse_timestamp(self.events[0].get("timestamp", ""))
            if first_ts:
                self._base_timestamp = int(first_ts.timestamp() * 1000)

    def _parse_timestamp(self, ts_str: str) -> datetime | None:
        """Parse ISO timestamp string to datetime, handling various formats."""
        if not ts_str:
            return None
        try:
            # Handle Z suffix
            ts_str = ts_str.replace("Z", "+00:00")

            # Try parsing with fromisoformat first
            try:
                return datetime.fromisoformat(ts_str)
            except ValueError:
                pass

            # Try common formats as fallback
            for fmt in [
                "%Y-%m-%dT%H:%M:%S.%f%z",
                "%Y-%m-%dT%H:%M:%S%z",
                "%Y-%m-%dT%H:%M:%S.%f",
                "%Y-%m-%dT%H:%M:%S",
            ]:
                try:
                    return datetime.strptime(ts_str, fmt)
                except ValueError:
                    continue

            return None
        except (ValueError, TypeError):
            return None

    def _timestamp_to_ms(self, ts_str: str) -> int:
        """Convert timestamp string to milliseconds relative to base."""
        dt = self._parse_timestamp(ts_str)
        if dt is None:
            return 0
        abs_ms = int(dt.timestamp() * 1000)
        if self._base_timestamp is None:
            return abs_ms
        return abs_ms - self._base_timestamp

    def _generate_id(self, prefix: str = "") -> str:
        """Generate a unique ID."""
        short_uuid = str(uuid.uuid4())[:8]
        return f"{prefix}{short_uuid}" if prefix else short_uuid

    def build(self) -> SwarmWaypointState:
        """
        Build complete SwarmWaypointState from loaded events.

        Returns:
            SwarmWaypointState with all visualization primitives.
        """
        if not self.events:
            return SwarmWaypointState()

        episodes = self._build_episodes()
        funnel_groups = self._build_funnel_groups()
        outliers = self._detect_outliers(episodes)
        exemplars = self._select_exemplars()

        # Get current time from last event
        last_ts = self.events[-1].get("timestamp", "") if self.events else ""
        current_time = self._timestamp_to_ms(last_ts) if last_ts else 0

        return SwarmWaypointState(
            episodes=episodes,
            funnel_groups=funnel_groups,
            outlier_beacons=outliers,
            exemplars=exemplars,
            current_time=current_time,
            is_live=False,
        )

    def _build_episodes(self) -> list[SwarmEpisode]:
        """
        Build episodes from cycle.* and workcell.* events.

        Returns:
            List of SwarmEpisode instances.
        """
        episodes: list[SwarmEpisode] = []

        # Track cycle and workcell start times
        cycle_starts: dict[int, dict[str, Any]] = {}
        workcell_starts: dict[str, dict[str, Any]] = {}

        # Track concurrent workcells per cycle
        cycle_workcells: dict[int, list[str]] = {}
        current_cycle: int | None = None

        for event in self.events:
            event_type = event.get("type", "")
            data = event.get("data", {})
            timestamp = event.get("timestamp", "")

            if event_type == EventType.CYCLE_STARTED.value:
                cycle_num = data.get("cycle", 0)
                current_cycle = cycle_num
                cycle_starts[cycle_num] = {
                    "timestamp": timestamp,
                    "start_ms": self._timestamp_to_ms(timestamp),
                }
                cycle_workcells[cycle_num] = []

            elif event_type == EventType.CYCLE_COMPLETED.value:
                cycle_num = data.get("cycle", 0)
                if cycle_num in cycle_starts:
                    start_info = cycle_starts[cycle_num]
                    end_ms = self._timestamp_to_ms(timestamp)
                    duration = end_ms - start_info["start_ms"]

                    # Calculate latency envelope from workcells in this cycle
                    workcell_durations = self._get_workcell_durations_for_cycle(cycle_num)
                    latency = self._compute_latency_envelope(workcell_durations)

                    # Risk flags based on cycle data
                    risk_flags: list[str] = []
                    if data.get("failed", 0) > 0:
                        risk_flags.append("has_failures")
                    if data.get("scheduled", 0) == 0:
                        risk_flags.append("no_work")

                    concurrency = len(cycle_workcells.get(cycle_num, []))
                    if concurrency == 0:
                        concurrency = max(1, data.get("scheduled", 1))

                    episodes.append(
                        SwarmEpisode(
                            id=self._generate_id("cycle-"),
                            kind="cycle",
                            start_ms=start_info["start_ms"],
                            end_ms=end_ms,
                            cycle_number=cycle_num,
                            concurrency=concurrency,
                            latency_envelope=latency,
                            risk_flags=risk_flags,
                        )
                    )

            elif event_type == EventType.WORKCELL_STARTED.value:
                workcell_id = event.get("workcell_id", "")
                issue_id = event.get("issue_id", "")
                toolchain = data.get("toolchain", "unknown")

                workcell_starts[workcell_id] = {
                    "timestamp": timestamp,
                    "start_ms": self._timestamp_to_ms(timestamp),
                    "issue_id": issue_id,
                    "toolchain": toolchain,
                    "cycle": current_cycle,
                }

                if current_cycle is not None:
                    if current_cycle not in cycle_workcells:
                        cycle_workcells[current_cycle] = []
                    cycle_workcells[current_cycle].append(workcell_id)

            elif event_type == EventType.WORKCELL_COMPLETED.value:
                workcell_id = event.get("workcell_id", "")
                if workcell_id in workcell_starts:
                    start_info = workcell_starts[workcell_id]
                    end_ms = self._timestamp_to_ms(timestamp)
                    duration_ms = event.get("duration_ms") or (end_ms - start_info["start_ms"])

                    # Create work categories estimate
                    # In real implementation, this would come from detailed telemetry
                    work_cats = WorkCategories(
                        llm=int(duration_ms * 0.7),  # Estimate 70% LLM
                        tools=int(duration_ms * 0.2),  # 20% tools
                        external=int(duration_ms * 0.05),  # 5% external
                        gates=int(duration_ms * 0.05),  # 5% gates
                    )

                    risk_flags = []
                    status = data.get("status", "")
                    if status == "failed":
                        risk_flags.append("failed")
                    if duration_ms > 60000:  # > 1 min
                        risk_flags.append("slow")

                    episodes.append(
                        SwarmEpisode(
                            id=self._generate_id("wc-"),
                            kind="workcell",
                            start_ms=start_info["start_ms"],
                            end_ms=end_ms,
                            run_id=workcell_id,
                            latency_envelope=LatencyEnvelope(
                                p50_ms=duration_ms,
                                p95_ms=duration_ms,
                                max_ms=duration_ms,
                            ),
                            work_categories=work_cats,
                            risk_flags=risk_flags,
                        )
                    )

            elif event_type in (
                EventType.WORKCELL_FAILED.value,
                EventType.WORKCELL_TIMEOUT.value,
            ):
                workcell_id = event.get("workcell_id", "")
                if workcell_id in workcell_starts:
                    start_info = workcell_starts[workcell_id]
                    end_ms = self._timestamp_to_ms(timestamp)

                    risk_flags = ["failed"]
                    if event_type == EventType.WORKCELL_TIMEOUT.value:
                        risk_flags.append("timeout")

                    episodes.append(
                        SwarmEpisode(
                            id=self._generate_id("wc-"),
                            kind="workcell",
                            start_ms=start_info["start_ms"],
                            end_ms=end_ms,
                            run_id=workcell_id,
                            risk_flags=risk_flags,
                        )
                    )

            # Gates episodes
            elif event_type == EventType.GATES_STARTED.value:
                workcell_id = event.get("workcell_id", "")
                workcell_starts[f"gates-{workcell_id}"] = {
                    "timestamp": timestamp,
                    "start_ms": self._timestamp_to_ms(timestamp),
                    "workcell_id": workcell_id,
                }

            elif event_type in (EventType.GATES_PASSED.value, EventType.GATES_FAILED.value):
                workcell_id = event.get("workcell_id", "")
                gates_key = f"gates-{workcell_id}"
                if gates_key in workcell_starts:
                    start_info = workcell_starts[gates_key]
                    end_ms = self._timestamp_to_ms(timestamp)

                    risk_flags = []
                    if event_type == EventType.GATES_FAILED.value:
                        risk_flags.append("gates_failed")

                    episodes.append(
                        SwarmEpisode(
                            id=self._generate_id("gates-"),
                            kind="gates",
                            start_ms=start_info["start_ms"],
                            end_ms=end_ms,
                            run_id=workcell_id,
                            risk_flags=risk_flags,
                        )
                    )

        return episodes

    def _get_workcell_durations_for_cycle(self, cycle_num: int) -> list[int]:
        """Get all workcell durations for a given cycle."""
        durations: list[int] = []
        in_cycle = False

        for event in self.events:
            event_type = event.get("type", "")
            data = event.get("data", {})

            if event_type == EventType.CYCLE_STARTED.value:
                if data.get("cycle") == cycle_num:
                    in_cycle = True
                else:
                    in_cycle = False

            elif event_type == EventType.CYCLE_COMPLETED.value:
                if data.get("cycle") == cycle_num:
                    break

            elif in_cycle and event_type == EventType.WORKCELL_COMPLETED.value:
                duration = event.get("duration_ms")
                if duration:
                    durations.append(duration)

        return durations

    def _compute_latency_envelope(self, durations: list[int]) -> LatencyEnvelope | None:
        """Compute latency percentiles from duration list."""
        if not durations:
            return None

        sorted_durs = sorted(durations)
        n = len(sorted_durs)

        p50_idx = int(n * 0.5)
        p95_idx = min(int(n * 0.95), n - 1)

        return LatencyEnvelope(
            p50_ms=sorted_durs[p50_idx],
            p95_ms=sorted_durs[p95_idx],
            max_ms=sorted_durs[-1],
        )

    def _build_funnel_groups(self) -> list[FunnelGroup]:
        """
        Build funnel groups from speculate.* events.

        Returns:
            List of FunnelGroup instances.
        """
        funnel_groups: list[FunnelGroup] = []

        # Track speculate sessions
        speculate_sessions: dict[str, dict[str, Any]] = {}

        for event in self.events:
            event_type = event.get("type", "")
            data = event.get("data", {})
            issue_id = event.get("issue_id", "")
            timestamp = event.get("timestamp", "")

            if event_type == EventType.SPECULATE_STARTED.value:
                speculate_sessions[issue_id] = {
                    "start_ms": self._timestamp_to_ms(timestamp),
                    "member_run_ids": data.get("workcell_ids", []),
                    "toolchains": data.get("toolchains", []),
                }

            elif event_type == EventType.SPECULATE_WINNER.value:
                if issue_id in speculate_sessions:
                    session = speculate_sessions[issue_id]
                    end_ms = self._timestamp_to_ms(timestamp)
                    winner_id = data.get("winner_id", "")

                    funnel_groups.append(
                        FunnelGroup(
                            id=self._generate_id("spec-"),
                            group_key=issue_id,
                            group_type="speculate",
                            member_run_ids=session.get("member_run_ids", []),
                            member_count=len(session.get("member_run_ids", [])),
                            merge_target=winner_id,
                            start_ms=session["start_ms"],
                            end_ms=end_ms,
                        )
                    )

        return funnel_groups

    def _detect_outliers(self, episodes: list[SwarmEpisode]) -> list[OutlierBeacon]:
        """
        Detect outliers from episodes.

        Args:
            episodes: List of episodes to analyze.

        Returns:
            List of OutlierBeacon instances.
        """
        outliers: list[OutlierBeacon] = []

        # Collect workcell durations for threshold calculation
        workcell_durations = [
            e.end_ms - e.start_ms
            for e in episodes
            if e.kind == "workcell" and e.end_ms > e.start_ms
        ]

        if workcell_durations:
            sorted_durs = sorted(workcell_durations)
            n = len(sorted_durs)
            p95_threshold = sorted_durs[min(int(n * 0.95), n - 1)]
            p99_threshold = sorted_durs[min(int(n * 0.99), n - 1)]
        else:
            p95_threshold = 60000
            p99_threshold = 120000

        for episode in episodes:
            duration = episode.end_ms - episode.start_ms

            # Check for failures
            if "failed" in episode.risk_flags:
                severity = "error"
                if "timeout" in episode.risk_flags:
                    severity = "critical"
                    outlier_type = "timeout"
                    message = f"Workcell {episode.run_id} timed out"
                else:
                    outlier_type = "failure"
                    message = f"Workcell {episode.run_id} failed"

                outliers.append(
                    OutlierBeacon(
                        id=self._generate_id("out-"),
                        type=outlier_type,
                        severity=severity,
                        episode_ref=episode.id,
                        message=message,
                    )
                )

            # Check for slow p95
            if episode.kind == "workcell" and duration > p95_threshold:
                severity = "warning" if duration <= p99_threshold else "error"
                outliers.append(
                    OutlierBeacon(
                        id=self._generate_id("out-"),
                        type="slow_p95",
                        severity=severity,
                        episode_ref=episode.id,
                        message=f"Workcell {episode.run_id} exceeded p95 latency",
                        value=float(duration),
                        threshold=float(p95_threshold),
                    )
                )

            # Check for gates failures
            if "gates_failed" in episode.risk_flags:
                outliers.append(
                    OutlierBeacon(
                        id=self._generate_id("out-"),
                        type="failure",
                        severity="error",
                        episode_ref=episode.id,
                        message=f"Gates failed for {episode.run_id}",
                    )
                )

        return outliers

    def _select_exemplars(self) -> list[ExemplarTraceRef]:
        """
        Select exemplar traces for drill-down.

        Picks fastest, slowest, and failed runs.

        Returns:
            List of ExemplarTraceRef instances.
        """
        exemplars: list[ExemplarTraceRef] = []

        # Collect completed workcells with their metadata
        completed_workcells: list[dict[str, Any]] = []
        failed_workcells: list[dict[str, Any]] = []

        workcell_info: dict[str, dict[str, Any]] = {}

        for event in self.events:
            event_type = event.get("type", "")
            workcell_id = event.get("workcell_id", "")
            issue_id = event.get("issue_id", "")
            data = event.get("data", {})

            if event_type == EventType.WORKCELL_STARTED.value:
                workcell_info[workcell_id] = {
                    "workcell_id": workcell_id,
                    "issue_id": issue_id,
                    "toolchain": data.get("toolchain", "unknown"),
                }

            elif event_type == EventType.WORKCELL_COMPLETED.value:
                if workcell_id in workcell_info:
                    info = workcell_info[workcell_id].copy()
                    info["duration_ms"] = event.get("duration_ms", 0)
                    info["status"] = data.get("status", "completed")
                    completed_workcells.append(info)

            elif event_type in (
                EventType.WORKCELL_FAILED.value,
                EventType.WORKCELL_TIMEOUT.value,
            ):
                if workcell_id in workcell_info:
                    info = workcell_info[workcell_id].copy()
                    info["status"] = "failed"
                    if event_type == EventType.WORKCELL_TIMEOUT.value:
                        info["status"] = "timeout"
                    failed_workcells.append(info)

        # Select fastest
        if completed_workcells:
            sorted_by_duration = sorted(
                completed_workcells, key=lambda x: x.get("duration_ms", float("inf"))
            )
            fastest = sorted_by_duration[0]
            exemplars.append(
                ExemplarTraceRef(
                    id=self._generate_id("ex-"),
                    run_id=fastest["workcell_id"],
                    workcell_id=fastest["workcell_id"],
                    toolchain=fastest["toolchain"],
                    issue_id=fastest.get("issue_id", ""),
                    label="fastest",
                )
            )

            # Select slowest (different from fastest)
            if len(sorted_by_duration) > 1:
                slowest = sorted_by_duration[-1]
                exemplars.append(
                    ExemplarTraceRef(
                        id=self._generate_id("ex-"),
                        run_id=slowest["workcell_id"],
                        workcell_id=slowest["workcell_id"],
                        toolchain=slowest["toolchain"],
                        issue_id=slowest.get("issue_id", ""),
                        label="slowest",
                    )
                )

        # Select failed exemplars (up to 3)
        for failed in failed_workcells[:3]:
            exemplars.append(
                ExemplarTraceRef(
                    id=self._generate_id("ex-"),
                    run_id=failed["workcell_id"],
                    workcell_id=failed["workcell_id"],
                    toolchain=failed["toolchain"],
                    issue_id=failed.get("issue_id", ""),
                    label="failed",
                )
            )

        return exemplars


def build_swarm_summary(project_root: Path, limit: int = 10000) -> SwarmWaypointState:
    """
    Convenience function to build SwarmWaypointState from project events.

    Args:
        project_root: Path to project root (containing .cyntra directory).
        limit: Maximum number of events to process.

    Returns:
        SwarmWaypointState with visualization primitives.
    """
    events_path = project_root / ".cyntra" / "logs" / "events.jsonl"
    builder = SwarmSummaryBuilder(events_path)
    builder.load_events(limit=limit)
    return builder.build()
