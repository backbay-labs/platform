---
name: hsm-phase-4
description: Phase 4 - Integrate policy with HSM. Creates hsm_policy.py
triggers:
  - "/hsm-phase-4"
  - "hsm policy integration"
---

# HSM Phase 4: Policy Integration

Connect the CyclePolicy system to HSM transitions.

## Prerequisites

- Phase 3: `hsm_engine.py` exists

## Objective

Create `kernel/src/cyntra/core/topology/hsm_policy.py` that bridges:
- CyclePolicy decisions → HSM guard evaluations
- HSM state → Policy context

## Execution

Launch **2 parallel agents**:

### Agent 1: PolicyGuardAdapter

```python
"""
Converts CyclePolicy.evaluate() results into guard function results.

The policy decision (CONTINUE, ABORT, ESCALATE, etc.) maps to
which transitions should be allowed.
"""

from cyntra.core.topology.cycle import CyclePolicy, CycleDecision, PolicySignals, PolicyAction
from cyntra.core.topology.hsm_schema import Transition, StateContext, PhaseState

class PolicyGuardAdapter:
    """Adapts policy decisions to state machine guards."""

    def __init__(self, policy: CyclePolicy) -> None:
        self.policy = policy
        self._last_action: PolicyAction | None = None

    def evaluate_for_phase(
        self,
        current_state: PhaseState,
        signals: PolicySignals,
        context: StateContext,
        topology: "TaskTopology",
        phase: "TopologyPhase",
        history: list["AttemptSummary"],
    ) -> dict[PhaseState, float]:
        """
        Evaluate policy and return confidence scores for each possible next state.

        Returns:
            Dict mapping possible next states to confidence (0-1)
        """
        # Get policy decision
        action = self.policy.evaluate(topology, phase, signals, history)
        self._last_action = action

        # Map decision to allowed transitions
        confidence_map: dict[PhaseState, float] = {}

        if action.decision == CycleDecision.CONTINUE:
            if current_state == PhaseState.EVALUATE:
                confidence_map[PhaseState.EXECUTE] = action.confidence
            elif current_state == PhaseState.INIT:
                confidence_map[PhaseState.EXECUTE] = action.confidence

        elif action.decision == CycleDecision.COMPLETE:
            confidence_map[PhaseState.SYNTHESIZE] = action.confidence

        elif action.decision == CycleDecision.SPECULATE:
            confidence_map[PhaseState.SPECULATE] = action.confidence

        elif action.decision == CycleDecision.ESCALATE:
            confidence_map[PhaseState.ESCALATE] = action.confidence

        elif action.decision == CycleDecision.ABORT:
            confidence_map[PhaseState.FAILED] = action.confidence

        elif action.decision == CycleDecision.RETRY:
            confidence_map[PhaseState.EXECUTE] = action.confidence

        return confidence_map

    def create_guard(self, target_state: PhaseState) -> "Guard":
        """Create a guard function that checks if policy allows this transition."""
        def guard(signals: PolicySignals, context: StateContext) -> bool:
            # Check if last policy evaluation allows this target
            if self._last_action is None:
                return False
            confidence_map = self._get_cached_confidence_map()
            return confidence_map.get(target_state, 0.0) > 0.5
        return guard
```

### Agent 2: HSMPolicy Wrapper

```python
"""
Wraps CyclePolicy to be HSM-aware.

Ensures policy decisions always map to valid state transitions.
"""

from cyntra.core.topology.cycle import CyclePolicy, PolicyAction, CycleDecision
from cyntra.core.topology.hsm_engine import HierarchicalStateMachine, PhaseStateMachine

class HSMPolicy(CyclePolicy):
    """Policy wrapper that understands HSM state structure."""

    def __init__(
        self,
        base_policy: CyclePolicy,
        hsm: HierarchicalStateMachine,
    ) -> None:
        self.base_policy = base_policy
        self.hsm = hsm

    def evaluate(
        self,
        topology: "TaskTopology",
        current_phase: "TopologyPhase",
        signals: "PolicySignals",
        history: list["AttemptSummary"],
    ) -> PolicyAction:
        """Evaluate ensuring result maps to valid transition."""

        # Get base policy decision
        action = self.base_policy.evaluate(topology, current_phase, signals, history)

        # Get current HSM state
        task_state, phase_state, cycle_state = self.hsm.active_states

        # Validate decision maps to valid transition
        if phase_state is not None:
            valid_targets = self._get_valid_targets(phase_state)
            decision_target = self._decision_to_target(action.decision)

            if decision_target not in valid_targets:
                # Fallback to safe decision
                action = PolicyAction(
                    decision=CycleDecision.CONTINUE,
                    reasoning=f"Original decision {action.decision} invalid from {phase_state}, falling back to CONTINUE",
                    confidence=0.5,
                )

        return action

    def _get_valid_targets(self, current: PhaseState) -> set[PhaseState]:
        """Get valid transition targets from current state."""
        phase_machine = self.hsm._current_phase
        if phase_machine is None:
            return set()

        return {
            t.to_state
            for t in phase_machine.config.transitions
            if t.from_state == current
        }

    def _decision_to_target(self, decision: CycleDecision) -> PhaseState | None:
        """Map decision to expected target state."""
        return {
            CycleDecision.CONTINUE: PhaseState.EXECUTE,
            CycleDecision.COMPLETE: PhaseState.SYNTHESIZE,
            CycleDecision.SPECULATE: PhaseState.SPECULATE,
            CycleDecision.ESCALATE: PhaseState.ESCALATE,
            CycleDecision.ABORT: PhaseState.FAILED,
            CycleDecision.RETRY: PhaseState.EXECUTE,
            CycleDecision.PIVOT: None,  # Special - triggers replanning
        }.get(decision)

    def update(self, action: PolicyAction, outcome: "AttemptSummary") -> None:
        """Forward update to base policy."""
        self.base_policy.update(action, outcome)
```

## Synthesis

Combine into `hsm_policy.py` with proper imports.

## Verification

```python
from cyntra.core.topology.hsm_policy import PolicyGuardAdapter, HSMPolicy
from cyntra.core.topology.cycle import HeuristicCyclePolicy

base = HeuristicCyclePolicy()
adapter = PolicyGuardAdapter(base)

# Should produce valid guard evaluations
```
