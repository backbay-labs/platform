"""
HSM Bridge - Adapts cockpit configuration to HSM types.

This module bridges the cockpit domain with the HSM execution engine:
- Maps cockpit personality settings to HSM guards
- Maps routing configuration to speculation settings
- Creates pre-configured StateContext from cockpit sessions
- Factory functions for cockpit-aware HSM instances
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Callable

from cyntra.core.topology.cycle import PolicySignals
from cyntra.core.topology.hsm_engine import (
    CycleStateMachine,
    HierarchicalStateMachine,
    PhaseStateMachine,
    TaskStateMachine,
    create_phase_config,
)
from cyntra.core.topology.hsm_schema import (
    HSMConfig,
    PhaseState,
    StateContext,
    Transition,
)
from cyntra.domain.cockpit.schema_v2 import (
    AutonomyLevel,
    CockpitConfigV2,
    RiskTolerance,
    SpeculationThreshold,
)

if TYPE_CHECKING:
    from cyntra.domain.cockpit.manager_v2 import CockpitSession

__all__ = [
    "CockpitHSMConfig",
    "cockpit_to_state_context",
    "create_cockpit_guards",
    "create_cockpit_hsm",
    "RISK_TO_FAILURES",
    "AUTONOMY_GUARD_THRESHOLDS",
]


# =============================================================================
# Mappings
# =============================================================================

# Risk tolerance → max consecutive failures before phase fails
RISK_TO_FAILURES: dict[RiskTolerance, int] = {
    RiskTolerance.CONSERVATIVE: 2,  # Fail fast
    RiskTolerance.MODERATE: 3,  # Default
    RiskTolerance.AGGRESSIVE: 5,  # Keep trying
}

# Autonomy level → numeric threshold for guards (higher = more permissive)
AUTONOMY_GUARD_THRESHOLDS: dict[AutonomyLevel, int] = {
    AutonomyLevel.LOW: 1,  # Ask before everything
    AutonomyLevel.MEDIUM: 2,  # Ask for important decisions
    AutonomyLevel.HIGH: 3,  # Mostly autonomous
    AutonomyLevel.FULL: 4,  # Fully autonomous
}

# Speculation threshold → number of failures before enabling speculation
SPECULATION_THRESHOLD_TO_FAILURES: dict[SpeculationThreshold, int] = {
    SpeculationThreshold.NEVER: 999,  # Never speculate
    SpeculationThreshold.LOW: 1,  # Speculate after 1 failure
    SpeculationThreshold.MEDIUM: 2,  # Speculate after 2 failures (default)
    SpeculationThreshold.HIGH: 3,  # Speculate after 3 failures
    SpeculationThreshold.ALWAYS: 0,  # Always speculate
}


# =============================================================================
# Configuration Dataclass
# =============================================================================


@dataclass
class CockpitHSMConfig:
    """HSM configuration derived from cockpit settings."""

    # Execution limits
    max_cycles: int
    max_failures: int

    # Speculation
    speculation_enabled: bool
    speculation_count: int
    speculation_threshold_failures: int

    # From personality
    autonomy_level: AutonomyLevel
    risk_tolerance: RiskTolerance

    # Token budget
    token_budget: int

    # Available skills for guards
    available_skills: list[str]

    @classmethod
    def from_cockpit(cls, config: CockpitConfigV2) -> "CockpitHSMConfig":
        """Create from cockpit configuration."""
        return cls(
            max_cycles=5,  # Could be made configurable
            max_failures=RISK_TO_FAILURES.get(
                config.personality.risk_tolerance, 3
            ),
            speculation_enabled=config.routing.speculation.enabled,
            speculation_count=config.routing.speculation.max_parallel,
            speculation_threshold_failures=SPECULATION_THRESHOLD_TO_FAILURES.get(
                config.routing.speculation.threshold, 2
            ),
            autonomy_level=config.personality.autonomy,
            risk_tolerance=config.personality.risk_tolerance,
            token_budget=config.routing.limits.max_tokens_per_task,
            available_skills=config.get_all_skills(),
        )


# =============================================================================
# StateContext Factory
# =============================================================================


def cockpit_to_state_context(
    cockpit: CockpitConfigV2,
    session: "CockpitSession",
    task_id: str,
    task_description: str = "",
    total_phases: int = 1,
) -> StateContext:
    """
    Create StateContext pre-populated with cockpit configuration.

    Maps cockpit settings to HSM context fields:
    - Token budget from routing limits
    - Available skills stored in data dict
    - Autonomy level stored for guard access
    - Cockpit ID for session correlation
    """
    hsm_config = CockpitHSMConfig.from_cockpit(cockpit)

    context = StateContext(
        task_id=task_id,
        task_description=task_description,
        total_phases=total_phases,
        max_cycles=hsm_config.max_cycles,
        token_budget=hsm_config.token_budget,
        # Set cockpit integration fields directly
        cockpit_id=cockpit.id,
        available_skills=hsm_config.available_skills,
        autonomy_level=hsm_config.autonomy_level.value,
        created_at=datetime.now(timezone.utc),
    )

    # Store additional cockpit-specific data for guards
    context.set_data("cockpit_id", cockpit.id)
    context.set_data("session_id", session.id)
    context.set_data("autonomy_level", hsm_config.autonomy_level.value)
    context.set_data("risk_tolerance", hsm_config.risk_tolerance.value)
    context.set_data("available_skills", hsm_config.available_skills)
    context.set_data("speculation_enabled", hsm_config.speculation_enabled)
    context.set_data("speculation_count", hsm_config.speculation_count)
    context.set_data(
        "speculation_threshold_failures",
        hsm_config.speculation_threshold_failures,
    )

    return context


# =============================================================================
# Guard Factories
# =============================================================================


def _autonomy_allows(
    min_level: AutonomyLevel,
) -> Callable[[PolicySignals, StateContext], bool]:
    """
    Guard factory: check if current autonomy level permits an action.

    Args:
        min_level: Minimum autonomy level required

    Returns:
        Guard function that checks autonomy threshold
    """
    min_threshold = AUTONOMY_GUARD_THRESHOLDS[min_level]

    def guard(signals: PolicySignals, context: StateContext) -> bool:
        current_level_str = context.get_data("autonomy_level", "high")
        try:
            current_level = AutonomyLevel(current_level_str)
        except ValueError:
            current_level = AutonomyLevel.HIGH

        current_threshold = AUTONOMY_GUARD_THRESHOLDS[current_level]
        return current_threshold >= min_threshold

    return guard


def _has_skill(
    skill_id: str,
) -> Callable[[PolicySignals, StateContext], bool]:
    """
    Guard factory: check if a skill is available in the session.

    Args:
        skill_id: Skill ID to check for

    Returns:
        Guard function that checks skill availability
    """

    def guard(signals: PolicySignals, context: StateContext) -> bool:
        available = context.get_data("available_skills", [])
        return skill_id in available

    return guard


def _speculation_warranted() -> Callable[[PolicySignals, StateContext], bool]:
    """
    Guard: check if speculation should be enabled based on cockpit settings
    and failure count.

    Returns:
        Guard function that checks speculation conditions
    """

    def guard(signals: PolicySignals, context: StateContext) -> bool:
        enabled = context.get_data("speculation_enabled", True)
        if not enabled:
            return False

        threshold = context.get_data("speculation_threshold_failures", 2)
        return context.consecutive_failures >= threshold

    return guard


def create_cockpit_guards(config: CockpitConfigV2) -> list[Transition]:
    """
    Create cockpit-aware guard functions as transitions.

    These can be added to the phase state machine to enable
    cockpit-specific behavior.

    Args:
        config: Cockpit configuration

    Returns:
        List of additional transitions with cockpit-aware guards
    """
    transitions = []

    # Add speculation transition that respects cockpit settings
    if config.routing.speculation.enabled:
        transitions.append(
            Transition(
                from_state=PhaseState.EVALUATE,
                to_state=PhaseState.SPECULATE,
                name="cockpit_speculation",
                guard=_speculation_warranted(),
                priority=115,  # Between phase_success (130) and retry (50)
                description="Cockpit-configured speculation trigger",
            )
        )

    return transitions


# =============================================================================
# HSM Factory
# =============================================================================


def create_cockpit_hsm(
    cockpit: CockpitConfigV2,
    session: "CockpitSession",
    task_id: str,
    task_description: str = "",
    total_phases: int = 1,
) -> tuple[HierarchicalStateMachine, StateContext]:
    """
    Factory to create HSM configured for a cockpit session.

    Creates:
    - StateContext pre-populated with cockpit settings
    - Task, Phase, Cycle state machines with cockpit-aware configuration
    - HierarchicalStateMachine wiring everything together

    Args:
        cockpit: Cockpit configuration
        session: Active cockpit session
        task_id: ID of the task being executed
        task_description: Description of the task
        total_phases: Number of phases in the topology

    Returns:
        Tuple of (HierarchicalStateMachine, StateContext)
    """
    hsm_config = CockpitHSMConfig.from_cockpit(cockpit)

    # Create context
    context = cockpit_to_state_context(
        cockpit=cockpit,
        session=session,
        task_id=task_id,
        task_description=task_description,
        total_phases=total_phases,
    )

    # Create task machine
    task_machine = TaskStateMachine()

    # Create phase factory with cockpit settings
    def phase_factory() -> PhaseStateMachine:
        phase_config = create_phase_config(
            max_cycles=hsm_config.max_cycles,
            max_failures=hsm_config.max_failures,
            speculation_enabled=hsm_config.speculation_enabled,
            speculation_threshold=hsm_config.speculation_threshold_failures,
        )

        # Add cockpit-specific transitions
        cockpit_transitions = create_cockpit_guards(cockpit)
        phase_config.transitions.extend(cockpit_transitions)

        return PhaseStateMachine(
            config=phase_config,
            max_cycles=hsm_config.max_cycles,
            max_failures=hsm_config.max_failures,
        )

    # Create cycle factory
    def cycle_factory() -> CycleStateMachine:
        return CycleStateMachine()

    # Create HSM config
    hsm_sys_config = HSMConfig.default()
    hsm_sys_config.enable_logging = True

    # Create the HSM
    hsm = HierarchicalStateMachine(
        task_machine=task_machine,
        phase_factory=phase_factory,
        cycle_factory=cycle_factory,
        config=hsm_sys_config,
    )

    return hsm, context


# =============================================================================
# Session Integration Helpers
# =============================================================================


def get_hsm_status(hsm: HierarchicalStateMachine) -> dict:
    """
    Get a status summary from the HSM for monitoring.

    Args:
        hsm: The hierarchical state machine

    Returns:
        Dictionary with status information
    """
    task_state, phase_state, cycle_state = hsm.active_states

    status = {
        "state_path": hsm.state_path,
        "is_terminal": hsm.is_terminal,
        "task_state": task_state.name,
        "phase_state": phase_state.name if phase_state else None,
        "cycle_state": cycle_state.name if cycle_state else None,
    }

    # Add phase progress if available
    if hsm.current_phase:
        status["phase_progress"] = {
            "cycle_count": hsm.current_phase.continuous.cycle_count,
            "consecutive_failures": hsm.current_phase.continuous.consecutive_failures,
            "phase_progress": hsm.current_phase.continuous.phase_progress,
        }

    return status
