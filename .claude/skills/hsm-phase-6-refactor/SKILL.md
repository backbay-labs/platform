---
name: hsm-phase-6
description: Phase 6 - Refactor CycleOrchestrator to use HSM. Updates cycle_orchestrator.py
triggers:
  - "/hsm-phase-6"
  - "hsm orchestrator refactor"
---

# HSM Phase 6: Orchestrator Refactor

Integrate the HSM into the existing CycleOrchestrator.

## Prerequisites

- Phase 5: `hsm_dynamics.py` exists
- All previous phases complete

## Objective

Update `kernel/src/cyntra/core/topology/cycle_orchestrator.py` to:
- Use `HierarchicalStateMachine` for execution control
- Generate `CycleContext` from HSM state
- Support both legacy mode and HSM mode via config flag

## Execution

Launch **1 agent** (careful refactor):

### Agent 1: HSM Integration

Read the existing `cycle_orchestrator.py` and refactor to integrate HSM:

```python
"""
Updated CycleOrchestrator with HSM integration.

Maintains backward compatibility with use_hsm=False flag.
"""

from cyntra.core.topology.cycle import (
    CycleContext, CyclePolicy, HeuristicCyclePolicy, PolicySignals,
    CycleDecision, AttemptSummary,
)
from cyntra.core.topology.hsm_engine import (
    HierarchicalStateMachine, TaskStateMachine, PhaseStateMachine,
    CycleStateMachine,
)
from cyntra.core.topology.hsm_schema import (
    TaskState, PhaseState, CycleState, StateContext, TransitionResult,
)
from cyntra.core.topology.hsm_policy import HSMPolicy, PolicyGuardAdapter
from cyntra.core.topology.hsm_dynamics import (
    HSMStateHasher, HSMDynamicsLogger, HSMPotentialLookup,
)


@dataclass
class HSMOrchestratorConfig:
    """Configuration for HSM-based orchestration."""
    use_hsm: bool = True
    max_cycles_per_phase: int = 10
    max_failures_before_escalate: int = 3
    enable_dynamics_logging: bool = True
    enable_speculation: bool = True


class CycleOrchestrator:
    """Executes task topologies using HSM for control flow."""

    def __init__(
        self,
        policy: CyclePolicy | None = None,
        config: HSMOrchestratorConfig | None = None,
        dynamics_db: "DynamicsDBProtocol | None" = None,
    ) -> None:
        self.config = config or HSMOrchestratorConfig()
        self.base_policy = policy or HeuristicCyclePolicy()

        # HSM components (initialized on execute)
        self._hsm: HierarchicalStateMachine | None = None
        self._policy: HSMPolicy | None = None
        self._guard_adapter: PolicyGuardAdapter | None = None

        # Dynamics components
        self._hasher = HSMStateHasher()
        self._logger = HSMDynamicsLogger(self._hasher, dynamics_db)
        self._potential = HSMPotentialLookup(self._hasher, dynamics_db)

        # Execution state
        self._context: StateContext | None = None
        self._history: list[AttemptSummary] = []

    async def execute(
        self,
        topology: "TaskTopology",
        executor: "CycleExecutor",
    ) -> "CycleExecutionResult":
        """
        Execute a topology using HSM control flow.

        Args:
            topology: The task topology to execute
            executor: The cycle executor (runs individual cycles)

        Returns:
            Complete execution result
        """
        if self.config.use_hsm:
            return await self._execute_hsm(topology, executor)
        else:
            return await self._execute_legacy(topology, executor)

    async def _execute_hsm(
        self,
        topology: "TaskTopology",
        executor: "CycleExecutor",
    ) -> "CycleExecutionResult":
        """Execute using hierarchical state machine."""

        # Initialize HSM
        self._init_hsm(topology)
        assert self._hsm is not None
        assert self._context is not None

        results: list["PhaseResult"] = []
        total_tokens = 0
        start_time = datetime.now(timezone.utc)

        # Main execution loop - step HSM until terminal
        while not self._hsm.task.is_terminal:
            # Collect signals from dynamics layer
            signals = self._collect_signals()

            # Step the state machine
            result = self._hsm.step(signals, self._context)

            # Log transition to dynamics
            if self.config.enable_dynamics_logging and result.success:
                self._logger.log_transition(
                    result,
                    self._context,
                    action_taken=self._get_last_action_name(),
                    tokens=self._context.tokens_used,
                    time_ms=self._context.time_elapsed_ms,
                )

            # Handle state-specific actions
            if result.success:
                phase_result = await self._handle_state_entry(
                    result, topology, executor
                )
                if phase_result is not None:
                    results.append(phase_result)
                    total_tokens += phase_result.tokens_used

            # Check for stuck state
            if not result.success and result.error == "No valid transition":
                # Force evaluation to find next action
                action = self._policy.evaluate(
                    topology,
                    topology.phases[self._context.current_phase_index],
                    signals,
                    self._history,
                )
                if action.decision == CycleDecision.ABORT:
                    break

        # Build final result
        elapsed = (datetime.now(timezone.utc) - start_time).total_seconds() * 1000

        return CycleExecutionResult(
            task_id=topology.task_id,
            success=self._hsm.task.current_state == TaskState.COMPLETE,
            phase_results=results,
            total_tokens=total_tokens,
            total_time_ms=int(elapsed),
            final_state=self._hsm.task.current_state.name,
        )

    def _init_hsm(self, topology: "TaskTopology") -> None:
        """Initialize HSM components for execution."""

        # Create state context
        self._context = StateContext(
            task_id=topology.task_id,
            task_description=topology.description,
            total_phases=len(topology.phases),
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

        # Create state machines
        task_machine = TaskStateMachine()
        self._guard_adapter = PolicyGuardAdapter(self.base_policy)

        self._hsm = HierarchicalStateMachine(
            task_machine=task_machine,
            phase_machine_factory=PhaseStateMachine,
            cycle_machine_factory=CycleStateMachine,
        )

        # Wrap policy with HSM awareness
        self._policy = HSMPolicy(self.base_policy, self._hsm)

        self._history.clear()

    def _collect_signals(self) -> PolicySignals:
        """Collect signals from dynamics and current state."""
        assert self._context is not None
        assert self._hsm is not None

        task_state, phase_state, cycle_state = self._hsm.active_states

        # Get V(state) from dynamics
        potential = self._potential.get_potential(
            task_state, phase_state, cycle_state, self._context
        )

        return PolicySignals(
            state_potential=potential,
            trap_probability=0.0,  # TODO: Compute from dynamics
            consecutive_failures=self._context.consecutive_failures,
            success_patterns=self._context.working_approaches,
            failure_patterns=self._context.failed_approaches,
            tokens_budget_remaining=100000 - self._context.tokens_used,
            time_budget_remaining_ms=600000 - self._context.time_elapsed_ms,
        )

    async def _handle_state_entry(
        self,
        result: TransitionResult,
        topology: "TaskTopology",
        executor: "CycleExecutor",
    ) -> "PhaseResult | None":
        """Handle entry into a new state."""
        assert self._context is not None

        # Handle cycle execution when entering RUN state
        if result.to_state == CycleState.RUN:
            cycle_ctx = self._build_cycle_context(topology)
            outcome = await executor.execute_cycle(cycle_ctx)

            # Update context from outcome
            self._context.tokens_used += outcome.tokens_used
            self._context.time_elapsed_ms += outcome.time_elapsed_ms

            if outcome.success:
                self._context.phase_progress = min(
                    1.0, self._context.phase_progress + 0.25
                )
                self._context.consecutive_failures = 0
                if outcome.approach:
                    self._context.working_approaches.append(outcome.approach)
            else:
                self._context.consecutive_failures += 1
                if outcome.approach:
                    self._context.failed_approaches.append(outcome.approach)

            # Record attempt
            summary = AttemptSummary(
                cycle_number=self._context.cycle_count,
                approach=outcome.approach or "unknown",
                success=outcome.success,
                error=outcome.error,
                tokens_used=outcome.tokens_used,
                files_modified=outcome.files_modified,
            )
            self._history.append(summary)
            self._context.cycle_count += 1

            # Update policy
            if self._policy:
                action = self._guard_adapter._last_action
                if action:
                    self._policy.update(action, summary)

        # Handle phase completion
        if result.to_state == PhaseState.COMPLETE:
            phase = topology.phases[self._context.current_phase_index]
            return PhaseResult(
                phase_name=phase.name,
                success=True,
                cycles_used=self._context.cycle_count,
                tokens_used=self._context.tokens_used,
            )

        return None

    def _build_cycle_context(self, topology: "TaskTopology") -> CycleContext:
        """Build CycleContext from current HSM state."""
        assert self._context is not None

        phase = topology.phases[self._context.current_phase_index]

        return CycleContext(
            task_id=topology.task_id,
            task_description=topology.description,
            current_phase=phase.name,
            current_phase_index=self._context.current_phase_index,
            total_phases=self._context.total_phases,
            phase_progress=self._context.phase_progress,
            cycle_number=self._context.cycle_count,
            previous_attempts=self._history[-5:],  # Last 5 attempts
            working_approaches=self._context.working_approaches,
            failed_approaches=self._context.failed_approaches,
            cycle_objective=phase.objective,
            constraints=phase.constraints or [],
            available_tools=phase.tools or [],
            files_in_scope=phase.files or [],
            intermediate_outputs=self._context.intermediate_outputs,
        )

    def _get_last_action_name(self) -> str:
        """Get name of last policy action."""
        if self._guard_adapter and self._guard_adapter._last_action:
            return self._guard_adapter._last_action.decision.value
        return "unknown"

    async def _execute_legacy(
        self,
        topology: "TaskTopology",
        executor: "CycleExecutor",
    ) -> "CycleExecutionResult":
        """Execute using legacy loop-based approach (backward compatibility)."""
        # ... existing implementation preserved ...
        raise NotImplementedError("Legacy execution preserved from original")
```

## Key Integration Points

1. **HSM Drives Control Flow**: The `while not terminal` loop steps the HSM
2. **Policy Wrapped by HSMPolicy**: Ensures decisions map to valid transitions
3. **Dynamics Logging**: Every successful transition logged for learning
4. **Context Generation**: `CycleContext` built from `StateContext` on each cycle
5. **Signal Collection**: V(state) fetched from dynamics layer

## Verification

```python
# Test HSM mode
from cyntra.core.topology.cycle_orchestrator import (
    CycleOrchestrator, HSMOrchestratorConfig,
)
from cyntra.core.topology.schema import TaskTopology, TopologyPhase

config = HSMOrchestratorConfig(use_hsm=True)
orchestrator = CycleOrchestrator(config=config)

# Should initialize HSM components
topology = TaskTopology(
    task_id="test",
    description="Test task",
    phases=[TopologyPhase(name="test", objective="Test")],
)

# Verify HSM initialization
orchestrator._init_hsm(topology)
assert orchestrator._hsm is not None
assert orchestrator._policy is not None
assert orchestrator._context is not None
```

## Testing Requirements

After refactor, ensure:

1. **Existing tests pass**: `pytest tests/unit/test_topology.py`
2. **HSM mode works**: New tests for HSM-specific behavior
3. **Legacy mode works**: `use_hsm=False` still functions
4. **Dynamics logging**: Transitions appear in log

## Output

Phase complete when:
- `cycle_orchestrator.py` updated with HSM integration
- Both HSM and legacy modes work
- All existing tests pass
- New HSM tests pass
