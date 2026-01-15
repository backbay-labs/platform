"""
Event Trigger Evaluation.

Handles evaluation of different trigger types:
- TIME: Fires after a specified delay
- CONDITION: Fires when a Python expression evaluates to True
- AGENT_ACTION: Fires when agent performs a matching action
- FILE_CHANGE: Fires when a file matching a pattern is modified
- GATE_RESULT: Fires when a gate produces a specific result
"""

from __future__ import annotations

import fnmatch
from datetime import timedelta
from typing import Any

import structlog

from cyntra.eval.bench.schema import EventTrigger, EventTriggerType

logger = structlog.get_logger()


class TriggerEvaluator:
    """
    Evaluates event triggers against current state.

    This class provides methods for checking if different trigger types
    are satisfied based on the current simulation state.
    """

    def __init__(
        self,
        simulation_time: timedelta,
        runtime_context: dict[str, Any],
        file_modifications: dict[str, list[timedelta]],
    ):
        """
        Initialize trigger evaluator.

        Args:
            simulation_time: Current simulation time.
            runtime_context: Runtime state including agent actions and gate results.
            file_modifications: Map of file paths to modification timestamps.
        """
        self.simulation_time = simulation_time
        self.runtime_context = runtime_context
        self.file_modifications = file_modifications

    def evaluate(self, trigger: EventTrigger) -> bool:
        """
        Evaluate if a trigger condition is met.

        Args:
            trigger: The trigger to evaluate.

        Returns:
            True if the trigger condition is satisfied.
        """
        match trigger.type:
            case EventTriggerType.TIME:
                return self._evaluate_time(trigger)
            case EventTriggerType.CONDITION:
                return self._evaluate_condition(trigger)
            case EventTriggerType.AGENT_ACTION:
                return self._evaluate_agent_action(trigger)
            case EventTriggerType.FILE_CHANGE:
                return self._evaluate_file_change(trigger)
            case EventTriggerType.GATE_RESULT:
                return self._evaluate_gate_result(trigger)
            case _:
                logger.warning("unknown_trigger_type", type=trigger.type)
                return False

    def _evaluate_time(self, trigger: EventTrigger) -> bool:
        """
        Evaluate time-based trigger.

        Time triggers are typically handled by scheduling, not evaluation.
        This method is here for completeness and returns True if the
        delay has passed.
        """
        # Time triggers are handled by the scheduler
        # This is only called for checking if time has elapsed
        return True

    def _evaluate_condition(self, trigger: EventTrigger) -> bool:
        """
        Evaluate condition-based trigger.

        The condition is a Python expression evaluated with a restricted
        context for safety.
        """
        if not trigger.condition:
            return False

        from cyntra.eval.scenarios.condition_evaluator import evaluate_condition

        try:
            return evaluate_condition(
                trigger.condition,
                simulation_time=self.simulation_time,
                runtime_context=self.runtime_context,
                file_modifications=self.file_modifications,
            )
        except Exception as e:
            logger.error(
                "condition_evaluation_failed",
                condition=trigger.condition,
                error=str(e),
            )
            return False

    def _evaluate_agent_action(self, trigger: EventTrigger) -> bool:
        """
        Evaluate agent action trigger.

        Checks if any recorded agent action matches the trigger pattern.
        The pattern supports glob-style wildcards.
        """
        if not trigger.action:
            return False

        agent_actions = self.runtime_context.get("agent_actions", [])
        pattern = trigger.action

        for action_record in agent_actions:
            action = action_record.get("action", "")
            if fnmatch.fnmatch(action, pattern):
                return True

        return False

    def _evaluate_file_change(self, trigger: EventTrigger) -> bool:
        """
        Evaluate file change trigger.

        Checks if any file matching the path pattern has been modified.
        The pattern supports glob-style wildcards.
        """
        if not trigger.path:
            return False

        pattern = trigger.path

        for modified_path in self.file_modifications:
            if fnmatch.fnmatch(modified_path, pattern):
                return True

        return False

    def _evaluate_gate_result(self, trigger: EventTrigger) -> bool:
        """
        Evaluate gate result trigger.

        Checks if a specific gate has produced the expected result.
        """
        if not trigger.gate:
            return False

        gate_results = self.runtime_context.get("gate_results", {})
        gate_result = gate_results.get(trigger.gate)

        if gate_result is None:
            return False

        passed = gate_result.get("passed", False)
        expected = trigger.result

        if expected == "pass":
            return passed
        elif expected == "fail":
            return not passed

        return False


def evaluate_trigger(
    trigger: EventTrigger,
    *,
    simulation_time: timedelta,
    runtime_context: dict[str, Any],
    file_modifications: dict[str, list[timedelta]],
) -> bool:
    """
    Convenience function to evaluate a trigger.

    Args:
        trigger: The trigger to evaluate.
        simulation_time: Current simulation time.
        runtime_context: Runtime state.
        file_modifications: File modification history.

    Returns:
        True if the trigger condition is satisfied.
    """
    evaluator = TriggerEvaluator(
        simulation_time=simulation_time,
        runtime_context=runtime_context,
        file_modifications=file_modifications,
    )
    return evaluator.evaluate(trigger)


def matches_pattern(value: str, pattern: str) -> bool:
    """
    Check if a value matches a glob pattern.

    Args:
        value: The value to check.
        pattern: Glob pattern (supports *, ?, [seq], [!seq]).

    Returns:
        True if the value matches the pattern.
    """
    return fnmatch.fnmatch(value, pattern)
