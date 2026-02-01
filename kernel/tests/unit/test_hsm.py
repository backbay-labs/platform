"""
Unit tests for the HSM (Hierarchical State Machine) modules.

Tests hsm_schema, hsm_engine, hsm_policy, and hsm_dynamics components.
"""

from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest

from cyntra.core.topology.hsm_schema import (
    # Enums
    TaskState,
    PhaseState,
    CycleState,
    # Context
    StateContext,
    # Transitions
    Transition,
    TransitionResult,
    # Guards
    Guard,
    always_true,
    always_false,
    failures_exceeded,
    completion_reached,
    all_of,
    any_of,
    not_guard,
    # Actions
    Action,
    # Config
    StateMachineConfig,
    # Snapshots
    StateSnapshot,
    HSMStateSnapshot,
    ExecutionTrace,
)
from cyntra.core.topology.hsm_engine import (
    StateMachine,
    TaskStateMachine,
    PhaseStateMachine,
    CycleStateMachine,
    HierarchicalStateMachine,
    StateEntryEvent,
    StateExitEvent,
    create_task_config,
    create_phase_config,
    create_cycle_config,
    create_default_hsm,
)
from cyntra.core.topology.hsm_policy import (
    DECISION_TO_STATE,
    PolicyEvaluationCache,
    PolicyGuardAdapter,
    HSMPolicy,
    create_policy_guard,
    create_policy_transitions,
    wrap_policy_for_hsm,
)
from cyntra.core.topology.hsm_dynamics import (
    TrapDetectionConfig,
    HSMStateHasher,
    HSMDynamicsLogger,
    HSMPotentialLookup,
    HSMMemoryIntegration,
    TransitionRecord,
    InMemoryDynamicsDB,
    create_dynamics_integration,
)
from cyntra.core.topology.cycle import (
    AttemptSummary,
    CycleDecision,
    HeuristicCyclePolicy,
    PolicyAction,
    PolicySignals,
)


# =============================================================================
# HSM Schema Tests
# =============================================================================


class TestTaskState:
    """Tests for TaskState enum."""

    def test_idle_state(self):
        # IDLE is the initial state (auto() starts at 1)
        assert TaskState.IDLE.value == 1
        assert not TaskState.IDLE.is_terminal

    def test_running_state(self):
        assert TaskState.RUNNING.value == 2
        assert not TaskState.RUNNING.is_terminal

    def test_complete_is_terminal(self):
        assert TaskState.COMPLETE.value == 3
        assert TaskState.COMPLETE.is_terminal

    def test_aborted_is_terminal(self):
        assert TaskState.ABORTED.value == 4
        assert TaskState.ABORTED.is_terminal


class TestPhaseState:
    """Tests for PhaseState enum."""

    def test_init_state(self):
        # auto() starts at 1
        assert PhaseState.INIT.value == 1
        assert not PhaseState.INIT.is_terminal
        assert not PhaseState.INIT.is_active

    def test_execute_is_active(self):
        assert PhaseState.EXECUTE.value == 2
        assert not PhaseState.EXECUTE.is_terminal
        assert PhaseState.EXECUTE.is_active

    def test_evaluate_not_active(self):
        # EVALUATE is NOT active (only EXECUTE and SPECULATE are)
        assert PhaseState.EVALUATE.value == 3
        assert not PhaseState.EVALUATE.is_active

    def test_complete_is_terminal(self):
        assert PhaseState.COMPLETE.value == 7
        assert PhaseState.COMPLETE.is_terminal
        assert not PhaseState.COMPLETE.is_active

    def test_failed_is_terminal(self):
        assert PhaseState.FAILED.value == 8
        assert PhaseState.FAILED.is_terminal


class TestCycleState:
    """Tests for CycleState enum."""

    def test_prepare_state(self):
        # auto() starts at 1
        assert CycleState.PREPARE.value == 1
        assert not CycleState.PREPARE.is_terminal

    def test_run_state(self):
        assert CycleState.RUN.value == 2
        assert not CycleState.RUN.is_terminal

    def test_assess_state(self):
        assert CycleState.ASSESS.value == 3
        assert not CycleState.ASSESS.is_terminal

    def test_done_is_terminal(self):
        assert CycleState.DONE.value == 4
        assert CycleState.DONE.is_terminal


class TestStateContext:
    """Tests for StateContext."""

    def test_default_values(self):
        ctx = StateContext(task_id="test-task")
        assert ctx.task_id == "test-task"
        assert ctx.total_phases == 1
        assert ctx.current_phase_index == 0
        assert ctx.phase_progress == 0.0
        assert ctx.cycle_count == 0
        assert ctx.consecutive_failures == 0

    def test_budget_exhausted_tokens(self):
        ctx = StateContext(task_id="test", tokens_used=100000, token_budget=100000)
        assert ctx.budget_exhausted

    def test_budget_exhausted_time(self):
        ctx = StateContext(task_id="test", time_elapsed_ms=600000, time_budget_ms=600000)
        assert ctx.budget_exhausted

    def test_budget_not_exhausted(self):
        ctx = StateContext(task_id="test", tokens_used=50000, token_budget=100000)
        assert not ctx.budget_exhausted

    def test_data_access(self):
        ctx = StateContext(task_id="test")
        ctx.set_data("key1", "value1")
        assert ctx.get_data("key1") == "value1"
        assert ctx.get_data("nonexistent", "default") == "default"

    def test_budget_remaining(self):
        ctx = StateContext(task_id="test", tokens_used=50000, token_budget=100000)
        assert ctx.budget_remaining_tokens == 50000

    def test_snapshot(self):
        ctx = StateContext(
            task_id="test",
            current_phase_index=1,
            phase_progress=0.5,
            cycle_count=3,
        )
        snapshot = ctx.snapshot()
        assert snapshot["task_id"] == "test"
        assert snapshot["current_phase_index"] == 1
        assert snapshot["phase_progress"] == 0.5
        assert snapshot["cycle_count"] == 3


class TestTransition:
    """Tests for Transition."""

    def test_basic_creation(self):
        guard = lambda s, c: True
        t = Transition(
            from_state=PhaseState.INIT,
            to_state=PhaseState.EXECUTE,
            name="start",
            guard=guard,
        )
        assert t.from_state == PhaseState.INIT
        assert t.to_state == PhaseState.EXECUTE
        assert t.name == "start"
        assert t.priority == 0  # Default priority is 0

    def test_state_type_mismatch_raises(self):
        guard = lambda s, c: True
        with pytest.raises(ValueError, match="same type"):
            Transition(
                from_state=PhaseState.INIT,
                to_state=CycleState.RUN,  # Wrong type!
                name="invalid",
                guard=guard,
            )

    def test_with_guard_and_action(self):
        guard = lambda s, c: True
        action = lambda c: None
        t = Transition(
            from_state=TaskState.IDLE,
            to_state=TaskState.RUNNING,
            name="start",
            guard=guard,
            action=action,
            priority=150,
        )
        assert t.guard is guard
        assert t.action is action
        assert t.priority == 150

    def test_fallback_flag(self):
        guard = lambda s, c: True
        t = Transition(
            from_state=PhaseState.EVALUATE,
            to_state=PhaseState.FAILED,
            name="fallback",
            guard=guard,
            is_fallback=True,
        )
        assert t.is_fallback is True


class TestGuardFactories:
    """Tests for guard factory functions."""

    def test_always_true(self):
        guard = always_true()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is True

    def test_always_false(self):
        guard = always_false()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is False

    def test_failures_exceeded(self):
        guard = failures_exceeded(3)
        signals = PolicySignals()

        ctx = StateContext(task_id="test", consecutive_failures=2)
        assert guard(signals, ctx) is False

        ctx = StateContext(task_id="test", consecutive_failures=3)
        assert guard(signals, ctx) is True

        ctx = StateContext(task_id="test", consecutive_failures=5)
        assert guard(signals, ctx) is True

    def test_completion_reached(self):
        guard = completion_reached(0.8)
        signals = PolicySignals()

        ctx = StateContext(task_id="test", phase_progress=0.5)
        assert guard(signals, ctx) is False

        ctx = StateContext(task_id="test", phase_progress=0.8)
        assert guard(signals, ctx) is True

        ctx = StateContext(task_id="test", phase_progress=1.0)
        assert guard(signals, ctx) is True


class TestCompoundGuards:
    """Tests for compound guard functions."""

    def test_all_of_both_true(self):
        guard = all_of(always_true(), always_true())
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is True

    def test_all_of_one_false(self):
        guard = all_of(always_true(), always_false())
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is False

    def test_any_of_one_true(self):
        guard = any_of(always_false(), always_true())
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is True

    def test_any_of_all_false(self):
        guard = any_of(always_false(), always_false())
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is False

    def test_not_guard(self):
        guard = not_guard(always_true())
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        assert guard(signals, ctx) is False

        guard = not_guard(always_false())
        assert guard(signals, ctx) is True


# =============================================================================
# HSM Engine Tests
# =============================================================================


class TestStateMachineConfig:
    """Tests for StateMachineConfig."""

    def test_create_task_config(self):
        config = create_task_config()
        assert config.name == "task"
        assert config.initial_state == TaskState.IDLE
        assert TaskState.COMPLETE in config.terminal_states
        assert TaskState.ABORTED in config.terminal_states

    def test_create_phase_config(self):
        config = create_phase_config(max_cycles=10, max_failures=5)
        assert config.name == "phase"
        assert config.initial_state == PhaseState.INIT
        assert PhaseState.COMPLETE in config.terminal_states
        assert PhaseState.FAILED in config.terminal_states

    def test_create_cycle_config(self):
        config = create_cycle_config()
        assert config.name == "cycle"
        assert config.initial_state == CycleState.PREPARE
        assert CycleState.DONE in config.terminal_states
        # CycleState only has DONE as terminal, no separate FAILED


class TestTaskStateMachine:
    """Tests for TaskStateMachine."""

    def test_initial_state(self):
        sm = TaskStateMachine()
        assert sm.current_state == TaskState.IDLE
        assert not sm.is_terminal

    def test_step_to_running(self):
        sm = TaskStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        # The start transition uses _always_true guard
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == TaskState.RUNNING

    def test_step_to_complete(self):
        sm = TaskStateMachine()
        signals = PolicySignals()
        # Set total_phases=1 so when current_phase_index=1, all phases are done
        ctx = StateContext(task_id="test", total_phases=1, current_phase_index=0)

        # First transition to RUNNING (IDLE -> RUNNING uses _always_true)
        sm.step(signals, ctx)

        # Then to COMPLETE (when current_phase_index >= total_phases)
        ctx.current_phase_index = 1  # Now >= total_phases (1)
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == TaskState.COMPLETE
        assert sm.is_terminal

    def test_no_transition_in_terminal(self):
        sm = TaskStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test", total_phases=1, current_phase_index=0)

        # Get to terminal state
        sm.step(signals, ctx)  # IDLE -> RUNNING
        ctx.current_phase_index = 1  # All phases done
        sm.step(signals, ctx)  # RUNNING -> COMPLETE

        assert sm.is_terminal

        # Try another step - should return not success
        result = sm.step(signals, ctx)
        assert not result.success


class TestPhaseStateMachine:
    """Tests for PhaseStateMachine."""

    def test_initial_state(self):
        sm = PhaseStateMachine()
        assert sm.current_state == PhaseState.INIT
        assert not sm.is_terminal

    def test_step_init_to_execute(self):
        sm = PhaseStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")

        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == PhaseState.EXECUTE

    def test_execute_to_evaluate(self):
        sm = PhaseStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")

        # INIT -> EXECUTE
        sm.step(signals, ctx)

        # EXECUTE -> EVALUATE (when cycle completes)
        ctx.set_data("cycle_complete", True)
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == PhaseState.EVALUATE

    def test_evaluate_to_synthesize_on_completion(self):
        sm = PhaseStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test", phase_progress=1.0)

        # Get to EVALUATE
        sm.step(signals, ctx)
        ctx.set_data("cycle_complete", True)
        sm.step(signals, ctx)

        # EVALUATE -> SYNTHESIZE (phase complete)
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == PhaseState.SYNTHESIZE

    def test_max_failures_to_failed(self):
        sm = PhaseStateMachine(max_failures=3)
        signals = PolicySignals()
        ctx = StateContext(task_id="test", consecutive_failures=3)

        # Get to EVALUATE
        sm.step(signals, ctx)
        ctx.set_data("cycle_complete", True)
        sm.step(signals, ctx)

        # EVALUATE -> FAILED (max failures)
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == PhaseState.FAILED
        assert sm.is_terminal

    def test_fallback_transition_prevents_deadlock(self):
        """Test that fallback transition fires when no other guard matches."""
        sm = PhaseStateMachine(max_cycles=5, max_failures=10)
        signals = PolicySignals()
        # Set up context where _can_retry returns False but max_failures not reached
        ctx = StateContext(
            task_id="test",
            consecutive_failures=5,  # > 3, so _can_retry = False
            cycle_count=2,  # < max_cycles
            phase_progress=0.0,  # not complete
        )
        ctx.set_data("speculation_enabled", False)

        # Get to EVALUATE
        sm.step(signals, ctx)
        ctx.set_data("cycle_complete", True)
        sm.step(signals, ctx)

        # At this point, we're in EVALUATE with:
        # - _can_retry = False (consecutive_failures >= 3)
        # - _failures_at_or_above(10) = False
        # - _phase_complete = False
        # - _speculation_enabled = False
        # The fallback transition should fire
        result = sm.step(signals, ctx)

        # Should have transitioned (either to FAILED via fallback or another state)
        assert result.success
        # The fallback should take us to FAILED
        assert sm.current_state == PhaseState.FAILED


class TestCycleStateMachine:
    """Tests for CycleStateMachine."""

    def test_initial_state(self):
        sm = CycleStateMachine()
        assert sm.current_state == CycleState.PREPARE
        assert not sm.is_terminal

    def test_prepare_to_run(self):
        sm = CycleStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        ctx.set_data("context_prepared", True)

        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == CycleState.RUN

    def test_run_to_assess(self):
        sm = CycleStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")

        # PREPARE -> RUN
        ctx.set_data("context_prepared", True)
        sm.step(signals, ctx)

        # RUN -> ASSESS
        ctx.set_data("execution_complete", True)
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == CycleState.ASSESS

    def test_assess_to_done(self):
        sm = CycleStateMachine()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")

        # Get to ASSESS
        ctx.set_data("context_prepared", True)
        sm.step(signals, ctx)
        ctx.set_data("execution_complete", True)
        sm.step(signals, ctx)

        # ASSESS -> DONE
        result = sm.step(signals, ctx)

        assert result.success
        assert sm.current_state == CycleState.DONE
        assert sm.is_terminal


class TestHierarchicalStateMachine:
    """Tests for HierarchicalStateMachine."""

    def test_creation(self):
        hsm = create_default_hsm()
        assert hsm.task.current_state == TaskState.IDLE
        assert hsm.current_phase is None
        assert hsm.current_cycle is None

    def test_active_states_initial(self):
        hsm = create_default_hsm()
        task, phase, cycle = hsm.active_states

        assert task == TaskState.IDLE
        assert phase is None
        assert cycle is None

    def test_step_starts_task(self):
        hsm = create_default_hsm()
        signals = PolicySignals()
        ctx = StateContext(task_id="test", total_phases=2)

        # First step: IDLE -> RUNNING
        result = hsm.step(signals, ctx)

        assert result.success
        assert hsm.task.current_state == TaskState.RUNNING
        # Phase machine is created on NEXT step into _step_running

    def test_step_creates_phase(self):
        hsm = create_default_hsm()
        signals = PolicySignals()
        ctx = StateContext(task_id="test", total_phases=1)

        # Step 1: IDLE -> RUNNING
        hsm.step(signals, ctx)
        assert hsm.task.current_state == TaskState.RUNNING

        # Step 2: Creates phase machine and steps it INIT -> EXECUTE
        result = hsm.step(signals, ctx)
        assert result.success
        assert hsm.current_phase is not None
        # The phase was created and stepped to EXECUTE
        assert hsm.current_phase.current_state == PhaseState.EXECUTE

    def test_reset_clears_all(self):
        hsm = create_default_hsm()
        signals = PolicySignals()
        ctx = StateContext(task_id="test")

        # Make some progress
        hsm.step(signals, ctx)  # IDLE -> RUNNING
        assert hsm.task.current_state == TaskState.RUNNING

        # Reset
        hsm.reset()

        assert hsm.task.current_state == TaskState.IDLE
        assert hsm.current_phase is None
        assert hsm.current_cycle is None


class TestStateEvents:
    """Tests for state entry/exit events."""

    def test_state_entry_event(self):
        # Uses kw_only=True so all args must be keyword args
        event = StateEntryEvent(
            level="phase",
            state=PhaseState.EXECUTE,
            from_state=PhaseState.INIT,
            transition_name="start",
        )
        assert event.state == PhaseState.EXECUTE
        assert event.from_state == PhaseState.INIT
        assert event.transition_name == "start"
        assert event.level == "phase"

    def test_state_exit_event(self):
        # Uses kw_only=True so all args must be keyword args
        event = StateExitEvent(
            level="task",
            state=TaskState.IDLE,
            to_state=TaskState.RUNNING,
            transition_name="begin",
        )
        assert event.state == TaskState.IDLE
        assert event.to_state == TaskState.RUNNING


# =============================================================================
# HSM Policy Tests
# =============================================================================


class TestDecisionToStateMapping:
    """Tests for DECISION_TO_STATE mapping."""

    def test_continue_maps_to_execute(self):
        assert DECISION_TO_STATE[CycleDecision.CONTINUE] == PhaseState.EXECUTE

    def test_complete_maps_to_synthesize(self):
        assert DECISION_TO_STATE[CycleDecision.COMPLETE] == PhaseState.SYNTHESIZE

    def test_speculate_maps_to_speculate(self):
        assert DECISION_TO_STATE[CycleDecision.SPECULATE] == PhaseState.SPECULATE

    def test_escalate_maps_to_escalate(self):
        assert DECISION_TO_STATE[CycleDecision.ESCALATE] == PhaseState.ESCALATE

    def test_abort_maps_to_failed(self):
        assert DECISION_TO_STATE[CycleDecision.ABORT] == PhaseState.FAILED

    def test_pivot_maps_to_none(self):
        assert DECISION_TO_STATE[CycleDecision.PIVOT] is None


class TestPolicyEvaluationCache:
    """Tests for PolicyEvaluationCache."""

    def test_initial_state_invalid(self):
        cache = PolicyEvaluationCache()
        ctx = StateContext(task_id="test")
        assert not cache.is_valid(PhaseState.EVALUATE, ctx)

    def test_update_makes_valid(self):
        cache = PolicyEvaluationCache()
        ctx = StateContext(task_id="test", cycle_count=5, consecutive_failures=2)
        action = PolicyAction(decision=CycleDecision.CONTINUE, reasoning="test")

        cache.update(
            phase_state=PhaseState.EVALUATE,
            context=ctx,
            action=action,
            confidence_map={PhaseState.EXECUTE: 0.8},
        )

        assert cache.is_valid(PhaseState.EVALUATE, ctx)
        assert cache.action == action
        assert cache.confidence_map[PhaseState.EXECUTE] == 0.8

    def test_invalidation_on_cycle_change(self):
        cache = PolicyEvaluationCache()
        ctx = StateContext(task_id="test", cycle_count=5)
        action = PolicyAction(decision=CycleDecision.CONTINUE, reasoning="test")

        cache.update(PhaseState.EVALUATE, ctx, action, {})
        assert cache.is_valid(PhaseState.EVALUATE, ctx)

        # Change cycle count
        ctx2 = StateContext(task_id="test", cycle_count=6)
        assert not cache.is_valid(PhaseState.EVALUATE, ctx2)


class TestPolicyGuardAdapter:
    """Tests for PolicyGuardAdapter."""

    def test_create_guard(self):
        policy = HeuristicCyclePolicy()
        adapter = PolicyGuardAdapter(policy)

        guard = adapter.create_guard(PhaseState.EXECUTE, confidence_threshold=0.5)

        assert callable(guard)

    def test_evaluate_returns_confidence_map(self):
        from cyntra.core.topology.schema import TaskTopology, TopologyPhase

        policy = HeuristicCyclePolicy()
        topology = TaskTopology(
            name="test",
            phases=[TopologyPhase(name="test-phase", agents=[])],
        )
        phase = topology.phases[0]

        adapter = PolicyGuardAdapter(policy, topology, phase)
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        ctx.set_data("phase_state", PhaseState.EVALUATE)

        confidence_map = adapter.evaluate(PhaseState.EVALUATE, signals, ctx)

        assert isinstance(confidence_map, dict)
        # Should have at least one state mapped
        assert len(confidence_map) > 0


class TestHSMPolicy:
    """Tests for HSMPolicy wrapper."""

    def test_wraps_base_policy(self):
        base = HeuristicCyclePolicy()
        wrapped = HSMPolicy(base)

        assert wrapped.base_policy is base

    def test_evaluate_without_hsm(self):
        from cyntra.core.topology.schema import TaskTopology, TopologyPhase

        base = HeuristicCyclePolicy()
        wrapped = HSMPolicy(base)

        topology = TaskTopology(
            name="test",
            phases=[TopologyPhase(name="test-phase", agents=[])],
        )
        signals = PolicySignals()

        action = wrapped.evaluate(topology, topology.phases[0], signals, [])

        assert isinstance(action, PolicyAction)

    def test_wrap_policy_for_hsm_helper(self):
        wrapped = wrap_policy_for_hsm()

        assert isinstance(wrapped, HSMPolicy)
        assert isinstance(wrapped.base_policy, HeuristicCyclePolicy)


# =============================================================================
# HSM Dynamics Tests
# =============================================================================


class TestTrapDetectionConfig:
    """Tests for TrapDetectionConfig."""

    def test_default_values(self):
        config = TrapDetectionConfig()

        assert config.severe_trap_potential == -5.0
        assert config.moderate_trap_potential == -2.0
        assert config.failure_trap_threshold == 3
        assert config.success_potential == 0.0
        assert config.abort_potential == -10.0

    def test_custom_values(self):
        config = TrapDetectionConfig(
            severe_trap_potential=-10.0,
            failure_trap_threshold=5,
        )

        assert config.severe_trap_potential == -10.0
        assert config.failure_trap_threshold == 5


class TestHSMStateHasher:
    """Tests for HSMStateHasher."""

    def test_deterministic_hash(self):
        hasher = HSMStateHasher()
        ctx = StateContext(
            task_id="test",
            phase_progress=0.5,
            consecutive_failures=2,
            cycle_count=3,
        )

        hash1 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)
        hash2 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)

        assert hash1 == hash2

    def test_different_states_different_hash(self):
        hasher = HSMStateHasher()
        ctx = StateContext(task_id="test")

        hash1 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)
        hash2 = hasher.hash_state(TaskState.RUNNING, PhaseState.EVALUATE, None, ctx)

        assert hash1 != hash2

    def test_progress_bucketing(self):
        hasher = HSMStateHasher(progress_buckets=10)

        ctx1 = StateContext(task_id="test", phase_progress=0.05)
        ctx2 = StateContext(task_id="test", phase_progress=0.15)
        ctx3 = StateContext(task_id="test", phase_progress=0.04)

        hash1 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx1)
        hash2 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx2)
        hash3 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx3)

        # 0.05 and 0.04 are in same bucket (0)
        assert hash1 == hash3
        # 0.15 is in different bucket (1)
        assert hash1 != hash2

    def test_failure_capping(self):
        hasher = HSMStateHasher(failure_threshold=5)

        ctx1 = StateContext(task_id="test", consecutive_failures=5)
        ctx2 = StateContext(task_id="test", consecutive_failures=10)

        hash1 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx1)
        hash2 = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx2)

        # Both capped at 5
        assert hash1 == hash2

    def test_hash_format(self):
        hasher = HSMStateHasher()
        ctx = StateContext(task_id="test", phase_progress=0.3, consecutive_failures=1, cycle_count=2)

        hash_str = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, CycleState.RUN, ctx)

        assert "task:RUNNING" in hash_str
        assert "phase:EXECUTE" in hash_str
        assert "cycle:RUN" in hash_str
        assert "progress:" in hash_str
        assert "failures:" in hash_str
        assert "cycles:" in hash_str

    def test_compact_hash(self):
        hasher = HSMStateHasher()
        ctx = StateContext(task_id="test")

        compact = hasher.get_compact_hash(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)

        # Should be 12 characters (truncated MD5)
        assert len(compact) == 12
        assert all(c in "0123456789abcdef" for c in compact)


class TestInMemoryDynamicsDB:
    """Tests for InMemoryDynamicsDB."""

    def test_log_and_retrieve_transition(self):
        db = InMemoryDynamicsDB()
        record = TransitionRecord(
            timestamp=datetime.now(timezone.utc),
            from_state_id="state_a",
            to_state_id="state_b",
            transition_name="test_transition",
            action_taken="continue",
            outcome="success",
            tokens_used=1000,
            time_elapsed_ms=5000,
            task_id="test-task",
            phase_name="phase1",
            phase_index=0,
            cycle_index=1,
        )

        db.log_transition(record)

        assert len(db.transitions) == 1
        assert db.get_transition_count("state_a", "state_b") == 1

    def test_potential_set_and_get(self):
        db = InMemoryDynamicsDB()

        db.set_potential("state_a", -2.5)

        assert db.get_potential("state_a") == -2.5
        assert db.get_potential("nonexistent") is None

    def test_transition_probability(self):
        db = InMemoryDynamicsDB()

        # Add multiple transitions from state_a
        for _ in range(3):
            record = TransitionRecord(
                timestamp=datetime.now(timezone.utc),
                from_state_id="state_a",
                to_state_id="state_b",
                transition_name="test",
                action_taken="continue",
                outcome="success",
                tokens_used=100,
                time_elapsed_ms=100,
                task_id="test",
                phase_name="p",
                phase_index=0,
                cycle_index=0,
            )
            db.log_transition(record)

        for _ in range(1):
            record = TransitionRecord(
                timestamp=datetime.now(timezone.utc),
                from_state_id="state_a",
                to_state_id="state_c",
                transition_name="test",
                action_taken="continue",
                outcome="success",
                tokens_used=100,
                time_elapsed_ms=100,
                task_id="test",
                phase_name="p",
                phase_index=0,
                cycle_index=0,
            )
            db.log_transition(record)

        prob_b = db.get_transition_probability("state_a", "state_b")
        prob_c = db.get_transition_probability("state_a", "state_c")

        # With Laplace smoothing, probabilities should be reasonable
        assert prob_b > prob_c  # More transitions to state_b
        assert 0 < prob_b < 1
        assert 0 < prob_c < 1


class TestHSMDynamicsLogger:
    """Tests for HSMDynamicsLogger."""

    def test_log_transition_to_db(self):
        db = InMemoryDynamicsDB()
        hasher = HSMStateHasher()
        logger = HSMDynamicsLogger(hasher, db)

        ctx = StateContext(task_id="test", current_phase_name="phase1")

        from_snapshot = HSMStateSnapshot(
            state_path="task:RUNNING|phase:EXECUTE",
            task_state=TaskState.RUNNING,
            phase_state=PhaseState.EXECUTE,
            cycle_state=None,
            continuous_features={"progress": 0.5, "failures": 0.0, "cycles": 1.0},
        )
        to_snapshot = HSMStateSnapshot(
            state_path="task:RUNNING|phase:EVALUATE",
            task_state=TaskState.RUNNING,
            phase_state=PhaseState.EVALUATE,
            cycle_state=None,
            continuous_features={"progress": 0.5, "failures": 0.0, "cycles": 1.0},
        )

        record = logger.log_transition(
            from_snapshot, to_snapshot, "cycle_done", ctx, "continue", "success"
        )

        assert record is not None
        assert len(db.transitions) == 1
        assert db.transitions[0].transition_name == "cycle_done"

    def test_pending_records_without_db(self):
        hasher = HSMStateHasher()
        logger = HSMDynamicsLogger(hasher, db=None)

        ctx = StateContext(task_id="test", current_phase_name="phase1")

        from_snapshot = HSMStateSnapshot(
            state_path="a",
            task_state=TaskState.RUNNING,
            phase_state=None,
            cycle_state=None,
            continuous_features={},
        )
        to_snapshot = HSMStateSnapshot(
            state_path="b",
            task_state=TaskState.RUNNING,
            phase_state=None,
            cycle_state=None,
            continuous_features={},
        )

        logger.log_transition(from_snapshot, to_snapshot, "test", ctx)

        assert logger.get_pending_count() == 1

        # Flush to DB
        db = InMemoryDynamicsDB()
        count = logger.flush_to_db(db)

        assert count == 1
        assert logger.get_pending_count() == 0
        assert len(db.transitions) == 1


class TestHSMPotentialLookup:
    """Tests for HSMPotentialLookup."""

    def test_terminal_state_potentials(self):
        hasher = HSMStateHasher()
        lookup = HSMPotentialLookup(hasher)
        ctx = StateContext(task_id="test")

        # Complete state has potential 0
        assert lookup.get_potential(TaskState.COMPLETE, None, None, ctx) == 0.0

        # Aborted state has negative potential
        assert lookup.get_potential(TaskState.ABORTED, None, None, ctx) == -10.0

    def test_custom_terminal_potentials(self):
        hasher = HSMStateHasher()
        config = TrapDetectionConfig(success_potential=1.0, abort_potential=-5.0)
        lookup = HSMPotentialLookup(hasher, trap_config=config)
        ctx = StateContext(task_id="test")

        assert lookup.get_potential(TaskState.COMPLETE, None, None, ctx) == 1.0
        assert lookup.get_potential(TaskState.ABORTED, None, None, ctx) == -5.0

    def test_cache_lookup(self):
        hasher = HSMStateHasher()
        db = InMemoryDynamicsDB()
        lookup = HSMPotentialLookup(hasher, db)

        ctx = StateContext(task_id="test")
        state_id = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)
        db.set_potential(state_id, -3.5)

        # First lookup - from DB
        potential = lookup.get_potential(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)
        assert potential == -3.5

        # Second lookup - from cache
        potential = lookup.get_potential(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)
        assert potential == -3.5

    def test_estimate_trap_probability_severe(self):
        hasher = HSMStateHasher()
        db = InMemoryDynamicsDB()
        lookup = HSMPotentialLookup(hasher, db)

        ctx = StateContext(task_id="test")
        state_id = hasher.hash_state(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)
        db.set_potential(state_id, -6.0)  # Below severe threshold

        prob = lookup.estimate_trap_probability(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)

        assert prob == 0.8  # Severe trap probability

    def test_estimate_trap_probability_failures(self):
        hasher = HSMStateHasher()
        lookup = HSMPotentialLookup(hasher)

        ctx = StateContext(task_id="test", consecutive_failures=4)

        prob = lookup.estimate_trap_probability(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)

        # Base (0.6) + increment for 1 extra failure (0.1) = 0.7
        assert prob == pytest.approx(0.7)

    def test_estimate_trap_probability_stagnation(self):
        hasher = HSMStateHasher()
        lookup = HSMPotentialLookup(hasher)

        ctx = StateContext(task_id="test", cycles_without_progress=5)

        prob = lookup.estimate_trap_probability(TaskState.RUNNING, PhaseState.EXECUTE, None, ctx)

        # Base (0.4) + increment for 2 extra cycles (0.2) = 0.6
        assert prob == pytest.approx(0.6)


class TestHSMMemoryIntegration:
    """Tests for HSMMemoryIntegration."""

    def test_creation_without_db(self):
        integration = HSMMemoryIntegration()

        assert integration.memory_db is None
        assert integration.max_patterns == 5

    def test_inject_patterns_without_db(self):
        integration = HSMMemoryIntegration()
        ctx = StateContext(task_id="test")

        patterns = integration.inject_patterns(ctx)

        assert patterns == []

    def test_extract_observation(self):
        integration = HSMMemoryIntegration()
        ctx = StateContext(
            task_id="test-task",
            working_approaches=["approach1"],
            failed_approaches=["failed1"],
            key_findings=["finding1"],
        )
        ctx.set_data("task_tags", ["tag1", "tag2"])
        ctx.set_data("task_domain", "testing")

        trace = ExecutionTrace(
            task_id="test-task",
            topology_name="test-topology",
        )

        observation = integration.extract_observation(ctx, trace, "success")

        assert observation["task_id"] == "test-task"
        assert observation["outcome"] == "success"
        assert observation["working_approaches"] == ["approach1"]
        assert observation["failed_approaches"] == ["failed1"]
        assert observation["tags"] == ["tag1", "tag2"]
        assert observation["domain"] == "testing"


class TestDynamicsIntegrationFactory:
    """Tests for create_dynamics_integration factory."""

    def test_creates_all_components(self):
        hasher, logger, lookup, memory = create_dynamics_integration()

        assert isinstance(hasher, HSMStateHasher)
        assert isinstance(logger, HSMDynamicsLogger)
        assert isinstance(lookup, HSMPotentialLookup)
        assert isinstance(memory, HSMMemoryIntegration)

    def test_with_custom_params(self):
        db = InMemoryDynamicsDB()
        hasher, logger, lookup, memory = create_dynamics_integration(
            db=db,
            progress_buckets=20,
            max_patterns=10,
        )

        assert hasher.progress_buckets == 20
        assert memory.max_patterns == 10
        assert lookup.db is db


# =============================================================================
# Integration Tests
# =============================================================================


class TestHSMIntegration:
    """Integration tests for the full HSM system."""

    def test_task_starts_and_progresses(self):
        """Test that starting a task and then stepping creates phase."""
        hsm = create_default_hsm()
        signals = PolicySignals()
        ctx = StateContext(task_id="integration-test", total_phases=1)

        # Step 1: IDLE -> RUNNING
        result = hsm.step(signals, ctx)
        assert result.success
        assert hsm.task.current_state == TaskState.RUNNING

        # Step 2: Creates phase and steps it
        result = hsm.step(signals, ctx)
        assert result.success
        assert hsm.current_phase is not None
        assert hsm.current_phase.current_state == PhaseState.EXECUTE

    def test_phase_reaches_execute_state(self):
        """Test that phase reaches EXECUTE state."""
        hsm = create_default_hsm()
        signals = PolicySignals()
        ctx = StateContext(task_id="integration-test", total_phases=1)

        # Get to EXECUTE state
        hsm.step(signals, ctx)  # IDLE -> RUNNING
        hsm.step(signals, ctx)  # Create phase, INIT -> EXECUTE

        assert hsm.current_phase is not None
        assert hsm.current_phase.current_state == PhaseState.EXECUTE

    def test_phase_failure_with_max_failures(self):
        """Test that phase transitions to FAILED when max failures reached."""
        # Test the phase state machine directly for simpler failure testing
        sm = PhaseStateMachine(max_failures=2)
        signals = PolicySignals()
        # Start with failures at the limit
        ctx = StateContext(task_id="failure-test", consecutive_failures=2)

        # INIT -> EXECUTE
        sm.step(signals, ctx)
        assert sm.current_state == PhaseState.EXECUTE

        # Set cycle complete flag
        ctx.set_data("cycle_complete", True)

        # EXECUTE -> EVALUATE
        sm.step(signals, ctx)
        assert sm.current_state == PhaseState.EVALUATE

        # With failures >= max_failures, EVALUATE -> FAILED
        result = sm.step(signals, ctx)
        assert result.success
        assert sm.current_state == PhaseState.FAILED
        assert sm.is_terminal

    def test_dynamics_integration(self):
        """Test that dynamics components work together."""
        db = InMemoryDynamicsDB()
        hasher, logger, lookup, memory = create_dynamics_integration(db=db)

        ctx = StateContext(
            task_id="dynamics-test",
            current_phase_name="phase1",
            phase_progress=0.5,
            consecutive_failures=1,
            cycle_count=3,
        )

        # Create state snapshots
        from_snapshot = HSMStateSnapshot(
            state_path="task:RUNNING|phase:EXECUTE",
            task_state=TaskState.RUNNING,
            phase_state=PhaseState.EXECUTE,
            cycle_state=None,
            continuous_features={"progress": 0.5, "failures": 1.0, "cycles": 3.0},
        )
        to_snapshot = HSMStateSnapshot(
            state_path="task:RUNNING|phase:EVALUATE",
            task_state=TaskState.RUNNING,
            phase_state=PhaseState.EVALUATE,
            cycle_state=None,
            continuous_features={"progress": 0.5, "failures": 1.0, "cycles": 3.0},
        )

        # Log transition
        record = logger.log_transition(
            from_snapshot, to_snapshot, "cycle_done", ctx
        )

        assert record is not None
        assert len(db.transitions) == 1

        # Set potential for the new state
        to_state_id = hasher.hash_hsm_snapshot(to_snapshot)
        db.set_potential(to_state_id, -1.5)

        # Look up potential
        potential = lookup.get_potential(
            TaskState.RUNNING, PhaseState.EVALUATE, None, ctx
        )
        assert potential == -1.5
