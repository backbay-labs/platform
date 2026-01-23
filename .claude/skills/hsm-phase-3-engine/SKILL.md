---
name: hsm-phase-3
description: Phase 3 - Implement HSM engine. Creates hsm_engine.py
triggers:
  - "/hsm-phase-3"
  - "hsm engine implementation"
---

# HSM Phase 3: Engine Implementation

Implement the core state machine execution engine.

## Prerequisites

- Phase 1: `docs/hsm-architecture.md`
- Phase 2: `hsm_schema.py`

## Objective

Create `kernel/src/cyntra/core/topology/hsm_engine.py` with:
- Base `StateMachine` class
- `HierarchicalStateMachine` wrapper
- Concrete machines: `TaskStateMachine`, `PhaseStateMachine`, `CycleStateMachine`

## Execution

Launch **3 agents in CASCADE** (each builds on previous):

### Agent 1: Base StateMachine

```python
from abc import ABC, abstractmethod
from cyntra.core.topology.hsm_schema import *
from cyntra.core.topology.cycle import PolicySignals

class StateMachine(ABC):
    """Base class for all state machines."""

    def __init__(self, config: StateMachineConfig) -> None:
        self.config = config
        self._current_state = config.initial_state
        self._history: list[TransitionResult] = []
        self._transition_count = 0

    @property
    def current_state(self) -> Enum:
        return self._current_state

    @property
    def is_terminal(self) -> bool:
        return self._current_state in self.config.terminal_states

    def can_transition(self, to_state: Enum) -> bool:
        """Check if transition to target state is possible."""
        for t in self.config.transitions:
            if t.from_state == self._current_state and t.to_state == to_state:
                return True
        return False

    def step(self, signals: PolicySignals, context: StateContext) -> TransitionResult:
        """Execute one state machine step."""
        if self.is_terminal:
            return TransitionResult(
                success=False,
                from_state=self._current_state,
                to_state=None,
                transition_name=None,
                action_result=None,
                error="Already in terminal state",
            )

        # Safety check
        self._transition_count += 1
        if self._transition_count > self.config.max_transitions:
            return TransitionResult(
                success=False,
                from_state=self._current_state,
                to_state=None,
                transition_name=None,
                action_result=None,
                error="Max transitions exceeded",
            )

        # Find valid transition (priority order)
        transitions = sorted(
            [t for t in self.config.transitions if t.from_state == self._current_state],
            key=lambda t: -t.priority,
        )

        for transition in transitions:
            if transition.guard(signals, context):
                # Execute action
                action_result = None
                if transition.action:
                    action_result = transition.action(context)

                # Perform transition
                old_state = self._current_state
                self._current_state = transition.to_state

                result = TransitionResult(
                    success=True,
                    from_state=old_state,
                    to_state=transition.to_state,
                    transition_name=transition.name,
                    action_result=action_result,
                )
                self._history.append(result)
                return result

        # No valid transition - stay in current state
        return TransitionResult(
            success=False,
            from_state=self._current_state,
            to_state=None,
            transition_name=None,
            action_result=None,
            error="No valid transition",
        )

    def reset(self) -> None:
        """Reset to initial state."""
        self._current_state = self.config.initial_state
        self._history.clear()
        self._transition_count = 0

    def get_history(self) -> list[TransitionResult]:
        return self._history.copy()
```

### Agent 2: HierarchicalStateMachine

```python
class HierarchicalStateMachine:
    """Manages nested state machines with event propagation."""

    def __init__(
        self,
        task_machine: "TaskStateMachine",
        phase_machine_factory: Callable[[], "PhaseStateMachine"],
        cycle_machine_factory: Callable[[], "CycleStateMachine"],
    ) -> None:
        self.task = task_machine
        self._phase_factory = phase_machine_factory
        self._cycle_factory = cycle_machine_factory
        self._current_phase: PhaseStateMachine | None = None
        self._current_cycle: CycleStateMachine | None = None

    @property
    def active_states(self) -> tuple[TaskState, PhaseState | None, CycleState | None]:
        return (
            self.task.current_state,
            self._current_phase.current_state if self._current_phase else None,
            self._current_cycle.current_state if self._current_cycle else None,
        )

    def step(self, signals: PolicySignals, context: StateContext) -> TransitionResult:
        """Step the HSM - propagates through levels."""

        # Check task level first
        if self.task.is_terminal:
            return TransitionResult(
                success=False,
                from_state=self.task.current_state,
                to_state=None,
                transition_name=None,
                action_result=None,
                error="Task complete",
            )

        # If task is RUNNING, step the phase machine
        if self.task.current_state == TaskState.RUNNING:
            if self._current_phase is None:
                self._current_phase = self._phase_factory()

            # If phase is in EXECUTE, step the cycle machine
            if self._current_phase.current_state == PhaseState.EXECUTE:
                if self._current_cycle is None:
                    self._current_cycle = self._cycle_factory()

                result = self._current_cycle.step(signals, context)

                # Propagate cycle completion
                if self._current_cycle.is_terminal:
                    self._current_cycle = None
                    return self._current_phase.step(signals, context)

                return result

            # Step phase machine
            result = self._current_phase.step(signals, context)

            # Propagate phase completion
            if self._current_phase.is_terminal:
                if self._current_phase.current_state == PhaseState.COMPLETE:
                    context.current_phase_index += 1
                    if context.current_phase_index >= context.total_phases:
                        return self.task.step(signals, context)
                self._current_phase = None

            return result

        # Step task machine
        return self.task.step(signals, context)

    def get_trace(self) -> ExecutionTrace:
        """Build execution trace from all levels."""
        # Implementation combines histories from all machines
        ...
```

### Agent 3: Concrete Machines

```python
# Default guards
def always_true(signals: PolicySignals, context: StateContext) -> bool:
    return True

def phase_complete(signals: PolicySignals, context: StateContext) -> bool:
    return context.phase_progress >= 1.0

def all_phases_done(signals: PolicySignals, context: StateContext) -> bool:
    return context.current_phase_index >= context.total_phases

def failures_below_threshold(threshold: int):
    def guard(signals: PolicySignals, context: StateContext) -> bool:
        return context.consecutive_failures < threshold
    return guard

def failures_at_threshold(threshold: int):
    def guard(signals: PolicySignals, context: StateContext) -> bool:
        return context.consecutive_failures >= threshold
    return guard

# TaskStateMachine
def create_task_config() -> StateMachineConfig:
    return StateMachineConfig(
        name="task",
        initial_state=TaskState.IDLE,
        terminal_states={TaskState.COMPLETE, TaskState.ABORTED},
        transitions=[
            Transition(TaskState.IDLE, TaskState.RUNNING, "start", always_true),
            Transition(TaskState.RUNNING, TaskState.COMPLETE, "finish", all_phases_done),
            Transition(TaskState.RUNNING, TaskState.ABORTED, "abort", lambda s, c: s.abort_requested),
        ],
    )

class TaskStateMachine(StateMachine):
    def __init__(self) -> None:
        super().__init__(create_task_config())

# PhaseStateMachine
def create_phase_config() -> StateMachineConfig:
    return StateMachineConfig(
        name="phase",
        initial_state=PhaseState.INIT,
        terminal_states={PhaseState.COMPLETE, PhaseState.FAILED},
        transitions=[
            Transition(PhaseState.INIT, PhaseState.EXECUTE, "start_execute", always_true),
            Transition(PhaseState.EXECUTE, PhaseState.EVALUATE, "cycle_done", always_true),
            Transition(PhaseState.EVALUATE, PhaseState.SYNTHESIZE, "success", phase_complete),
            Transition(PhaseState.EVALUATE, PhaseState.EXECUTE, "retry", failures_below_threshold(2), priority=1),
            Transition(PhaseState.EVALUATE, PhaseState.SPECULATE, "speculate", failures_at_threshold(2), priority=2),
            Transition(PhaseState.EVALUATE, PhaseState.ESCALATE, "escalate", failures_at_threshold(3), priority=3),
            Transition(PhaseState.SPECULATE, PhaseState.EVALUATE, "spec_done", always_true),
            Transition(PhaseState.ESCALATE, PhaseState.EXECUTE, "help_received", always_true),
            Transition(PhaseState.SYNTHESIZE, PhaseState.COMPLETE, "synth_done", always_true),
        ],
    )

class PhaseStateMachine(StateMachine):
    def __init__(self) -> None:
        super().__init__(create_phase_config())

# CycleStateMachine
def create_cycle_config() -> StateMachineConfig:
    return StateMachineConfig(
        name="cycle",
        initial_state=CycleState.PREPARE,
        terminal_states={CycleState.DONE},
        transitions=[
            Transition(CycleState.PREPARE, CycleState.RUN, "start_run", always_true),
            Transition(CycleState.RUN, CycleState.ASSESS, "run_complete", always_true),
            Transition(CycleState.ASSESS, CycleState.DONE, "assess_done", always_true),
        ],
    )

class CycleStateMachine(StateMachine):
    def __init__(self) -> None:
        super().__init__(create_cycle_config())
```

## Synthesis

Combine into `hsm_engine.py` maintaining class hierarchy.

## Verification

```python
# Test basic operation
from cyntra.core.topology.hsm_engine import (
    TaskStateMachine, PhaseStateMachine, CycleStateMachine,
    HierarchicalStateMachine,
)
from cyntra.core.topology.cycle import PolicySignals

task = TaskStateMachine()
assert task.current_state == TaskState.IDLE

signals = PolicySignals()
context = StateContext(...)

result = task.step(signals, context)
assert result.success
assert task.current_state == TaskState.RUNNING
```
