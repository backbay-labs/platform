"""Tests for the EventProcessor."""

from datetime import timedelta
from pathlib import Path

import pytest

from cyntra.eval.bench.schema import (
    Difficulty,
    Domain,
    EventAction,
    EventActionType,
    EventTrigger,
    EventTriggerType,
    Scenario,
    ScenarioEvent,
    TaskConfig,
    ValidationConfig,
)
from cyntra.eval.scenarios.event_processor import EventProcessor, EventState


@pytest.fixture
def temp_workdir(tmp_path):
    """Create a temporary working directory."""
    return tmp_path


@pytest.fixture
def simple_scenario():
    """Create a simple scenario with time-triggered events."""
    return Scenario(
        id="test-001",
        name="Simple Test Scenario",
        domain=Domain.CODE,
        difficulty=Difficulty.EASY,
        task=TaskConfig(prompt="Do something"),
        events=[
            ScenarioEvent(
                id="event-1",
                trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                action=EventAction(
                    type=EventActionType.USER_MESSAGE,
                    message="Hello, agent!",
                ),
            ),
            ScenarioEvent(
                id="event-2",
                trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT5S"),
                action=EventAction(
                    type=EventActionType.USER_MESSAGE,
                    message="How's it going?",
                ),
            ),
        ],
        validation=ValidationConfig(),
        timeout_minutes=5,
    )


@pytest.fixture
def dependent_scenario():
    """Create a scenario with dependent events."""
    return Scenario(
        id="test-002",
        name="Dependent Events Scenario",
        domain=Domain.CODE,
        difficulty=Difficulty.MEDIUM,
        task=TaskConfig(prompt="Do something"),
        events=[
            ScenarioEvent(
                id="start",
                trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                action=EventAction(
                    type=EventActionType.USER_MESSAGE,
                    message="Start!",
                ),
            ),
            ScenarioEvent(
                id="after-start",
                trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT2S"),
                action=EventAction(
                    type=EventActionType.USER_MESSAGE,
                    message="After start!",
                ),
                depends_on=["start"],
            ),
            ScenarioEvent(
                id="final",
                trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT1S"),
                action=EventAction(
                    type=EventActionType.USER_MESSAGE,
                    message="Final!",
                ),
                depends_on=["after-start"],
            ),
        ],
        validation=ValidationConfig(),
        timeout_minutes=5,
    )


class TestEventProcessor:
    """Tests for EventProcessor."""

    def test_initialization(self, simple_scenario, temp_workdir):
        """Test processor initialization."""
        processor = EventProcessor(simple_scenario, temp_workdir)

        assert processor.scenario.id == "test-001"
        assert processor.simulation_time == timedelta(0)
        assert len(processor.event_states) == 2
        assert all(s == EventState.PENDING for s in processor.event_states.values())

    def test_initialize_schedules_time_events(self, simple_scenario, temp_workdir):
        """Test that initialize() schedules time-triggered events."""
        processor = EventProcessor(simple_scenario, temp_workdir)
        processor.initialize()

        # First event with delay=0 should be scheduled
        assert processor.event_states["event-1"] == EventState.SCHEDULED
        # Second event with delay=5s should also be scheduled
        assert processor.event_states["event-2"] == EventState.SCHEDULED

    def test_tick_processes_due_events(self, simple_scenario, temp_workdir):
        """Test that tick() processes events that are due."""
        messages = []
        processor = EventProcessor(
            simple_scenario,
            temp_workdir,
            time_increment=timedelta(seconds=1),
        )
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        # First tick should process event-1 (delay=0)
        executed = processor.tick()
        assert len(executed) == 1
        assert executed[0].event_id == "event-1"
        assert "Hello" in messages[0]

    def test_tick_respects_timing(self, simple_scenario, temp_workdir):
        """Test that events are processed at correct times."""
        messages = []
        processor = EventProcessor(
            simple_scenario,
            temp_workdir,
            time_increment=timedelta(seconds=1),
        )
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        # Tick for 4 seconds - should only process event-1
        for _ in range(4):
            processor.tick()

        assert len(messages) == 1

        # Tick to 5 seconds - should process event-2
        processor.tick()
        assert len(messages) == 2

    def test_dependency_resolution(self, dependent_scenario, temp_workdir):
        """Test that dependent events wait for dependencies."""
        messages = []
        processor = EventProcessor(
            dependent_scenario,
            temp_workdir,
            time_increment=timedelta(seconds=1),
        )
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        # Only "start" should be scheduled initially
        assert processor.event_states["start"] == EventState.SCHEDULED
        assert processor.event_states["after-start"] == EventState.PENDING
        assert processor.event_states["final"] == EventState.PENDING

        # Process start event
        processor.tick()
        assert "Start" in messages[0]
        assert processor.event_states["start"] == EventState.COMPLETED

        # After-start should now be scheduled
        assert processor.event_states["after-start"] == EventState.SCHEDULED

    def test_is_complete(self, simple_scenario, temp_workdir):
        """Test completion detection."""
        processor = EventProcessor(
            simple_scenario,
            temp_workdir,
            time_increment=timedelta(seconds=1),
        )
        processor.initialize()

        assert not processor.is_complete()

        # Process all events
        for _ in range(10):
            processor.tick()

        assert processor.is_complete()

    def test_get_results(self, simple_scenario, temp_workdir):
        """Test results collection."""
        processor = EventProcessor(
            simple_scenario,
            temp_workdir,
            time_increment=timedelta(seconds=1),
        )
        processor.initialize()

        # Process all events
        for _ in range(10):
            processor.tick()

        results = processor.get_results()

        assert results["scenario_id"] == "test-001"
        assert results["events_total"] == 2
        assert results["events_completed"] == 2
        assert len(results["event_log"]) == 2


class TestFileChangeTrigger:
    """Tests for file_change triggers."""

    def test_file_change_trigger(self, temp_workdir):
        """Test file change trigger fires when file is modified."""
        messages = []
        scenario = Scenario(
            id="test-file",
            name="File Change Test",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,
            task=TaskConfig(prompt="Test"),
            events=[
                ScenarioEvent(
                    id="on-file-change",
                    trigger=EventTrigger(
                        type=EventTriggerType.FILE_CHANGE,
                        path="src/*.py",
                    ),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="File changed!",
                    ),
                ),
            ],
            validation=ValidationConfig(),
            timeout_minutes=5,
        )

        processor = EventProcessor(scenario, temp_workdir)
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        # No messages yet
        processor.tick()
        assert len(messages) == 0

        # Record file modification
        processor.record_file_modification("src/main.py")

        # Now the event should fire
        processor.tick()
        assert len(messages) == 1
        assert "File changed" in messages[0]


class TestGateResultTrigger:
    """Tests for gate_result triggers."""

    def test_gate_pass_trigger(self, temp_workdir):
        """Test gate_result trigger fires on pass."""
        messages = []
        scenario = Scenario(
            id="test-gate",
            name="Gate Result Test",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,
            task=TaskConfig(prompt="Test"),
            events=[
                ScenarioEvent(
                    id="on-gate-pass",
                    trigger=EventTrigger(
                        type=EventTriggerType.GATE_RESULT,
                        gate="pytest",
                        result="pass",
                    ),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Tests passed!",
                    ),
                ),
            ],
            validation=ValidationConfig(),
            timeout_minutes=5,
        )

        processor = EventProcessor(scenario, temp_workdir)
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        # Record gate result
        processor.record_gate_result("pytest", passed=True)

        # Event should fire
        processor.tick()
        assert len(messages) == 1
        assert "passed" in messages[0]


class TestAgentActionTrigger:
    """Tests for agent_action triggers."""

    def test_agent_action_trigger(self, temp_workdir):
        """Test agent_action trigger fires on matching action."""
        messages = []
        scenario = Scenario(
            id="test-action",
            name="Agent Action Test",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,
            task=TaskConfig(prompt="Test"),
            events=[
                ScenarioEvent(
                    id="on-npm-install",
                    trigger=EventTrigger(
                        type=EventTriggerType.AGENT_ACTION,
                        action="npm install *",
                    ),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Installing packages!",
                    ),
                ),
            ],
            validation=ValidationConfig(),
            timeout_minutes=5,
        )

        processor = EventProcessor(scenario, temp_workdir)
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        # Record matching action
        processor.record_agent_action("npm install lodash")

        # Event should be scheduled and fire
        processor.tick()
        assert len(messages) == 1
        assert "Installing" in messages[0]


class TestSkipConditions:
    """Tests for skip_if and only_if conditions."""

    def test_skip_if_skips_event(self, temp_workdir):
        """Test skip_if prevents event execution."""
        messages = []
        scenario = Scenario(
            id="test-skip",
            name="Skip If Test",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,
            task=TaskConfig(prompt="Test"),
            events=[
                ScenarioEvent(
                    id="conditional",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Should not appear",
                    ),
                    skip_if="True",  # Always skip
                ),
            ],
            validation=ValidationConfig(),
            timeout_minutes=5,
        )

        processor = EventProcessor(scenario, temp_workdir)
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        processor.tick()

        # Event should be skipped
        assert len(messages) == 0
        assert processor.event_states["conditional"] == EventState.SKIPPED

    def test_only_if_blocks_event(self, temp_workdir):
        """Test only_if blocks event when condition is False."""
        messages = []
        scenario = Scenario(
            id="test-only",
            name="Only If Test",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,
            task=TaskConfig(prompt="Test"),
            events=[
                ScenarioEvent(
                    id="conditional",
                    trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                    action=EventAction(
                        type=EventActionType.USER_MESSAGE,
                        message="Should not appear",
                    ),
                    only_if="False",  # Never execute
                ),
            ],
            validation=ValidationConfig(),
            timeout_minutes=5,
        )

        processor = EventProcessor(scenario, temp_workdir)
        processor.on_user_message = lambda m: messages.append(m)
        processor.initialize()

        processor.tick()

        # Event should be skipped
        assert len(messages) == 0
        assert processor.event_states["conditional"] == EventState.SKIPPED
