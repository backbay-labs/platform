"""Tests for the trajectory system."""

import tempfile
from datetime import timedelta
from pathlib import Path

import pytest

from cyntra.eval.bench.trajectory import (
    Trajectory,
    TrajectoryEvent,
    TrajectoryEventType,
    TrajectoryRecorder,
    TrajectoryAnalyzer,
    save_trajectory,
    load_trajectory,
)


class TestTrajectoryRecorder:
    """Tests for TrajectoryRecorder."""

    def test_basic_recording(self):
        """Test basic trajectory recording."""
        recorder = TrajectoryRecorder(
            scenario_id="test-scenario",
            agent_id="claude",
            run_id="run-001",
        )

        recorder.start()
        recorder.record_message("Hello", role="user")
        recorder.record_tool_call("read_file", {"path": "main.py"})
        recorder.record_tool_result("file contents", success=True)
        recorder.record_message("I'll fix that", role="assistant")

        trajectory = recorder.finish(success=True, score=85.0)

        assert trajectory.scenario_id == "test-scenario"
        assert trajectory.agent_id == "claude"
        assert trajectory.success is True
        assert trajectory.final_score == 85.0
        assert len(trajectory.events) > 0

    def test_tool_call_tracking(self):
        """Test tool call counting."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_tool_call("tool_a", {})
        recorder.record_tool_result("ok")
        recorder.record_tool_call("tool_b", {})
        recorder.record_tool_result("ok")
        recorder.record_tool_call("tool_a", {})
        recorder.record_tool_result("ok")

        trajectory = recorder.finish(success=True, score=100.0)

        assert trajectory.total_tool_calls == 3

    def test_token_tracking(self):
        """Test token counting."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_tool_call("read", {}, tokens_in=100)
        recorder.record_tool_result("content", tokens_out=200)
        recorder.record_message("response", tokens=300)

        trajectory = recorder.finish(success=True, score=100.0)

        assert trajectory.total_tokens == 600

    def test_simulation_time_tracking(self):
        """Test simulation time advancement."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_message("start")
        recorder.advance_time(timedelta(minutes=5))
        recorder.record_message("after 5 min")
        recorder.advance_time(timedelta(minutes=10))
        recorder.record_message("after 15 min")

        trajectory = recorder.finish(success=True, score=100.0)

        # Check simulation times in events
        sim_times = [e.simulation_time_seconds for e in trajectory.events]
        assert 0.0 in sim_times
        assert 300.0 in sim_times  # 5 min
        assert 900.0 in sim_times  # 15 min

    def test_file_operation_recording(self):
        """Test recording file operations."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_file_operation("src/main.py", "read")
        recorder.record_file_operation("src/main.py", "write", content="new code")
        recorder.record_file_operation("old.py", "delete")

        trajectory = recorder.finish(success=True, score=100.0)

        file_events = [
            e for e in trajectory.events
            if e.type in (
                TrajectoryEventType.FILE_READ,
                TrajectoryEventType.FILE_WRITE,
                TrajectoryEventType.FILE_DELETE,
            )
        ]

        assert len(file_events) == 3

    def test_error_recording(self):
        """Test recording errors."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_error("Something went wrong", {"code": 500})

        trajectory = recorder.finish(success=False, score=0.0)

        error_events = [
            e for e in trajectory.events
            if e.type == TrajectoryEventType.ERROR
        ]

        assert len(error_events) == 1
        assert error_events[0].data["error"] == "Something went wrong"

    def test_event_triggered_recording(self):
        """Test recording scenario events."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_event_triggered("evt-001", "time", "user_message")

        trajectory = recorder.finish(success=True, score=100.0)

        triggered_events = [
            e for e in trajectory.events
            if e.type == TrajectoryEventType.EVENT_TRIGGERED
        ]

        assert len(triggered_events) == 1

    def test_validator_recording(self):
        """Test recording validator runs."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_validator_run("tests", passed=True, score=1.0)
        recorder.record_validator_run("lint", passed=False, score=0.5, message="errors found")

        trajectory = recorder.finish(success=True, score=75.0)

        validator_events = [
            e for e in trajectory.events
            if e.type == TrajectoryEventType.VALIDATOR_RUN
        ]

        assert len(validator_events) == 2

    def test_cost_tracking(self):
        """Test cost accumulation."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.add_cost(0.01)
        recorder.add_cost(0.02)
        recorder.add_cost(0.005)

        trajectory = recorder.finish(success=True, score=100.0)

        assert trajectory.total_cost_usd == pytest.approx(0.035)

    def test_parent_id_linking(self):
        """Test that tool results link to their calls."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        call_id = recorder.record_tool_call("read", {"path": "x"})
        result_id = recorder.record_tool_result("content")

        trajectory = recorder.finish(success=True, score=100.0)

        # Find the result event
        result_event = next(e for e in trajectory.events if e.id == result_id)

        assert result_event.parent_id == call_id


class TestTrajectoryAnalyzer:
    """Tests for TrajectoryAnalyzer."""

    def test_get_tool_usage(self):
        """Test getting tool usage stats."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_tool_call("read_file", {})
        recorder.record_tool_result("ok")
        recorder.record_tool_call("write_file", {})
        recorder.record_tool_result("ok")
        recorder.record_tool_call("read_file", {})
        recorder.record_tool_result("ok")

        trajectory = recorder.finish(success=True, score=100.0)
        analyzer = TrajectoryAnalyzer(trajectory)

        usage = analyzer.get_tool_usage()

        assert usage["read_file"] == 2
        assert usage["write_file"] == 1

    def test_get_file_operations(self):
        """Test getting file operations."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_file_operation("a.py", "read")
        recorder.record_file_operation("b.py", "write")

        trajectory = recorder.finish(success=True, score=100.0)
        analyzer = TrajectoryAnalyzer(trajectory)

        ops = analyzer.get_file_operations()

        assert len(ops) == 2
        assert ops[0]["path"] == "a.py"
        assert ops[1]["operation"] == "write"

    def test_get_errors(self):
        """Test getting errors."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_error("error 1")
        recorder.record_error("error 2", {"details": "info"})

        trajectory = recorder.finish(success=False, score=0.0)
        analyzer = TrajectoryAnalyzer(trajectory)

        errors = analyzer.get_errors()

        assert len(errors) == 2

    def test_get_timeline(self):
        """Test getting timeline."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_message("hello")
        recorder.advance_time(timedelta(seconds=10))
        recorder.record_tool_call("test", {})
        recorder.record_tool_result("ok")

        trajectory = recorder.finish(success=True, score=100.0)
        analyzer = TrajectoryAnalyzer(trajectory)

        timeline = analyzer.get_timeline()

        assert len(timeline) > 0
        assert all("id" in item for item in timeline)
        assert all("type" in item for item in timeline)
        assert all("summary" in item for item in timeline)

    def test_compute_metrics(self):
        """Test computing metrics."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_tool_call("a", {}, tokens_in=100)
        recorder.record_tool_result("ok", tokens_out=200)
        recorder.record_error("oops")
        recorder.add_cost(0.01)

        trajectory = recorder.finish(success=True, score=85.0)
        analyzer = TrajectoryAnalyzer(trajectory)

        metrics = analyzer.compute_metrics()

        assert metrics["total_tool_calls"] == 1
        assert metrics["total_tokens"] == 300
        assert metrics["total_errors"] == 1
        assert metrics["total_cost_usd"] == 0.01
        assert metrics["success"] is True
        assert metrics["final_score"] == 85.0


class TestTrajectorySerialization:
    """Tests for trajectory save/load."""

    def test_save_and_load(self):
        """Test saving and loading trajectory."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_message("hello")
        recorder.record_tool_call("test", {"arg": "value"})
        recorder.record_tool_result("result")

        original = recorder.finish(success=True, score=90.0)

        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "trajectory.json"
            save_trajectory(original, path)

            assert path.exists()

            loaded = load_trajectory(path)

            assert loaded.id == original.id
            assert loaded.scenario_id == original.scenario_id
            assert loaded.agent_id == original.agent_id
            assert loaded.success == original.success
            assert loaded.final_score == original.final_score
            assert len(loaded.events) == len(original.events)

    def test_event_types_preserved(self):
        """Test that event types are preserved through serialization."""
        recorder = TrajectoryRecorder("s1", "agent", "r1")
        recorder.start()

        recorder.record_tool_call("x", {})
        recorder.record_tool_result("y")
        recorder.record_error("z")

        original = recorder.finish(success=False, score=0.0)

        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "traj.json"
            save_trajectory(original, path)
            loaded = load_trajectory(path)

            # Check event types
            original_types = [e.type for e in original.events]
            loaded_types = [e.type for e in loaded.events]

            assert original_types == loaded_types
