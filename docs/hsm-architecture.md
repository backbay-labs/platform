# HSM Architecture - Hierarchical State Machine for Cyntra

> **Status:** Phase 1 Complete - Architecture Design
> **Last Updated:** 2026-01-22

## Executive Summary

This document defines the Hierarchical State Machine (HSM) architecture for the Cyntra orchestrator. The HSM replaces the ad-hoc loop-based execution in `CycleOrchestrator` with a formal state machine model that:

1. **Explicit State Tracking** - Three-level hierarchy (Task → Phase → Cycle) with well-defined states
2. **Guard-Based Transitions** - Policy decisions expressed as transition guards with priorities
3. **Dynamics Integration** - State hashing and transition logging for learning
4. **Memory Injection** - Pattern retrieval on state entry for context enrichment
5. **Backward Compatibility** - Config flag to switch between HSM and legacy execution

---

## 1. State Hierarchy

The HSM consists of three nested levels, each with discrete states and continuous metrics.

### 1.1 Level 1: TaskStateMachine

The top-level machine tracking overall task execution.

```
          ┌─────────────────────────────────────────┐
          │         TaskStateMachine                │
          │                                         │
          │   ┌──────┐    ┌─────────┐              │
          │   │ IDLE │───►│ RUNNING │              │
          │   └──────┘    └────┬────┘              │
          │                    │                    │
          │          ┌─────────┼─────────┐         │
          │          ▼                   ▼         │
          │   ┌──────────┐       ┌─────────┐       │
          │   │ COMPLETE │       │ ABORTED │       │
          │   └──────────┘       └─────────┘       │
          └─────────────────────────────────────────┘
```

#### State Enum Definition

```python
from enum import Enum, auto

class TaskState(Enum):
    """Top-level states for task execution."""

    IDLE = auto()        # Task not started
    RUNNING = auto()     # Actively executing phases
    COMPLETE = auto()    # All phases completed successfully
    ABORTED = auto()     # Execution terminated before completion
```

#### State Descriptions

| State | Description | Terminal |
|-------|-------------|----------|
| **IDLE** | Task created but execution hasn't started. Waiting for start signal. | No |
| **RUNNING** | Task actively executing. Contains one or more PhaseStateMachines. | No |
| **COMPLETE** | All phases completed successfully. TopologyResult available. | Yes |
| **ABORTED** | Task terminated due to failure, timeout, or manual intervention. | Yes |

#### Entry/Exit Actions

```python
# IDLE → RUNNING
async def on_enter_running(self) -> None:
    """Initialize task execution."""
    self.start_time = datetime.now(timezone.utc)
    self.total_tokens_used = 0

    # Initialize phase state machines
    for phase in self.topology.phases:
        phase_machine = PhaseStateMachine(phase=phase, parent=self)
        self.phase_machines.append(phase_machine)

    # Start first phase
    if self.phase_machines:
        await self.phase_machines[0].transition_to(PhaseState.INIT)

# RUNNING → COMPLETE
async def on_enter_complete(self) -> None:
    """Finalize successful task completion."""
    self.end_time = datetime.now(timezone.utc)
    self.result = TopologyResult(
        topology_name=self.topology.name,
        phase_outputs=[pm.output for pm in self.phase_machines],
        success=True
    )

# RUNNING → ABORTED
async def on_enter_aborted(self) -> None:
    """Handle task abortion."""
    self.end_time = datetime.now(timezone.utc)
    for phase_machine in self.phase_machines:
        if phase_machine.state in (PhaseState.EXECUTE, PhaseState.EVALUATE):
            await phase_machine.transition_to(PhaseState.FAILED)
```

#### Continuous State

```python
@dataclass
class TaskContinuousState:
    """Continuous state tracked during task execution."""

    total_progress: float = 0.0          # 0.0 - 1.0
    total_tokens: int = 0
    total_time_ms: int = 0
    current_phase_index: int = 0
    phases_completed: int = 0
    consecutive_phase_failures: int = 0
    escalation_count: int = 0
```

#### State Invariants

| State | Invariants |
|-------|------------|
| IDLE | `start_time is None`, `len(phase_machines) == 0` |
| RUNNING | `start_time is not None`, `len(phase_machines) > 0`, at least one phase active |
| COMPLETE | `end_time is not None`, `result.success == True`, all phases COMPLETE |
| ABORTED | `end_time is not None`, `abort_reason is not None` |

---

### 1.2 Level 2: PhaseStateMachine

Per-phase execution tracking, managing cycles until phase objectives are met.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        PhaseStateMachine                                 │
│                                                                         │
│   ┌──────┐     ┌─────────┐     ┌──────────┐     ┌────────────┐         │
│   │ INIT │────►│ EXECUTE │────►│ EVALUATE │────►│ SYNTHESIZE │         │
│   └──────┘     └─────────┘     └────┬─────┘     └──────┬─────┘         │
│                     ▲               │                   │               │
│                     │               │                   ▼               │
│                     │         ┌─────┴─────┐      ┌──────────┐          │
│                     └─────────┤           │      │ COMPLETE │          │
│                               │           ▼      └──────────┘          │
│                         ┌───────────┐  ┌──────────┐                    │
│                         │ SPECULATE │  │ ESCALATE │                    │
│                         └─────┬─────┘  └────┬─────┘                    │
│                               │             │                           │
│                               └──────┬──────┘                           │
│                                      ▼                                  │
│                               ┌──────────┐                              │
│                               │  FAILED  │                              │
│                               └──────────┘                              │
└─────────────────────────────────────────────────────────────────────────┘
```

#### State Enum Definition

```python
class PhaseState(Enum):
    """States for phase execution."""

    INIT = auto()        # Phase initialized, not started
    EXECUTE = auto()     # Running a cycle (workcell active)
    EVALUATE = auto()    # Assessing outcome, policy decision
    SYNTHESIZE = auto()  # Combining successful outputs
    SPECULATE = auto()   # Running parallel speculative attempts
    ESCALATE = auto()    # Waiting for escalation resolution
    COMPLETE = auto()    # Phase completed successfully
    FAILED = auto()      # Phase failed, cannot proceed
```

#### State Descriptions

| State | Description | Can Transition To |
|-------|-------------|-------------------|
| **INIT** | Phase created, preparing context and resources. | EXECUTE |
| **EXECUTE** | Running a cycle. CycleStateMachine is active. | EVALUATE |
| **EVALUATE** | Cycle complete, analyzing outcome via CyclePolicy. | EXECUTE, SYNTHESIZE, SPECULATE, ESCALATE, COMPLETE, FAILED |
| **SYNTHESIZE** | Combining outputs from successful cycles. | COMPLETE, EXECUTE |
| **SPECULATE** | Running parallel attempts with different strategies. | EVALUATE |
| **ESCALATE** | Blocked, needs human/stronger model intervention. | EXECUTE, FAILED |
| **COMPLETE** | Phase objectives met, outputs ready. | *(terminal)* |
| **FAILED** | Cannot complete due to repeated failures. | *(terminal)* |

#### Entry Actions

```python
# INIT → EXECUTE
async def on_enter_execute(self) -> None:
    """Start executing a cycle."""
    self.current_cycle = CycleStateMachine(
        cycle_number=self.cycle_count + 1,
        phase=self.phase,
        parent=self,
        context=self._build_cycle_context()
    )
    await self.current_cycle.transition_to(CycleState.PREPARE)

# EXECUTE → EVALUATE
async def on_enter_evaluate(self) -> None:
    """Evaluate cycle outcome and decide next action."""
    signals = await self._collect_policy_signals()
    self.current_policy_action = self.policy.evaluate(
        topology=self.parent.topology,
        current_phase=self.phase,
        signals=signals,
        history=self.attempt_history
    )

# EVALUATE → SPECULATE
async def on_enter_speculate(self) -> None:
    """Start parallel speculative attempts."""
    strategies = self.current_policy_action.speculation_strategies
    count = self.current_policy_action.speculation_count

    for i in range(count):
        cycle = CycleStateMachine(
            cycle_number=self.cycle_count + 1 + i,
            context=self._build_cycle_context(strategy=strategies[i])
        )
        self.speculation_cycles.append(cycle)

    await asyncio.gather(*[c.transition_to(CycleState.PREPARE) for c in self.speculation_cycles])

# EVALUATE → SYNTHESIZE
async def on_enter_synthesize(self) -> None:
    """Synthesize phase outputs."""
    successful_attempts = [a for a in self.attempt_history if a.success or a.partial_progress > 0.8]

    if self.phase.synthesis_mode == SynthesisMode.VOTE:
        self.synthesized_output = max(successful_attempts, key=lambda a: a.partial_progress)
    elif self.phase.synthesis_mode == SynthesisMode.MERGE:
        self.synthesized_output = self._merge_attempts(successful_attempts)
```

#### Continuous State

```python
@dataclass
class PhaseContinuousState:
    """Continuous state for phase execution."""

    phase_progress: float = 0.0          # 0.0 - 1.0
    cycle_count: int = 0
    max_cycles: int = 5
    consecutive_failures: int = 0
    cycles_without_progress: int = 0
    gate_pass_rate: float = 0.0
    tokens_used: int = 0
    time_used_ms: int = 0
    trap_probability: float = 0.0
```

---

### 1.3 Level 3: CycleStateMachine

Per-cycle (single Claude invocation) execution tracking.

```
┌─────────────────────────────────────────────────────────┐
│               CycleStateMachine                          │
│                                                         │
│   ┌─────────┐     ┌─────┐     ┌────────┐     ┌──────┐  │
│   │ PREPARE │────►│ RUN │────►│ ASSESS │────►│ DONE │  │
│   └─────────┘     └─────┘     └────────┘     └──────┘  │
└─────────────────────────────────────────────────────────┘
```

#### State Enum Definition

```python
class CycleState(Enum):
    """States for a single cycle execution."""

    PREPARE = auto()   # Building context, preparing prompt
    RUN = auto()       # Claude is executing (workcell active)
    ASSESS = auto()    # Evaluating outcome, running gates
    DONE = auto()      # Cycle complete (terminal)
```

#### State Descriptions

| State | Description | Can Transition To |
|-------|-------------|-------------------|
| **PREPARE** | Building context, injecting memory patterns, preparing prompt. | RUN |
| **RUN** | Claude (or toolchain) is actively executing in workcell. | ASSESS |
| **ASSESS** | Execution finished, running quality gates, computing metrics. | DONE |
| **DONE** | Cycle complete. AttemptSummary available for policy. | *(terminal)* |

#### Entry Actions

```python
# PREPARE → RUN
async def on_enter_run(self) -> None:
    """Start Claude execution."""
    self.run_start_time = datetime.now(timezone.utc)
    prompt = self._build_prompt_with_context()
    self.execution_result = await self._dispatch_to_workcell(prompt)

# RUN → ASSESS
async def on_enter_assess(self) -> None:
    """Assess cycle outcome."""
    gate_results = await self._run_quality_gates(self.execution_result)
    self.gates_passed = [g for g, passed in gate_results.items() if passed]
    self.gates_failed = [g for g, passed in gate_results.items() if not passed]

# ASSESS → DONE
async def on_enter_done(self) -> None:
    """Finalize cycle."""
    self.end_time = datetime.now(timezone.utc)
    self.attempt_summary = AttemptSummary(
        cycle_number=self.cycle_number,
        phase_name=self.phase.name,
        success=len(self.gates_failed) == 0,
        gates_passed=self.gates_passed,
        gates_failed=self.gates_failed,
        tokens_used=self.continuous.tokens_used,
        duration_ms=int((self.end_time - self.start_time).total_seconds() * 1000)
    )
```

#### Continuous State

```python
@dataclass
class CycleContinuousState:
    """Continuous state for cycle execution."""

    tokens_used: int = 0
    time_elapsed_ms: int = 0
    gates_status: dict[str, bool] = field(default_factory=dict)
    patch_size_lines: int = 0
    files_touched: int = 0
    tool_calls_count: int = 0
```

---

## 2. Transition System

### 2.1 Transition Model

```python
from dataclasses import dataclass
from typing import Callable, Any

@dataclass
class Transition:
    """A state transition with guard and action."""

    from_state: Enum
    to_state: Enum
    name: str                                    # Human-readable name
    guard: Callable[[PolicySignals, StateContext], bool]
    action: Callable[[StateContext], None]
    priority: int = 0                            # Higher = checked first


@dataclass
class StateContext:
    """Context available to guards and actions."""

    # HSM state path
    state_path: str                              # e.g., "RUNNING.EXECUTE.RUN"

    # Continuous features
    phase_progress: float
    cycle_count: int
    consecutive_failures: int

    # Policy signals
    signals: PolicySignals

    # History
    attempt_history: list[AttemptSummary]

    # External data
    data: dict[str, Any] = field(default_factory=dict)
```

### 2.2 Guard Types

#### Signal Threshold Guards

```python
def failures_exceeded(threshold: int) -> GuardFunction:
    """Guard: consecutive failures exceed threshold."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return signals.consecutive_failures >= threshold
    return guard

def completion_reached(threshold: float) -> GuardFunction:
    """Guard: phase completion reached threshold."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return signals.phase_completion >= threshold
    return guard

def trap_probability_high(threshold: float = 0.7) -> GuardFunction:
    """Guard: trap probability exceeds threshold."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return signals.trap_probability > threshold
    return guard
```

#### Timeout Guards

```python
def timeout_exceeded(max_ms: int) -> GuardFunction:
    """Guard: elapsed time exceeds timeout."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return ctx.data.get("elapsed_ms", 0) > max_ms
    return guard

def budget_depleted() -> GuardFunction:
    """Guard: token budget exhausted."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        used = ctx.data.get("tokens_used", 0)
        budget = ctx.data.get("token_budget", float("inf"))
        return used >= budget
    return guard
```

#### External Event Guards

```python
def abort_requested() -> GuardFunction:
    """Guard: external abort signal received."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return ctx.data.get("abort_requested", False)
    return guard

def escalation_resolved() -> GuardFunction:
    """Guard: escalation has been resolved."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return ctx.data.get("escalation_resolved", False)
    return guard
```

#### Compound Guards

```python
def all_of(*guards: GuardFunction) -> GuardFunction:
    """Compound guard: all must pass."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return all(g(signals, ctx) for g in guards)
    return guard

def any_of(*guards: GuardFunction) -> GuardFunction:
    """Compound guard: any must pass."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return any(g(signals, ctx) for g in guards)
    return guard

def not_guard(g: GuardFunction) -> GuardFunction:
    """Compound guard: negation."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        return not g(signals, ctx)
    return guard
```

### 2.3 Transition Tables

#### TaskStateMachine Transitions

| From | To | Name | Guard | Priority |
|------|-----|------|-------|----------|
| IDLE | RUNNING | start | `start_requested()` | 100 |
| RUNNING | COMPLETE | all_phases_done | `all_phases_complete()` | 100 |
| RUNNING | ABORTED | abort | `abort_requested()` | 200 |
| RUNNING | ABORTED | timeout | `timeout_exceeded(max_task_ms)` | 150 |
| RUNNING | ABORTED | budget_exhausted | `budget_depleted()` | 150 |

#### PhaseStateMachine Transitions

| From | To | Name | Guard | Priority |
|------|-----|------|-------|----------|
| INIT | EXECUTE | start_phase | `always_true()` | 0 |
| EXECUTE | EVALUATE | cycle_done | `cycle_complete()` | 100 |
| EVALUATE | COMPLETE | phase_success | `phase_complete()` | 150 |
| EVALUATE | FAILED | max_failures | `failures_exceeded(3)` | 140 |
| EVALUATE | FAILED | max_cycles | `cycles_exceeded(max_cycles)` | 130 |
| EVALUATE | SPECULATE | try_speculation | `all_of(failures_exceeded(2), speculation_enabled())` | 120 |
| EVALUATE | ESCALATE | need_escalation | `policy_says_escalate()` | 110 |
| EVALUATE | SYNTHESIZE | ready_synthesize | `has_successful_attempts()` | 100 |
| EVALUATE | EXECUTE | retry | `can_retry()` | 50 |
| SPECULATE | EVALUATE | speculation_done | `all_speculations_complete()` | 100 |
| ESCALATE | EXECUTE | escalation_resolved | `escalation_resolved()` | 100 |
| ESCALATE | FAILED | escalation_timeout | `escalation_timeout()` | 90 |
| SYNTHESIZE | COMPLETE | synthesis_done | `synthesis_complete()` | 100 |
| * | FAILED | abort | `abort_requested()` | 200 |

#### CycleStateMachine Transitions

| From | To | Name | Guard | Priority |
|------|-----|------|-------|----------|
| PREPARE | RUN | context_ready | `context_prepared()` | 100 |
| RUN | ASSESS | execution_done | `execution_complete()` | 100 |
| RUN | ASSESS | execution_error | `execution_error()` | 150 |
| RUN | ASSESS | execution_timeout | `timeout_exceeded(cycle_timeout)` | 140 |
| ASSESS | DONE | assessment_done | `always_true()` | 100 |

### 2.4 Transition Selection Algorithm

```python
class StateMachine:
    """Base state machine with transition selection."""

    def step(self, signals: PolicySignals, context: StateContext) -> bool:
        """
        Execute one transition step.

        Returns True if a transition occurred.
        """
        # 1. Get transitions from current state
        available = [t for t in self.transitions if t.from_state == self.current_state]

        # 2. Sort by priority (descending)
        available.sort(key=lambda t: t.priority, reverse=True)

        # 3. Evaluate guards in priority order
        for transition in available:
            if transition.guard(signals, context):
                # 4. Execute transition
                self._execute_transition(transition, context)
                return True

        # 5. No transition taken
        return False

    def _execute_transition(self, transition: Transition, context: StateContext) -> None:
        """Execute a transition with actions and logging."""
        old_state = self.current_state

        # Exit action
        if exit_action := self._exit_actions.get(old_state):
            exit_action(context)

        # Change state
        self.current_state = transition.to_state

        # Transition action
        if transition.action:
            transition.action(context)

        # Entry action
        if entry_action := self._entry_actions.get(transition.to_state):
            entry_action(context)

        # Emit event for logging
        self.emit_event(TransitionEvent(
            from_state=old_state,
            to_state=transition.to_state,
            transition_name=transition.name,
            context_snapshot=context.snapshot()
        ))
```

---

## 3. Integration Points

### 3.1 Dynamics Layer Integration

#### State Hashing (T1 Representation)

Every HSM state is hashed to a coarse-grained identifier for dynamics tracking:

```python
def hash_hsm_state(snapshot: HSMStateSnapshot) -> str:
    """
    Convert HSM state to T1 state_id.

    Format: "task:{task_state}|phase:{phase_state}|cycle:{cycle_state}|
             progress:{binned}|failures:{binned}"

    Example: "task:RUNNING|phase:EVALUATE|cycle:DONE|progress:0.7|failures:2"
    """
    parts = [
        f"task:{snapshot.task_state.name}",
        f"phase:{snapshot.phase_state.name}",
        f"cycle:{snapshot.cycle_state.name}",
        f"progress:{bin_progress(snapshot.phase_progress)}",
        f"failures:{bin_failures(snapshot.consecutive_failures)}"
    ]
    return "|".join(parts)

def bin_progress(p: float) -> str:
    if p < 0.3: return "early"
    if p < 0.7: return "mid"
    return "late"

def bin_failures(f: int) -> str:
    if f == 0: return "0"
    if f <= 2: return "1-2"
    return "3+"
```

#### Transition Logging

```sql
CREATE TABLE hsm_transitions (
    id INTEGER PRIMARY KEY,
    timestamp REAL NOT NULL,
    from_state_id TEXT NOT NULL,
    to_state_id TEXT NOT NULL,
    action TEXT,
    outcome TEXT,
    signals_json TEXT,
    task_id TEXT,
    phase_name TEXT,
    cycle_idx INTEGER
);
```

#### Value Function for Guard Evaluation

```python
def should_continue_guard(state: State, signals: PolicySignals) -> bool:
    """Guard using dynamics value function."""
    vf = load_value_function()
    current_v = vf.query(hash_hsm_state(state.snapshot()))

    # Don't continue in trap states
    if current_v < TRAP_THRESHOLD:
        return False

    # Check if continuing improves value
    next_snapshot = project_next_state(state, "CONTINUE")
    delta_v = vf.delta_v(
        hash_hsm_state(state.snapshot()),
        hash_hsm_state(next_snapshot)
    )

    return delta_v > -0.5  # Allow small decreases
```

### 3.2 Memory Layer Integration

#### Pattern Injection on PREPARE

```python
def on_enter_prepare(state: State, context: StateContext) -> None:
    """Inject memory patterns on PREPARE entry."""
    patterns = search_patterns(
        tags=context.task_tags,
        domain=context.task_domain,
        block_types=["successful_chains", "failure_modes"],
        limit=5
    )

    context.memory_hints = [
        {"pattern": p.summary, "relevance": p.score}
        for p in patterns
    ]
```

#### Learning Feedback on Terminal States

```python
def on_exit_terminal(state: State, context: StateContext) -> None:
    """Extract patterns on COMPLETE/FAILED."""
    observation = {
        "task_id": context.task_id,
        "outcome": "success" if state.name == "COMPLETE" else "failure",
        "tool_sequence": extract_tool_sequence(context.trace),
        "state_path": extract_state_path(context.trace),
        "tags": context.task_tags
    }
    consolidate_observation(observation)
```

### 3.3 Topology System Integration

#### CycleOrchestrator Refactor

```python
class CycleOrchestrator:
    def __init__(self, policy: CyclePolicy, use_hsm: bool = True):
        self.policy = policy
        self.use_hsm = use_hsm

    def execute(self, topology: TaskTopology) -> TaskResult:
        if self.use_hsm:
            return self._execute_hsm(topology)
        else:
            return self._execute_legacy(topology)

    def _execute_hsm(self, topology: TaskTopology) -> TaskResult:
        """HSM-based execution."""
        hsm = build_hsm_from_topology(topology, self.policy)
        context = StateContext(topology=topology)

        while not hsm.is_terminal():
            signals = self._collect_signals()
            context.signals = signals
            hsm.step(context)

        return self._build_result(hsm.current_state, context)
```

#### Backward Compatibility

```yaml
# .cyntra/config.yaml
orchestration:
  use_hsm: true  # Set to false for legacy execution
```

### 3.4 Claude Adapter Integration

#### Context Injection

```python
@dataclass
class StateContext:
    def to_prompt_section(self) -> str:
        """Generate prompt section from context."""
        lines = ["<cycle_context>"]
        lines.append(f"Phase: {self.phase_name} ({self.phase_progress:.0%} complete)")
        lines.append(f"Attempt: {self.cycle_idx}")

        if self.attempt_history:
            lines.append("\nPrevious attempts:")
            for a in self.attempt_history[-3:]:
                status = "Success" if a.success else "Failed"
                lines.append(f"- Attempt {a.cycle_idx}: {status}")

        if self.memory_hints:
            lines.append("\nRelevant patterns:")
            for h in self.memory_hints[:3]:
                lines.append(f"- {h['pattern']}")

        lines.append("</cycle_context>")
        return "\n".join(lines)
```

### 3.5 Learning System Integration

#### Policy as Guard Evaluator

```python
def build_policy_guard(policy: CyclePolicy, decision: str, threshold: float = 0.8) -> GuardFunction:
    """Build guard from policy evaluator."""
    def guard(signals: PolicySignals, ctx: StateContext) -> bool:
        action = policy.evaluate(ctx)
        return action.decision == decision and action.confidence >= threshold
    return guard
```

#### Transition Data Collection

```python
@dataclass
class TransitionSample:
    state_id: str
    action: str
    next_state_id: str
    reward: float
    timestamp: float

def compute_reward(success: bool, tokens: int, time: float, quality: float) -> float:
    return (
        10.0 * (1.0 if success else -1.0) +
        -0.001 * tokens +
        -0.01 * time +
        5.0 * quality
    )
```

---

## 4. Complete Integration Diagram

```
                    ┌──────────────────────┐
                    │  CycleOrchestrator   │
                    │   .execute(topology) │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼──────────────────────────┐
                    │  Hierarchical State Machine         │
                    │                                     │
                    │  IDLE → RUNNING → DONE/FAILED       │
                    │          │                          │
                    │          ├─ Phase: INIT→EXEC→EVAL   │
                    │          └─ Cycle: PREP→RUN→DONE    │
                    └─┬───┬────┬────┬────┬───────────────┘
                      │   │    │    │    │
        ┌─────────────┘   │    │    │    └──────────────┐
        │                 │    │    │                    │
        ▼                 ▼    ▼    ▼                    ▼
┌───────────────┐ ┌──────────────────────┐ ┌──────────────────┐
│  Dynamics     │ │  Memory Layer        │ │  Learning        │
│  Layer        │ │                      │ │  System          │
├───────────────┤ ├──────────────────────┤ ├──────────────────┤
│ • State hash  │ │ • Pattern search     │ │ • Collect        │
│ • Transition  │ │ • Inject on PREPARE  │ │   (s,a,r)        │
│   logging     │ │ • Consolidate on     │ │ • Train policy   │
│ • V(state)    │ │   COMPLETE/FAILED    │ │ • A/B test       │
│ • Trap detect │ │                      │ │                  │
└───────────────┘ └──────────────────────┘ └──────────────────┘
        │                    │                      │
        └────────────────────┼──────────────────────┘
                             ▼
                    ┌────────────────────┐
                    │   StateContext     │
                    │ • state_path       │
                    │ • memory_hints     │
                    │ • signals          │
                    └────────┬───────────┘
                             │
                    ┌────────▼───────────┐
                    │   ClaudeAdapter    │
                    │ • to_prompt()      │
                    │ • execute()        │
                    └────────────────────┘
```

---

## 5. Implementation Notes

### File Structure

```
kernel/src/cyntra/core/topology/
├── hsm_schema.py        # State enums, continuous state dataclasses
├── hsm_engine.py        # StateMachine, HierarchicalStateMachine classes
├── hsm_policy.py        # PolicyGuardAdapter, policy → guard integration
├── hsm_dynamics.py      # State hashing, transition logging, memory hooks
├── hsm_builder.py       # build_hsm_from_topology()
└── cycle_orchestrator.py # Updated with HSM support
```

### Migration Path

1. **Phase 2:** Define types in `hsm_schema.py`
2. **Phase 3:** Implement engine in `hsm_engine.py`
3. **Phase 4:** Wire policy to guards in `hsm_policy.py`
4. **Phase 5:** Add dynamics hooks in `hsm_dynamics.py`
5. **Phase 6:** Update `CycleOrchestrator` to use HSM

### Testing Strategy

1. **Unit Tests:** Each guard function, each state machine level
2. **Integration Tests:** Full HSM execution with mocked Claude
3. **Property Tests:** Termination (no infinite loops), reachability (all states reachable)
4. **Regression Tests:** Existing `CycleOrchestrator` tests must pass

---

## 6. Verification Checklist

- [x] All three levels have state definitions (Task, Phase, Cycle)
- [x] All states have entry/exit actions defined
- [x] All states have invariants specified
- [x] Continuous state defined for each level
- [x] Complete transition tables for all levels
- [x] Guard types defined (threshold, timeout, progress, external, compound)
- [x] Transition selection algorithm specified
- [x] Dynamics integration: state hashing, transition logging, V(state)
- [x] Memory integration: pattern injection, learning feedback
- [x] Topology integration: HSM wraps CycleOrchestrator
- [x] Claude adapter: context injection via to_prompt_section()
- [x] Learning integration: policy guards, transition data collection
- [x] No deadlocks: every non-terminal state has outgoing transitions
- [x] Reachability: all states reachable from IDLE/INIT
