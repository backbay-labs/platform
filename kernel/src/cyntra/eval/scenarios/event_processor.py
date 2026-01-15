"""
Event Processor for Dynamic Scenario Execution.

Processes scenario events in a discrete time simulation, managing:
- Event scheduling and priority queuing
- Trigger evaluation
- Action execution
- Dependency resolution (DAG)
- Event logging
"""

from __future__ import annotations

import heapq
from dataclasses import dataclass, field
from datetime import timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.eval.bench.schema import (
    EventTriggerType,
    Scenario,
    ScenarioEvent,
    parse_iso_duration,
)

logger = structlog.get_logger()


class EventState(str, Enum):
    """State of an event in the execution lifecycle."""

    PENDING = "pending"
    SCHEDULED = "scheduled"
    EXECUTING = "executing"
    COMPLETED = "completed"
    SKIPPED = "skipped"
    FAILED = "failed"


@dataclass(order=True)
class ScheduledEvent:
    """An event scheduled for execution at a specific simulation time."""

    scheduled_time: timedelta
    event: ScenarioEvent = field(compare=False)
    attempt: int = field(default=1, compare=False)


@dataclass
class ExecutedEvent:
    """Record of an executed event."""

    event_id: str
    simulation_time: timedelta
    real_time_ms: int
    action_type: str
    state: EventState
    result: dict[str, Any] = field(default_factory=dict)
    error: str | None = None


class EventProcessor:
    """
    Processes scenario events in a discrete time simulation.

    The processor manages event scheduling, trigger evaluation, action execution,
    and dependency resolution. Events are processed in a priority queue ordered
    by scheduled time.

    Example:
        processor = EventProcessor(scenario, workdir)
        processor.initialize()

        while not processor.is_complete():
            processor.tick()

        results = processor.get_results()
    """

    def __init__(
        self,
        scenario: Scenario,
        workdir: Path,
        *,
        time_increment: timedelta = timedelta(seconds=1),
        real_time_ratio: float = 1.0,
    ):
        """
        Initialize the event processor.

        Args:
            scenario: The scenario to execute.
            workdir: Working directory for file operations.
            time_increment: Simulation time step.
            real_time_ratio: Ratio of simulation to real time (60.0 = 60x acceleration).
        """
        self.scenario = scenario
        self.workdir = workdir
        self.time_increment = time_increment
        self.real_time_ratio = real_time_ratio

        # State
        self.simulation_time = timedelta(0)
        self.event_queue: list[ScheduledEvent] = []
        self.event_log: list[ExecutedEvent] = []
        self.event_states: dict[str, EventState] = {}
        self.completed_events: set[str] = set()
        self.file_modifications: dict[str, list[timedelta]] = {}

        # Runtime context for condition evaluation
        self.runtime_context: dict[str, Any] = {}

        # Callbacks for external integration
        self.on_file_write: Callable[[Path, str], None] | None = None
        self.on_user_message: Callable[[str], None] | None = None
        self.on_gate_trigger: Callable[[str], bool] | None = None

        # Initialize event states
        for event in scenario.events:
            self.event_states[event.id] = EventState.PENDING

    def initialize(self) -> None:
        """Schedule initial events (time-triggered with no dependencies)."""
        logger.info(
            "initializing_event_processor",
            scenario_id=self.scenario.id,
            event_count=len(self.scenario.events),
        )

        for event in self.scenario.events:
            # Schedule time-triggered events with no dependencies immediately
            if event.trigger.type == EventTriggerType.TIME and not event.depends_on:
                delay = self._parse_delay(event.trigger.delay)
                self._schedule_event(event, delay)

    def tick(self) -> list[ExecutedEvent]:
        """
        Process one simulation tick.

        Returns:
            List of events executed during this tick.
        """
        executed_this_tick: list[ExecutedEvent] = []

        # Advance simulation time
        self.simulation_time += self.time_increment

        # Process scheduled events that are due
        while self.event_queue:
            # Peek at next event
            if self.event_queue[0].scheduled_time > self.simulation_time:
                break

            scheduled = heapq.heappop(self.event_queue)
            event = scheduled.event

            # Check if already completed or skipped
            if self.event_states.get(event.id) in (
                EventState.COMPLETED,
                EventState.SKIPPED,
            ):
                continue

            # Execute the event
            executed = self._execute_event(event, scheduled.attempt)
            executed_this_tick.append(executed)

        # Check condition-triggered events
        for event in self.scenario.events:
            if event.trigger.type == EventTriggerType.CONDITION:
                if self.event_states.get(event.id) == EventState.PENDING:
                    if self._check_dependencies(event) and self._evaluate_trigger(
                        event
                    ):
                        executed = self._execute_event(event)
                        executed_this_tick.append(executed)

        # Check file-change triggered events
        for event in self.scenario.events:
            if event.trigger.type == EventTriggerType.FILE_CHANGE:
                if self.event_states.get(event.id) == EventState.PENDING:
                    if self._check_dependencies(event) and self._check_file_trigger(
                        event
                    ):
                        executed = self._execute_event(event)
                        executed_this_tick.append(executed)

        return executed_this_tick

    def is_complete(self) -> bool:
        """Check if all events have been processed."""
        for event in self.scenario.events:
            state = self.event_states.get(event.id)
            if state not in (
                EventState.COMPLETED,
                EventState.SKIPPED,
                EventState.FAILED,
            ):
                # Check if event is still possible
                if self._is_event_possible(event):
                    return False
        return True

    def get_results(self) -> dict[str, Any]:
        """Get execution results summary."""
        completed = sum(
            1
            for s in self.event_states.values()
            if s == EventState.COMPLETED
        )
        skipped = sum(
            1 for s in self.event_states.values() if s == EventState.SKIPPED
        )
        failed = sum(
            1 for s in self.event_states.values() if s == EventState.FAILED
        )

        return {
            "scenario_id": self.scenario.id,
            "simulation_time_seconds": self.simulation_time.total_seconds(),
            "events_total": len(self.scenario.events),
            "events_completed": completed,
            "events_skipped": skipped,
            "events_failed": failed,
            "event_log": [
                {
                    "event_id": e.event_id,
                    "time_seconds": e.simulation_time.total_seconds(),
                    "action_type": e.action_type,
                    "state": e.state.value,
                    "error": e.error,
                }
                for e in self.event_log
            ],
        }

    def record_file_modification(self, path: str) -> None:
        """Record that a file was modified (for file_change triggers)."""
        if path not in self.file_modifications:
            self.file_modifications[path] = []
        self.file_modifications[path].append(self.simulation_time)

    def record_agent_action(self, action: str, details: dict[str, Any] | None = None) -> None:
        """Record an agent action (for agent_action triggers)."""
        self.runtime_context.setdefault("agent_actions", []).append(
            {
                "action": action,
                "time": self.simulation_time,
                "details": details or {},
            }
        )

        # Check agent_action triggered events
        for event in self.scenario.events:
            if event.trigger.type == EventTriggerType.AGENT_ACTION:
                if self.event_states.get(event.id) == EventState.PENDING:
                    if self._check_agent_action_trigger(event, action):
                        if self._check_dependencies(event):
                            self._schedule_event(event, timedelta(0))

    def record_gate_result(self, gate: str, passed: bool) -> None:
        """Record a gate result (for gate_result triggers)."""
        self.runtime_context.setdefault("gate_results", {})[gate] = {
            "passed": passed,
            "time": self.simulation_time,
        }

        # Check gate_result triggered events
        for event in self.scenario.events:
            if event.trigger.type == EventTriggerType.GATE_RESULT:
                if self.event_states.get(event.id) == EventState.PENDING:
                    if self._check_gate_trigger(event, gate, passed):
                        if self._check_dependencies(event):
                            self._schedule_event(event, timedelta(0))

    def _schedule_event(self, event: ScenarioEvent, delay: timedelta, attempt: int = 1) -> None:
        """Add event to the priority queue."""
        scheduled_time = self.simulation_time + delay
        scheduled = ScheduledEvent(scheduled_time, event, attempt)
        heapq.heappush(self.event_queue, scheduled)
        self.event_states[event.id] = EventState.SCHEDULED

        logger.debug(
            "event_scheduled",
            event_id=event.id,
            scheduled_time=scheduled_time.total_seconds(),
        )

    def _execute_event(self, event: ScenarioEvent, attempt: int = 1) -> ExecutedEvent:
        """Execute an event action."""
        import time

        start_time = time.perf_counter()
        self.event_states[event.id] = EventState.EXECUTING

        # Check skip conditions
        if event.skip_if and self._evaluate_condition(event.skip_if):
            return self._record_execution(
                event, EventState.SKIPPED, start_time, {"reason": "skip_if condition met"}
            )

        if event.only_if and not self._evaluate_condition(event.only_if):
            return self._record_execution(
                event, EventState.SKIPPED, start_time, {"reason": "only_if condition not met"}
            )

        # Execute the action
        try:
            result = self._execute_action(event)
            executed = self._record_execution(event, EventState.COMPLETED, start_time, result)

            # Mark as completed
            self.completed_events.add(event.id)

            # Schedule dependent events
            self._schedule_dependents(event)

            return executed

        except Exception as e:
            logger.error("event_execution_failed", event_id=event.id, error=str(e))

            # Handle retry
            if event.retry_on_failure and attempt < event.max_retries:
                min_delay = self._parse_delay(event.min_delay) if event.min_delay else timedelta(seconds=1)
                self._schedule_event(event, min_delay, attempt + 1)
                return self._record_execution(
                    event, EventState.SCHEDULED, start_time, {"retry_attempt": attempt + 1}, error=str(e)
                )

            return self._record_execution(event, EventState.FAILED, start_time, {}, error=str(e))

    def _execute_action(self, event: ScenarioEvent) -> dict[str, Any]:
        """Execute the event's action."""
        from cyntra.eval.scenarios.actions import execute_action

        return execute_action(
            event.action,
            workdir=self.workdir,
            on_file_write=self.on_file_write,
            on_user_message=self.on_user_message,
            on_gate_trigger=self.on_gate_trigger,
        )

    def _record_execution(
        self,
        event: ScenarioEvent,
        state: EventState,
        start_time: float,
        result: dict[str, Any],
        error: str | None = None,
    ) -> ExecutedEvent:
        """Record event execution in the log."""
        import time

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        self.event_states[event.id] = state

        executed = ExecutedEvent(
            event_id=event.id,
            simulation_time=self.simulation_time,
            real_time_ms=duration_ms,
            action_type=event.action.type.value,
            state=state,
            result=result,
            error=error,
        )
        self.event_log.append(executed)

        logger.info(
            "event_executed",
            event_id=event.id,
            state=state.value,
            simulation_time=self.simulation_time.total_seconds(),
        )

        return executed

    def _check_dependencies(self, event: ScenarioEvent) -> bool:
        """Check if all dependencies are satisfied."""
        if not event.depends_on:
            return True

        for dep_id in event.depends_on:
            if dep_id not in self.completed_events:
                return False
        return True

    def _schedule_dependents(self, completed_event: ScenarioEvent) -> None:
        """Schedule events that depend on the completed event."""
        for event in self.scenario.events:
            if completed_event.id in (event.depends_on or []):
                if self._check_dependencies(event):
                    if self.event_states.get(event.id) == EventState.PENDING:
                        # Time-triggered dependents get scheduled with their delay
                        if event.trigger.type == EventTriggerType.TIME:
                            delay = self._parse_delay(event.trigger.delay)
                            self._schedule_event(event, delay)

    def _evaluate_trigger(self, event: ScenarioEvent) -> bool:
        """Evaluate if an event's trigger condition is met."""
        from cyntra.eval.scenarios.triggers import evaluate_trigger

        return evaluate_trigger(
            event.trigger,
            simulation_time=self.simulation_time,
            runtime_context=self.runtime_context,
            file_modifications=self.file_modifications,
        )

    def _evaluate_condition(self, condition: str) -> bool:
        """Evaluate a condition expression."""
        from cyntra.eval.scenarios.condition_evaluator import evaluate_condition

        return evaluate_condition(
            condition,
            simulation_time=self.simulation_time,
            runtime_context=self.runtime_context,
            file_modifications=self.file_modifications,
            workdir=self.workdir,
        )

    def _check_file_trigger(self, event: ScenarioEvent) -> bool:
        """Check if a file_change trigger is satisfied."""
        if not event.trigger.path:
            return False

        import fnmatch

        pattern = event.trigger.path
        for modified_path in self.file_modifications:
            if fnmatch.fnmatch(modified_path, pattern):
                return True
        return False

    def _check_agent_action_trigger(self, event: ScenarioEvent, action: str) -> bool:
        """Check if an agent_action trigger matches."""
        if not event.trigger.action:
            return False

        import fnmatch

        return fnmatch.fnmatch(action, event.trigger.action)

    def _check_gate_trigger(self, event: ScenarioEvent, gate: str, passed: bool) -> bool:
        """Check if a gate_result trigger matches."""
        if event.trigger.gate != gate:
            return False

        expected = event.trigger.result
        if expected == "pass" and passed:
            return True
        if expected == "fail" and not passed:
            return True
        return False

    def _is_event_possible(self, event: ScenarioEvent) -> bool:
        """Check if an event can still be triggered."""
        state = self.event_states.get(event.id)
        if state in (EventState.COMPLETED, EventState.SKIPPED, EventState.FAILED):
            return False

        # Check if dependencies can still be satisfied
        for dep_id in event.depends_on or []:
            dep_state = self.event_states.get(dep_id)
            if dep_state in (EventState.SKIPPED, EventState.FAILED):
                # Dependency will never complete
                self.event_states[event.id] = EventState.SKIPPED
                return False

        return True

    def _parse_delay(self, delay: str | None) -> timedelta:
        """Parse ISO 8601 duration string."""
        if not delay:
            return timedelta(0)
        return parse_iso_duration(delay)
