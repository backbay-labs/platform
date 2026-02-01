"""Tests for the event engine."""

import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from cyntra.eval.bench.events import (
    EventContext,
    EventEngine,
    EventInstance,
    EventState,
)
from cyntra.eval.bench.schema import (
    EventAction,
    EventActionType,
    EventTrigger,
    EventTriggerType,
    ScenarioEvent,
)


class TestEventContext:
    """Tests for EventContext."""

    def test_create_context(self):
        """Test creating event context."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test-scenario",
                start_time=datetime.now(),
            )

            assert ctx.workdir == workdir
            assert ctx.scenario_id == "test-scenario"
            assert ctx.simulation_time == timedelta(0)
            assert len(ctx.variables) == 0


class TestEventEngine:
    """Tests for EventEngine."""

    def test_create_engine(self):
        """Test creating event engine."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Hello",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            assert len(engine.instances) == 1
            assert "evt-1" in engine.instances

    def test_immediate_time_trigger(self):
        """Test immediate time trigger (PT0S)."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Immediate message",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)
            fired = engine.tick()

            assert len(fired) == 1
            assert fired[0].event.id == "evt-1"
            assert fired[0].state == EventState.FIRED

    def test_delayed_time_trigger(self):
        """Test delayed time trigger."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT5M"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Delayed message",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            # First tick - should not fire
            fired = engine.tick()
            assert len(fired) == 0

            # Advance time
            fired = engine.tick(timedelta(minutes=5))
            assert len(fired) == 1

    def test_inject_file_action(self):
        """Test inject_file action."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.INJECT_FILE,
                        path="test.txt",
                        content="Hello, World!",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)
            engine.tick()

            # Check file was created
            test_file = workdir / "test.txt"
            assert test_file.exists()
            assert test_file.read_text() == "Hello, World!"

    def test_delete_file_action(self):
        """Test delete_file action."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create file first
            test_file = workdir / "to_delete.txt"
            test_file.write_text("Delete me")

            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.DELETE_FILE,
                        path="to_delete.txt",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)
            engine.tick()

            assert not test_file.exists()

    def test_condition_trigger(self):
        """Test condition-based trigger."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(
                        type=EventTriggerType.CONDITION,
                        condition="len(files_changed) > 0",
                    ),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="File changed!",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            # First tick - condition not met
            fired = engine.tick()
            assert len(fired) == 0

            # Record file change
            engine.record_file_change("src/main.py")

            # Second tick - condition met
            fired = engine.tick()
            assert len(fired) == 1

    def test_agent_action_trigger(self):
        """Test agent action trigger."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(
                        type=EventTriggerType.AGENT_ACTION,
                        action="write_file",
                    ),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="You wrote a file!",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            # First tick - no action yet
            fired = engine.tick()
            assert len(fired) == 0

            # Record agent action
            engine.record_agent_action("write_file", {"path": "test.py"})

            # Second tick - action recorded
            fired = engine.tick()
            assert len(fired) == 1

    def test_gate_result_trigger(self):
        """Test gate result trigger."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(
                        type=EventTriggerType.GATE_RESULT,
                        gate="tests",
                        result="fail",
                    ),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Tests failed!",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            # First tick - no gate result yet
            fired = engine.tick()
            assert len(fired) == 0

            # Record gate result
            engine.record_gate_result("tests", False)

            # Second tick - gate result recorded
            fired = engine.tick()
            assert len(fired) == 1

    def test_event_dependencies(self):
        """Test event dependencies."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="First",
                    ),
                ),
                ScenarioEvent(
                    id="evt-2",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Second",
                    ),
                    depends_on=["evt-1"],
                ),
            ]

            engine = EventEngine(events, ctx)

            # Both events can fire in the same tick because dependencies are
            # checked within the tick - evt-1 fires first, then evt-2's
            # dependency is satisfied
            fired = engine.tick()

            # Both should fire (evt-1 fires first, then evt-2 in same tick)
            assert len(fired) == 2
            assert fired[0].event.id == "evt-1"
            assert fired[1].event.id == "evt-2"

            # Both events should be fired
            assert engine.instances["evt-1"].state == EventState.FIRED
            assert engine.instances["evt-2"].state == EventState.FIRED

    def test_skip_if_condition(self):
        """Test skip_if condition."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )
            ctx.variables["skip_event"] = True

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Should be skipped",
                    ),
                    skip_if="variables.get('skip_event', False)",
                ),
            ]

            engine = EventEngine(events, ctx)
            engine.tick()

            assert engine.instances["evt-1"].state == EventState.SKIPPED

    def test_pending_messages(self):
        """Test getting pending messages."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Hello from event!",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)
            engine.tick()

            messages = engine.get_pending_messages()
            assert len(messages) == 1
            assert messages[0]["content"] == "Hello from event!"

            # Should be empty after getting
            messages = engine.get_pending_messages()
            assert len(messages) == 0

    def test_engine_status(self):
        """Test getting engine status."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Test",
                    ),
                ),
                ScenarioEvent(
                    id="evt-2",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT10M"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Later",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            status = engine.get_status()
            assert status["total_events"] == 2
            assert status["pending"] == 2
            assert status["fired"] == 0

            engine.tick()

            status = engine.get_status()
            assert status["fired"] == 1
            assert status["pending"] == 1

    def test_is_complete(self):
        """Test checking if all events processed."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            ctx = EventContext(
                workdir=workdir,
                scenario_id="test",
                start_time=datetime.now(),
            )

            events = [
                ScenarioEvent(
                    id="evt-1",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Test",
                    ),
                ),
            ]

            engine = EventEngine(events, ctx)

            assert not engine.is_complete()

            engine.tick()

            assert engine.is_complete()
