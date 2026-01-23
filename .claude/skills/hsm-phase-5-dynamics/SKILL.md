---
name: hsm-phase-5
description: Phase 5 - Integrate HSM with dynamics layer. Creates hsm_dynamics.py
triggers:
  - "/hsm-phase-5"
  - "hsm dynamics integration"
---

# HSM Phase 5: Dynamics Integration

Connect the HSM to the dynamics layer for learning and analysis.

## Prerequisites

- Phase 4: `hsm_policy.py` exists

## Objective

Create `kernel/src/cyntra/core/topology/hsm_dynamics.py` that provides:
- State hashing for T1 representation
- Transition logging to dynamics DB
- V(state) lookup for policy guidance

## Execution

Launch **2 parallel agents**:

### Agent 1: State Hasher

```python
"""
Converts HSM state + context into a hashable state_id for dynamics layer.

The T1 representation captures discrete states + coarse continuous features.
"""

from cyntra.core.topology.hsm_schema import (
    TaskState, PhaseState, CycleState, StateContext, StateSnapshot,
)
import hashlib


class HSMStateHasher:
    """Produces T1 state IDs from HSM state."""

    def __init__(
        self,
        progress_buckets: int = 10,
        failure_threshold: int = 5,
    ) -> None:
        self.progress_buckets = progress_buckets
        self.failure_threshold = failure_threshold

    def hash_state(
        self,
        task_state: TaskState,
        phase_state: PhaseState | None,
        cycle_state: CycleState | None,
        context: StateContext,
    ) -> str:
        """
        Create T1 state ID from current HSM state.

        Format: task:STATE|phase:STATE|cycle:STATE|progress:X|failures:Y

        Progress is bucketed (0-9) for coarse representation.
        Failures are capped at threshold for state space reduction.
        """
        parts = [f"task:{task_state.name}"]

        if phase_state is not None:
            parts.append(f"phase:{phase_state.name}")

        if cycle_state is not None:
            parts.append(f"cycle:{cycle_state.name}")

        # Bucket progress (0.0-1.0 -> 0-9)
        progress_bucket = min(
            int(context.phase_progress * self.progress_buckets),
            self.progress_buckets - 1,
        )
        parts.append(f"progress:{progress_bucket}")

        # Cap failures
        failures = min(context.consecutive_failures, self.failure_threshold)
        parts.append(f"failures:{failures}")

        return "|".join(parts)

    def hash_snapshot(self, snapshot: StateSnapshot) -> str:
        """Hash a state snapshot."""
        return self.hash_state(
            snapshot.task_state,
            snapshot.phase_state,
            snapshot.cycle_state,
            snapshot.context,
        )

    def get_state_features(
        self,
        task_state: TaskState,
        phase_state: PhaseState | None,
        cycle_state: CycleState | None,
        context: StateContext,
    ) -> dict[str, float]:
        """
        Extract continuous features for dynamics analysis.

        Returns dict suitable for potential fitting.
        """
        return {
            "task_ordinal": task_state.value,
            "phase_ordinal": phase_state.value if phase_state else 0,
            "cycle_ordinal": cycle_state.value if cycle_state else 0,
            "phase_progress": context.phase_progress,
            "cycle_count": float(context.cycle_count),
            "consecutive_failures": float(context.consecutive_failures),
            "phase_ratio": context.current_phase_index / max(context.total_phases, 1),
            "tokens_used": float(context.tokens_used),
        }
```

### Agent 2: Transition Logger and V Lookup

```python
"""
Logs HSM transitions to dynamics DB and provides V(state) lookup.
"""

from datetime import datetime, timezone
from dataclasses import dataclass
from typing import Protocol
from cyntra.core.topology.hsm_schema import TransitionResult, StateContext


@dataclass
class TransitionRecord:
    """Record of a single HSM transition for dynamics DB."""
    timestamp: datetime
    from_state_id: str
    to_state_id: str
    transition_name: str
    action_taken: str  # Policy action that led to this
    outcome: str  # "success", "failure", "timeout"
    tokens_used: int
    time_elapsed_ms: int
    task_id: str
    phase_index: int


class DynamicsDBProtocol(Protocol):
    """Protocol for dynamics database access."""

    def log_transition(self, record: TransitionRecord) -> None:
        """Log a transition to the database."""
        ...

    def get_potential(self, state_id: str) -> float | None:
        """Get V(state) for a state ID."""
        ...

    def get_transition_count(self, from_id: str, to_id: str) -> int:
        """Get count of transitions between states."""
        ...


class HSMDynamicsLogger:
    """Logs HSM execution to dynamics layer."""

    def __init__(
        self,
        hasher: "HSMStateHasher",
        db: DynamicsDBProtocol | None = None,
    ) -> None:
        self.hasher = hasher
        self.db = db
        self._pending_records: list[TransitionRecord] = []

    def log_transition(
        self,
        result: TransitionResult,
        context: StateContext,
        action_taken: str,
        tokens: int = 0,
        time_ms: int = 0,
    ) -> None:
        """Log a transition result."""
        if not result.success:
            return  # Only log successful transitions

        from_id = self.hasher.hash_state(
            result.from_state,
            None,  # Phase determined by from_state type
            None,
            context,
        )

        to_id = self.hasher.hash_state(
            result.to_state,
            None,
            None,
            context,
        )

        record = TransitionRecord(
            timestamp=datetime.now(timezone.utc),
            from_state_id=from_id,
            to_state_id=to_id,
            transition_name=result.transition_name or "unknown",
            action_taken=action_taken,
            outcome="success" if result.success else "failure",
            tokens_used=tokens,
            time_elapsed_ms=time_ms,
            task_id=context.task_id,
            phase_index=context.current_phase_index,
        )

        if self.db is not None:
            self.db.log_transition(record)
        else:
            self._pending_records.append(record)

    def flush_to_db(self, db: DynamicsDBProtocol) -> int:
        """Flush pending records to database."""
        count = len(self._pending_records)
        for record in self._pending_records:
            db.log_transition(record)
        self._pending_records.clear()
        return count


class HSMPotentialLookup:
    """Provides V(state) lookup for policy guidance."""

    def __init__(
        self,
        hasher: "HSMStateHasher",
        db: DynamicsDBProtocol | None = None,
        default_potential: float = 0.0,
    ) -> None:
        self.hasher = hasher
        self.db = db
        self.default_potential = default_potential
        self._cache: dict[str, float] = {}

    def get_potential(
        self,
        task_state: "TaskState",
        phase_state: "PhaseState | None",
        cycle_state: "CycleState | None",
        context: StateContext,
    ) -> float:
        """Get V(state) for current HSM state."""
        state_id = self.hasher.hash_state(
            task_state, phase_state, cycle_state, context
        )

        if state_id in self._cache:
            return self._cache[state_id]

        if self.db is not None:
            potential = self.db.get_potential(state_id)
            if potential is not None:
                self._cache[state_id] = potential
                return potential

        return self.default_potential

    def get_transition_value(
        self,
        from_state_id: str,
        to_state_id: str,
    ) -> float:
        """Get expected value of a transition (V(to) - V(from))."""
        from_v = self._cache.get(from_state_id, self.default_potential)
        to_v = self._cache.get(to_state_id, self.default_potential)
        return to_v - from_v

    def invalidate_cache(self) -> None:
        """Clear the potential cache."""
        self._cache.clear()
```

## Synthesis

Combine into `hsm_dynamics.py`:

1. Add module docstring
2. Organize imports
3. Export: `HSMStateHasher`, `HSMDynamicsLogger`, `HSMPotentialLookup`, `TransitionRecord`
4. Add `__all__` list

## Verification

```python
from cyntra.core.topology.hsm_dynamics import (
    HSMStateHasher, HSMDynamicsLogger, HSMPotentialLookup,
)
from cyntra.core.topology.hsm_schema import TaskState, StateContext

hasher = HSMStateHasher()
context = StateContext(
    task_id="test",
    task_description="Test",
    total_phases=4,
    current_phase_index=1,
    phase_progress=0.5,
    cycle_count=2,
    consecutive_failures=1,
    tokens_used=1000,
    time_elapsed_ms=5000,
    working_approaches=[],
    failed_approaches=[],
    files_created=[],
    intermediate_outputs={},
)

state_id = hasher.hash_state(TaskState.RUNNING, None, None, context)
assert "|" in state_id  # Should have multiple parts
assert "progress:5" in state_id  # 0.5 -> bucket 5
```

## Output

Phase complete when:
- `hsm_dynamics.py` exists
- State hashing produces consistent IDs
- Logger can record transitions
- Potential lookup works (even without DB)
