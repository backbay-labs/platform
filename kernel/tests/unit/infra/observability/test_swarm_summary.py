"""Tests for SwarmSummaryBuilder."""

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from cyntra.infra.observability.events import EventType
from cyntra.infra.observability.swarm_summary import (
    ExemplarTraceRef,
    FunnelGroup,
    LatencyEnvelope,
    OutlierBeacon,
    SwarmEpisode,
    SwarmSummaryBuilder,
    SwarmWaypointState,
    WorkCategories,
    _to_camel_case,
    build_swarm_summary,
)


# -----------------------------------------------------------------------------
# Helper functions for creating mock events
# -----------------------------------------------------------------------------


def make_event(
    event_type: EventType,
    timestamp: datetime | None = None,
    issue_id: str | None = None,
    workcell_id: str | None = None,
    data: dict | None = None,
    duration_ms: int | None = None,
) -> dict:
    """Create a mock event dictionary."""
    ts = timestamp or datetime.now(timezone.utc)
    event = {
        "type": event_type.value,
        "timestamp": ts.isoformat().replace("+00:00", "Z"),
    }
    if issue_id is not None:
        event["issue_id"] = issue_id
    if workcell_id is not None:
        event["workcell_id"] = workcell_id
    if data is not None:
        event["data"] = data
    if duration_ms is not None:
        event["duration_ms"] = duration_ms
    return event


def base_time() -> datetime:
    """Return a fixed base time for consistent test timestamps."""
    return datetime(2024, 1, 15, 10, 0, 0, tzinfo=timezone.utc)


# -----------------------------------------------------------------------------
# Tests for utility functions
# -----------------------------------------------------------------------------


class TestToCamelCase:
    """Tests for _to_camel_case helper."""

    def test_single_word(self):
        """Single word remains unchanged."""
        assert _to_camel_case("word") == "word"

    def test_two_words(self):
        """Two words convert to camelCase."""
        assert _to_camel_case("snake_case") == "snakeCase"

    def test_three_words(self):
        """Multiple words convert correctly."""
        assert _to_camel_case("my_long_name") == "myLongName"

    def test_empty_string(self):
        """Empty string returns empty."""
        assert _to_camel_case("") == ""


# -----------------------------------------------------------------------------
# Tests for dataclass serialization
# -----------------------------------------------------------------------------


class TestLatencyEnvelope:
    """Tests for LatencyEnvelope dataclass."""

    def test_to_dict(self):
        """Converts to camelCase dict."""
        envelope = LatencyEnvelope(p50_ms=100, p95_ms=250, max_ms=500)
        result = envelope.to_dict()

        assert result == {"p50Ms": 100, "p95Ms": 250, "maxMs": 500}


class TestWorkCategories:
    """Tests for WorkCategories dataclass."""

    def test_to_dict(self):
        """Converts to dict with correct keys."""
        cats = WorkCategories(llm=1000, tools=200, external=50, gates=100)
        result = cats.to_dict()

        assert result == {"llm": 1000, "tools": 200, "external": 50, "gates": 100}


class TestSwarmEpisode:
    """Tests for SwarmEpisode dataclass."""

    def test_to_dict_minimal(self):
        """Minimal episode converts correctly."""
        episode = SwarmEpisode(
            id="ep-1",
            kind="workcell",
            start_ms=0,
            end_ms=1000,
        )
        result = episode.to_dict()

        assert result["id"] == "ep-1"
        assert result["kind"] == "workcell"
        assert result["startMs"] == 0
        assert result["endMs"] == 1000
        assert result["concurrency"] == 1
        assert result["riskFlags"] == []
        assert "runId" not in result
        assert "cycleNumber" not in result
        assert "latencyEnvelope" not in result
        assert "workCategories" not in result

    def test_to_dict_full(self):
        """Full episode with all optional fields converts correctly."""
        episode = SwarmEpisode(
            id="ep-2",
            kind="cycle",
            start_ms=0,
            end_ms=5000,
            run_id="wc-123",
            cycle_number=1,
            concurrency=3,
            latency_envelope=LatencyEnvelope(100, 200, 300),
            work_categories=WorkCategories(700, 200, 50, 50),
            risk_flags=["failed", "slow"],
        )
        result = episode.to_dict()

        assert result["id"] == "ep-2"
        assert result["kind"] == "cycle"
        assert result["runId"] == "wc-123"
        assert result["cycleNumber"] == 1
        assert result["concurrency"] == 3
        assert result["latencyEnvelope"] == {"p50Ms": 100, "p95Ms": 200, "maxMs": 300}
        assert result["workCategories"] == {"llm": 700, "tools": 200, "external": 50, "gates": 50}
        assert result["riskFlags"] == ["failed", "slow"]


class TestFunnelGroup:
    """Tests for FunnelGroup dataclass."""

    def test_to_dict_without_merge_target(self):
        """FunnelGroup without winner converts correctly."""
        group = FunnelGroup(
            id="fg-1",
            group_key="issue-1",
            group_type="speculate",
            member_run_ids=["wc-1", "wc-2"],
            member_count=2,
            start_ms=0,
            end_ms=1000,
        )
        result = group.to_dict()

        assert result["id"] == "fg-1"
        assert result["groupKey"] == "issue-1"
        assert result["groupType"] == "speculate"
        assert result["memberRunIds"] == ["wc-1", "wc-2"]
        assert result["memberCount"] == 2
        assert "mergeTarget" not in result

    def test_to_dict_with_merge_target(self):
        """FunnelGroup with winner includes mergeTarget."""
        group = FunnelGroup(
            id="fg-2",
            group_key="issue-2",
            group_type="speculate",
            member_run_ids=["wc-1", "wc-2", "wc-3"],
            member_count=3,
            merge_target="wc-2",
            exemplar_ids=["wc-2"],
            start_ms=0,
            end_ms=2000,
        )
        result = group.to_dict()

        assert result["mergeTarget"] == "wc-2"
        assert result["exemplarIds"] == ["wc-2"]


class TestOutlierBeacon:
    """Tests for OutlierBeacon dataclass."""

    def test_to_dict_minimal(self):
        """Minimal OutlierBeacon converts correctly."""
        beacon = OutlierBeacon(
            id="out-1",
            type="failure",
            severity="error",
        )
        result = beacon.to_dict()

        assert result["id"] == "out-1"
        assert result["type"] == "failure"
        assert result["severity"] == "error"
        assert result["message"] == ""
        assert result["value"] == 0.0
        assert result["threshold"] == 0.0
        assert "episodeRef" not in result
        assert "exemplarRef" not in result

    def test_to_dict_full(self):
        """Full OutlierBeacon with refs converts correctly."""
        beacon = OutlierBeacon(
            id="out-2",
            type="slow_p95",
            severity="warning",
            episode_ref="ep-1",
            exemplar_ref="ex-1",
            message="Workcell exceeded p95",
            value=5000.0,
            threshold=3000.0,
        )
        result = beacon.to_dict()

        assert result["episodeRef"] == "ep-1"
        assert result["exemplarRef"] == "ex-1"
        assert result["message"] == "Workcell exceeded p95"
        assert result["value"] == 5000.0
        assert result["threshold"] == 3000.0


class TestExemplarTraceRef:
    """Tests for ExemplarTraceRef dataclass."""

    def test_to_dict_without_artifact(self):
        """ExemplarTraceRef without artifact path converts correctly."""
        exemplar = ExemplarTraceRef(
            id="ex-1",
            run_id="wc-123",
            workcell_id="wc-123",
            toolchain="codex",
            issue_id="issue-1",
            label="fastest",
        )
        result = exemplar.to_dict()

        assert result["id"] == "ex-1"
        assert result["runId"] == "wc-123"
        assert result["workcellId"] == "wc-123"
        assert result["toolchain"] == "codex"
        assert result["issueId"] == "issue-1"
        assert result["label"] == "fastest"
        assert "artifactPath" not in result

    def test_to_dict_with_artifact(self):
        """ExemplarTraceRef with artifact path includes it."""
        exemplar = ExemplarTraceRef(
            id="ex-2",
            run_id="wc-456",
            workcell_id="wc-456",
            toolchain="claude",
            issue_id="issue-2",
            label="failed",
            artifact_path="/runs/wc-456/proof.json",
        )
        result = exemplar.to_dict()

        assert result["artifactPath"] == "/runs/wc-456/proof.json"


class TestSwarmWaypointState:
    """Tests for SwarmWaypointState dataclass."""

    def test_to_dict_empty(self):
        """Empty state converts correctly."""
        state = SwarmWaypointState()
        result = state.to_dict()

        assert result["episodes"] == []
        assert result["funnelGroups"] == []
        assert result["outlierBeacons"] == []
        assert result["exemplars"] == []
        assert result["currentTime"] == 0
        assert result["isLive"] is False

    def test_to_dict_populated(self):
        """Populated state serializes all nested objects."""
        state = SwarmWaypointState(
            episodes=[
                SwarmEpisode(id="ep-1", kind="cycle", start_ms=0, end_ms=1000),
            ],
            funnel_groups=[
                FunnelGroup(
                    id="fg-1",
                    group_key="issue-1",
                    group_type="speculate",
                    member_run_ids=["wc-1"],
                    member_count=1,
                ),
            ],
            outlier_beacons=[
                OutlierBeacon(id="out-1", type="failure", severity="error"),
            ],
            exemplars=[
                ExemplarTraceRef(
                    id="ex-1",
                    run_id="wc-1",
                    workcell_id="wc-1",
                    toolchain="codex",
                    issue_id="issue-1",
                    label="fastest",
                ),
            ],
            current_time=5000,
            is_live=True,
        )
        result = state.to_dict()

        assert len(result["episodes"]) == 1
        assert result["episodes"][0]["id"] == "ep-1"
        assert len(result["funnelGroups"]) == 1
        assert len(result["outlierBeacons"]) == 1
        assert len(result["exemplars"]) == 1
        assert result["currentTime"] == 5000
        assert result["isLive"] is True

    def test_to_json(self):
        """to_json produces valid JSON."""
        state = SwarmWaypointState(
            episodes=[SwarmEpisode(id="ep-1", kind="cycle", start_ms=0, end_ms=1000)],
        )
        json_str = state.to_json()

        parsed = json.loads(json_str)
        assert parsed["episodes"][0]["id"] == "ep-1"


# -----------------------------------------------------------------------------
# Tests for timestamp parsing
# -----------------------------------------------------------------------------


class TestTimestampParsing:
    """Tests for _parse_timestamp method."""

    def test_iso_with_z_suffix(self):
        """Parses ISO timestamp with Z suffix."""
        builder = SwarmSummaryBuilder()
        result = builder._parse_timestamp("2024-01-15T10:30:00.123Z")

        assert result is not None
        assert result.year == 2024
        assert result.month == 1
        assert result.day == 15
        assert result.hour == 10
        assert result.minute == 30
        assert result.second == 0

    def test_iso_with_timezone_offset(self):
        """Parses ISO timestamp with timezone offset."""
        builder = SwarmSummaryBuilder()
        result = builder._parse_timestamp("2024-01-15T10:30:00+00:00")

        assert result is not None
        assert result.hour == 10

    def test_iso_without_timezone(self):
        """Parses ISO timestamp without timezone."""
        builder = SwarmSummaryBuilder()
        result = builder._parse_timestamp("2024-01-15T10:30:00")

        assert result is not None
        assert result.hour == 10

    def test_iso_with_microseconds(self):
        """Parses ISO timestamp with microseconds."""
        builder = SwarmSummaryBuilder()
        result = builder._parse_timestamp("2024-01-15T10:30:00.123456Z")

        assert result is not None
        assert result.microsecond == 123456

    def test_invalid_timestamp_returns_none(self):
        """Invalid timestamp returns None."""
        builder = SwarmSummaryBuilder()

        assert builder._parse_timestamp("not-a-timestamp") is None
        assert builder._parse_timestamp("") is None
        assert builder._parse_timestamp("2024/01/15") is None

    def test_empty_string_returns_none(self):
        """Empty string returns None."""
        builder = SwarmSummaryBuilder()
        assert builder._parse_timestamp("") is None


# -----------------------------------------------------------------------------
# Tests for episode building
# -----------------------------------------------------------------------------


class TestBuildEpisodes:
    """Tests for _build_episodes method."""

    def test_cycle_started_completed_creates_episode(self):
        """CYCLE_STARTED/COMPLETED creates cycle episode with cycleNumber."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=5)

        builder.events = [
            make_event(EventType.CYCLE_STARTED, t0, data={"cycle": 1}),
            make_event(EventType.CYCLE_COMPLETED, t1, data={"cycle": 1, "scheduled": 2, "completed": 2, "failed": 0}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 1
        ep = episodes[0]
        assert ep.kind == "cycle"
        assert ep.cycle_number == 1
        assert ep.start_ms == 0
        assert ep.end_ms == 5000
        assert "has_failures" not in ep.risk_flags

    def test_cycle_with_failures_adds_risk_flag(self):
        """Cycle with failed > 0 gets has_failures flag."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=5)

        builder.events = [
            make_event(EventType.CYCLE_STARTED, t0, data={"cycle": 1}),
            make_event(EventType.CYCLE_COMPLETED, t1, data={"cycle": 1, "scheduled": 3, "completed": 2, "failed": 1}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert "has_failures" in episodes[0].risk_flags

    def test_cycle_with_no_work_adds_risk_flag(self):
        """Cycle with scheduled=0 gets no_work flag."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=1)

        builder.events = [
            make_event(EventType.CYCLE_STARTED, t0, data={"cycle": 1}),
            make_event(EventType.CYCLE_COMPLETED, t1, data={"cycle": 1, "scheduled": 0, "completed": 0, "failed": 0}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert "no_work" in episodes[0].risk_flags

    def test_workcell_started_completed_creates_episode(self):
        """WORKCELL_STARTED/COMPLETED creates workcell episode with runId."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=30)

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-1", issue_id="issue-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t1, workcell_id="wc-1", data={"status": "success"}, duration_ms=30000),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 1
        ep = episodes[0]
        assert ep.kind == "workcell"
        assert ep.run_id == "wc-1"
        assert ep.start_ms == 0
        assert ep.end_ms == 30000
        assert ep.latency_envelope is not None
        assert ep.work_categories is not None

    def test_workcell_failed_creates_episode_with_failed_flag(self):
        """WORKCELL_FAILED creates episode with 'failed' risk flag."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=10)

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-fail", data={"toolchain": "claude"}),
            make_event(EventType.WORKCELL_FAILED, t1, workcell_id="wc-fail", data={"error": "Execution failed"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 1
        ep = episodes[0]
        assert ep.kind == "workcell"
        assert ep.run_id == "wc-fail"
        assert "failed" in ep.risk_flags

    def test_workcell_timeout_creates_episode_with_timeout_flag(self):
        """WORKCELL_TIMEOUT creates episode with 'timeout' risk flag."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(minutes=30)

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-timeout", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_TIMEOUT, t1, workcell_id="wc-timeout", data={}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 1
        ep = episodes[0]
        assert "failed" in ep.risk_flags
        assert "timeout" in ep.risk_flags

    def test_gates_started_passed_creates_episode(self):
        """GATES_STARTED/PASSED creates gates episode."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=5)

        builder.events = [
            make_event(EventType.GATES_STARTED, t0, workcell_id="wc-1"),
            make_event(EventType.GATES_PASSED, t1, workcell_id="wc-1", data={"gates": {}}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 1
        ep = episodes[0]
        assert ep.kind == "gates"
        assert ep.run_id == "wc-1"
        assert "gates_failed" not in ep.risk_flags

    def test_gates_failed_creates_episode_with_flag(self):
        """GATES_FAILED creates gates episode with gates_failed flag."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=10)

        builder.events = [
            make_event(EventType.GATES_STARTED, t0, workcell_id="wc-2"),
            make_event(EventType.GATES_FAILED, t1, workcell_id="wc-2", data={"gates": {"pytest": "failed"}}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 1
        ep = episodes[0]
        assert ep.kind == "gates"
        assert "gates_failed" in ep.risk_flags

    def test_latency_envelope_computation(self):
        """Latency envelope computes p50, p95, max correctly."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        # Create cycle with multiple workcells
        builder.events = [
            make_event(EventType.CYCLE_STARTED, t0, data={"cycle": 1}),
            make_event(EventType.WORKCELL_STARTED, t0 + timedelta(seconds=1), workcell_id="wc-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=11), workcell_id="wc-1", duration_ms=10000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0 + timedelta(seconds=1), workcell_id="wc-2", data={"toolchain": "claude"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=21), workcell_id="wc-2", duration_ms=20000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0 + timedelta(seconds=1), workcell_id="wc-3", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=31), workcell_id="wc-3", duration_ms=30000, data={"status": "success"}),
            make_event(EventType.CYCLE_COMPLETED, t0 + timedelta(seconds=35), data={"cycle": 1, "scheduled": 3, "completed": 3, "failed": 0}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        # Find cycle episode
        cycle_ep = next(e for e in episodes if e.kind == "cycle")
        assert cycle_ep.latency_envelope is not None
        # With 3 durations [10000, 20000, 30000]:
        # p50 = 20000 (index 1 for n=3)
        # p95 = 30000 (index 2, clamped to n-1)
        # max = 30000
        assert cycle_ep.latency_envelope.p50_ms == 20000
        assert cycle_ep.latency_envelope.p95_ms == 30000
        assert cycle_ep.latency_envelope.max_ms == 30000

    def test_work_categories_populated(self):
        """WorkCategories is populated from event data."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=100), workcell_id="wc-1", duration_ms=100000, data={"status": "success"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        ep = episodes[0]
        assert ep.work_categories is not None
        # Default estimates: 70% llm, 20% tools, 5% external, 5% gates
        assert ep.work_categories.llm == int(100000 * 0.7)
        assert ep.work_categories.tools == int(100000 * 0.2)
        assert ep.work_categories.external == int(100000 * 0.05)
        assert ep.work_categories.gates == int(100000 * 0.05)


# -----------------------------------------------------------------------------
# Tests for funnel group building
# -----------------------------------------------------------------------------


class TestBuildFunnelGroups:
    """Tests for _build_funnel_groups method."""

    def test_speculate_started_tracks_session(self):
        """SPECULATE_STARTED begins session tracking."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(
                EventType.SPECULATE_STARTED,
                t0,
                issue_id="issue-1",
                data={"workcell_ids": ["wc-1", "wc-2", "wc-3"], "toolchains": ["codex", "claude", "opencode"]},
            ),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        # No winner yet, so no funnel groups
        groups = builder._build_funnel_groups()
        assert len(groups) == 0

    def test_speculate_winner_creates_funnel_group(self):
        """SPECULATE_WINNER creates FunnelGroup with winner as mergeTarget."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()
        t1 = t0 + timedelta(seconds=60)

        builder.events = [
            make_event(
                EventType.SPECULATE_STARTED,
                t0,
                issue_id="issue-1",
                data={"workcell_ids": ["wc-1", "wc-2", "wc-3"], "toolchains": ["codex", "claude", "opencode"]},
            ),
            make_event(
                EventType.SPECULATE_WINNER,
                t1,
                issue_id="issue-1",
                data={"winner_id": "wc-2"},
            ),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        groups = builder._build_funnel_groups()

        assert len(groups) == 1
        fg = groups[0]
        assert fg.group_key == "issue-1"
        assert fg.group_type == "speculate"
        assert fg.member_run_ids == ["wc-1", "wc-2", "wc-3"]
        assert fg.member_count == 3
        assert fg.merge_target == "wc-2"
        assert fg.start_ms == 0
        assert fg.end_ms == 60000

    def test_multiple_speculate_sessions(self):
        """Multiple speculate sessions create separate FunnelGroups."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.SPECULATE_STARTED, t0, issue_id="issue-1", data={"workcell_ids": ["wc-1", "wc-2"]}),
            make_event(EventType.SPECULATE_WINNER, t0 + timedelta(seconds=30), issue_id="issue-1", data={"winner_id": "wc-1"}),
            make_event(EventType.SPECULATE_STARTED, t0 + timedelta(seconds=40), issue_id="issue-2", data={"workcell_ids": ["wc-3", "wc-4"]}),
            make_event(EventType.SPECULATE_WINNER, t0 + timedelta(seconds=70), issue_id="issue-2", data={"winner_id": "wc-4"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        groups = builder._build_funnel_groups()

        assert len(groups) == 2
        assert groups[0].group_key == "issue-1"
        assert groups[0].merge_target == "wc-1"
        assert groups[1].group_key == "issue-2"
        assert groups[1].merge_target == "wc-4"


# -----------------------------------------------------------------------------
# Tests for outlier detection
# -----------------------------------------------------------------------------


class TestDetectOutliers:
    """Tests for _detect_outliers method."""

    def test_failed_workcell_creates_failure_beacon(self):
        """Failed workcell creates OutlierBeacon with type='failure', severity='error'."""
        builder = SwarmSummaryBuilder()

        episodes = [
            SwarmEpisode(
                id="ep-1",
                kind="workcell",
                start_ms=0,
                end_ms=10000,
                run_id="wc-fail",
                risk_flags=["failed"],
            ),
        ]

        outliers = builder._detect_outliers(episodes)

        assert len(outliers) == 1
        beacon = outliers[0]
        assert beacon.type == "failure"
        assert beacon.severity == "error"
        assert beacon.episode_ref == "ep-1"
        assert "wc-fail" in beacon.message

    def test_timeout_creates_critical_beacon(self):
        """Timeout creates OutlierBeacon with type='timeout', severity='critical'."""
        builder = SwarmSummaryBuilder()

        episodes = [
            SwarmEpisode(
                id="ep-timeout",
                kind="workcell",
                start_ms=0,
                end_ms=1800000,  # 30 minutes
                run_id="wc-timeout",
                risk_flags=["failed", "timeout"],
            ),
        ]

        outliers = builder._detect_outliers(episodes)

        # Should have timeout beacon
        timeout_beacon = next((b for b in outliers if b.type == "timeout"), None)
        assert timeout_beacon is not None
        assert timeout_beacon.severity == "critical"
        assert "timed out" in timeout_beacon.message

    def test_slow_p95_creates_beacon(self):
        """Slow P95 creates OutlierBeacon with value and threshold set."""
        builder = SwarmSummaryBuilder()

        # Create episodes with varying durations to establish p95 threshold
        # With 20 elements at 1000-20000, p95 threshold = sorted_durs[19] = 20000
        # The slow episode at 50000 will be > 20000 and trigger a slow_p95 beacon
        episodes = [SwarmEpisode(id=f"ep-{i}", kind="workcell", start_ms=0, end_ms=i * 1000, run_id=f"wc-{i}") for i in range(1, 21)]
        episodes.append(SwarmEpisode(id="ep-slow", kind="workcell", start_ms=0, end_ms=50000, run_id="wc-slow"))

        outliers = builder._detect_outliers(episodes)

        slow_beacon = next((b for b in outliers if b.type == "slow_p95"), None)
        assert slow_beacon is not None
        assert slow_beacon.value == 50000.0
        assert slow_beacon.threshold > 0
        assert "exceeded p95" in slow_beacon.message

    def test_gate_failure_creates_beacon(self):
        """Gate failure creates OutlierBeacon with type='failure'."""
        builder = SwarmSummaryBuilder()

        episodes = [
            SwarmEpisode(
                id="ep-gates",
                kind="gates",
                start_ms=0,
                end_ms=5000,
                run_id="wc-1",
                risk_flags=["gates_failed"],
            ),
        ]

        outliers = builder._detect_outliers(episodes)

        gate_beacon = next((b for b in outliers if "Gates failed" in b.message), None)
        assert gate_beacon is not None
        assert gate_beacon.type == "failure"
        assert gate_beacon.severity == "error"


# -----------------------------------------------------------------------------
# Tests for exemplar selection
# -----------------------------------------------------------------------------


class TestSelectExemplars:
    """Tests for _select_exemplars method."""

    def test_selects_fastest(self):
        """Selects fastest workcell (min duration)."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-slow", issue_id="issue-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=100), workcell_id="wc-slow", duration_ms=100000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-fast", issue_id="issue-2", data={"toolchain": "claude"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=10), workcell_id="wc-fast", duration_ms=10000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-medium", issue_id="issue-3", data={"toolchain": "opencode"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=50), workcell_id="wc-medium", duration_ms=50000, data={"status": "success"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        exemplars = builder._select_exemplars()

        fastest = next((e for e in exemplars if e.label == "fastest"), None)
        assert fastest is not None
        assert fastest.run_id == "wc-fast"
        assert fastest.toolchain == "claude"

    def test_selects_slowest(self):
        """Selects slowest workcell (max duration)."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=10), workcell_id="wc-1", duration_ms=10000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-2", data={"toolchain": "claude"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=100), workcell_id="wc-2", duration_ms=100000, data={"status": "success"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        exemplars = builder._select_exemplars()

        slowest = next((e for e in exemplars if e.label == "slowest"), None)
        assert slowest is not None
        assert slowest.run_id == "wc-2"

    def test_selects_up_to_3_failed(self):
        """Selects up to 3 failed workcells."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = []
        # Create 5 failed workcells
        for i in range(5):
            builder.events.extend([
                make_event(EventType.WORKCELL_STARTED, t0, workcell_id=f"wc-fail-{i}", issue_id=f"issue-{i}", data={"toolchain": "codex"}),
                make_event(EventType.WORKCELL_FAILED, t0 + timedelta(seconds=10), workcell_id=f"wc-fail-{i}", data={"error": "failed"}),
            ])
        builder._base_timestamp = int(t0.timestamp() * 1000)

        exemplars = builder._select_exemplars()

        failed_exemplars = [e for e in exemplars if e.label == "failed"]
        assert len(failed_exemplars) == 3  # Max 3

    def test_labels_set_correctly(self):
        """Labels are set correctly for each exemplar type."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-1", issue_id="i-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=10), workcell_id="wc-1", duration_ms=10000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-2", issue_id="i-2", data={"toolchain": "claude"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=100), workcell_id="wc-2", duration_ms=100000, data={"status": "success"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-fail", issue_id="i-3", data={"toolchain": "opencode"}),
            make_event(EventType.WORKCELL_FAILED, t0 + timedelta(seconds=5), workcell_id="wc-fail", data={}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        exemplars = builder._select_exemplars()

        labels = {e.label for e in exemplars}
        assert "fastest" in labels
        assert "slowest" in labels
        assert "failed" in labels

    def test_single_completed_workcell_is_fastest_only(self):
        """Single completed workcell is only labeled 'fastest', not 'slowest'."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-only", issue_id="i-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=10), workcell_id="wc-only", duration_ms=10000, data={"status": "success"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        exemplars = builder._select_exemplars()

        assert len(exemplars) == 1
        assert exemplars[0].label == "fastest"


# -----------------------------------------------------------------------------
# Tests for edge cases
# -----------------------------------------------------------------------------


class TestEdgeCases:
    """Tests for edge cases."""

    def test_empty_events_list(self):
        """Empty events list returns empty state."""
        builder = SwarmSummaryBuilder()
        builder.events = []

        state = builder.build()

        assert state.episodes == []
        assert state.funnel_groups == []
        assert state.outlier_beacons == []
        assert state.exemplars == []

    def test_single_event(self):
        """Single event processes without error."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.KERNEL_STARTED, t0, data={"max_concurrent_workcells": 3}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        state = builder.build()

        # Should not crash, just produce minimal state
        assert state.current_time == 0  # Single event, no delta

    def test_malformed_event_skipped_gracefully(self):
        """Malformed event is skipped without crashing."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            {"type": "invalid.type", "timestamp": t0.isoformat()},  # Unknown type
            {"bad": "event"},  # Missing required fields
            make_event(EventType.CYCLE_STARTED, t0, data={"cycle": 1}),
            make_event(EventType.CYCLE_COMPLETED, t0 + timedelta(seconds=5), data={"cycle": 1, "scheduled": 0, "completed": 0, "failed": 0}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        # Should not raise
        state = builder.build()

        # Should still have processed valid events
        assert len(state.episodes) == 1

    def test_workcell_completed_without_started(self):
        """WORKCELL_COMPLETED without prior STARTED is skipped."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.WORKCELL_COMPLETED, t0, workcell_id="wc-orphan", duration_ms=10000, data={"status": "success"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 0

    def test_cycle_completed_without_started(self):
        """CYCLE_COMPLETED without prior STARTED is skipped."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.CYCLE_COMPLETED, t0, data={"cycle": 99, "scheduled": 1, "completed": 1, "failed": 0}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        episodes = builder._build_episodes()

        assert len(episodes) == 0


# -----------------------------------------------------------------------------
# Tests for file loading
# -----------------------------------------------------------------------------


class TestLoadEvents:
    """Tests for load_events method."""

    def test_load_events_from_file(self, tmp_path: Path):
        """Loads events from events.jsonl file."""
        events_file = tmp_path / "events.jsonl"
        t0 = base_time()

        events = [
            make_event(EventType.KERNEL_STARTED, t0, data={"max_concurrent_workcells": 3}),
            make_event(EventType.CYCLE_STARTED, t0 + timedelta(seconds=1), data={"cycle": 1}),
        ]
        events_file.write_text("\n".join(json.dumps(e) for e in events))

        builder = SwarmSummaryBuilder(events_file)
        builder.load_events()

        assert len(builder.events) == 2
        assert builder._base_timestamp is not None

    def test_load_events_missing_file(self, tmp_path: Path):
        """Missing file results in empty events."""
        missing_file = tmp_path / "missing.jsonl"

        builder = SwarmSummaryBuilder(missing_file)
        builder.load_events()

        assert builder.events == []

    def test_load_events_with_limit(self, tmp_path: Path):
        """Respects limit parameter for large files."""
        events_file = tmp_path / "events.jsonl"
        t0 = base_time()

        # Create 100 events
        events = []
        for i in range(100):
            events.append(make_event(EventType.KERNEL_STARTED, t0 + timedelta(seconds=i), data={"i": i}))
        events_file.write_text("\n".join(json.dumps(e) for e in events))

        builder = SwarmSummaryBuilder(events_file)
        builder.load_events(limit=10)

        # Should only keep the last 10 due to deque maxlen
        assert len(builder.events) == 10
        # Last event should be i=99
        assert builder.events[-1]["data"]["i"] == 99

    def test_load_events_skips_invalid_json(self, tmp_path: Path):
        """Invalid JSON lines are skipped."""
        events_file = tmp_path / "events.jsonl"
        t0 = base_time()

        content = "\n".join([
            json.dumps(make_event(EventType.KERNEL_STARTED, t0)),
            "not valid json",
            json.dumps(make_event(EventType.KERNEL_STOPPED, t0 + timedelta(seconds=10))),
        ])
        events_file.write_text(content)

        builder = SwarmSummaryBuilder(events_file)
        builder.load_events()

        assert len(builder.events) == 2

    def test_load_events_no_path(self):
        """Builder with no path returns empty events."""
        builder = SwarmSummaryBuilder(events_path=None)
        builder.load_events()

        assert builder.events == []


# -----------------------------------------------------------------------------
# Tests for build_swarm_summary convenience function
# -----------------------------------------------------------------------------


class TestBuildSwarmSummary:
    """Tests for build_swarm_summary convenience function."""

    def test_builds_from_project_root(self, tmp_path: Path):
        """Builds SwarmWaypointState from project root."""
        # Create .cyntra/logs directory
        logs_dir = tmp_path / ".cyntra" / "logs"
        logs_dir.mkdir(parents=True)

        t0 = base_time()
        events = [
            make_event(EventType.KERNEL_STARTED, t0, data={}),
            make_event(EventType.CYCLE_STARTED, t0 + timedelta(seconds=1), data={"cycle": 1}),
            make_event(EventType.CYCLE_COMPLETED, t0 + timedelta(seconds=5), data={"cycle": 1, "scheduled": 0, "completed": 0, "failed": 0}),
        ]
        (logs_dir / "events.jsonl").write_text("\n".join(json.dumps(e) for e in events))

        state = build_swarm_summary(tmp_path)

        assert len(state.episodes) == 1
        assert state.episodes[0].kind == "cycle"

    def test_missing_events_file_returns_empty_state(self, tmp_path: Path):
        """Missing events file returns empty state."""
        state = build_swarm_summary(tmp_path)

        assert state.episodes == []
        assert state.funnel_groups == []


# -----------------------------------------------------------------------------
# Tests for full build integration
# -----------------------------------------------------------------------------


class TestBuildIntegration:
    """Integration tests for full build() method."""

    def test_full_build_cycle(self):
        """Full build with cycle creates proper state."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.KERNEL_STARTED, t0, data={}),
            make_event(EventType.CYCLE_STARTED, t0 + timedelta(seconds=1), data={"cycle": 1}),
            make_event(EventType.WORKCELL_STARTED, t0 + timedelta(seconds=2), workcell_id="wc-1", issue_id="issue-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=32), workcell_id="wc-1", duration_ms=30000, data={"status": "success"}),
            make_event(EventType.CYCLE_COMPLETED, t0 + timedelta(seconds=35), data={"cycle": 1, "scheduled": 1, "completed": 1, "failed": 0}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        state = builder.build()

        # Should have cycle and workcell episodes
        assert len(state.episodes) >= 2
        cycle_eps = [e for e in state.episodes if e.kind == "cycle"]
        workcell_eps = [e for e in state.episodes if e.kind == "workcell"]
        assert len(cycle_eps) == 1
        assert len(workcell_eps) == 1

        # Should have fastest exemplar
        assert len(state.exemplars) >= 1
        assert state.exemplars[0].label == "fastest"

        # Current time should be set
        assert state.current_time > 0

    def test_build_with_speculate(self):
        """Full build with speculate creates funnel groups."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.SPECULATE_STARTED, t0, issue_id="issue-1", data={"workcell_ids": ["wc-1", "wc-2", "wc-3"]}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-1", issue_id="issue-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-2", issue_id="issue-1", data={"toolchain": "claude"}),
            make_event(EventType.WORKCELL_STARTED, t0, workcell_id="wc-3", issue_id="issue-1", data={"toolchain": "opencode"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=20), workcell_id="wc-2", duration_ms=20000, data={"status": "success"}),
            make_event(EventType.SPECULATE_WINNER, t0 + timedelta(seconds=25), issue_id="issue-1", data={"winner_id": "wc-2"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=30), workcell_id="wc-1", duration_ms=30000, data={"status": "success"}),
            make_event(EventType.WORKCELL_COMPLETED, t0 + timedelta(seconds=35), workcell_id="wc-3", duration_ms=35000, data={"status": "success"}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        state = builder.build()

        assert len(state.funnel_groups) == 1
        fg = state.funnel_groups[0]
        assert fg.merge_target == "wc-2"
        assert fg.member_count == 3

    def test_build_with_failures(self):
        """Full build with failures creates outlier beacons."""
        builder = SwarmSummaryBuilder()
        t0 = base_time()

        builder.events = [
            make_event(EventType.CYCLE_STARTED, t0, data={"cycle": 1}),
            make_event(EventType.WORKCELL_STARTED, t0 + timedelta(seconds=1), workcell_id="wc-1", issue_id="issue-1", data={"toolchain": "codex"}),
            make_event(EventType.WORKCELL_FAILED, t0 + timedelta(seconds=10), workcell_id="wc-1", data={"error": "Crash"}),
            make_event(EventType.CYCLE_COMPLETED, t0 + timedelta(seconds=15), data={"cycle": 1, "scheduled": 1, "completed": 0, "failed": 1}),
        ]
        builder._base_timestamp = int(t0.timestamp() * 1000)

        state = builder.build()

        assert len(state.outlier_beacons) >= 1
        failure_beacon = next((b for b in state.outlier_beacons if b.type == "failure"), None)
        assert failure_beacon is not None
        assert failure_beacon.severity == "error"

        # Should also have failed exemplar
        failed_exemplars = [e for e in state.exemplars if e.label == "failed"]
        assert len(failed_exemplars) == 1
