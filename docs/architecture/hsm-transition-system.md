# HSM Transition System Design

**Status:** Design Phase
**Created:** 2026-01-22
**Purpose:** Define the complete transition system for the Hierarchical State Machine (HSM) orchestrator

---

## Overview

The HSM orchestrator uses a hierarchical state machine to manage task execution across three levels:
- **Task Level**: Overall task lifecycle (IDLE → RUNNING → COMPLETE/ABORTED)
- **Phase Level**: Individual phase execution within a task
- **Cycle Level**: Individual workcell execution cycles within a phase

This document defines the transition system that governs state changes at each level.

---

## Core Transition Model

### Transition Dataclass

```python
from dataclasses import dataclass
from typing import Callable, Any
from enum import Enum

@dataclass
class Transition:
    """
    A transition between two states in the HSM.

    Transitions are evaluated in priority order. The first transition
    whose guard returns True is taken.
    """
    from_state: State
    to_state: State
    name: str  # Human-readable name (e.g., "complete_on_success")

    # Guard: Returns True if this transition should fire
    guard: Callable[[PolicySignals, StateContext], bool]

    # Action: Side effects to execute during transition
    action: Callable[[StateContext], None]

    # Priority: Higher = checked first (default 0)
    priority: int = 0

    # Metadata
    description: str = ""
    escalation_type: EscalationType | None = None


@dataclass
class StateContext:
    """
    Shared context available to guards and actions.

    Contains all state needed for transition decisions:
    - Current execution state
    - Historical data
    - Budget/resource tracking
    - External signals
    """

    # Current state
    current_state: State
    state_entry_time: datetime

    # Execution history
    attempts: list[AttemptSummary]
    phase_outputs: dict[str, PhaseOutput]

    # Signals
    signals: PolicySignals

    # Budget tracking
    tokens_used: int
    tokens_remaining: int
    time_used_ms: int
    time_remaining_ms: int

    # Phase tracking
    current_phase_index: int
    total_phases: int
    phase_completion: float  # 0-1

    # Cycle tracking
    cycle_number: int
    max_cycles: int
    consecutive_failures: int
    cycles_without_progress: int

    # External control
    abort_requested: bool = False
    pause_requested: bool = False

    # Metadata
    metadata: dict[str, Any] = field(default_factory=dict)
```

---

## Guard Types

Guards are predicates that determine whether a transition should fire. We define standard guard types that can be composed.

### 1. Signal Threshold Guards

```python
class ThresholdGuard:
    """Guard based on signal threshold comparison."""

    @staticmethod
    def failures_exceed(threshold: int) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when consecutive failures exceed threshold."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return signals.consecutive_failures >= threshold
        return guard

    @staticmethod
    def completion_reached(threshold: float) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when phase completion reaches threshold."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return signals.phase_completion >= threshold
        return guard

    @staticmethod
    def trap_probability_high(threshold: float) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when trap probability exceeds threshold."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return signals.trap_probability >= threshold
        return guard

    @staticmethod
    def gates_passing(threshold: float) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when gate pass rate exceeds threshold."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return signals.gates_pass_rate >= threshold
        return guard
```

### 2. Timeout Guards

```python
class TimeoutGuard:
    """Guard based on time limits."""

    @staticmethod
    def elapsed_exceeds(max_ms: int) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when elapsed time in current state exceeds limit."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            elapsed = (datetime.now(timezone.utc) - ctx.state_entry_time).total_seconds() * 1000
            return elapsed > max_ms
        return guard

    @staticmethod
    def budget_depleted(threshold: float = 0.1) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when remaining time budget falls below threshold."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            if ctx.time_remaining_ms <= 0:
                return True
            ratio = ctx.time_remaining_ms / (ctx.time_used_ms + ctx.time_remaining_ms)
            return ratio < threshold
        return guard
```

### 3. Progress Guards

```python
class ProgressGuard:
    """Guard based on progress metrics."""

    @staticmethod
    def stagnated(cycles: int) -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when no progress for N cycles."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return ctx.cycles_without_progress >= cycles
        return guard

    @staticmethod
    def phase_complete() -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when current phase is complete."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return signals.phase_completion >= 1.0
        return guard

    @staticmethod
    def all_phases_complete() -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when all phases are complete."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return ctx.current_phase_index >= ctx.total_phases - 1 and signals.phase_completion >= 1.0
        return guard
```

### 4. External Event Guards

```python
class EventGuard:
    """Guard based on external events."""

    @staticmethod
    def abort_requested() -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when abort is requested."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return ctx.abort_requested
        return guard

    @staticmethod
    def pause_requested() -> Callable[[PolicySignals, StateContext], bool]:
        """Fire when pause is requested."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return ctx.pause_requested
        return guard
```

### 5. Compound Guards

```python
class CompoundGuard:
    """Compose multiple guards with logical operators."""

    @staticmethod
    def all_of(*guards: Callable) -> Callable[[PolicySignals, StateContext], bool]:
        """AND - all guards must return True."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return all(g(signals, ctx) for g in guards)
        return guard

    @staticmethod
    def any_of(*guards: Callable) -> Callable[[PolicySignals, StateContext], bool]:
        """OR - at least one guard must return True."""
        def guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return any(g(signals, ctx) for g in guards)
        return guard

    @staticmethod
    def not_(guard: Callable) -> Callable[[PolicySignals, StateContext], bool]:
        """NOT - invert guard result."""
        def not_guard(signals: PolicySignals, ctx: StateContext) -> bool:
            return not guard(signals, ctx)
        return not_guard
```

---

## Transition Actions

Actions are side effects executed during a transition. They can update context, emit events, or trigger external operations.

### Standard Actions

```python
class TransitionAction:
    """Standard transition actions."""

    @staticmethod
    def noop(ctx: StateContext) -> None:
        """No-op action."""
        pass

    @staticmethod
    def increment_cycle(ctx: StateContext) -> None:
        """Increment cycle counter."""
        ctx.cycle_number += 1

    @staticmethod
    def reset_failures(ctx: StateContext) -> None:
        """Reset consecutive failure counter."""
        ctx.consecutive_failures = 0
        ctx.cycles_without_progress = 0

    @staticmethod
    def log_escalation(escalation_type: EscalationType, reason: str) -> Callable[[StateContext], None]:
        """Log an escalation event."""
        def action(ctx: StateContext) -> None:
            logger.warning(f"Escalation: {escalation_type.value} - {reason}")
            ctx.metadata.setdefault("escalations", []).append({
                "type": escalation_type.value,
                "reason": reason,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
        return action

    @staticmethod
    def mark_phase_complete(ctx: StateContext) -> None:
        """Mark current phase as complete and advance."""
        ctx.phase_outputs[f"phase_{ctx.current_phase_index}"] = ctx.signals.phase_completion
        ctx.current_phase_index += 1
        ctx.cycle_number = 0  # Reset for next phase

    @staticmethod
    def record_attempt(ctx: StateContext) -> None:
        """Record the current cycle attempt."""
        # This would be called to persist attempt data
        # Implementation depends on storage layer
        pass
```

---

## State Machines

### 1. TaskStateMachine

**Purpose:** Manages overall task lifecycle

**States:**
- `IDLE`: Task created but not yet started
- `RUNNING`: Task is executing
- `COMPLETE`: Task completed successfully
- `ABORTED`: Task terminated before completion

**Transition Table:**

| From | To | Name | Guard | Action | Priority |
|------|-----|------|-------|--------|----------|
| IDLE | RUNNING | start_task | always_true | noop | 0 |
| RUNNING | COMPLETE | all_phases_done | all_phases_complete() | noop | 100 |
| RUNNING | ABORTED | user_abort | abort_requested() | log_escalation(HUMAN_REVIEW, "User abort") | 200 |
| RUNNING | ABORTED | timeout_abort | budget_depleted(0.0) | log_escalation(HUMAN_REVIEW, "Budget exhausted") | 150 |
| RUNNING | ABORTED | fatal_error | stagnated(10) | log_escalation(HUMAN_REVIEW, "Stagnated") | 50 |
| RUNNING | RUNNING | continue_phase | always_true | noop | 0 |

**Implementation:**

```python
class TaskState(Enum):
    IDLE = "idle"
    RUNNING = "running"
    COMPLETE = "complete"
    ABORTED = "aborted"


def build_task_transitions() -> list[Transition]:
    """Build transition table for task-level state machine."""
    return [
        # Abort transitions (highest priority)
        Transition(
            from_state=TaskState.RUNNING,
            to_state=TaskState.ABORTED,
            name="user_abort",
            guard=EventGuard.abort_requested(),
            action=TransitionAction.log_escalation(
                EscalationType.HUMAN_REVIEW,
                "User requested abort"
            ),
            priority=200,
            description="User manually aborted the task",
        ),

        Transition(
            from_state=TaskState.RUNNING,
            to_state=TaskState.ABORTED,
            name="timeout_abort",
            guard=TimeoutGuard.budget_depleted(0.0),
            action=TransitionAction.log_escalation(
                EscalationType.HUMAN_REVIEW,
                "Time budget exhausted"
            ),
            priority=150,
            description="Ran out of time budget",
        ),

        # Completion transitions
        Transition(
            from_state=TaskState.RUNNING,
            to_state=TaskState.COMPLETE,
            name="all_phases_done",
            guard=ProgressGuard.all_phases_complete(),
            action=TransitionAction.noop,
            priority=100,
            description="All phases completed successfully",
        ),

        # Stagnation abort
        Transition(
            from_state=TaskState.RUNNING,
            to_state=TaskState.ABORTED,
            name="fatal_stagnation",
            guard=ProgressGuard.stagnated(10),
            action=TransitionAction.log_escalation(
                EscalationType.HUMAN_REVIEW,
                "No progress for 10 cycles"
            ),
            priority=50,
            description="Task stagnated with no progress",
        ),

        # Start transition
        Transition(
            from_state=TaskState.IDLE,
            to_state=TaskState.RUNNING,
            name="start_task",
            guard=lambda s, c: True,  # Always transition
            action=TransitionAction.noop,
            priority=0,
            description="Start task execution",
        ),
    ]
```

### 2. PhaseStateMachine

**Purpose:** Manages individual phase execution with sophisticated control flow

**States:**
- `INIT`: Phase initialization
- `EXECUTE`: Running parallel agents
- `EVALUATE`: Checking results against gates
- `SYNTHESIZE`: Combining agent outputs
- `SPECULATE`: Running speculative parallel attempts
- `ESCALATE`: Waiting for human/stronger model intervention
- `COMPLETE`: Phase finished successfully
- `FAILED`: Phase failed

**Transition Table:**

| From | To | Name | Guard | Action | Priority |
|------|-----|------|-------|--------|----------|
| INIT | EXECUTE | begin_execution | always_true | increment_cycle | 0 |
| EXECUTE | EVALUATE | execution_done | always_true | record_attempt | 0 |
| EVALUATE | COMPLETE | gates_passed | gates_passing(1.0) | mark_phase_complete | 100 |
| EVALUATE | FAILED | max_failures | failures_exceed(5) | log_escalation(STRONGER_MODEL, "Too many failures") | 150 |
| EVALUATE | ESCALATE | trap_detected | trap_probability_high(0.7) | log_escalation(STRONGER_MODEL, "Trap state") | 120 |
| EVALUATE | SPECULATE | multiple_failures | failures_exceed(2) | noop | 80 |
| EVALUATE | EXECUTE | retry | always_true | increment_cycle | 0 |
| SPECULATE | EVALUATE | speculation_done | always_true | record_attempt | 0 |
| ESCALATE | EXECUTE | escalation_resolved | always_true | reset_failures | 0 |

**Implementation:**

```python
class PhaseState(Enum):
    INIT = "init"
    EXECUTE = "execute"
    EVALUATE = "evaluate"
    SYNTHESIZE = "synthesize"
    SPECULATE = "speculate"
    ESCALATE = "escalate"
    COMPLETE = "complete"
    FAILED = "failed"


def build_phase_transitions() -> list[Transition]:
    """Build transition table for phase-level state machine."""
    return [
        # === From INIT ===
        Transition(
            from_state=PhaseState.INIT,
            to_state=PhaseState.EXECUTE,
            name="begin_execution",
            guard=lambda s, c: True,
            action=TransitionAction.increment_cycle,
            priority=0,
            description="Start phase execution",
        ),

        # === From EXECUTE ===
        Transition(
            from_state=PhaseState.EXECUTE,
            to_state=PhaseState.EVALUATE,
            name="execution_done",
            guard=lambda s, c: True,  # Always evaluate after execution
            action=TransitionAction.record_attempt,
            priority=0,
            description="Execution complete, evaluate results",
        ),

        # === From EVALUATE (highest priority first) ===

        # Failure paths
        Transition(
            from_state=PhaseState.EVALUATE,
            to_state=PhaseState.FAILED,
            name="max_failures",
            guard=ThresholdGuard.failures_exceed(5),
            action=TransitionAction.log_escalation(
                EscalationType.STRONGER_MODEL,
                "Exceeded maximum failures"
            ),
            priority=150,
            description="Too many consecutive failures",
        ),

        # Trap detection
        Transition(
            from_state=PhaseState.EVALUATE,
            to_state=PhaseState.ESCALATE,
            name="trap_detected",
            guard=ThresholdGuard.trap_probability_high(0.7),
            action=TransitionAction.log_escalation(
                EscalationType.STRONGER_MODEL,
                "Trap state detected"
            ),
            priority=120,
            escalation_type=EscalationType.STRONGER_MODEL,
            description="High trap probability, need intervention",
        ),

        # Success path
        Transition(
            from_state=PhaseState.EVALUATE,
            to_state=PhaseState.COMPLETE,
            name="gates_passed",
            guard=CompoundGuard.all_of(
                ThresholdGuard.gates_passing(1.0),
                ThresholdGuard.completion_reached(1.0),
            ),
            action=TransitionAction.mark_phase_complete,
            priority=100,
            description="All gates passed, phase complete",
        ),

        # Speculation path
        Transition(
            from_state=PhaseState.EVALUATE,
            to_state=PhaseState.SPECULATE,
            name="multiple_failures",
            guard=CompoundGuard.all_of(
                ThresholdGuard.failures_exceed(2),
                CompoundGuard.not_(ThresholdGuard.failures_exceed(5)),
            ),
            action=lambda ctx: logger.info("Entering speculation mode"),
            priority=80,
            description="Multiple failures, try speculation",
        ),

        # Retry path (default)
        Transition(
            from_state=PhaseState.EVALUATE,
            to_state=PhaseState.EXECUTE,
            name="retry",
            guard=lambda s, c: True,  # Default fallback
            action=TransitionAction.increment_cycle,
            priority=0,
            description="Retry with adjusted context",
        ),

        # === From SPECULATE ===
        Transition(
            from_state=PhaseState.SPECULATE,
            to_state=PhaseState.EVALUATE,
            name="speculation_done",
            guard=lambda s, c: True,
            action=TransitionAction.record_attempt,
            priority=0,
            description="Speculation complete, evaluate results",
        ),

        # === From ESCALATE ===
        Transition(
            from_state=PhaseState.ESCALATE,
            to_state=PhaseState.EXECUTE,
            name="escalation_resolved",
            guard=lambda s, c: True,  # In production, check for human input
            action=TransitionAction.reset_failures,
            priority=0,
            description="Escalation resolved, retry with guidance",
        ),
    ]
```

### 3. CycleStateMachine

**Purpose:** Manages individual workcell execution cycles

**States:**
- `PREPARE`: Building context, rendering prompts
- `RUN`: Workcell executing
- `ASSESS`: Evaluating outcome
- `DONE`: Cycle complete

**Transition Table:**

| From | To | Name | Guard | Action | Priority |
|------|-----|------|-------|--------|----------|
| PREPARE | RUN | context_ready | always_true | noop | 0 |
| RUN | ASSESS | execution_finished | always_true | record_attempt | 0 |
| ASSESS | DONE | always | always_true | noop | 0 |

**Implementation:**

```python
class CycleState(Enum):
    PREPARE = "prepare"
    RUN = "run"
    ASSESS = "assess"
    DONE = "done"


def build_cycle_transitions() -> list[Transition]:
    """Build transition table for cycle-level state machine."""
    return [
        Transition(
            from_state=CycleState.PREPARE,
            to_state=CycleState.RUN,
            name="context_ready",
            guard=lambda s, c: True,
            action=TransitionAction.noop,
            priority=0,
            description="Context prepared, start execution",
        ),

        Transition(
            from_state=CycleState.RUN,
            to_state=CycleState.ASSESS,
            name="execution_finished",
            guard=lambda s, c: True,
            action=TransitionAction.record_attempt,
            priority=0,
            description="Execution finished, assess results",
        ),

        Transition(
            from_state=CycleState.ASSESS,
            to_state=CycleState.DONE,
            name="assessment_complete",
            guard=lambda s, c: True,
            action=TransitionAction.noop,
            priority=0,
            description="Assessment complete",
        ),
    ]
```

---

## Transition Selection Algorithm

The state machine uses priority-based transition selection:

```python
class StateMachine:
    """Generic state machine with priority-based transition selection."""

    def __init__(self, transitions: list[Transition], initial_state: State):
        self.transitions = transitions
        self.current_state = initial_state
        self.context = StateContext(current_state=initial_state)

    def step(self, signals: PolicySignals) -> tuple[State, Transition | None]:
        """
        Execute one state machine step.

        Returns:
            (new_state, transition_taken) or (current_state, None) if no transition
        """
        # Update context with latest signals
        self.context.signals = signals

        # Get transitions from current state, sorted by priority (descending)
        candidates = [
            t for t in self.transitions
            if t.from_state == self.current_state
        ]
        candidates.sort(key=lambda t: t.priority, reverse=True)

        # Evaluate guards in priority order
        for transition in candidates:
            try:
                if transition.guard(signals, self.context):
                    # Guard passed, execute transition
                    logger.debug(
                        f"Transition: {self.current_state.value} -> {transition.to_state.value} "
                        f"(via {transition.name}, priority={transition.priority})"
                    )

                    # Execute action
                    transition.action(self.context)

                    # Update state
                    old_state = self.current_state
                    self.current_state = transition.to_state
                    self.context.current_state = transition.to_state
                    self.context.state_entry_time = datetime.now(timezone.utc)

                    return self.current_state, transition

            except Exception as e:
                logger.error(f"Guard/action failed for {transition.name}: {e}")
                # Skip this transition and try next
                continue

        # No transition fired, stay in current state
        return self.current_state, None

    def run_until_terminal(
        self,
        terminal_states: set[State],
        signal_provider: Callable[[], PolicySignals],
        max_steps: int = 1000,
    ) -> State:
        """
        Run state machine until reaching a terminal state.

        Args:
            terminal_states: States that stop execution
            signal_provider: Function to get latest signals
            max_steps: Maximum steps to prevent infinite loops

        Returns:
            Final state reached
        """
        steps = 0
        while self.current_state not in terminal_states and steps < max_steps:
            signals = signal_provider()
            new_state, transition = self.step(signals)
            steps += 1

            if transition is None:
                # No transition available, stuck
                logger.warning(
                    f"State machine stuck in {self.current_state.value}, "
                    "no valid transitions"
                )
                break

        if steps >= max_steps:
            logger.error(f"State machine exceeded max steps ({max_steps})")

        return self.current_state
```

---

## Integration with CycleOrchestrator

The HSM integrates with the existing CycleOrchestrator through policy evaluation:

```python
class HSMCycleOrchestrator(CycleOrchestrator):
    """
    CycleOrchestrator enhanced with HSM for transition control.

    Replaces ad-hoc decision logic with formal state machine transitions.
    """

    def __init__(self, config: CycleOrchestratorConfig | None = None):
        super().__init__(config)

        # Create state machines
        self.task_sm = StateMachine(
            transitions=build_task_transitions(),
            initial_state=TaskState.IDLE,
        )
        self.phase_sm: StateMachine | None = None  # Created per phase
        self.cycle_sm: StateMachine | None = None  # Created per cycle

    async def execute(
        self,
        topology: TaskTopology,
        *,
        initial_context: dict[str, Any] | None = None,
    ) -> CycleExecutionResult:
        """Execute topology using HSM for control flow."""

        # Initialize task state machine
        self.task_sm.current_state = TaskState.IDLE

        # Transition to RUNNING
        signals = await self._collect_signals(topology, None, [])
        self.task_sm.step(signals)

        # Execute phases
        for phase_idx, phase in enumerate(topology.phases):
            # Create phase state machine
            self.phase_sm = StateMachine(
                transitions=build_phase_transitions(),
                initial_state=PhaseState.INIT,
            )

            # Run phase state machine until terminal state
            phase_result = await self._execute_phase_hsm(topology, phase)

            # Check task-level transitions
            signals = await self._collect_signals(topology, phase, [])
            task_state, _ = self.task_sm.step(signals)

            if task_state in (TaskState.COMPLETE, TaskState.ABORTED):
                break

        # Return results
        # ... (implementation as before)

    async def _execute_phase_hsm(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
    ) -> PhaseOutput | None:
        """Execute a phase using phase state machine."""

        terminal_states = {PhaseState.COMPLETE, PhaseState.FAILED}

        while self.phase_sm.current_state not in terminal_states:
            # Collect signals
            signals = await self._collect_signals(topology, phase, [])

            # Step state machine
            new_state, transition = self.phase_sm.step(signals)

            # Execute state-specific logic
            if new_state == PhaseState.EXECUTE:
                await self._execute_cycle(topology, phase)
            elif new_state == PhaseState.SPECULATE:
                await self._execute_speculation(topology, phase)
            elif new_state == PhaseState.ESCALATE:
                await self._handle_escalation(topology, phase, transition)

        # Return phase output
        if self.phase_sm.current_state == PhaseState.COMPLETE:
            return self._create_phase_output(phase, self._state.attempts)
        else:
            return None
```

---

## Example: Transition Trace

Here's a typical transition trace for a phase with initial failures that eventually succeeds:

```
TASK: IDLE -> RUNNING (start_task)
  PHASE: INIT -> EXECUTE (begin_execution)
    CYCLE: PREPARE -> RUN (context_ready)
    CYCLE: RUN -> ASSESS (execution_finished)
    CYCLE: ASSESS -> DONE (assessment_complete)
  PHASE: EXECUTE -> EVALUATE (execution_done)
  PHASE: EVALUATE -> EXECUTE (retry)  # First failure

    CYCLE: PREPARE -> RUN (context_ready)
    CYCLE: RUN -> ASSESS (execution_finished)
    CYCLE: ASSESS -> DONE (assessment_complete)
  PHASE: EXECUTE -> EVALUATE (execution_done)
  PHASE: EVALUATE -> EXECUTE (retry)  # Second failure

    CYCLE: PREPARE -> RUN (context_ready)
    CYCLE: RUN -> ASSESS (execution_finished)
    CYCLE: ASSESS -> DONE (assessment_complete)
  PHASE: EXECUTE -> EVALUATE (execution_done)
  PHASE: EVALUATE -> SPECULATE (multiple_failures)  # Trigger speculation

    CYCLE: PREPARE -> RUN (context_ready)  # Speculation cycle 1
    CYCLE: RUN -> ASSESS (execution_finished)
    CYCLE: ASSESS -> DONE (assessment_complete)
    CYCLE: PREPARE -> RUN (context_ready)  # Speculation cycle 2
    CYCLE: RUN -> ASSESS (execution_finished)
    CYCLE: ASSESS -> DONE (assessment_complete)
  PHASE: SPECULATE -> EVALUATE (speculation_done)
  PHASE: EVALUATE -> COMPLETE (gates_passed)  # Success!

TASK: RUNNING -> COMPLETE (all_phases_done)
```

---

## Testing Strategy

### Unit Tests

Test individual guards and actions:

```python
def test_threshold_guard_failures():
    guard = ThresholdGuard.failures_exceed(3)

    signals = PolicySignals(consecutive_failures=2)
    ctx = StateContext(current_state=PhaseState.EVALUATE)
    assert not guard(signals, ctx)

    signals.consecutive_failures = 3
    assert guard(signals, ctx)

    signals.consecutive_failures = 4
    assert guard(signals, ctx)


def test_compound_guard_all_of():
    guard1 = ThresholdGuard.failures_exceed(2)
    guard2 = ThresholdGuard.completion_reached(0.8)
    compound = CompoundGuard.all_of(guard1, guard2)

    signals = PolicySignals(consecutive_failures=3, phase_completion=0.9)
    ctx = StateContext(current_state=PhaseState.EVALUATE)
    assert compound(signals, ctx)

    signals.phase_completion = 0.7
    assert not compound(signals, ctx)
```

### Integration Tests

Test complete state machine behavior:

```python
def test_phase_sm_retry_then_success():
    """Test phase SM with initial failure then success."""
    sm = StateMachine(
        transitions=build_phase_transitions(),
        initial_state=PhaseState.INIT,
    )

    # INIT -> EXECUTE
    signals = PolicySignals()
    state, trans = sm.step(signals)
    assert state == PhaseState.EXECUTE

    # EXECUTE -> EVALUATE
    state, trans = sm.step(signals)
    assert state == PhaseState.EVALUATE

    # EVALUATE -> EXECUTE (retry, gates failed)
    signals.gates_pass_rate = 0.0
    signals.consecutive_failures = 1
    state, trans = sm.step(signals)
    assert state == PhaseState.EXECUTE
    assert trans.name == "retry"

    # EXECUTE -> EVALUATE
    state, trans = sm.step(signals)
    assert state == PhaseState.EVALUATE

    # EVALUATE -> COMPLETE (gates passed)
    signals.gates_pass_rate = 1.0
    signals.phase_completion = 1.0
    state, trans = sm.step(signals)
    assert state == PhaseState.COMPLETE
    assert trans.name == "gates_passed"
```

### Property-Based Tests

Invariants that must hold:

1. **No invalid transitions**: Can only transition from current state
2. **Priority ordering**: Higher priority guards checked first
3. **Terminal states**: Once in terminal state, no transitions fire
4. **Progress guarantee**: System cannot loop indefinitely (max_steps)

```python
@hypothesis.given(
    failures=st.integers(min_value=0, max_value=10),
    completion=st.floats(min_value=0.0, max_value=1.0),
)
def test_phase_sm_always_terminates(failures: int, completion: float):
    """Property: Phase SM always reaches terminal state within reasonable steps."""
    sm = StateMachine(
        transitions=build_phase_transitions(),
        initial_state=PhaseState.INIT,
    )

    def signal_provider():
        return PolicySignals(
            consecutive_failures=failures,
            phase_completion=completion,
            gates_pass_rate=1.0 if completion >= 1.0 else 0.0,
        )

    final_state = sm.run_until_terminal(
        terminal_states={PhaseState.COMPLETE, PhaseState.FAILED},
        signal_provider=signal_provider,
        max_steps=100,
    )

    assert final_state in (PhaseState.COMPLETE, PhaseState.FAILED)
```

---

## Visualization

The state machines can be visualized as diagrams:

```
TaskStateMachine:
┌──────┐  start_task   ┌─────────┐
│ IDLE ├──────────────>│ RUNNING │
└──────┘               └────┬────┘
                            │
         ┌──────────────────┼──────────────────┐
         │                  │                  │
         │ all_phases_done  │ user_abort       │ timeout_abort
         v                  v                  v
    ┌──────────┐       ┌─────────┐       ┌─────────┐
    │ COMPLETE │       │ ABORTED │       │ ABORTED │
    └──────────┘       └─────────┘       └─────────┘


PhaseStateMachine:
┌──────┐  begin_execution  ┌─────────┐  execution_done  ┌──────────┐
│ INIT ├──────────────────>│ EXECUTE ├─────────────────>│ EVALUATE │
└──────┘                   └─────────┘                  └─────┬────┘
                                ^                             │
                                │                             │
                                │ retry                       │
                                └─────────────────────────────┤
                                                              │
                          ┌───────────────┬───────────────────┼────────────┐
                          │ gates_passed  │ multiple_failures │ trap_      │
                          v               v                   │ detected   │
                     ┌──────────┐    ┌───────────┐            v            │
                     │ COMPLETE │    │ SPECULATE ├────> (back to EVALUATE) │
                     └──────────┘    └───────────┘                         │
                                                                            v
                                                                      ┌──────────┐
                                                                      │ ESCALATE │
                                                                      └──────────┘
```

---

## Future Extensions

### 1. Learned Transitions

Guards and actions could be learned from historical data:

```python
class LearnedGuard:
    """Guard that uses learned model to predict transitions."""

    def __init__(self, model_path: Path):
        self.model = load_transition_model(model_path)

    def __call__(self, signals: PolicySignals, ctx: StateContext) -> bool:
        features = self._extract_features(signals, ctx)
        probability = self.model.predict(features)
        return probability > 0.7  # Threshold
```

### 2. Dynamic Priority Adjustment

Transition priorities could adapt based on success rates:

```python
class AdaptiveTransition(Transition):
    """Transition with priority that adapts based on outcomes."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.success_count = 0
        self.attempt_count = 0

    def update_priority(self, outcome: bool):
        """Adjust priority based on outcome."""
        self.attempt_count += 1
        if outcome:
            self.success_count += 1

        # Higher success rate = higher priority
        success_rate = self.success_count / max(self.attempt_count, 1)
        self.priority = int(100 * success_rate)
```

### 3. Parallel State Machines

Multiple phases could run in parallel with synchronized transitions:

```python
class ParallelStateMachine:
    """Run multiple state machines in parallel with sync points."""

    def __init__(self, machines: list[StateMachine]):
        self.machines = machines

    async def step_all(self, signals: PolicySignals) -> list[tuple[State, Transition]]:
        """Step all machines in parallel."""
        results = await asyncio.gather(
            *[machine.step(signals) for machine in self.machines]
        )
        return results
```

---

## Summary

This transition system provides:

1. **Formalism**: Clear, testable state machine definitions
2. **Composability**: Guards and actions can be combined
3. **Priority Control**: Explicit ordering of transition evaluation
4. **Debuggability**: Complete transition traces for analysis
5. **Extensibility**: Easy to add new states, transitions, guards
6. **Separation of Concerns**: Decision logic (guards) separate from effects (actions)

The system maps existing CyclePolicy logic into a formal state machine while maintaining compatibility with the current orchestrator architecture.
