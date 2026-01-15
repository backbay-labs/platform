"""
Scenario Runner.

Integrates all event engine components to run complete benchmark scenarios:
- Event processing with triggers and actions
- Time acceleration
- Validation
- Result collection
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.eval.bench.schema import (
    Scenario,
    ScenarioResult,
    ValidatorResult,
)
from cyntra.eval.bench.validators import ValidatorContext, run_validators
from cyntra.eval.scenarios.event_processor import EventProcessor, EventState
from cyntra.eval.scenarios.simulation_clock import SimulationClock, TimeAccelerator

logger = structlog.get_logger()


@dataclass
class ScenarioRunConfig:
    """Configuration for a scenario run."""

    # Working directory
    workdir: Path

    # Time settings
    acceleration: float = 1.0
    tick_duration_seconds: float = 1.0
    max_real_minutes: float | None = None

    # Callbacks
    on_user_message: Callable[[str], None] | None = None
    on_gate_trigger: Callable[[str], bool] | None = None

    # Output
    output_dir: Path | None = None
    save_trajectory: bool = True


@dataclass
class ScenarioRunResult:
    """Complete result from running a scenario."""

    scenario_id: str
    passed: bool
    score: float

    # Timing
    simulation_time_seconds: float
    real_time_seconds: float
    effective_acceleration: float

    # Events
    events_total: int
    events_completed: int
    events_skipped: int
    events_failed: int
    events_executed: list[str] = field(default_factory=list)

    # Validation
    validator_results: list[ValidatorResult] = field(default_factory=list)

    # Trajectory (event log)
    trajectory: list[dict[str, Any]] = field(default_factory=list)

    # Errors
    error: str | None = None


class ScenarioRunner:
    """
    Runs benchmark scenarios with event processing.

    Coordinates:
    - Scenario setup
    - Event processing with time acceleration
    - Trigger evaluation
    - Action execution
    - Validation
    - Result collection

    Example:
        runner = ScenarioRunner(scenario, config)
        result = runner.run()

        if result.passed:
            print(f"Score: {result.score}")
    """

    def __init__(self, scenario: Scenario, config: ScenarioRunConfig):
        """
        Initialize scenario runner.

        Args:
            scenario: The scenario to run.
            config: Run configuration.
        """
        self.scenario = scenario
        self.config = config
        self.workdir = config.workdir

        # Initialize components
        self.event_processor = EventProcessor(
            scenario,
            workdir=config.workdir,
            time_increment=timedelta(seconds=config.tick_duration_seconds),
            real_time_ratio=config.acceleration,
        )

        self.accelerator = TimeAccelerator(
            acceleration=config.acceleration,
            tick_duration=timedelta(seconds=config.tick_duration_seconds),
            max_real_duration=(
                timedelta(minutes=config.max_real_minutes)
                if config.max_real_minutes
                else None
            ),
            max_simulation_duration=timedelta(minutes=scenario.timeout_minutes),
        )

        # Wire up callbacks
        self.event_processor.on_user_message = config.on_user_message
        self.event_processor.on_gate_trigger = config.on_gate_trigger
        self.event_processor.on_file_write = self._on_file_write

        # State
        self.start_time: datetime | None = None
        self.end_time: datetime | None = None

    def run(self) -> ScenarioRunResult:
        """
        Run the scenario and return results.

        Returns:
            Complete scenario run result with score and details.
        """
        logger.info(
            "scenario_run_started",
            scenario_id=self.scenario.id,
            acceleration=self.config.acceleration,
        )

        self.start_time = datetime.now()

        try:
            # Initialize event processor
            self.event_processor.initialize()

            # Run with time acceleration
            stats = self.accelerator.run_until_complete(
                is_complete=self._is_complete,
                on_tick=self._on_tick,
            )

            self.end_time = datetime.now()

            # Get event processor results
            event_results = self.event_processor.get_results()

            # Run validation
            validation_results = self._run_validation()

            # Calculate score
            score = self._calculate_score(validation_results)
            passed = score >= self.scenario.validation.passing_threshold

            # Build result
            result = ScenarioRunResult(
                scenario_id=self.scenario.id,
                passed=passed,
                score=score,
                simulation_time_seconds=stats["simulation_time_seconds"],
                real_time_seconds=stats["real_time_seconds"],
                effective_acceleration=stats["effective_acceleration"],
                events_total=event_results["events_total"],
                events_completed=event_results["events_completed"],
                events_skipped=event_results["events_skipped"],
                events_failed=event_results["events_failed"],
                events_executed=[
                    e["event_id"] for e in event_results["event_log"]
                    if e["state"] == "completed"
                ],
                validator_results=validation_results,
                trajectory=event_results["event_log"],
            )

            # Save results if output dir configured
            if self.config.output_dir:
                self._save_results(result)

            logger.info(
                "scenario_run_completed",
                scenario_id=self.scenario.id,
                passed=passed,
                score=score,
                simulation_seconds=stats["simulation_time_seconds"],
            )

            return result

        except Exception as e:
            logger.error(
                "scenario_run_failed",
                scenario_id=self.scenario.id,
                error=str(e),
            )

            self.end_time = datetime.now()
            real_time = (self.end_time - self.start_time).total_seconds()

            return ScenarioRunResult(
                scenario_id=self.scenario.id,
                passed=False,
                score=0.0,
                simulation_time_seconds=self.event_processor.simulation_time.total_seconds(),
                real_time_seconds=real_time,
                effective_acceleration=0.0,
                events_total=len(self.scenario.events),
                events_completed=0,
                events_skipped=0,
                events_failed=0,
                error=str(e),
            )

    def _is_complete(self) -> bool:
        """Check if scenario execution is complete."""
        return self.event_processor.is_complete()

    def _on_tick(self, clock: SimulationClock) -> None:
        """Called on each simulation tick."""
        # Process events
        executed = self.event_processor.tick()

        # Log significant events
        for event in executed:
            if event.state == EventState.COMPLETED:
                logger.debug(
                    "event_executed",
                    event_id=event.event_id,
                    time=clock.format_time(),
                )

    def _on_file_write(self, path: Path, content: str) -> None:
        """Track file modifications."""
        rel_path = str(path.relative_to(self.workdir))
        self.event_processor.record_file_modification(rel_path)

    def _run_validation(self) -> list[ValidatorResult]:
        """Run validators and return results."""
        if not self.scenario.validation.validators:
            return []

        ctx = ValidatorContext(
            workdir=self.workdir,
            scenario_id=self.scenario.id,
            events_executed=[
                e.event_id
                for e in self.event_processor.event_log
                if e.state == EventState.COMPLETED
            ],
            runtime_state=self.event_processor.runtime_context,
            trajectory=[
                {
                    "event_id": e.event_id,
                    "time": e.simulation_time.total_seconds(),
                    "action": e.action_type,
                }
                for e in self.event_processor.event_log
            ],
        )

        return run_validators(
            self.scenario.validation.validators,
            ctx,
        )

    def _calculate_score(self, validation_results: list[ValidatorResult]) -> float:
        """Calculate weighted score from validation results."""
        if not validation_results:
            return 1.0 if self.event_processor.is_complete() else 0.0

        total_weight = 0.0
        weighted_sum = 0.0

        for result in validation_results:
            # Find weight from config
            weight = 1.0
            for validator_config in self.scenario.validation.validators:
                if validator_config.name == result.validator_name:
                    weight = validator_config.weight
                    break

            total_weight += weight
            weighted_sum += result.score * weight

        if total_weight == 0:
            return 0.0

        return weighted_sum / total_weight

    def _save_results(self, result: ScenarioRunResult) -> None:
        """Save results to output directory."""
        output_dir = self.config.output_dir
        if not output_dir:
            return

        output_dir.mkdir(parents=True, exist_ok=True)

        # Save main result
        result_file = output_dir / "result.json"
        result_dict = {
            "scenario_id": result.scenario_id,
            "passed": result.passed,
            "score": result.score,
            "simulation_time_seconds": result.simulation_time_seconds,
            "real_time_seconds": result.real_time_seconds,
            "effective_acceleration": result.effective_acceleration,
            "events_total": result.events_total,
            "events_completed": result.events_completed,
            "events_skipped": result.events_skipped,
            "events_failed": result.events_failed,
            "events_executed": result.events_executed,
            "validator_results": [
                {
                    "name": r.validator_name,
                    "passed": r.passed,
                    "score": r.score,
                    "message": r.message,
                    "duration_ms": r.duration_ms,
                }
                for r in result.validator_results
            ],
            "error": result.error,
        }
        result_file.write_text(json.dumps(result_dict, indent=2))

        # Save trajectory if configured
        if self.config.save_trajectory and result.trajectory:
            trajectory_file = output_dir / "trajectory.json"
            trajectory_file.write_text(json.dumps(result.trajectory, indent=2))

        logger.info("results_saved", output_dir=str(output_dir))


def run_scenario(
    scenario: Scenario,
    workdir: Path,
    *,
    acceleration: float = 1.0,
    max_real_minutes: float | None = None,
    output_dir: Path | None = None,
    on_user_message: Callable[[str], None] | None = None,
    on_gate_trigger: Callable[[str], bool] | None = None,
) -> ScenarioRunResult:
    """
    Convenience function to run a scenario.

    Args:
        scenario: The scenario to run.
        workdir: Working directory.
        acceleration: Time acceleration factor.
        max_real_minutes: Maximum real-world run time.
        output_dir: Directory for results.
        on_user_message: Callback for user messages.
        on_gate_trigger: Callback for gate triggers.

    Returns:
        Scenario run result.
    """
    config = ScenarioRunConfig(
        workdir=workdir,
        acceleration=acceleration,
        max_real_minutes=max_real_minutes,
        output_dir=output_dir,
        on_user_message=on_user_message,
        on_gate_trigger=on_gate_trigger,
    )

    runner = ScenarioRunner(scenario, config)
    return runner.run()
