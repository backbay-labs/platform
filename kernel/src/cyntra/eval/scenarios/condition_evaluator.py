"""
Condition Evaluator for Dynamic Scenarios.

Provides safe evaluation of Python expressions used in event conditions.
Expressions have access to a restricted set of context functions.
"""

from __future__ import annotations

import fnmatch
import random
from datetime import timedelta
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


class ConditionEvaluator:
    """
    Safe evaluator for condition expressions.

    Provides a sandboxed environment with access to scenario state
    but no access to dangerous builtins or imports.
    """

    def __init__(
        self,
        simulation_time: timedelta,
        runtime_context: dict[str, Any],
        file_modifications: dict[str, list[timedelta]],
        workdir: Path | None = None,
    ):
        """
        Initialize condition evaluator.

        Args:
            simulation_time: Current simulation time.
            runtime_context: Runtime state.
            file_modifications: File modification history.
            workdir: Working directory for file checks.
        """
        self.simulation_time = simulation_time
        self.runtime_context = runtime_context
        self.file_modifications = file_modifications
        self.workdir = workdir

    def evaluate(self, condition: str) -> bool:
        """
        Evaluate a condition expression.

        Args:
            condition: Python expression to evaluate.

        Returns:
            Boolean result of the expression.

        Raises:
            ValueError: If expression is invalid or unsafe.
        """
        # Build evaluation context
        context = self._build_context()

        try:
            # Evaluate with restricted builtins
            result = eval(condition, {"__builtins__": {}}, context)
            return bool(result)
        except Exception as e:
            logger.error(
                "condition_evaluation_error",
                condition=condition,
                error=str(e),
            )
            raise ValueError(f"Invalid condition expression: {e}")

    def _build_context(self) -> dict[str, Any]:
        """Build the evaluation context with available functions."""
        return {
            # Time functions
            "simulation_time": self.simulation_time.total_seconds(),
            "minutes_elapsed": self.simulation_time.total_seconds() / 60,
            "hours_elapsed": self.simulation_time.total_seconds() / 3600,

            # File functions
            "file_modified": self._file_modified,
            "file_exists": self._file_exists,
            "file_contains": self._file_contains,

            # Agent functions
            "agent_said": self._agent_said,
            "agent_action_count": self._agent_action_count,
            "agent_did": self._agent_did,

            # Gate functions
            "gate_passed": self._gate_passed,
            "gate_failed": self._gate_failed,
            "gate_ran": self._gate_ran,

            # Event functions
            "event_completed": self._event_completed,

            # Random function (for probabilistic events)
            "random": random.random,

            # Basic operators
            "True": True,
            "False": False,
            "None": None,
            "len": len,
            "str": str,
            "int": int,
            "float": float,
            "bool": bool,
            "abs": abs,
            "min": min,
            "max": max,
            "any": any,
            "all": all,
        }

    def _file_modified(self, path: str) -> bool:
        """Check if a file has been modified."""
        # Support glob patterns
        for modified_path in self.file_modifications:
            if fnmatch.fnmatch(modified_path, path):
                return True
        return False

    def _file_exists(self, path: str) -> bool:
        """Check if a file exists in the working directory."""
        if not self.workdir:
            return False
        file_path = self.workdir / path
        return file_path.exists()

    def _file_contains(self, path: str, pattern: str) -> bool:
        """Check if a file contains a pattern."""
        if not self.workdir:
            return False
        file_path = self.workdir / path
        if not file_path.exists():
            return False
        try:
            content = file_path.read_text(encoding="utf-8")
            import re
            return bool(re.search(pattern, content))
        except Exception:
            return False

    def _agent_said(self, text: str) -> bool:
        """Check if the agent has said something containing the text."""
        agent_messages = self.runtime_context.get("agent_messages", [])
        text_lower = text.lower()
        for message in agent_messages:
            if text_lower in message.lower():
                return True
        return False

    def _agent_action_count(self, pattern: str = "*") -> int:
        """Count agent actions matching a pattern."""
        agent_actions = self.runtime_context.get("agent_actions", [])
        count = 0
        for action_record in agent_actions:
            action = action_record.get("action", "")
            if fnmatch.fnmatch(action, pattern):
                count += 1
        return count

    def _agent_did(self, action_pattern: str) -> bool:
        """Check if the agent performed an action matching the pattern."""
        return self._agent_action_count(action_pattern) > 0

    def _gate_passed(self, gate: str) -> bool:
        """Check if a gate passed."""
        gate_results = self.runtime_context.get("gate_results", {})
        result = gate_results.get(gate)
        return result is not None and result.get("passed", False)

    def _gate_failed(self, gate: str) -> bool:
        """Check if a gate failed."""
        gate_results = self.runtime_context.get("gate_results", {})
        result = gate_results.get(gate)
        return result is not None and not result.get("passed", True)

    def _gate_ran(self, gate: str) -> bool:
        """Check if a gate has been run."""
        gate_results = self.runtime_context.get("gate_results", {})
        return gate in gate_results

    def _event_completed(self, event_id: str) -> bool:
        """Check if an event has completed."""
        completed_events = self.runtime_context.get("completed_events", set())
        return event_id in completed_events


def evaluate_condition(
    condition: str,
    *,
    simulation_time: timedelta,
    runtime_context: dict[str, Any],
    file_modifications: dict[str, list[timedelta]],
    workdir: Path | None = None,
) -> bool:
    """
    Convenience function to evaluate a condition.

    Args:
        condition: Python expression to evaluate.
        simulation_time: Current simulation time.
        runtime_context: Runtime state.
        file_modifications: File modification history.
        workdir: Working directory.

    Returns:
        Boolean result of the expression.
    """
    evaluator = ConditionEvaluator(
        simulation_time=simulation_time,
        runtime_context=runtime_context,
        file_modifications=file_modifications,
        workdir=workdir,
    )
    return evaluator.evaluate(condition)


def create_evaluation_context(
    simulation_time: timedelta,
    runtime_context: dict[str, Any],
    file_modifications: dict[str, list[timedelta]],
    workdir: Path | None = None,
) -> dict[str, Any]:
    """
    Create an evaluation context without evaluating.

    Useful for inspection and debugging.

    Args:
        simulation_time: Current simulation time.
        runtime_context: Runtime state.
        file_modifications: File modification history.
        workdir: Working directory.

    Returns:
        Dictionary of available context variables and functions.
    """
    evaluator = ConditionEvaluator(
        simulation_time=simulation_time,
        runtime_context=runtime_context,
        file_modifications=file_modifications,
        workdir=workdir,
    )
    return evaluator._build_context()
