"""
Scenario Executor for CyntraBench.

Orchestrates the execution of benchmark scenarios:
1. Universe setup (workspace preparation)
2. Agent execution (sending prompts, receiving responses)
3. Event processing (dynamic scenario events)
4. Validation (running validators on results)
5. Trajectory recording (capturing execution trace)
"""

from __future__ import annotations

import tempfile
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any, Protocol

import structlog

from cyntra.eval.bench.events import EventContext, EventEngine
from cyntra.eval.bench.schema import (
    Difficulty,
    Domain,
    Scenario,
    ScenarioResult,
    ValidatorResult,
)
from cyntra.eval.bench.scoring import BenchmarkScorer, ScenarioMetadata, ScoringConfig
from cyntra.eval.bench.trajectory import TrajectoryRecorder
from cyntra.eval.bench.validators import ValidatorContext, run_validators

if TYPE_CHECKING:
    from cyntra.eval.bench.universes import UniverseGenerator

logger = structlog.get_logger()


class AgentInterface(Protocol):
    """Protocol for agent execution interface."""

    def send_message(self, content: str, role: str = "user") -> str:
        """Send a message and get response."""
        ...

    def get_tool_calls(self) -> list[dict[str, Any]]:
        """Get tool calls from last response."""
        ...

    def get_tokens_used(self) -> int:
        """Get total tokens used."""
        ...

    def get_cost_usd(self) -> float:
        """Get total cost in USD."""
        ...


@dataclass
class ExecutorConfig:
    """Configuration for scenario execution."""

    # Timing
    timeout_seconds: int = 1800  # 30 minutes default
    tick_interval_seconds: float = 1.0
    time_acceleration: float = 1.0  # 1.0 = real time, 60.0 = 1 min = 1 hour sim

    # Execution
    max_agent_turns: int = 50
    max_tool_calls: int = 200
    allow_file_writes: bool = True

    # Validation
    run_validators_on_completion: bool = True
    run_validators_on_timeout: bool = True

    # Recording
    record_trajectory: bool = True
    save_workspace: bool = True


@dataclass
class ExecutionState:
    """Tracks execution state during a scenario run."""

    scenario: Scenario
    workdir: Path
    start_time: datetime = field(default_factory=datetime.now)
    end_time: datetime | None = None

    # Counters
    agent_turns: int = 0
    tool_calls: int = 0
    tokens_used: int = 0
    cost_usd: float = 0.0

    # Status
    completed: bool = False
    timed_out: bool = False
    error: str | None = None

    # Results
    validator_results: list[ValidatorResult] = field(default_factory=list)
    final_score: float = 0.0
    passed: bool = False


class ScenarioExecutor:
    """
    Executes benchmark scenarios against LLM agents.

    The executor manages the complete lifecycle:
    1. Setup workspace with universe generator
    2. Initialize event engine
    3. Run agent execution loop
    4. Process events on each tick
    5. Run validators on completion
    6. Generate results and trajectory
    """

    def __init__(
        self,
        config: ExecutorConfig | None = None,
        scorer: BenchmarkScorer | None = None,
    ):
        """
        Initialize executor.

        Args:
            config: Execution configuration.
            scorer: Scorer for computing final scores.
        """
        self.config = config or ExecutorConfig()
        self.scorer = scorer or BenchmarkScorer()

    def execute(
        self,
        scenario: Scenario,
        agent: AgentInterface,
        workdir: Path | None = None,
        universe_generator: "UniverseGenerator | None" = None,
    ) -> ScenarioResult:
        """
        Execute a scenario against an agent.

        Args:
            scenario: The scenario to execute.
            agent: Agent interface for execution.
            workdir: Working directory (created if not provided).
            universe_generator: Generator for workspace setup.

        Returns:
            Result of scenario execution.
        """
        # Setup workspace
        if workdir is None:
            temp_dir = tempfile.mkdtemp(prefix=f"cyntra_bench_{scenario.id}_")
            workdir = Path(temp_dir)
        else:
            workdir.mkdir(parents=True, exist_ok=True)

        # Initialize state
        state = ExecutionState(
            scenario=scenario,
            workdir=workdir,
        )

        # Initialize trajectory recorder
        recorder = None
        if self.config.record_trajectory:
            recorder = TrajectoryRecorder(
                scenario_id=scenario.id,
                agent_id="benchmark_agent",
                run_id=f"run_{int(time.time())}",
            )
            recorder.start()

        # Setup workspace with universe
        if universe_generator:
            try:
                universe_generator.generate(workdir)
                logger.info("universe_generated", workdir=str(workdir))
            except Exception as e:
                logger.error("universe_generation_failed", error=str(e))
                state.error = f"Universe generation failed: {e}"

        # Initialize event engine
        event_context = EventContext(
            workdir=workdir,
            scenario_id=scenario.id,
            start_time=state.start_time,
        )
        event_engine = EventEngine(scenario.events, event_context)

        # Run initial events (time=0)
        self._process_events(event_engine, recorder)

        try:
            # Main execution loop
            self._run_execution_loop(
                state=state,
                agent=agent,
                event_engine=event_engine,
                recorder=recorder,
            )

        except Exception as e:
            state.error = str(e)
            logger.error("execution_error", error=str(e))

        finally:
            state.end_time = datetime.now()

        # Run validators
        if (self.config.run_validators_on_completion and state.completed) or \
           (self.config.run_validators_on_timeout and state.timed_out):
            state.validator_results = self._run_validators(scenario, workdir, recorder)

        # Compute final score
        state.final_score, state.passed = self._compute_score(scenario, state)

        # Finish trajectory
        if recorder:
            trajectory = recorder.finish(
                success=state.passed,
                score=state.final_score,
                metadata={
                    "timed_out": state.timed_out,
                    "error": state.error,
                },
            )
            if self.config.save_workspace:
                from cyntra.eval.bench.trajectory import save_trajectory
                save_trajectory(trajectory, workdir / "trajectory.json")

        # Build result
        return ScenarioResult(
            scenario_id=scenario.id,
            passed=state.passed,
            score=state.final_score,
            time_seconds=(state.end_time - state.start_time).total_seconds(),
            tokens_used=state.tokens_used,
            cost_usd=state.cost_usd,
            validator_results=state.validator_results,
            events_executed=event_engine.fired_events,
            error=state.error,
        )

    def _run_execution_loop(
        self,
        state: ExecutionState,
        agent: AgentInterface,
        event_engine: EventEngine,
        recorder: TrajectoryRecorder | None,
    ) -> None:
        """Run the main agent execution loop."""
        scenario = state.scenario
        timeout = timedelta(seconds=min(
            self.config.timeout_seconds,
            scenario.timeout_minutes * 60,
        ))

        # Send initial task prompt
        task_prompt = scenario.task.prompt
        if scenario.task.hints:
            task_prompt += "\n\nHints:\n" + "\n".join(f"- {h}" for h in scenario.task.hints)

        if recorder:
            recorder.record_message(task_prompt, role="user")

        response = agent.send_message(task_prompt)
        state.agent_turns += 1

        if recorder:
            recorder.record_message(response, role="assistant")

        # Main loop
        while True:
            elapsed = datetime.now() - state.start_time

            # Check timeout
            if elapsed > timeout:
                state.timed_out = True
                logger.info("execution_timeout", elapsed=elapsed.total_seconds())
                break

            # Check turn limit
            if state.agent_turns >= self.config.max_agent_turns:
                state.completed = True
                logger.info("max_turns_reached", turns=state.agent_turns)
                break

            # Check tool call limit
            if state.tool_calls >= self.config.max_tool_calls:
                state.completed = True
                logger.info("max_tool_calls_reached", calls=state.tool_calls)
                break

            # Process tool calls
            tool_calls = agent.get_tool_calls()
            if tool_calls:
                for call in tool_calls:
                    state.tool_calls += 1
                    event_engine.record_agent_action(
                        call.get("tool", "unknown"),
                        call.get("args", {}),
                    )

                    if recorder:
                        recorder.record_tool_call(
                            call.get("tool", "unknown"),
                            call.get("args", {}),
                        )

                    # Check for file operations
                    tool_name = call.get("tool", "")
                    if tool_name in ("write_file", "edit", "create"):
                        path = call.get("args", {}).get("path", "")
                        if path:
                            event_engine.record_file_change(path)
                            if recorder:
                                recorder.record_file_operation(path, "write")

            # Advance simulation time
            sim_advance = timedelta(
                seconds=self.config.tick_interval_seconds * self.config.time_acceleration
            )
            if recorder:
                recorder.advance_time(sim_advance)

            # Process events
            fired_events = self._process_events(event_engine, recorder)

            # Check for pending messages from events
            pending_messages = event_engine.get_pending_messages()
            if pending_messages:
                for msg in pending_messages:
                    if recorder:
                        recorder.record_message(msg["content"], role=msg["type"])

                    response = agent.send_message(msg["content"], role=msg["type"])
                    state.agent_turns += 1

                    if recorder:
                        recorder.record_message(response, role="assistant")

            # Check for pending gates
            pending_gates = event_engine.get_pending_gates()
            for gate in pending_gates:
                # Run specific validator
                passed = self._run_single_gate(scenario, state.workdir, gate)
                event_engine.record_gate_result(gate, passed)

            # Check if agent seems done (heuristic)
            if not tool_calls and not pending_messages:
                # Agent might be done - check if they indicated completion
                if self._check_completion_signal(response):
                    state.completed = True
                    logger.info("agent_completed")
                    break

            # Update token/cost tracking
            state.tokens_used = agent.get_tokens_used()
            state.cost_usd = agent.get_cost_usd()

            # Small delay between ticks
            time.sleep(self.config.tick_interval_seconds)

    def _process_events(
        self,
        event_engine: EventEngine,
        recorder: TrajectoryRecorder | None,
    ) -> list:
        """Process one tick of events."""
        fired = event_engine.tick()

        for instance in fired:
            if recorder:
                recorder.record_event_triggered(
                    instance.event.id,
                    instance.event.trigger.type.value,
                    instance.event.action.type.value,
                )

        return fired

    def _run_validators(
        self,
        scenario: Scenario,
        workdir: Path,
        recorder: TrajectoryRecorder | None,
    ) -> list[ValidatorResult]:
        """Run all validators for the scenario."""
        ctx = ValidatorContext(
            workdir=workdir,
            scenario_id=scenario.id,
        )

        results = run_validators(scenario.validation.validators, ctx)

        if recorder:
            for result in results:
                recorder.record_validator_run(
                    result.validator_name,
                    passed=result.passed,
                    score=result.score,
                    message=result.message,
                )

        return results

    def _run_single_gate(
        self,
        scenario: Scenario,
        workdir: Path,
        gate_name: str,
    ) -> bool:
        """Run a single validator gate."""
        ctx = ValidatorContext(
            workdir=workdir,
            scenario_id=scenario.id,
        )

        for validator_config in scenario.validation.validators:
            if validator_config.name == gate_name:
                results = run_validators([validator_config], ctx)
                return results[0].passed if results else False

        return False

    def _compute_score(
        self,
        scenario: Scenario,
        state: ExecutionState,
    ) -> tuple[float, bool]:
        """Compute final score from validator results."""
        if not state.validator_results:
            return 0.0, False

        # Compute weighted score
        total_weight = sum(
            v.weight for v in scenario.validation.validators
        )

        if total_weight == 0:
            return 0.0, False

        weighted_score = 0.0
        for i, result in enumerate(state.validator_results):
            if i < len(scenario.validation.validators):
                weight = scenario.validation.validators[i].weight
                weighted_score += result.score * weight

        final_score = weighted_score / total_weight

        # Check passing threshold
        passed = final_score >= scenario.validation.passing_threshold

        # Apply time penalty for timeout
        if state.timed_out:
            final_score *= 0.8  # 20% penalty for timeout

        return final_score, passed

    def _check_completion_signal(self, response: str) -> bool:
        """Check if agent response indicates completion."""
        completion_phrases = [
            "task complete",
            "task is complete",
            "i have completed",
            "finished the task",
            "all done",
            "implementation complete",
        ]

        response_lower = response.lower()
        return any(phrase in response_lower for phrase in completion_phrases)


class BatchExecutor:
    """Executes multiple scenarios in batch."""

    def __init__(
        self,
        executor: ScenarioExecutor | None = None,
        max_parallel: int = 1,
    ):
        """
        Initialize batch executor.

        Args:
            executor: Scenario executor to use.
            max_parallel: Maximum parallel executions (1 = sequential).
        """
        self.executor = executor or ScenarioExecutor()
        self.max_parallel = max_parallel

    def execute_batch(
        self,
        scenarios: list[Scenario],
        agent_factory: callable,
        workdir_base: Path | None = None,
    ) -> list[ScenarioResult]:
        """
        Execute a batch of scenarios.

        Args:
            scenarios: List of scenarios to execute.
            agent_factory: Factory function to create agent instances.
            workdir_base: Base directory for workspaces.

        Returns:
            List of results in same order as scenarios.
        """
        results = []
        workdir_base = workdir_base or Path(tempfile.mkdtemp(prefix="cyntra_batch_"))

        for i, scenario in enumerate(scenarios):
            logger.info(
                "executing_scenario",
                index=i + 1,
                total=len(scenarios),
                scenario_id=scenario.id,
            )

            workdir = workdir_base / scenario.id

            try:
                agent = agent_factory()
                result = self.executor.execute(
                    scenario=scenario,
                    agent=agent,
                    workdir=workdir,
                )
                results.append(result)

            except Exception as e:
                logger.error(
                    "scenario_failed",
                    scenario_id=scenario.id,
                    error=str(e),
                )
                results.append(ScenarioResult(
                    scenario_id=scenario.id,
                    passed=False,
                    score=0.0,
                    time_seconds=0.0,
                    error=str(e),
                ))

        return results

    def execute_suite(
        self,
        suite_name: str,
        scenarios_dir: Path,
        agent_factory: callable,
        workdir_base: Path | None = None,
    ) -> tuple[list[ScenarioResult], dict[str, Any]]:
        """
        Execute a named scenario suite.

        Args:
            suite_name: Name of the suite.
            scenarios_dir: Directory containing scenario YAML files.
            agent_factory: Factory function to create agent instances.
            workdir_base: Base directory for workspaces.

        Returns:
            Tuple of (results list, summary dict).
        """
        from cyntra.eval.bench.loader import load_scenarios_from_dir

        scenarios = load_scenarios_from_dir(scenarios_dir)

        if not scenarios:
            logger.warning("no_scenarios_found", dir=str(scenarios_dir))
            return [], {"error": "No scenarios found"}

        results = self.execute_batch(
            scenarios=scenarios,
            agent_factory=agent_factory,
            workdir_base=workdir_base,
        )

        # Generate summary
        passed = sum(1 for r in results if r.passed)
        total = len(results)
        avg_score = sum(r.score for r in results) / total if total > 0 else 0

        summary = {
            "suite": suite_name,
            "total_scenarios": total,
            "passed": passed,
            "failed": total - passed,
            "pass_rate": passed / total if total > 0 else 0,
            "average_score": avg_score,
            "total_time_seconds": sum(r.time_seconds for r in results),
            "total_tokens": sum(r.tokens_used for r in results),
            "total_cost_usd": sum(r.cost_usd for r in results),
        }

        return results, summary
