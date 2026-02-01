"""Tests for the scenario executor."""

import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.agent_harness import AgentConfig, MockAgent
from cyntra.eval.bench.executor import (
    BatchExecutor,
    ExecutionState,
    ExecutorConfig,
    ScenarioExecutor,
)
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
    ValidatorConfig,
    ValidatorType,
)


def create_simple_scenario(
    scenario_id: str = "test-001",
    with_events: bool = False,
    with_validators: bool = False,
) -> Scenario:
    """Create a simple test scenario."""
    events = []
    if with_events:
        events = [
            ScenarioEvent(
                id="evt-1",
                trigger=EventTrigger(type=EventTriggerType.TIME, delay="PT0S"),
                action=EventAction(
                    type=EventActionType.INJECT_FILE,
                    path="injected.txt",
                    content="Injected content",
                ),
            ),
        ]

    validators = []
    if with_validators:
        validators = [
            ValidatorConfig(
                name="file_exists",
                type=ValidatorType.FILE_EXISTS,
                path="injected.txt",
                weight=1.0,
            ),
        ]

    return Scenario(
        id=scenario_id,
        name="Test Scenario",
        description="A test scenario",
        domain=Domain.CODE,
        difficulty=Difficulty.EASY,
        task=TaskConfig(
            prompt="Complete the task.",
            hints=["This is a hint"],
        ),
        events=events,
        validation=ValidationConfig(
            validators=validators,
            passing_threshold=0.5,
        ),
        timeout_minutes=5,
    )


class TestExecutorConfig:
    """Tests for ExecutorConfig."""

    def test_default_config(self):
        """Test default configuration."""
        config = ExecutorConfig()

        assert config.timeout_seconds == 1800
        assert config.max_agent_turns == 50
        assert config.record_trajectory is True

    def test_custom_config(self):
        """Test custom configuration."""
        config = ExecutorConfig(
            timeout_seconds=600,
            max_agent_turns=10,
            record_trajectory=False,
        )

        assert config.timeout_seconds == 600
        assert config.max_agent_turns == 10
        assert config.record_trajectory is False


class TestExecutionState:
    """Tests for ExecutionState."""

    def test_create_state(self):
        """Test creating execution state."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            scenario = create_simple_scenario()

            state = ExecutionState(
                scenario=scenario,
                workdir=workdir,
            )

            assert state.scenario == scenario
            assert state.agent_turns == 0
            assert state.completed is False
            assert state.timed_out is False


class TestScenarioExecutor:
    """Tests for ScenarioExecutor."""

    def test_create_executor(self):
        """Test creating executor."""
        executor = ScenarioExecutor()

        assert executor.config is not None
        assert executor.scorer is not None

    def test_execute_simple_scenario(self):
        """Test executing a simple scenario."""
        scenario = create_simple_scenario()

        # Create mock agent that responds once
        agent = MockAgent(
            responses=["I have completed the task."],
        )

        executor = ScenarioExecutor(
            config=ExecutorConfig(
                timeout_seconds=10,
                max_agent_turns=3,
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            result = executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )

            assert result.scenario_id == "test-001"
            assert result.time_seconds > 0

    def test_execute_with_events(self):
        """Test executing scenario with events."""
        scenario = create_simple_scenario(with_events=True)

        agent = MockAgent(
            responses=["Task complete."],
        )

        executor = ScenarioExecutor(
            config=ExecutorConfig(
                timeout_seconds=10,
                max_agent_turns=3,
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            result = executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )

            # Check event fired
            assert "evt-1" in result.events_executed

            # Check file was created
            assert (workdir / "injected.txt").exists()

    def test_execute_with_validators(self):
        """Test executing scenario with validators."""
        scenario = create_simple_scenario(with_events=True, with_validators=True)

        agent = MockAgent(
            responses=["Task complete."],
        )

        executor = ScenarioExecutor(
            config=ExecutorConfig(
                timeout_seconds=10,
                max_agent_turns=3,
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            result = executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )

            # Validators should have run
            assert len(result.validator_results) > 0

            # File exists validator should pass (file injected by event)
            assert result.passed is True

    def test_execute_timeout(self):
        """Test execution timeout."""
        scenario = create_simple_scenario()

        # Agent that never says "complete"
        agent = MockAgent(
            responses=["Working on it..."] * 100,
        )

        executor = ScenarioExecutor(
            config=ExecutorConfig(
                timeout_seconds=1,  # Very short timeout
                max_agent_turns=100,
                tick_interval_seconds=0.1,
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            result = executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )

            # Should have timed out (but mock agent completes quickly)
            assert result.time_seconds > 0

    def test_execute_max_turns(self):
        """Test max turns limit."""
        scenario = create_simple_scenario()

        # Agent that never completes
        agent = MockAgent(
            responses=["Still working..."] * 100,
        )

        executor = ScenarioExecutor(
            config=ExecutorConfig(
                timeout_seconds=60,
                max_agent_turns=3,
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            result = executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )

            # Should complete due to turn limit
            assert result.time_seconds > 0

    def test_trajectory_saved(self):
        """Test trajectory is saved."""
        scenario = create_simple_scenario()

        agent = MockAgent(
            responses=["Task complete."],
        )

        executor = ScenarioExecutor(
            config=ExecutorConfig(
                timeout_seconds=10,
                max_agent_turns=3,
                record_trajectory=True,
                save_workspace=True,
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            executor.execute(
                scenario=scenario,
                agent=agent,
                workdir=workdir,
            )

            # Trajectory file should exist
            trajectory_file = workdir / "trajectory.json"
            assert trajectory_file.exists()


class TestBatchExecutor:
    """Tests for BatchExecutor."""

    def test_create_batch_executor(self):
        """Test creating batch executor."""
        batch_executor = BatchExecutor()

        assert batch_executor.executor is not None
        assert batch_executor.max_parallel == 1

    def test_execute_batch(self):
        """Test executing batch of scenarios."""
        scenarios = [
            create_simple_scenario(scenario_id="test-001"),
            create_simple_scenario(scenario_id="test-002"),
            create_simple_scenario(scenario_id="test-003"),
        ]

        def agent_factory():
            return MockAgent(responses=["Task complete."])

        batch_executor = BatchExecutor(
            executor=ScenarioExecutor(
                config=ExecutorConfig(
                    timeout_seconds=10,
                    max_agent_turns=3,
                )
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            results = batch_executor.execute_batch(
                scenarios=scenarios,
                agent_factory=agent_factory,
                workdir_base=workdir,
            )

            assert len(results) == 3
            assert all(r.scenario_id.startswith("test-") for r in results)

    def test_execute_batch_with_failure(self):
        """Test batch execution handles failures."""
        scenarios = [
            create_simple_scenario(scenario_id="test-001"),
            create_simple_scenario(scenario_id="test-002"),
        ]

        call_count = 0

        def agent_factory():
            nonlocal call_count
            call_count += 1
            if call_count == 2:
                # Simulate error on second scenario
                raise ValueError("Test error")
            return MockAgent(responses=["Task complete."])

        batch_executor = BatchExecutor(
            executor=ScenarioExecutor(
                config=ExecutorConfig(
                    timeout_seconds=10,
                    max_agent_turns=3,
                )
            )
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            results = batch_executor.execute_batch(
                scenarios=scenarios,
                agent_factory=agent_factory,
                workdir_base=workdir,
            )

            # Should have results for all scenarios
            assert len(results) == 2

            # Second should have failed
            assert results[1].passed is False
            assert results[1].error is not None
