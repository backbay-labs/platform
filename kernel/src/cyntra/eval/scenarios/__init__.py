"""
Dynamic Scenario Engine for CyntraBench.

Provides event-based simulation with:
- Time, condition, and action-based triggers
- File injection, user messages, and gate triggers
- DAG-based event dependencies
- Time acceleration for long-horizon scenarios
"""

from cyntra.eval.scenarios.event_processor import (
    EventProcessor,
    ExecutedEvent,
    ScheduledEvent,
    EventState,
)
from cyntra.eval.scenarios.triggers import (
    TriggerEvaluator,
    evaluate_trigger,
)
from cyntra.eval.scenarios.actions import (
    ActionExecutor,
    execute_action,
)
from cyntra.eval.scenarios.simulation_clock import (
    SimulationClock,
    TimeAccelerator,
    calculate_acceleration,
    estimate_real_duration,
)
from cyntra.eval.scenarios.condition_evaluator import (
    ConditionEvaluator,
    create_evaluation_context,
    evaluate_condition,
)
from cyntra.eval.scenarios.scenario_runner import (
    ScenarioRunner,
    ScenarioRunConfig,
    ScenarioRunResult,
    run_scenario,
)

__all__ = [
    # Event Processor
    "EventProcessor",
    "ExecutedEvent",
    "ScheduledEvent",
    "EventState",
    # Triggers
    "TriggerEvaluator",
    "evaluate_trigger",
    # Actions
    "ActionExecutor",
    "execute_action",
    # Clock
    "SimulationClock",
    "TimeAccelerator",
    "calculate_acceleration",
    "estimate_real_duration",
    # Conditions
    "ConditionEvaluator",
    "create_evaluation_context",
    "evaluate_condition",
    # Runner
    "ScenarioRunner",
    "ScenarioRunConfig",
    "ScenarioRunResult",
    "run_scenario",
]
