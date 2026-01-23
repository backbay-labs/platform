# Executor Prompt: Swarm Waypoint + Run Film Implementation

## Mission

You are an **Executor agent**. Implement the **Swarm Waypoint** visualization system and optional **Run Film** renderer for the Cyntra Realm page. This system distills parallel swarm activity into a single interactive waypoint UI.

**DO NOT** redesign orchestration logic. Only add summarization, visualization, and optional rendering.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  Kernel Event Stream (.cyntra/logs/events.jsonl)                │
│  Events: cycle.*, workcell.*, speculate.*, gates.*              │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│  SwarmSummaryBuilder (Python)                                    │
│  Aggregates events → Episodes, FunnelGroups, Outliers, Exemplars│
└──────────────────────────┬──────────────────────────────────────┘
                           │ JSON via Tauri IPC / API
┌──────────────────────────▼──────────────────────────────────────┐
│  SwarmWaypointPlayer (React)                                     │
│  ├── SwarmRiverTimeline (macro view)                            │
│  ├── FunnelMapPanel (fan-out/fan-in)                            │
│  ├── OutlierBeaconsOverlay (anomalies)                          │
│  ├── ExemplarDrawer (drill-down)                                │
│  └── RunFilmPanel (optional render trigger)                     │
└─────────────────────────────────────────────────────────────────┘
```

---

## Implementation Order

Execute milestones in order. Each milestone must pass its acceptance criteria before proceeding.

---

## M0: Skeleton (Foundation)

### Task 0.1: Create SwarmSummary Python Module

**File:** `kernel/src/cyntra/infra/observability/swarm_summary.py`

```python
"""
Swarm Summary Builder - Aggregates kernel events into visualization primitives.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from cyntra.infra.observability.events import Event, EventType


@dataclass
class LatencyEnvelope:
    """Latency percentiles for an episode."""
    p50_ms: float = 0.0
    p95_ms: float = 0.0
    max_ms: float = 0.0


@dataclass
class WorkCategories:
    """Work category breakdown (for river bands)."""
    llm: float = 0.0      # Percentage or token count
    tools: float = 0.0
    external: float = 0.0
    gates: float = 0.0


@dataclass
class SwarmEpisode:
    """Time-bounded activity segment."""
    id: str
    kind: str  # "cycle" | "dispatch" | "speculation" | "verification"
    start_ms: int
    end_ms: int | None = None
    run_id: str | None = None
    cycle_number: int | None = None
    concurrency: int = 1
    latency_envelope: LatencyEnvelope = field(default_factory=LatencyEnvelope)
    work_categories: WorkCategories = field(default_factory=WorkCategories)
    risk_flags: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "kind": self.kind,
            "startMs": self.start_ms,
            "endMs": self.end_ms,
            "runId": self.run_id,
            "cycleNumber": self.cycle_number,
            "concurrency": self.concurrency,
            "latencyEnvelope": {
                "p50Ms": self.latency_envelope.p50_ms,
                "p95Ms": self.latency_envelope.p95_ms,
                "maxMs": self.latency_envelope.max_ms,
            },
            "workCategories": {
                "llm": self.work_categories.llm,
                "tools": self.work_categories.tools,
                "external": self.work_categories.external,
                "gates": self.work_categories.gates,
            },
            "riskFlags": self.risk_flags,
        }


@dataclass
class FunnelGroup:
    """Fan-out/fan-in phase grouping."""
    id: str
    group_key: str
    group_type: str  # "speculation" | "toolchain" | "role"
    member_run_ids: list[str] = field(default_factory=list)
    member_count: int = 0
    merge_target: str | None = None
    exemplar_ids: list[str] = field(default_factory=list)
    start_ms: int = 0
    end_ms: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "groupKey": self.group_key,
            "groupType": self.group_type,
            "memberRunIds": self.member_run_ids,
            "memberCount": self.member_count,
            "mergeTarget": self.merge_target,
            "exemplarIds": self.exemplar_ids,
            "startMs": self.start_ms,
            "endMs": self.end_ms,
        }


@dataclass
class OutlierBeacon:
    """Anomaly indicator."""
    id: str
    type: str  # "slow_p95" | "retry" | "timeout" | "policy_stall" | "gate_failure"
    severity: str  # "info" | "warning" | "critical"
    episode_ref: str
    exemplar_ref: str | None = None
    message: str = ""
    value: float | None = None
    threshold: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "type": self.type,
            "severity": self.severity,
            "episodeRef": self.episode_ref,
            "exemplarRef": self.exemplar_ref,
            "message": self.message,
            "value": self.value,
            "threshold": self.threshold,
        }


@dataclass
class ExemplarTraceRef:
    """Pointer to representative trace."""
    id: str
    run_id: str
    workcell_id: str
    toolchain: str
    issue_id: str
    label: str  # "fastest" | "slowest" | "most_tokens" | "failed"
    artifact_path: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "runId": self.run_id,
            "workcellId": self.workcell_id,
            "toolchain": self.toolchain,
            "issueId": self.issue_id,
            "label": self.label,
            "artifactPath": self.artifact_path,
        }


@dataclass
class SwarmWaypointState:
    """Complete swarm state for UI."""
    episodes: list[SwarmEpisode] = field(default_factory=list)
    funnel_groups: list[FunnelGroup] = field(default_factory=list)
    outlier_beacons: list[OutlierBeacon] = field(default_factory=list)
    exemplars: list[ExemplarTraceRef] = field(default_factory=list)
    current_time: int = 0
    is_live: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "episodes": [e.to_dict() for e in self.episodes],
            "funnelGroups": [f.to_dict() for f in self.funnel_groups],
            "outlierBeacons": [o.to_dict() for o in self.outlier_beacons],
            "exemplars": [e.to_dict() for e in self.exemplars],
            "currentTime": self.current_time,
            "isLive": self.is_live,
        }


class SwarmSummaryBuilder:
    """Builds SwarmWaypointState from kernel events."""

    def __init__(self, events_path: Path | None = None):
        self.events_path = events_path
        self._events: list[Event] = []
        self._state = SwarmWaypointState()

    def load_events(self, limit: int = 10000) -> None:
        """Load events from JSONL file."""
        if not self.events_path or not self.events_path.exists():
            return

        self._events = []
        with open(self.events_path, "r") as f:
            for i, line in enumerate(f):
                if i >= limit:
                    break
                if line.strip():
                    try:
                        data = json.loads(line)
                        self._events.append(self._parse_event(data))
                    except json.JSONDecodeError:
                        continue

    def _parse_event(self, data: dict[str, Any]) -> Event:
        """Parse raw event dict into Event object."""
        timestamp = None
        if data.get("timestamp"):
            try:
                timestamp = datetime.fromisoformat(data["timestamp"].replace("Z", "+00:00"))
            except ValueError:
                pass

        return Event(
            type=data.get("type", "unknown"),
            timestamp=timestamp,
            issue_id=data.get("issue_id"),
            workcell_id=data.get("workcell_id"),
            data=data.get("data", {}),
            duration_ms=data.get("duration_ms"),
            tokens_used=data.get("tokens_used"),
            cost_usd=data.get("cost_usd"),
        )

    def build(self) -> SwarmWaypointState:
        """Build complete swarm state from loaded events."""
        self._state = SwarmWaypointState()

        self._build_episodes()
        self._build_funnel_groups()
        self._detect_outliers()
        self._select_exemplars()

        # Set current time to latest event
        if self._events:
            latest = max(
                (e.timestamp.timestamp() * 1000 for e in self._events if e.timestamp),
                default=0
            )
            self._state.current_time = int(latest)

        return self._state

    def _build_episodes(self) -> None:
        """Build episodes from cycle and workcell events."""
        cycle_starts: dict[int, Event] = {}
        workcell_starts: dict[str, Event] = {}

        for event in self._events:
            event_type = event.type if isinstance(event.type, str) else event.type.value

            if event_type == "cycle.started":
                cycle_num = event.data.get("cycle", 0)
                cycle_starts[cycle_num] = event

            elif event_type == "cycle.completed":
                cycle_num = event.data.get("cycle", 0)
                start_event = cycle_starts.get(cycle_num)
                if start_event and start_event.timestamp and event.timestamp:
                    episode = SwarmEpisode(
                        id=f"cycle-{cycle_num}",
                        kind="cycle",
                        cycle_number=cycle_num,
                        start_ms=int(start_event.timestamp.timestamp() * 1000),
                        end_ms=int(event.timestamp.timestamp() * 1000),
                        concurrency=event.data.get("scheduled", 1),
                    )
                    self._state.episodes.append(episode)

            elif event_type == "workcell.created":
                if event.workcell_id:
                    workcell_starts[event.workcell_id] = event

            elif event_type in ("workcell.completed", "workcell.failed"):
                if event.workcell_id:
                    start_event = workcell_starts.get(event.workcell_id)
                    if start_event and start_event.timestamp and event.timestamp:
                        duration_ms = int((event.timestamp - start_event.timestamp).total_seconds() * 1000)
                        risk_flags = []
                        if event_type == "workcell.failed":
                            risk_flags.append("failure")

                        episode = SwarmEpisode(
                            id=f"dispatch-{event.workcell_id}",
                            kind="dispatch",
                            run_id=event.workcell_id,
                            start_ms=int(start_event.timestamp.timestamp() * 1000),
                            end_ms=int(event.timestamp.timestamp() * 1000),
                            latency_envelope=LatencyEnvelope(
                                p50_ms=duration_ms,
                                p95_ms=duration_ms,
                                max_ms=duration_ms,
                            ),
                            risk_flags=risk_flags,
                        )
                        self._state.episodes.append(episode)

    def _build_funnel_groups(self) -> None:
        """Build funnel groups from speculation events."""
        spec_groups: dict[str, FunnelGroup] = {}

        for event in self._events:
            event_type = event.type if isinstance(event.type, str) else event.type.value

            if event_type == "speculate.started" and event.issue_id:
                group_key = f"spec-{event.issue_id}"
                if event.timestamp:
                    spec_groups[group_key] = FunnelGroup(
                        id=self._hash_id(group_key),
                        group_key=group_key,
                        group_type="speculation",
                        start_ms=int(event.timestamp.timestamp() * 1000),
                    )

            elif event_type == "workcell.created" and event.workcell_id and event.issue_id:
                group_key = f"spec-{event.issue_id}"
                if group_key in spec_groups:
                    spec_groups[group_key].member_run_ids.append(event.workcell_id)
                    spec_groups[group_key].member_count += 1

            elif event_type == "speculate.winner" and event.issue_id:
                group_key = f"spec-{event.issue_id}"
                if group_key in spec_groups:
                    spec_groups[group_key].merge_target = event.workcell_id
                    if event.timestamp:
                        spec_groups[group_key].end_ms = int(event.timestamp.timestamp() * 1000)

        # Only include groups with multiple members (actual fan-out)
        for group in spec_groups.values():
            if group.member_count > 1:
                self._state.funnel_groups.append(group)

    def _detect_outliers(self) -> None:
        """Detect anomalies and create outlier beacons."""
        # Collect latencies for p95 calculation
        latencies: list[tuple[str, float]] = []

        for episode in self._state.episodes:
            if episode.kind == "dispatch" and episode.latency_envelope.max_ms > 0:
                latencies.append((episode.id, episode.latency_envelope.max_ms))

        if not latencies:
            return

        # Calculate p95 threshold
        sorted_latencies = sorted(l[1] for l in latencies)
        p95_index = int(len(sorted_latencies) * 0.95)
        p95_threshold = sorted_latencies[min(p95_index, len(sorted_latencies) - 1)]

        # Flag slow episodes
        for episode_id, latency in latencies:
            if latency > p95_threshold * 1.5:  # 1.5x p95 = critical
                self._state.outlier_beacons.append(OutlierBeacon(
                    id=self._hash_id(f"slow-{episode_id}"),
                    type="slow_p95",
                    severity="warning" if latency < p95_threshold * 2 else "critical",
                    episode_ref=episode_id,
                    message=f"Latency {latency:.0f}ms exceeds p95 threshold",
                    value=latency,
                    threshold=p95_threshold,
                ))

        # Flag failures
        for episode in self._state.episodes:
            if "failure" in episode.risk_flags:
                self._state.outlier_beacons.append(OutlierBeacon(
                    id=self._hash_id(f"fail-{episode.id}"),
                    type="gate_failure",
                    severity="critical",
                    episode_ref=episode.id,
                    message="Dispatch failed",
                ))

    def _select_exemplars(self) -> None:
        """Select representative traces (max 3 per context)."""
        dispatch_episodes = [e for e in self._state.episodes if e.kind == "dispatch" and e.run_id]

        if not dispatch_episodes:
            return

        # Sort by latency
        sorted_by_latency = sorted(dispatch_episodes, key=lambda e: e.latency_envelope.max_ms)

        # Fastest
        fastest = sorted_by_latency[0]
        self._state.exemplars.append(ExemplarTraceRef(
            id=self._hash_id(f"exemplar-fastest-{fastest.run_id}"),
            run_id=fastest.run_id or "",
            workcell_id=fastest.run_id or "",
            toolchain=self._extract_toolchain(fastest.run_id),
            issue_id=self._extract_issue_id(fastest.run_id),
            label="fastest",
            artifact_path=f".cyntra/runs/{fastest.run_id}/proof.json",
        ))

        # Slowest (if significantly different)
        slowest = sorted_by_latency[-1]
        if slowest.latency_envelope.max_ms > fastest.latency_envelope.max_ms * 2:
            self._state.exemplars.append(ExemplarTraceRef(
                id=self._hash_id(f"exemplar-slowest-{slowest.run_id}"),
                run_id=slowest.run_id or "",
                workcell_id=slowest.run_id or "",
                toolchain=self._extract_toolchain(slowest.run_id),
                issue_id=self._extract_issue_id(slowest.run_id),
                label="slowest",
                artifact_path=f".cyntra/runs/{slowest.run_id}/proof.json",
            ))

        # First failure
        failures = [e for e in dispatch_episodes if "failure" in e.risk_flags]
        if failures:
            failed = failures[0]
            self._state.exemplars.append(ExemplarTraceRef(
                id=self._hash_id(f"exemplar-failed-{failed.run_id}"),
                run_id=failed.run_id or "",
                workcell_id=failed.run_id or "",
                toolchain=self._extract_toolchain(failed.run_id),
                issue_id=self._extract_issue_id(failed.run_id),
                label="failed",
                artifact_path=f".cyntra/runs/{failed.run_id}/proof.json",
            ))

    def _hash_id(self, seed: str) -> str:
        """Generate short hash ID."""
        return hashlib.sha256(seed.encode()).hexdigest()[:12]

    def _extract_toolchain(self, run_id: str | None) -> str:
        """Extract toolchain from run_id format: wc-<issue>-<ts>-spec-<toolchain>."""
        if not run_id:
            return "unknown"
        parts = run_id.split("-")
        if "spec" in parts:
            idx = parts.index("spec")
            if idx + 1 < len(parts):
                return parts[idx + 1]
        return "unknown"

    def _extract_issue_id(self, run_id: str | None) -> str:
        """Extract issue_id from run_id format: wc-<issue>-<ts>."""
        if not run_id:
            return "unknown"
        parts = run_id.split("-")
        if len(parts) >= 2:
            return parts[1]
        return "unknown"


def build_swarm_summary(project_root: Path, limit: int = 10000) -> SwarmWaypointState:
    """Convenience function to build swarm summary from project."""
    events_path = project_root / ".cyntra" / "logs" / "events.jsonl"
    builder = SwarmSummaryBuilder(events_path)
    builder.load_events(limit)
    return builder.build()
```

### Task 0.2: Create JSON Schema

**File:** `kernel/schemas/cyntra/swarm_summary.schema.json`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cyntra.dev/schemas/swarm_summary.json",
  "title": "SwarmWaypointState",
  "description": "Complete swarm state for UI visualization",
  "type": "object",
  "properties": {
    "episodes": {
      "type": "array",
      "items": { "$ref": "#/$defs/SwarmEpisode" }
    },
    "funnelGroups": {
      "type": "array",
      "items": { "$ref": "#/$defs/FunnelGroup" }
    },
    "outlierBeacons": {
      "type": "array",
      "items": { "$ref": "#/$defs/OutlierBeacon" }
    },
    "exemplars": {
      "type": "array",
      "items": { "$ref": "#/$defs/ExemplarTraceRef" }
    },
    "currentTime": { "type": "integer" },
    "isLive": { "type": "boolean" }
  },
  "required": ["episodes", "funnelGroups", "outlierBeacons", "exemplars", "currentTime", "isLive"],
  "$defs": {
    "SwarmEpisode": {
      "type": "object",
      "properties": {
        "id": { "type": "string" },
        "kind": { "enum": ["cycle", "dispatch", "speculation", "verification"] },
        "startMs": { "type": "integer" },
        "endMs": { "type": ["integer", "null"] },
        "runId": { "type": ["string", "null"] },
        "cycleNumber": { "type": ["integer", "null"] },
        "concurrency": { "type": "integer" },
        "latencyEnvelope": { "$ref": "#/$defs/LatencyEnvelope" },
        "workCategories": { "$ref": "#/$defs/WorkCategories" },
        "riskFlags": { "type": "array", "items": { "type": "string" } }
      },
      "required": ["id", "kind", "startMs", "concurrency"]
    },
    "LatencyEnvelope": {
      "type": "object",
      "properties": {
        "p50Ms": { "type": "number" },
        "p95Ms": { "type": "number" },
        "maxMs": { "type": "number" }
      },
      "required": ["p50Ms", "p95Ms", "maxMs"]
    },
    "WorkCategories": {
      "type": "object",
      "properties": {
        "llm": { "type": "number" },
        "tools": { "type": "number" },
        "external": { "type": "number" },
        "gates": { "type": "number" }
      },
      "required": ["llm", "tools", "external", "gates"]
    },
    "FunnelGroup": {
      "type": "object",
      "properties": {
        "id": { "type": "string" },
        "groupKey": { "type": "string" },
        "groupType": { "enum": ["speculation", "toolchain", "role"] },
        "memberRunIds": { "type": "array", "items": { "type": "string" } },
        "memberCount": { "type": "integer" },
        "mergeTarget": { "type": ["string", "null"] },
        "exemplarIds": { "type": "array", "items": { "type": "string" } },
        "startMs": { "type": "integer" },
        "endMs": { "type": ["integer", "null"] }
      },
      "required": ["id", "groupKey", "groupType", "memberCount", "startMs"]
    },
    "OutlierBeacon": {
      "type": "object",
      "properties": {
        "id": { "type": "string" },
        "type": { "enum": ["slow_p95", "retry", "timeout", "policy_stall", "gate_failure"] },
        "severity": { "enum": ["info", "warning", "critical"] },
        "episodeRef": { "type": "string" },
        "exemplarRef": { "type": ["string", "null"] },
        "message": { "type": "string" },
        "value": { "type": ["number", "null"] },
        "threshold": { "type": ["number", "null"] }
      },
      "required": ["id", "type", "severity", "episodeRef", "message"]
    },
    "ExemplarTraceRef": {
      "type": "object",
      "properties": {
        "id": { "type": "string" },
        "runId": { "type": "string" },
        "workcellId": { "type": "string" },
        "toolchain": { "type": "string" },
        "issueId": { "type": "string" },
        "label": { "type": "string" },
        "artifactPath": { "type": "string" }
      },
      "required": ["id", "runId", "workcellId", "toolchain", "issueId", "label", "artifactPath"]
    }
  }
}
```

### Task 0.3: Add TypeScript Types

**File:** `apps/origin/client/desktop/src/types/swarm.ts`

```typescript
/**
 * Swarm Waypoint Types
 * Visualization primitives for parallel swarm activity
 */

export interface LatencyEnvelope {
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export interface WorkCategories {
  llm: number;
  tools: number;
  external: number;
  gates: number;
}

export interface SwarmEpisode {
  id: string;
  kind: "cycle" | "dispatch" | "speculation" | "verification";
  startMs: number;
  endMs?: number | null;
  runId?: string | null;
  cycleNumber?: number | null;
  concurrency: number;
  latencyEnvelope: LatencyEnvelope;
  workCategories: WorkCategories;
  riskFlags: string[];
}

export interface FunnelGroup {
  id: string;
  groupKey: string;
  groupType: "speculation" | "toolchain" | "role";
  memberRunIds: string[];
  memberCount: number;
  mergeTarget?: string | null;
  exemplarIds: string[];
  startMs: number;
  endMs?: number | null;
}

export interface OutlierBeacon {
  id: string;
  type: "slow_p95" | "retry" | "timeout" | "policy_stall" | "gate_failure";
  severity: "info" | "warning" | "critical";
  episodeRef: string;
  exemplarRef?: string | null;
  message: string;
  value?: number | null;
  threshold?: number | null;
}

export interface ExemplarTraceRef {
  id: string;
  runId: string;
  workcellId: string;
  toolchain: string;
  issueId: string;
  label: string;
  artifactPath: string;
}

export interface RenderJob {
  id: string;
  runId: string;
  status: "pending" | "bundling" | "rendering" | "encoding" | "complete" | "failed";
  progress: number;
  estimatedDurationMs?: number;
  artifactUrl?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SwarmWaypointState {
  episodes: SwarmEpisode[];
  funnelGroups: FunnelGroup[];
  outlierBeacons: OutlierBeacon[];
  exemplars: ExemplarTraceRef[];
  renderJob?: RenderJob;
  currentTime: number;
  isLive: boolean;
}

// UI State extensions
export interface SwarmWaypointUIState extends SwarmWaypointState {
  selectedEpisodeId?: string | null;
  selectedExemplarId?: string | null;
  playheadMs: number;
  isPlaying: boolean;
  zoomLevel: number; // 1 = fit all, 2 = 2x zoom, etc.
  panOffsetMs: number;
}
```

### Task 0.4: Create Swarm Service

**File:** `apps/origin/client/desktop/src/services/swarmService.ts`

```typescript
import { invoke } from "@tauri-apps/api/core";
import type { SwarmWaypointState } from "../types/swarm";

export interface SwarmSummaryParams {
  projectRoot: string;
  limitEvents?: number;
}

export async function getSwarmSummary(
  params: SwarmSummaryParams
): Promise<SwarmWaypointState> {
  return invoke<SwarmWaypointState>("swarm_summary", { params });
}

export async function getExemplarData(params: {
  projectRoot: string;
  artifactPath: string;
}): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("read_json_artifact", { params });
}
```

### Task 0.5: Add Tauri Command (Rust)

**Edit:** `apps/origin/client/desktop/src-tauri/src/main.rs`

Add near other command definitions:

```rust
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SwarmSummaryParams {
    project_root: String,
    limit_events: Option<usize>,
}

#[tauri::command]
async fn swarm_summary(params: SwarmSummaryParams) -> CommandResult<serde_json::Value> {
    use std::process::Command;

    let limit = params.limit_events.unwrap_or(10000);

    // Call Python module to build summary
    let output = Command::new("python")
        .args([
            "-c",
            &format!(
                r#"
import json
import sys
sys.path.insert(0, 'kernel/src')
from cyntra.infra.observability.swarm_summary import build_swarm_summary
from pathlib import Path
state = build_swarm_summary(Path("{}"), {})
print(json.dumps(state.to_dict()))
"#,
                params.project_root, limit
            ),
        ])
        .current_dir(&params.project_root)
        .output()
        .map_err(|e| format!("Failed to run swarm_summary: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("swarm_summary failed: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let state: serde_json::Value = serde_json::from_str(&stdout)
        .map_err(|e| format!("Failed to parse swarm_summary output: {}", e))?;

    Ok(state)
}
```

Register the command in the Tauri builder (find `.invoke_handler(tauri::generate_handler![...])`):

```rust
.invoke_handler(tauri::generate_handler![
    // ... existing commands ...
    swarm_summary,
])
```

### Task 0.6: Create SwarmWaypointPlayer Component

**File:** `apps/origin/client/desktop/src/features/realm/components/swarm/SwarmWaypointPlayer.tsx`

```tsx
import { useEffect, useState } from "react";
import type { SwarmWaypointState, SwarmWaypointUIState } from "../../../../types/swarm";
import { useSwarmState } from "../../hooks/useSwarmState";
import { SwarmRiverTimeline } from "./SwarmRiverTimeline";
import { FunnelMapPanel } from "./FunnelMapPanel";
import { OutlierBeaconsOverlay } from "./OutlierBeaconsOverlay";
import { ExemplarDrawer } from "./ExemplarDrawer";

interface SwarmWaypointPlayerProps {
  projectRoot: string;
  className?: string;
}

export function SwarmWaypointPlayer({ projectRoot, className }: SwarmWaypointPlayerProps) {
  const { state, isLoading, error, refresh } = useSwarmState(projectRoot);

  const [uiState, setUIState] = useState<Partial<SwarmWaypointUIState>>({
    selectedEpisodeId: null,
    selectedExemplarId: null,
    playheadMs: 0,
    isPlaying: false,
    zoomLevel: 1,
    panOffsetMs: 0,
  });

  // Auto-refresh for live mode
  useEffect(() => {
    if (state?.isLive) {
      const interval = setInterval(refresh, 1000);
      return () => clearInterval(interval);
    }
  }, [state?.isLive, refresh]);

  // Update playhead to current time in live mode
  useEffect(() => {
    if (state?.isLive && state.currentTime) {
      setUIState(prev => ({ ...prev, playheadMs: state.currentTime }));
    }
  }, [state?.isLive, state?.currentTime]);

  const handleEpisodeSelect = (episodeId: string | null) => {
    setUIState(prev => ({ ...prev, selectedEpisodeId: episodeId }));
  };

  const handleExemplarSelect = (exemplarId: string | null) => {
    setUIState(prev => ({ ...prev, selectedExemplarId: exemplarId }));
  };

  const handlePlayheadChange = (ms: number) => {
    setUIState(prev => ({ ...prev, playheadMs: ms, isPlaying: false }));
  };

  // Determine if funnel panel should show
  const showFunnel = state && state.funnelGroups.some(g => g.memberCount > 1);

  // Determine if outlier overlay should show
  const showOutliers = state && state.outlierBeacons.some(b => b.severity !== "info");

  if (isLoading && !state) {
    return (
      <div className={`swarm-waypoint-player swarm-waypoint-player--loading ${className || ""}`}>
        <div className="swarm-waypoint-player__loader">Loading swarm data...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`swarm-waypoint-player swarm-waypoint-player--error ${className || ""}`}>
        <div className="swarm-waypoint-player__error">{error}</div>
      </div>
    );
  }

  if (!state || state.episodes.length === 0) {
    return (
      <div className={`swarm-waypoint-player swarm-waypoint-player--empty ${className || ""}`}>
        <div className="swarm-waypoint-player__empty">No swarm activity yet</div>
      </div>
    );
  }

  return (
    <div className={`swarm-waypoint-player ${className || ""}`}>
      <SwarmRiverTimeline
        episodes={state.episodes}
        playheadMs={uiState.playheadMs || 0}
        zoomLevel={uiState.zoomLevel || 1}
        panOffsetMs={uiState.panOffsetMs || 0}
        selectedEpisodeId={uiState.selectedEpisodeId}
        onEpisodeSelect={handleEpisodeSelect}
        onPlayheadChange={handlePlayheadChange}
      />

      {showFunnel && (
        <FunnelMapPanel
          funnelGroups={state.funnelGroups}
          episodes={state.episodes}
          playheadMs={uiState.playheadMs || 0}
        />
      )}

      {showOutliers && (
        <OutlierBeaconsOverlay
          beacons={state.outlierBeacons}
          episodes={state.episodes}
          onBeaconClick={handleEpisodeSelect}
        />
      )}

      <ExemplarDrawer
        exemplars={state.exemplars}
        selectedExemplarId={uiState.selectedExemplarId}
        onExemplarSelect={handleExemplarSelect}
        projectRoot={projectRoot}
        isOpen={!!uiState.selectedExemplarId || !!uiState.selectedEpisodeId}
        onClose={() => {
          setUIState(prev => ({
            ...prev,
            selectedEpisodeId: null,
            selectedExemplarId: null,
          }));
        }}
      />

      <style>{`
        .swarm-waypoint-player {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          padding: var(--space-4);
          background: oklch(12% 0 0 / 0.6);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: var(--radius-lg);
          position: relative;
          min-height: 300px;
        }

        .swarm-waypoint-player--loading,
        .swarm-waypoint-player--error,
        .swarm-waypoint-player--empty {
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .swarm-waypoint-player__loader,
        .swarm-waypoint-player__error,
        .swarm-waypoint-player__empty {
          color: var(--text-secondary);
          font-size: var(--text-sm);
        }

        .swarm-waypoint-player__error {
          color: var(--signal-error);
        }
      `}</style>
    </div>
  );
}
```

### Task 0.7: Create useSwarmState Hook

**File:** `apps/origin/client/desktop/src/features/realm/hooks/useSwarmState.ts`

```typescript
import { useCallback, useEffect, useState } from "react";
import type { SwarmWaypointState } from "../../../types/swarm";
import { getSwarmSummary } from "../../../services/swarmService";

interface UseSwarmStateResult {
  state: SwarmWaypointState | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useSwarmState(projectRoot: string): UseSwarmStateResult {
  const [state, setState] = useState<SwarmWaypointState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!projectRoot) return;

    try {
      setIsLoading(true);
      setError(null);
      const result = await getSwarmSummary({ projectRoot });
      setState(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [projectRoot]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { state, isLoading, error, refresh };
}
```

### Task 0.8: Create Placeholder Child Components

**File:** `apps/origin/client/desktop/src/features/realm/components/swarm/SwarmRiverTimeline.tsx`

```tsx
import type { SwarmEpisode } from "../../../../types/swarm";

interface SwarmRiverTimelineProps {
  episodes: SwarmEpisode[];
  playheadMs: number;
  zoomLevel: number;
  panOffsetMs: number;
  selectedEpisodeId?: string | null;
  onEpisodeSelect: (id: string | null) => void;
  onPlayheadChange: (ms: number) => void;
}

export function SwarmRiverTimeline({
  episodes,
  playheadMs,
  zoomLevel,
  panOffsetMs,
  selectedEpisodeId,
  onEpisodeSelect,
  onPlayheadChange,
}: SwarmRiverTimelineProps) {
  // TODO: M1 implementation
  return (
    <div className="swarm-river-timeline">
      <div className="swarm-river-timeline__placeholder">
        River Timeline: {episodes.length} episodes | Playhead: {playheadMs}ms
      </div>
      <style>{`
        .swarm-river-timeline {
          height: 120px;
          background: oklch(8% 0 0 / 0.8);
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .swarm-river-timeline__placeholder {
          color: var(--text-tertiary);
          font-size: var(--text-xs);
          font-family: var(--font-mono);
        }
      `}</style>
    </div>
  );
}
```

**File:** `apps/origin/client/desktop/src/features/realm/components/swarm/FunnelMapPanel.tsx`

```tsx
import type { FunnelGroup, SwarmEpisode } from "../../../../types/swarm";

interface FunnelMapPanelProps {
  funnelGroups: FunnelGroup[];
  episodes: SwarmEpisode[];
  playheadMs: number;
}

export function FunnelMapPanel({ funnelGroups, episodes, playheadMs }: FunnelMapPanelProps) {
  // TODO: M2 implementation
  return (
    <div className="funnel-map-panel">
      <div className="funnel-map-panel__placeholder">
        Funnel Map: {funnelGroups.length} groups
      </div>
      <style>{`
        .funnel-map-panel {
          height: 80px;
          background: oklch(10% 0.02 260 / 0.4);
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .funnel-map-panel__placeholder {
          color: var(--text-tertiary);
          font-size: var(--text-xs);
          font-family: var(--font-mono);
        }
      `}</style>
    </div>
  );
}
```

**File:** `apps/origin/client/desktop/src/features/realm/components/swarm/OutlierBeaconsOverlay.tsx`

```tsx
import type { OutlierBeacon, SwarmEpisode } from "../../../../types/swarm";

interface OutlierBeaconsOverlayProps {
  beacons: OutlierBeacon[];
  episodes: SwarmEpisode[];
  onBeaconClick: (episodeId: string) => void;
}

export function OutlierBeaconsOverlay({ beacons, episodes, onBeaconClick }: OutlierBeaconsOverlayProps) {
  // TODO: M2 implementation
  const criticalCount = beacons.filter(b => b.severity === "critical").length;
  const warningCount = beacons.filter(b => b.severity === "warning").length;

  return (
    <div className="outlier-beacons-overlay">
      <div className="outlier-beacons-overlay__summary">
        {criticalCount > 0 && <span className="beacon-critical">{criticalCount} critical</span>}
        {warningCount > 0 && <span className="beacon-warning">{warningCount} warnings</span>}
      </div>
      <style>{`
        .outlier-beacons-overlay {
          position: absolute;
          top: var(--space-2);
          right: var(--space-2);
          display: flex;
          gap: var(--space-2);
        }
        .outlier-beacons-overlay__summary {
          display: flex;
          gap: var(--space-2);
          font-size: var(--text-xs);
          font-family: var(--font-mono);
        }
        .beacon-critical {
          color: var(--signal-error);
        }
        .beacon-warning {
          color: oklch(75% 0.15 60);
        }
      `}</style>
    </div>
  );
}
```

**File:** `apps/origin/client/desktop/src/features/realm/components/swarm/ExemplarDrawer.tsx`

```tsx
import type { ExemplarTraceRef } from "../../../../types/swarm";

interface ExemplarDrawerProps {
  exemplars: ExemplarTraceRef[];
  selectedExemplarId?: string | null;
  onExemplarSelect: (id: string | null) => void;
  projectRoot: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ExemplarDrawer({
  exemplars,
  selectedExemplarId,
  onExemplarSelect,
  projectRoot,
  isOpen,
  onClose,
}: ExemplarDrawerProps) {
  // TODO: M3 implementation
  if (!isOpen) return null;

  return (
    <div className="exemplar-drawer">
      <div className="exemplar-drawer__header">
        <span>Exemplar Traces ({exemplars.length})</span>
        <button onClick={onClose} className="exemplar-drawer__close">×</button>
      </div>
      <div className="exemplar-drawer__list">
        {exemplars.map(ex => (
          <div
            key={ex.id}
            className={`exemplar-drawer__item ${selectedExemplarId === ex.id ? "exemplar-drawer__item--selected" : ""}`}
            onClick={() => onExemplarSelect(ex.id)}
          >
            <span className="exemplar-drawer__label">{ex.label}</span>
            <span className="exemplar-drawer__toolchain">{ex.toolchain}</span>
          </div>
        ))}
      </div>
      <style>{`
        .exemplar-drawer {
          position: absolute;
          right: 0;
          top: 0;
          bottom: 0;
          width: 320px;
          background: oklch(10% 0 0 / 0.95);
          border-left: 1px solid rgba(255, 255, 255, 0.06);
          display: flex;
          flex-direction: column;
          z-index: 10;
        }
        .exemplar-drawer__header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: var(--space-3);
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          font-size: var(--text-sm);
          font-weight: var(--font-medium);
        }
        .exemplar-drawer__close {
          background: none;
          border: none;
          color: var(--text-secondary);
          cursor: pointer;
          font-size: var(--text-lg);
          padding: 0;
        }
        .exemplar-drawer__close:hover {
          color: var(--text-primary);
        }
        .exemplar-drawer__list {
          flex: 1;
          overflow-y: auto;
          padding: var(--space-2);
        }
        .exemplar-drawer__item {
          padding: var(--space-2) var(--space-3);
          border-radius: var(--radius-sm);
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          font-size: var(--text-xs);
        }
        .exemplar-drawer__item:hover {
          background: rgba(255, 255, 255, 0.04);
        }
        .exemplar-drawer__item--selected {
          background: rgba(255, 255, 255, 0.08);
        }
        .exemplar-drawer__label {
          color: var(--text-primary);
        }
        .exemplar-drawer__toolchain {
          color: var(--text-tertiary);
          font-family: var(--font-mono);
        }
      `}</style>
    </div>
  );
}
```

### Task 0.9: Create Index Export

**File:** `apps/origin/client/desktop/src/features/realm/components/swarm/index.ts`

```typescript
export { SwarmWaypointPlayer } from "./SwarmWaypointPlayer";
export { SwarmRiverTimeline } from "./SwarmRiverTimeline";
export { FunnelMapPanel } from "./FunnelMapPanel";
export { OutlierBeaconsOverlay } from "./OutlierBeaconsOverlay";
export { ExemplarDrawer } from "./ExemplarDrawer";
```

### M0 Acceptance Criteria

- [ ] `kernel/src/cyntra/infra/observability/swarm_summary.py` exists and passes `python -c "from cyntra.infra.observability.swarm_summary import build_swarm_summary"`
- [ ] `kernel/schemas/cyntra/swarm_summary.schema.json` is valid JSON Schema
- [ ] `apps/origin/client/desktop/src/types/swarm.ts` exports all types
- [ ] `apps/origin/client/desktop/src/services/swarmService.ts` exports `getSwarmSummary`
- [ ] Tauri builds without errors: `cd apps/origin/client/desktop && bun run tauri build`
- [ ] `SwarmWaypointPlayer` renders placeholder content without errors

---

## M1: Live River (Full Implementation)

### Task 1.1: Implement SwarmRiverTimeline Canvas

Replace the placeholder in `SwarmRiverTimeline.tsx` with full canvas rendering:

```tsx
import { useRef, useEffect, useCallback, useMemo } from "react";
import type { SwarmEpisode } from "../../../../types/swarm";

interface SwarmRiverTimelineProps {
  episodes: SwarmEpisode[];
  playheadMs: number;
  zoomLevel: number;
  panOffsetMs: number;
  selectedEpisodeId?: string | null;
  onEpisodeSelect: (id: string | null) => void;
  onPlayheadChange: (ms: number) => void;
}

const BAND_COLORS = {
  llm: "oklch(65% 0.15 280)",      // Purple
  tools: "oklch(65% 0.15 180)",    // Cyan
  external: "oklch(65% 0.15 60)",  // Orange
  gates: "oklch(65% 0.15 120)",    // Green
};

export function SwarmRiverTimeline({
  episodes,
  playheadMs,
  zoomLevel,
  panOffsetMs,
  selectedEpisodeId,
  onEpisodeSelect,
  onPlayheadChange,
}: SwarmRiverTimelineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Calculate time bounds
  const timeBounds = useMemo(() => {
    if (episodes.length === 0) return { min: 0, max: 1000 };
    const starts = episodes.map(e => e.startMs);
    const ends = episodes.map(e => e.endMs || e.startMs + 1000);
    return {
      min: Math.min(...starts),
      max: Math.max(...ends),
    };
  }, [episodes]);

  const duration = timeBounds.max - timeBounds.min;

  // Convert ms to x position
  const msToX = useCallback((ms: number, width: number) => {
    const normalized = (ms - timeBounds.min - panOffsetMs) / (duration / zoomLevel);
    return normalized * width;
  }, [timeBounds.min, panOffsetMs, duration, zoomLevel]);

  // Convert x position to ms
  const xToMs = useCallback((x: number, width: number) => {
    const normalized = x / width;
    return timeBounds.min + panOffsetMs + normalized * (duration / zoomLevel);
  }, [timeBounds.min, panOffsetMs, duration, zoomLevel]);

  // Draw the timeline
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas size
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Clear
    ctx.fillStyle = "oklch(8% 0 0)";
    ctx.fillRect(0, 0, width, height);

    // Draw time axis
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 1;
    const tickInterval = Math.pow(10, Math.floor(Math.log10(duration / zoomLevel / 5)));
    for (let t = Math.ceil(timeBounds.min / tickInterval) * tickInterval; t < timeBounds.max; t += tickInterval) {
      const x = msToX(t, width);
      if (x >= 0 && x <= width) {
        ctx.beginPath();
        ctx.moveTo(x, height - 20);
        ctx.lineTo(x, height);
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
        ctx.font = "10px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${(t / 1000).toFixed(1)}s`, x, height - 6);
      }
    }

    // Draw episodes as river bands
    const riverHeight = height - 30;
    const maxConcurrency = Math.max(...episodes.map(e => e.concurrency), 1);

    for (const episode of episodes) {
      const x1 = msToX(episode.startMs, width);
      const x2 = msToX(episode.endMs || episode.startMs + 100, width);
      const episodeWidth = Math.max(x2 - x1, 2);

      // Skip if off-screen
      if (x2 < 0 || x1 > width) continue;

      // Height based on concurrency
      const bandHeight = (episode.concurrency / maxConcurrency) * riverHeight * 0.8;
      const y = (riverHeight - bandHeight) / 2;

      // Draw stacked bands for work categories
      const categories = episode.workCategories;
      const total = categories.llm + categories.tools + categories.external + categories.gates || 1;
      let bandY = y;

      for (const [key, value] of Object.entries(categories)) {
        if (value <= 0) continue;
        const bandPortion = (value / total) * bandHeight;

        ctx.fillStyle = BAND_COLORS[key as keyof typeof BAND_COLORS];
        ctx.globalAlpha = selectedEpisodeId === episode.id ? 1 : 0.7;
        ctx.fillRect(x1, bandY, episodeWidth, bandPortion);
        bandY += bandPortion;
      }

      // Reset alpha
      ctx.globalAlpha = 1;

      // Draw selection highlight
      if (selectedEpisodeId === episode.id) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x1, y, episodeWidth, bandHeight);
      }

      // Draw risk flags as markers
      if (episode.riskFlags.length > 0) {
        ctx.fillStyle = "oklch(65% 0.2 30)"; // Red
        ctx.beginPath();
        ctx.arc(x1 + episodeWidth / 2, y - 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw playhead
    const playheadX = msToX(playheadMs, width);
    if (playheadX >= 0 && playheadX <= width) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playheadX, 0);
      ctx.lineTo(playheadX, riverHeight);
      ctx.stroke();

      // Playhead handle
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.beginPath();
      ctx.moveTo(playheadX - 6, 0);
      ctx.lineTo(playheadX + 6, 0);
      ctx.lineTo(playheadX, 10);
      ctx.closePath();
      ctx.fill();
    }
  }, [episodes, playheadMs, zoomLevel, panOffsetMs, selectedEpisodeId, timeBounds, duration, msToX]);

  // Handle click to select episode or move playhead
  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const width = rect.width;
    const height = rect.height;

    // Check if clicking on timeline area (bottom 20px)
    if (y > height - 20) {
      const ms = xToMs(x, width);
      onPlayheadChange(Math.round(ms));
      return;
    }

    // Check if clicking on an episode
    const clickedMs = xToMs(x, width);
    const clicked = episodes.find(e => {
      const start = e.startMs;
      const end = e.endMs || e.startMs + 100;
      return clickedMs >= start && clickedMs <= end;
    });

    if (clicked) {
      onEpisodeSelect(clicked.id);
    } else {
      onEpisodeSelect(null);
    }
  }, [episodes, xToMs, onEpisodeSelect, onPlayheadChange]);

  // Redraw on changes
  useEffect(() => {
    draw();
  }, [draw]);

  // Handle resize
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(draw);
    });
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    return () => observer.disconnect();
  }, [draw]);

  return (
    <div className="swarm-river-timeline" ref={containerRef}>
      <canvas
        ref={canvasRef}
        className="swarm-river-timeline__canvas"
        onClick={handleClick}
      />
      <div className="swarm-river-timeline__legend">
        <span className="legend-item legend-llm">LLM</span>
        <span className="legend-item legend-tools">Tools</span>
        <span className="legend-item legend-external">External</span>
        <span className="legend-item legend-gates">Gates</span>
      </div>
      <style>{`
        .swarm-river-timeline {
          height: 150px;
          position: relative;
          border-radius: var(--radius-md);
          overflow: hidden;
        }
        .swarm-river-timeline__canvas {
          width: 100%;
          height: 100%;
          cursor: crosshair;
        }
        .swarm-river-timeline__legend {
          position: absolute;
          top: var(--space-2);
          left: var(--space-2);
          display: flex;
          gap: var(--space-2);
          font-size: 10px;
          font-family: var(--font-mono);
        }
        .legend-item {
          padding: 2px 6px;
          border-radius: 2px;
          background: rgba(0, 0, 0, 0.5);
        }
        .legend-llm { color: oklch(65% 0.15 280); }
        .legend-tools { color: oklch(65% 0.15 180); }
        .legend-external { color: oklch(65% 0.15 60); }
        .legend-gates { color: oklch(65% 0.15 120); }
      `}</style>
    </div>
  );
}
```

### Task 1.2: Emit Swarm Events from Kernel Runner

**Edit:** `kernel/src/cyntra/core/runner/runner.py`

After each dispatch completion, emit a summary event. Find the `_dispatch_single_async` method and add after verification:

```python
# After verification completes, emit swarm episode event
from cyntra.infra.observability.swarm_summary import SwarmEpisode, LatencyEnvelope

episode = SwarmEpisode(
    id=f"dispatch-{result.workcell_id}",
    kind="dispatch",
    run_id=result.workcell_id,
    start_ms=int(dispatch_start_time * 1000),
    end_ms=int(time.time() * 1000),
    latency_envelope=LatencyEnvelope(
        p50_ms=result.duration_ms or 0,
        p95_ms=result.duration_ms or 0,
        max_ms=result.duration_ms or 0,
    ),
    risk_flags=["failure"] if not result.success else [],
)
self.event_emitter.emit_event(
    type="swarm.episode_complete",
    issue_id=task.issue_id,
    workcell_id=result.workcell_id,
    data=episode.to_dict(),
)
```

### M1 Acceptance Criteria

- [ ] SwarmRiverTimeline renders episodes as colored bands
- [ ] Clicking on timeline moves playhead
- [ ] Clicking on episode selects it
- [ ] Legend shows category colors
- [ ] Timeline auto-scales to fit all episodes
- [ ] Kernel emits `swarm.episode_complete` events

---

## M2-M4: Continue Implementation

For brevity, M2 (Funnel + Outliers), M3 (Exemplar Drilldown), and M4 (Run Film) follow the same pattern:

1. Replace placeholder components with full implementations
2. Add necessary Python builders for aggregation
3. Wire up IPC/API endpoints
4. Test acceptance criteria

**M2 Key Tasks:**
- Implement FunnelMapPanel with D3 or Canvas Bezier paths
- Implement OutlierBeaconsOverlay with positioned markers
- Add `build_funnel_groups()` and `detect_outliers()` to Python builder

**M3 Key Tasks:**
- Implement ExemplarDrawer with trace viewer
- Add `read_json_artifact` Tauri command for loading proof.json
- Implement TelemetryStream component for tool call display

**M4 Key Tasks:**
- Create Remotion project at `apps/remotion/`
- Implement SSR render script using `@remotion/renderer`
- Add render trigger API endpoint
- Implement RunFilmPanel with progress tracking

---

## Testing Checklist

Run these tests after each milestone:

```bash
# Python unit tests
cd kernel && pytest tests/unit/test_swarm_summary.py -v

# Type checking
cd kernel && mypy src/cyntra/infra/observability/swarm_summary.py

# TypeScript build
cd apps/origin/client/desktop && bun run build

# Tauri build
cd apps/origin/client/desktop && bun run tauri build

# Visual test (manual)
# 1. Start kernel with `mise run kernel-py-watch`
# 2. Open desktop app
# 3. Navigate to Realm page
# 4. Verify SwarmWaypointPlayer shows episodes
```

---

## Constraints Reminder

- **DO NOT** redesign orchestration logic
- Waypoint must remain **one place**: overview first, drill-down only by click
- Prefer deterministic, ledger-driven visuals
- Handle 10k events/min without frame drops
- Filter secrets from exemplar display and Run Film renders
