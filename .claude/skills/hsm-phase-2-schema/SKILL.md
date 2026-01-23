---
name: hsm-phase-2
description: Phase 2 - Define HSM schema types. Creates hsm_schema.py
triggers:
  - "/hsm-phase-2"
  - "hsm schema definition"
---

# HSM Phase 2: Schema Definition

Define all data structures for the HSM system.

## Prerequisites

- Phase 1 complete: `docs/hsm-architecture.md` exists

## Objective

Create `kernel/src/cyntra/core/topology/hsm_schema.py` containing all types.

## Execution

Launch **2 parallel agents**:

### Agent 1: Core Types

```python
# Define these types based on architecture spec:

from enum import Enum, auto
from dataclasses import dataclass, field
from typing import Callable, Any, Protocol
from datetime import datetime

# === State Enums ===

class TaskState(Enum):
    IDLE = auto()
    RUNNING = auto()
    COMPLETE = auto()
    ABORTED = auto()

class PhaseState(Enum):
    INIT = auto()
    EXECUTE = auto()
    EVALUATE = auto()
    SYNTHESIZE = auto()
    SPECULATE = auto()
    ESCALATE = auto()
    COMPLETE = auto()
    FAILED = auto()

class CycleState(Enum):
    PREPARE = auto()
    RUN = auto()
    ASSESS = auto()
    DONE = auto()

# === Guard and Action Protocols ===

class Guard(Protocol):
    def __call__(self, signals: "PolicySignals", context: "StateContext") -> bool: ...

class Action(Protocol):
    def __call__(self, context: "StateContext") -> None: ...

# === Transition ===

@dataclass
class Transition:
    from_state: Enum  # TaskState | PhaseState | CycleState
    to_state: Enum
    name: str
    guard: Guard
    action: Action | None = None
    priority: int = 0

# === State Context (continuous state within discrete) ===

@dataclass
class StateContext:
    # Task level
    task_id: str
    task_description: str
    total_phases: int

    # Phase level
    current_phase_index: int
    phase_progress: float
    cycle_count: int
    consecutive_failures: int

    # Cycle level
    tokens_used: int
    time_elapsed_ms: int

    # Accumulated
    working_approaches: list[str]
    failed_approaches: list[str]
    files_created: list[str]
    intermediate_outputs: dict[str, str]
```

### Agent 2: Runtime Types

```python
# Define runtime types:

@dataclass
class TransitionResult:
    success: bool
    from_state: Enum
    to_state: Enum | None  # None if no transition taken
    transition_name: str | None
    action_result: Any | None
    error: str | None = None

@dataclass
class StateSnapshot:
    """Snapshot of HSM state at a point in time."""
    timestamp: datetime
    task_state: TaskState
    phase_state: PhaseState | None
    cycle_state: CycleState | None
    context: StateContext

@dataclass
class ExecutionTrace:
    """Complete trace of HSM execution for debugging/learning."""
    task_id: str
    snapshots: list[StateSnapshot]
    transitions: list[TransitionResult]
    final_outcome: str  # "complete", "aborted", "failed"
    total_tokens: int
    total_time_ms: int

@dataclass
class StateMachineConfig:
    """Configuration for a state machine level."""
    name: str
    initial_state: Enum
    terminal_states: set[Enum]
    transitions: list[Transition]
    max_transitions: int = 1000  # Safety limit

@dataclass
class HSMConfig:
    """Top-level HSM configuration."""
    task_config: StateMachineConfig
    phase_config: StateMachineConfig
    cycle_config: StateMachineConfig
    enable_logging: bool = True
    enable_dynamics: bool = True
```

## Synthesis

Combine into `kernel/src/cyntra/core/topology/hsm_schema.py`:

1. Add module docstring
2. Organize imports
3. Order types by dependency (enums first, then dataclasses)
4. Add `__all__` export list
5. Verify all types are self-consistent

## Verification

```python
# This should work after synthesis:
from cyntra.core.topology.hsm_schema import (
    TaskState, PhaseState, CycleState,
    Transition, StateContext, TransitionResult,
    ExecutionTrace, StateMachineConfig, HSMConfig,
)

# Types should be usable
ctx = StateContext(
    task_id="test",
    task_description="Test task",
    total_phases=4,
    current_phase_index=0,
    phase_progress=0.0,
    cycle_count=0,
    consecutive_failures=0,
    tokens_used=0,
    time_elapsed_ms=0,
    working_approaches=[],
    failed_approaches=[],
    files_created=[],
    intermediate_outputs={},
)
```

## Output

Phase complete when:
- `hsm_schema.py` exists
- All imports work without errors
- Types are properly documented
