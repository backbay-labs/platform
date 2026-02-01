"""
Cycle Orchestrator - Executes topologies with per-cycle policy decisions.

Supports two execution modes:
1. HSM Mode (default): Uses HierarchicalStateMachine for formal control flow
2. Legacy Mode: Uses loop-based execution (backward compatible)

The orchestrator implements a closed-loop control system:
1. Collect signals from dynamics/memory
2. Evaluate policy to get decision
3. If CONTINUE: execute cycle with context
4. Observe outcome and update state
5. Repeat until COMPLETE, ABORT, or limits reached

HSM Mode adds:
- Formal state machine with guards and transitions
- Transition logging for dynamics analysis
- V(state) lookup for policy guidance
- Memory pattern injection on PREPARE state
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable

from cyntra.core.topology.cycle import (
    AttemptSummary,
    CycleContext,
    CycleDecision,
    CyclePolicy,
    HeuristicCyclePolicy,
    PolicyAction,
    PolicySignals,
    create_default_policy,
)
from cyntra.core.topology.orchestrator import (
    OrchestratorConfig,
    PhasedOrchestrator,
)
from cyntra.core.topology.schema import (
    PhaseOutput,
    TaskTopology,
    TopologyPhase,
    TopologyResult,
)

# HSM imports
from cyntra.core.topology.hsm_schema import (
    CycleState as HSMCycleState,
    PhaseState,
    StateContext,
    TaskState,
    TransitionResult,
)
from cyntra.core.topology.hsm_engine import (
    CycleStateMachine,
    HierarchicalStateMachine,
    PhaseStateMachine,
    TaskStateMachine,
    create_default_hsm,
)
from cyntra.core.topology.hsm_policy import (
    HSMPolicy,
    PolicyGuardAdapter,
    wrap_policy_for_hsm,
)
from cyntra.core.topology.hsm_dynamics import (
    HSMDynamicsLogger,
    HSMPotentialLookup,
    HSMStateHasher,
    InMemoryDynamicsDB,
    create_dynamics_integration,
)

if TYPE_CHECKING:
    from cyntra.core.dispatcher.dispatcher import Dispatcher
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.core.state.models import Issue
    from cyntra.core.topology.planner import TopologyAdjustments

logger = logging.getLogger(__name__)


# =============================================================================
# Configuration
# =============================================================================


@dataclass
class CycleOrchestratorConfig:
    """Configuration for cycle-level orchestration."""

    # === Execution Mode ===
    use_hsm: bool = True  # Use HSM for control flow (False for legacy mode)

    # === Cycle Limits ===
    max_cycles_per_phase: int = 5
    max_cycles_total: int = 20

    # === Budget Limits ===
    max_tokens_per_cycle: int = 200_000
    max_time_per_cycle_ms: int = 600_000  # 10 min

    # === Policy Config ===
    policy: CyclePolicy | None = None

    # === HSM Config ===
    max_failures_before_escalate: int = 3
    enable_speculation: bool = True

    # === Dynamics Config ===
    collect_dynamics_signals: bool = True
    dynamics_db_path: Path | None = None
    enable_dynamics_logging: bool = True

    # === Callbacks ===
    on_cycle_start: Callable[[CycleContext], None] | None = None
    on_cycle_complete: Callable[[AttemptSummary], None] | None = None
    on_policy_decision: Callable[[PolicyAction], None] | None = None
    on_state_transition: Callable[[TransitionResult], None] | None = None

    # === Underlying Orchestrator ===
    orchestrator_config: OrchestratorConfig | None = None

    # === Kernel Integration (optional) ===
    kernel_config: "KernelConfig | None" = None
    dispatcher: "Dispatcher | None" = None


# =============================================================================
# State Tracking
# =============================================================================


@dataclass
class LegacyCycleState:
    """Tracks state across cycles (used by legacy mode)."""

    # Cycle tracking
    total_cycles: int = 0
    cycles_per_phase: dict[str, int] = field(default_factory=dict)

    # Phase tracking
    current_phase_index: int = 0
    phase_completion: dict[str, float] = field(default_factory=dict)

    # History
    attempts: list[AttemptSummary] = field(default_factory=list)

    # Accumulated outputs
    phase_outputs: dict[str, PhaseOutput] = field(default_factory=dict)
    intermediate_outputs: dict[str, str] = field(default_factory=dict)
    files_created: list[str] = field(default_factory=list)

    # Budget tracking
    tokens_used: int = 0
    time_used_ms: int = 0

    # Signals
    consecutive_failures: int = 0
    cycles_without_progress: int = 0
    last_progress_cycle: int = 0


# =============================================================================
# Result Types
# =============================================================================


@dataclass
class CycleExecutionResult:
    """Result of executing cycles for a topology."""

    topology_name: str
    success: bool

    # Cycle details
    total_cycles: int
    cycles_per_phase: dict[str, int]

    # Phase results
    phase_outputs: list[PhaseOutput]
    all_phases_completed: bool

    # Files
    files_written: list[str]

    # Metrics
    total_tokens: int
    total_time_ms: int

    # Policy trace
    policy_decisions: list[PolicyAction]
    escalations: list[dict[str, Any]]

    # Final decision
    final_decision: CycleDecision
    final_reasoning: str

    # HSM-specific (optional)
    final_state: str = ""
    transition_count: int = 0

    def to_topology_result(self) -> TopologyResult:
        """Convert to standard TopologyResult."""
        return TopologyResult(
            topology_name=self.topology_name,
            success=self.success,
            phase_outputs=self.phase_outputs,
            total_duration_ms=self.total_time_ms,
            total_tokens_used=self.total_tokens,
            all_files_written=self.files_written,
            metadata={
                "total_cycles": self.total_cycles,
                "cycles_per_phase": self.cycles_per_phase,
                "final_decision": self.final_decision.value,
                "escalations": len(self.escalations),
                "final_state": self.final_state,
                "transition_count": self.transition_count,
            },
        )


# =============================================================================
# Main Orchestrator
# =============================================================================


class CycleOrchestrator:
    """
    Orchestrates topology execution with per-cycle policy decisions.

    Supports two modes:
    - HSM Mode (use_hsm=True): Formal state machine control
    - Legacy Mode (use_hsm=False): Loop-based control (backward compatible)

    The main loop:
    1. Collect signals from dynamics/memory
    2. Evaluate policy to get decision
    3. If CONTINUE: execute cycle with context
    4. Observe outcome and update state
    5. Repeat until COMPLETE, ABORT, or limits reached
    """

    def __init__(self, config: CycleOrchestratorConfig | None = None) -> None:
        self.config = config or CycleOrchestratorConfig()
        self.base_policy = self.config.policy or create_default_policy()

        # Create underlying orchestrator for actual execution
        orch_config = self.config.orchestrator_config or OrchestratorConfig()
        self._orchestrator = PhasedOrchestrator(
            config=orch_config,
            kernel_config=self.config.kernel_config,
            dispatcher=self.config.dispatcher,
        )

        # === HSM Components (initialized on execute) ===
        self._hsm: HierarchicalStateMachine | None = None
        self._hsm_policy: HSMPolicy | None = None
        self._guard_adapter: PolicyGuardAdapter | None = None
        self._hsm_context: StateContext | None = None

        # === Dynamics Components ===
        self._hasher = HSMStateHasher()
        self._dynamics_db = InMemoryDynamicsDB()
        self._dynamics_logger = HSMDynamicsLogger(
            self._hasher,
            self._dynamics_db if self.config.enable_dynamics_logging else None,
        )
        self._potential_lookup = HSMPotentialLookup(self._hasher, self._dynamics_db)

        # === Legacy Mode State ===
        self._state: LegacyCycleState | None = None
        self._aborted = False

        # === Shared State ===
        self._history: list[AttemptSummary] = []
        self._issue: Issue | None = None

    def get_hsm_context_snapshot(self) -> dict[str, Any] | None:
        """Return a safe snapshot of current HSM context for external observers."""
        if not self._hsm_context:
            return None
        snapshot = dict(self._hsm_context.snapshot())
        snapshot["task_id"] = self._hsm_context.task_id
        snapshot["issue_id"] = self._hsm_context.get_data("issue_id")
        snapshot["cycles_per_phase"] = self._hsm_context.get_data("cycles_per_phase", {})
        snapshot["budget_remaining_tokens"] = self._hsm_context.budget_remaining_tokens
        snapshot["budget_remaining_time_ms"] = self._hsm_context.budget_remaining_time_ms
        return snapshot

    def get_state_path(self) -> str | None:
        """Return the current HSM state path (if initialized)."""
        if not self._hsm:
            return None
        return self._hsm.state_path

    # =========================================================================
    # Public API
    # =========================================================================

    async def execute(
        self,
        topology: TaskTopology,
        *,
        initial_context: dict[str, Any] | None = None,
        adjustments: "TopologyAdjustments | None" = None,
        issue: "Issue | None" = None,
    ) -> CycleExecutionResult:
        """
        Execute a topology with cycle-level orchestration.

        Args:
            topology: The topology to execute
            initial_context: Initial context to inject
            adjustments: Optional adjustments from planner

        Returns:
            CycleExecutionResult with full execution trace
        """
        self._issue = issue
        try:
            if self.config.use_hsm:
                return await self._execute_hsm(topology, initial_context)
            else:
                return await self._execute_legacy(topology, initial_context, adjustments)
        finally:
            self._issue = None

    def abort(self) -> None:
        """Abort the current execution."""
        self._aborted = True
        if self._hsm_context:
            self._hsm_context.set_data("abort_requested", True)
        self._orchestrator.abort()

    # =========================================================================
    # HSM Mode Execution
    # =========================================================================

    async def _execute_hsm(
        self,
        topology: TaskTopology,
        initial_context: dict[str, Any] | None = None,
    ) -> CycleExecutionResult:
        """Execute using Hierarchical State Machine control flow."""
        logger.info(f"Starting HSM orchestration for: {topology.name}")

        # Initialize HSM components
        self._init_hsm(topology)
        assert self._hsm is not None
        assert self._hsm_context is not None

        # Apply initial context
        if initial_context:
            for key, value in initial_context.items():
                self._hsm_context.set_data(key, value)

        # Initialize phased orchestrator context for per-cycle execution
        self._orchestrator.prepare_execution(
            topology,
            initial_context=initial_context,
            issue=self._issue,
        )

        policy_decisions: list[PolicyAction] = []
        escalations: list[dict[str, Any]] = []
        transition_count = 0

        start_time = datetime.now(timezone.utc)

        try:
            # Main HSM execution loop
            while not self._hsm.is_terminal:
                if self._aborted:
                    self._hsm_context.set_data("abort_requested", True)

                # Collect signals
                signals = self._collect_hsm_signals(topology)

                # Step the state machine
                result = self._hsm.step(signals, self._hsm_context)

                if result.success:
                    transition_count += 1

                    # Log transition to dynamics
                    if self.config.enable_dynamics_logging:
                        self._log_hsm_transition(result)

                    # Handle callback
                    if self.config.on_state_transition:
                        self.config.on_state_transition(result)

                    # Handle state-specific actions
                    await self._handle_hsm_state_entry(
                        result, topology, policy_decisions, escalations
                    )

                # Check for stuck state (no valid transitions)
                if not result.success and result.error == "No valid transition":
                    logger.warning(f"HSM stuck: {result.error}")

                    # Try to get policy guidance
                    phase_idx = min(
                        self._hsm_context.current_phase_index,
                        len(topology.phases) - 1,
                    )
                    if phase_idx >= 0:
                        action = self._hsm_policy.evaluate(
                            topology,
                            topology.phases[phase_idx],
                            signals,
                            self._history,
                        )
                        policy_decisions.append(action)

                        if action.decision == CycleDecision.ABORT:
                            logger.info("Policy recommends abort")
                            break

                    # Force progress if truly stuck
                    if self._hsm_context.cycle_count > self.config.max_cycles_total:
                        logger.error("Max cycles exceeded, forcing abort")
                        break

        except Exception as e:
            logger.error(f"HSM execution failed: {e}")
            return self._create_error_result(topology, str(e), policy_decisions)

        end_time = datetime.now(timezone.utc)
        total_time_ms = int((end_time - start_time).total_seconds() * 1000)

        # Determine final status
        task_state = self._hsm.task.current_state
        success = task_state == TaskState.COMPLETE
        final_decision = CycleDecision.COMPLETE if success else CycleDecision.ABORT

        # Gather phase outputs
        phase_outputs = []
        for phase in topology.phases:
            output = self._hsm_context.get_data(f"phase_output_{phase.name}")
            if output:
                phase_outputs.append(output)

        return CycleExecutionResult(
            topology_name=topology.name,
            success=success,
            total_cycles=self._hsm_context.cycle_count,
            cycles_per_phase=self._hsm_context.get_data("cycles_per_phase", {}),
            phase_outputs=phase_outputs,
            all_phases_completed=len(phase_outputs) == len(topology.phases),
            files_written=self._hsm_context.files_created,
            total_tokens=self._hsm_context.tokens_used,
            total_time_ms=total_time_ms,
            policy_decisions=policy_decisions,
            escalations=escalations,
            final_decision=final_decision,
            final_reasoning=f"HSM terminated in {task_state.name}",
            final_state=self._hsm.state_path,
            transition_count=transition_count,
        )

    def _init_hsm(self, topology: TaskTopology) -> None:
        """Initialize HSM components for execution."""
        # Create state context
        self._hsm_context = StateContext(
            task_id=topology.name,
            task_description=topology.task_description,
            total_phases=len(topology.phases),
            current_phase_index=0,
            phase_progress=0.0,
            cycle_count=0,
            max_cycles=self.config.max_cycles_per_phase,
            consecutive_failures=0,
            tokens_used=0,
            time_elapsed_ms=0,
            token_budget=self.config.max_tokens_per_cycle * self.config.max_cycles_total,
            time_budget_ms=self.config.max_time_per_cycle_ms * self.config.max_cycles_total,
        )

        # Initialize cycles per phase tracking
        cycles_per_phase = {phase.name: 0 for phase in topology.phases}
        self._hsm_context.set_data("cycles_per_phase", cycles_per_phase)

        # Create HSM with configured limits
        self._hsm = create_default_hsm(
            max_cycles_per_phase=self.config.max_cycles_per_phase,
            max_failures=self.config.max_failures_before_escalate,
        )

        # Create guard adapter for policy integration
        self._guard_adapter = PolicyGuardAdapter(self.base_policy)

        # Wrap policy with HSM awareness
        self._hsm_policy = wrap_policy_for_hsm(self.base_policy, self._hsm)

        # Clear history
        self._history.clear()
        self._aborted = False

        logger.debug(f"HSM initialized for {topology.name} with {len(topology.phases)} phases")

    def _collect_hsm_signals(self, topology: TaskTopology) -> PolicySignals:
        """Collect signals for HSM mode."""
        assert self._hsm_context is not None
        assert self._hsm is not None

        task_state, phase_state, cycle_state = self._hsm.active_states

        # Get V(state) from dynamics
        potential = self._potential_lookup.get_potential(
            task_state,
            phase_state,
            cycle_state,
            self._hsm_context,
        )

        # Estimate trap probability
        trap_probability = self._potential_lookup.estimate_trap_probability(
            task_state,
            phase_state,
            cycle_state,
            self._hsm_context,
        )

        total_gates = 0
        passed_gates = 0
        latest_gate_summary: dict[str, Any] | None = None
        blocking_failures: list[str] = []
        informational_failures: list[str] = []
        for attempt in self._history:
            total_gates += len(attempt.gates_passed) + len(attempt.gates_failed)
            passed_gates += len(attempt.gates_passed)
            if attempt.gate_summary:
                latest_gate_summary = attempt.gate_summary
            if attempt.blocking_failures:
                blocking_failures.extend([str(name) for name in attempt.blocking_failures if name])
            if attempt.informational_failures:
                informational_failures.extend([str(name) for name in attempt.informational_failures if name])
        gates_pass_rate = passed_gates / total_gates if total_gates > 0 else 0.0

        return PolicySignals(
            current_state_id=self._hsm.state_path,
            state_potential=potential,
            trap_probability=trap_probability,
            phase_completion=self._hsm_context.phase_progress,
            gates_pass_rate=gates_pass_rate,
            gate_summary=latest_gate_summary,
            blocking_failures=list(dict.fromkeys(blocking_failures)),
            informational_failures=list(dict.fromkeys(informational_failures)),
            consecutive_failures=self._hsm_context.consecutive_failures,
            cycles_without_progress=self._hsm_context.cycles_without_progress,
            success_patterns=self._hsm_context.working_approaches,
            failure_patterns=self._hsm_context.failed_approaches,
        )

    async def _handle_hsm_state_entry(
        self,
        result: TransitionResult,
        topology: TaskTopology,
        policy_decisions: list[PolicyAction],
        escalations: list[dict[str, Any]],
    ) -> None:
        """Handle entry into a new state in HSM mode."""
        assert self._hsm_context is not None
        assert self._hsm is not None

        to_state = result.to_state

        # Handle entering EXECUTE state (phase level)
        if to_state == PhaseState.EXECUTE:
            phase_idx = self._hsm_context.current_phase_index
            if phase_idx < len(topology.phases):
                phase = topology.phases[phase_idx]
                self._hsm_context.current_phase_name = phase.name

                # Set context_prepared to allow cycle to start
                self._hsm_context.set_data("context_prepared", True)

        # Handle entering RUN state (cycle level) - execute the actual cycle
        elif to_state == HSMCycleState.RUN:
            phase_idx = self._hsm_context.current_phase_index
            if phase_idx < len(topology.phases):
                phase = topology.phases[phase_idx]

                # Get policy action for context
                signals = self._collect_hsm_signals(topology)
                action = self._hsm_policy.evaluate(
                    topology, phase, signals, self._history
                )
                policy_decisions.append(action)

                if self.config.on_policy_decision:
                    self.config.on_policy_decision(action)

                # Execute the cycle
                attempt = await self._execute_cycle_hsm(topology, phase, action)
                self._history.append(attempt)

                # Update context from attempt
                self._update_context_from_attempt(attempt, phase.name)

                # Update policy
                self._hsm_policy.update(action, attempt)

                # Mark execution complete for HSM
                self._hsm_context.set_data("execution_complete", True)

        # Handle ASSESS completion
        elif to_state == HSMCycleState.DONE:
            # Clear flags for next cycle
            self._hsm_context.set_data("context_prepared", False)
            self._hsm_context.set_data("execution_complete", False)
            self._hsm_context.set_data("cycle_complete", True)

        # Handle phase completion
        elif to_state == PhaseState.COMPLETE:
            phase_idx = self._hsm_context.current_phase_index
            if phase_idx < len(topology.phases):
                phase = topology.phases[phase_idx]
                output = self._create_phase_output(phase, self._history)
                self._hsm_context.set_data(f"phase_output_{phase.name}", output)

                # Move to next phase
                self._hsm_context.current_phase_index += 1
                self._hsm_context.phase_progress = 0.0
                self._hsm_context.consecutive_failures = 0

        # Handle phase failure
        elif to_state == PhaseState.FAILED:
            phase_idx = self._hsm_context.current_phase_index
            if phase_idx < len(topology.phases):
                phase = topology.phases[phase_idx]
                escalations.append({
                    "phase": phase.name,
                    "cycle": self._hsm_context.cycle_count,
                    "type": "phase_failed",
                    "reason": f"Phase {phase.name} failed after {self._hsm_context.consecutive_failures} failures",
                })

        # Handle escalation state
        elif to_state == PhaseState.ESCALATE:
            phase_idx = self._hsm_context.current_phase_index
            if phase_idx < len(topology.phases):
                phase = topology.phases[phase_idx]
                escalations.append({
                    "phase": phase.name,
                    "cycle": self._hsm_context.cycle_count,
                    "type": "escalation",
                    "reason": "Escalation triggered by policy",
                })
                # For now, resolve escalation immediately
                self._hsm_context.set_data("escalation_resolved", True)

        # Handle speculation state
        elif to_state == PhaseState.SPECULATE:
            if self.config.enable_speculation:
                # Run parallel speculation attempts
                phase_idx = self._hsm_context.current_phase_index
                if phase_idx < len(topology.phases):
                    phase = topology.phases[phase_idx]
                    await self._run_speculation(topology, phase)

    async def _execute_cycle_hsm(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
        action: PolicyAction,
    ) -> AttemptSummary:
        """Execute a single cycle in HSM mode."""
        assert self._hsm_context is not None

        cycle_start = datetime.now(timezone.utc)
        cycle_num = self._hsm_context.cycle_count + 1

        # Build cycle context
        context = self._build_cycle_context_hsm(topology, phase, action)

        if self.config.on_cycle_start:
            self.config.on_cycle_start(context)

        logger.info(f"Executing cycle {cycle_num}: {phase.name}")

        try:
            prompt_context = self._build_cycle_prompt_context(context)
            phase_output = await self._orchestrator.execute_phase(
                topology=topology,
                phase=phase,
                context_updates=prompt_context,
                issue=self._issue,
            )

            success = phase_output.success
            agent_outputs = phase_output.agent_outputs or []
            success_count = sum(1 for o in agent_outputs if o.get("success"))
            total_agents = max(len(agent_outputs), 1)
            partial_progress = 1.0 if success else success_count / total_agents

            cycle_end = datetime.now(timezone.utc)
            duration_ms = int((cycle_end - cycle_start).total_seconds() * 1000)

            files_modified: list[str] = []
            gates_passed: list[str] = []
            gates_failed: list[str] = []
            gate_summary: dict[str, Any] | None = None
            blocking_failures: list[str] = []
            informational_failures: list[str] = []
            for output in agent_outputs:
                metadata = output.get("metadata") or {}
                files = metadata.get("files_modified")
                if isinstance(files, list):
                    files_modified.extend([str(f) for f in files if f])
                verification = metadata.get("verification")
                if isinstance(verification, dict):
                    summary = verification.get("gate_summary")
                    if isinstance(summary, dict):
                        gate_summary = summary
                        failed_blocking = summary.get("failed_blocking")
                        if isinstance(failed_blocking, list):
                            blocking_failures.extend([str(name) for name in failed_blocking if name])
                        failed_info = summary.get("failed_informational")
                        if isinstance(failed_info, list):
                            informational_failures.extend([str(name) for name in failed_info if name])
                    gates = verification.get("gates")
                    if isinstance(gates, dict):
                        for gate_name, gate_result in gates.items():
                            if isinstance(gate_result, dict):
                                if gate_result.get("passed") is True:
                                    gates_passed.append(str(gate_name))
                                else:
                                    gates_failed.append(str(gate_name))
                    blocking = verification.get("blocking_failures")
                    if isinstance(blocking, list):
                        gates_failed.extend([str(name) for name in blocking if name])
                        blocking_failures.extend([str(name) for name in blocking if name])
            files_modified = list(dict.fromkeys(files_modified))
            if not gates_passed and not gates_failed:
                gates_passed = ["dispatch"] if success else []
                gates_failed = [] if success else ["dispatch"]
            else:
                gates_passed = list(dict.fromkeys(gates_passed))
                gates_failed = list(dict.fromkeys(gates_failed))
            blocking_failures = list(dict.fromkeys(blocking_failures))
            informational_failures = list(dict.fromkeys(informational_failures))

            if self._hsm_context and phase_output.synthesized is not None:
                self._hsm_context.intermediate_outputs[phase.name] = str(
                    phase_output.synthesized
                )

            attempt = AttemptSummary(
                cycle_number=cycle_num,
                phase_name=phase.name,
                objective=context.cycle_objective if context else f"Execute {phase.name}",
                success=success,
                partial_progress=partial_progress,
                approach_taken=action.reasoning,
                key_actions=[
                    f"Executed {len(agent_outputs)} agents",
                    "Synthesized results",
                ],
                files_modified=files_modified,
                gates_passed=gates_passed,
                gates_failed=gates_failed,
                gate_summary=gate_summary,
                blocking_failures=blocking_failures,
                informational_failures=informational_failures,
                tokens_used=phase_output.token_usage,
                duration_ms=duration_ms,
                what_worked=["Parallel agent execution"] if success else [],
                what_failed=[] if success else ["Phase execution failed"],
                error_summary=None if success else (phase_output.error or "Phase execution failed"),
            )

            if self.config.on_cycle_complete:
                self.config.on_cycle_complete(attempt)

            return attempt

        except Exception as e:
            logger.error(f"Cycle execution failed: {e}")
            cycle_end = datetime.now(timezone.utc)
            duration_ms = int((cycle_end - cycle_start).total_seconds() * 1000)

            return AttemptSummary(
                cycle_number=cycle_num,
                phase_name=phase.name,
                objective=f"Execute {phase.name}",
                success=False,
                partial_progress=0.0,
                approach_taken=action.reasoning,
                key_actions=[],
                files_modified=[],
                gates_passed=[],
                gates_failed=["execution_error"],
                error_summary=str(e),
                tokens_used=1000,
                duration_ms=duration_ms,
                what_failed=[str(e)],
            )

    def _build_cycle_context_hsm(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
        action: PolicyAction,
    ) -> CycleContext:
        """Build CycleContext from HSM state."""
        assert self._hsm_context is not None

        phase_idx = self._hsm_context.current_phase_index
        phases_completed = [
            topology.phases[i].name for i in range(phase_idx)
        ]
        phases_remaining = [
            topology.phases[i].name for i in range(phase_idx + 1, len(topology.phases))
        ]

        return CycleContext(
            task_id=topology.name,
            task_description=topology.task_description,
            current_phase=phase.name,
            current_phase_index=phase_idx,
            total_phases=len(topology.phases),
            phase_progress=self._hsm_context.phase_progress,
            phases_completed=phases_completed,
            phases_remaining=phases_remaining,
            cycle_number=self._hsm_context.cycle_count + 1,
            max_cycles=self.config.max_cycles_per_phase,
            previous_attempts=self._history[-5:],
            working_approaches=self._hsm_context.working_approaches.copy(),
            failed_approaches=self._hsm_context.failed_approaches.copy(),
            key_findings=self._hsm_context.key_findings.copy(),
            files_created=self._hsm_context.files_created.copy(),
            intermediate_outputs=self._hsm_context.intermediate_outputs.copy(),
            cycle_objective=action.cycle_context.cycle_objective if action.cycle_context else f"Execute {phase.name}",
            expected_outputs=phase.outputs or [],
            remaining_budget_tokens=self._hsm_context.budget_remaining_tokens,
            remaining_budget_time_ms=self._hsm_context.budget_remaining_time_ms,
            suggested_strategy=action.reasoning,
        )

    def _build_cycle_prompt_context(self, context: CycleContext) -> dict[str, Any]:
        """Build prompt-friendly context for the phased orchestrator."""
        return {
            "cycle_context": context.to_prompt_section(),
            "cycle_objective": context.cycle_objective,
            "cycle_number": context.cycle_number,
            "max_cycles": context.max_cycles,
            "current_phase": context.current_phase,
            "current_phase_index": context.current_phase_index,
            "phase_progress": context.phase_progress,
            "suggested_strategy": context.suggested_strategy,
        }

    def _update_context_from_attempt(
        self,
        attempt: AttemptSummary,
        phase_name: str,
    ) -> None:
        """Update HSM context from cycle attempt."""
        assert self._hsm_context is not None

        # Update metrics
        self._hsm_context.tokens_used += attempt.tokens_used
        self._hsm_context.time_elapsed_ms += attempt.duration_ms
        self._hsm_context.cycle_count += 1

        # Update cycles per phase
        cycles_per_phase = self._hsm_context.get_data("cycles_per_phase", {})
        cycles_per_phase[phase_name] = cycles_per_phase.get(phase_name, 0) + 1
        self._hsm_context.set_data("cycles_per_phase", cycles_per_phase)

        # Update progress tracking
        if attempt.success or attempt.partial_progress > 0.5:
            self._hsm_context.phase_progress = max(
                self._hsm_context.phase_progress,
                attempt.partial_progress,
            )
            self._hsm_context.consecutive_failures = 0
            self._hsm_context.last_progress_cycle = self._hsm_context.cycle_count
            self._hsm_context.cycles_without_progress = 0

            if attempt.what_worked:
                self._hsm_context.working_approaches.extend(attempt.what_worked)
        else:
            self._hsm_context.consecutive_failures += 1
            self._hsm_context.cycles_without_progress = (
                self._hsm_context.cycle_count - self._hsm_context.last_progress_cycle
            )

            if attempt.what_failed:
                self._hsm_context.failed_approaches.extend(attempt.what_failed)

        # Update files
        self._hsm_context.files_created.extend(attempt.files_modified)

    def _log_hsm_transition(self, result: TransitionResult) -> None:
        """Log a transition to dynamics."""
        if not result.success or self._hsm_context is None:
            return

        self._dynamics_logger.log_transition_result(
            result,
            self._hsm_context,
            action_taken=self._guard_adapter.get_last_action().decision.value
            if self._guard_adapter and self._guard_adapter.get_last_action()
            else "unknown",
        )

    async def _run_speculation(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
    ) -> None:
        """Run parallel speculative attempts."""
        # For now, just mark speculation as done
        # Full implementation would run multiple parallel cycles
        logger.info(f"Running speculation for phase {phase.name}")
        await asyncio.sleep(0.1)

    # =========================================================================
    # Legacy Mode Execution (Backward Compatible)
    # =========================================================================

    async def _execute_legacy(
        self,
        topology: TaskTopology,
        initial_context: dict[str, Any] | None = None,
        adjustments: "TopologyAdjustments | None" = None,
    ) -> CycleExecutionResult:
        """Execute using legacy loop-based approach."""
        logger.info(f"Starting legacy cycle orchestration for: {topology.name}")

        # Initialize state
        self._state = LegacyCycleState()
        self._aborted = False

        policy_decisions: list[PolicyAction] = []
        escalations: list[dict[str, Any]] = []

        start_time = datetime.now(timezone.utc)

        try:
            # Execute phases
            for phase_idx, phase in enumerate(topology.phases):
                if self._aborted:
                    break

                self._state.current_phase_index = phase_idx
                self._state.cycles_per_phase[phase.name] = 0

                logger.info(f"Starting phase {phase_idx + 1}/{len(topology.phases)}: {phase.name}")

                # Execute cycles for this phase
                phase_result = await self._execute_phase_cycles_legacy(
                    topology=topology,
                    phase=phase,
                    policy_decisions=policy_decisions,
                    escalations=escalations,
                )

                if phase_result:
                    self._state.phase_outputs[phase.name] = phase_result
                    self._state.phase_completion[phase.name] = 1.0

                # Check if we should stop
                if self._state.total_cycles >= self.config.max_cycles_total:
                    logger.warning("Max total cycles reached")
                    break

        except Exception as e:
            logger.error(f"Cycle orchestration failed: {e}")
            return self._create_error_result(topology, str(e), policy_decisions)

        end_time = datetime.now(timezone.utc)
        total_time_ms = int((end_time - start_time).total_seconds() * 1000)

        # Determine final status
        all_completed = len(self._state.phase_outputs) == len(topology.phases)
        final_decision = (
            CycleDecision.COMPLETE if all_completed else CycleDecision.ABORT
        )

        return CycleExecutionResult(
            topology_name=topology.name,
            success=all_completed,
            total_cycles=self._state.total_cycles,
            cycles_per_phase=self._state.cycles_per_phase,
            phase_outputs=list(self._state.phase_outputs.values()),
            all_phases_completed=all_completed,
            files_written=self._state.files_created,
            total_tokens=self._state.tokens_used,
            total_time_ms=total_time_ms,
            policy_decisions=policy_decisions,
            escalations=escalations,
            final_decision=final_decision,
            final_reasoning="All phases completed" if all_completed else "Stopped before completion",
        )

    async def _execute_phase_cycles_legacy(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
        policy_decisions: list[PolicyAction],
        escalations: list[dict[str, Any]],
    ) -> PhaseOutput | None:
        """Execute cycles until phase is complete or limits reached (legacy mode)."""
        phase_attempts: list[AttemptSummary] = []

        while True:
            if self._aborted:
                return None

            # Check phase cycle limit
            phase_cycles = self._state.cycles_per_phase.get(phase.name, 0)
            if phase_cycles >= self.config.max_cycles_per_phase:
                logger.warning(f"Max cycles for phase {phase.name} reached")
                break

            # Collect signals
            signals = await self._collect_signals_legacy(topology, phase, phase_attempts)

            # Evaluate policy
            action = self.base_policy.evaluate(
                topology=topology,
                current_phase=phase,
                signals=signals,
                history=self._state.attempts,
            )
            policy_decisions.append(action)

            if self.config.on_policy_decision:
                self.config.on_policy_decision(action)

            logger.debug(f"Policy decision: {action.decision.value} - {action.reasoning}")

            # Handle decision
            if action.decision == CycleDecision.COMPLETE:
                return self._create_phase_output(phase, phase_attempts)

            if action.decision == CycleDecision.ABORT:
                logger.warning(f"Aborting phase {phase.name}: {action.reasoning}")
                return None

            if action.decision == CycleDecision.ESCALATE:
                escalations.append({
                    "phase": phase.name,
                    "cycle": self._state.total_cycles,
                    "type": action.escalation_type.value if action.escalation_type else "unknown",
                    "reason": action.escalation_reason,
                })
                logger.warning(f"Escalation requested: {action.escalation_reason}")

            if action.decision == CycleDecision.PIVOT:
                logger.info(f"Pivot requested: {action.reasoning}")
                break

            if action.decision in (CycleDecision.CONTINUE, CycleDecision.RETRY, CycleDecision.SPECULATE):
                # Execute cycle
                attempt = await self._execute_cycle_legacy(
                    topology=topology,
                    phase=phase,
                    action=action,
                )
                phase_attempts.append(attempt)
                self._state.attempts.append(attempt)

                # Update state
                self._state.total_cycles += 1
                self._state.cycles_per_phase[phase.name] = phase_cycles + 1

                # Update policy with outcome
                self.base_policy.update(action, attempt)

                if self.config.on_cycle_complete:
                    self.config.on_cycle_complete(attempt)

                # Update progress tracking
                if attempt.success or attempt.partial_progress > 0.5:
                    self._state.consecutive_failures = 0
                    self._state.last_progress_cycle = self._state.total_cycles
                    self._state.cycles_without_progress = 0
                else:
                    self._state.consecutive_failures += 1
                    self._state.cycles_without_progress = (
                        self._state.total_cycles - self._state.last_progress_cycle
                    )

                # Check for phase completion
                if attempt.success:
                    return self._create_phase_output(phase, phase_attempts)

        return None

    async def _execute_cycle_legacy(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
        action: PolicyAction,
    ) -> AttemptSummary:
        """Execute a single cycle (legacy mode)."""
        cycle_start = datetime.now(timezone.utc)
        cycle_num = self._state.total_cycles + 1

        context = action.cycle_context
        if context and self.config.on_cycle_start:
            self.config.on_cycle_start(context)

        logger.info(f"Executing cycle {cycle_num}: {phase.name}")

        try:
            await asyncio.sleep(0.1)  # Simulate work
            success = self._state.consecutive_failures < 2

            cycle_end = datetime.now(timezone.utc)
            duration_ms = int((cycle_end - cycle_start).total_seconds() * 1000)

            return AttemptSummary(
                cycle_number=cycle_num,
                phase_name=phase.name,
                objective=context.cycle_objective if context else f"Execute {phase.name}",
                success=success,
                partial_progress=0.8 if not success else 1.0,
                approach_taken=action.reasoning,
                key_actions=["Executed phase agents", "Synthesized results"],
                files_modified=[],
                gates_passed=["syntax", "lint"] if success else [],
                gates_failed=[] if success else ["test"],
                tokens_used=50000,
                duration_ms=duration_ms,
                what_worked=["Parallel agent execution"] if success else [],
                what_failed=[] if success else ["Initial approach"],
            )

        except Exception as e:
            logger.error(f"Cycle execution failed: {e}")
            cycle_end = datetime.now(timezone.utc)
            duration_ms = int((cycle_end - cycle_start).total_seconds() * 1000)

            return AttemptSummary(
                cycle_number=cycle_num,
                phase_name=phase.name,
                objective=context.cycle_objective if context else f"Execute {phase.name}",
                success=False,
                partial_progress=0.0,
                approach_taken=action.reasoning,
                key_actions=[],
                files_modified=[],
                gates_passed=[],
                gates_failed=["execution_error"],
                error_summary=str(e),
                tokens_used=1000,
                duration_ms=duration_ms,
                what_failed=[str(e)],
            )

    async def _collect_signals_legacy(
        self,
        topology: TaskTopology,
        phase: TopologyPhase,
        phase_attempts: list[AttemptSummary],
    ) -> PolicySignals:
        """Collect signals (legacy mode)."""
        # Compute phase completion
        if phase_attempts:
            last = phase_attempts[-1]
            phase_completion = last.partial_progress if not last.success else 1.0
        else:
            phase_completion = 0.0

        # Compute gate pass rate
        total_gates = 0
        passed_gates = 0
        latest_gate_summary: dict[str, Any] | None = None
        blocking_failures: list[str] = []
        informational_failures: list[str] = []
        for attempt in phase_attempts:
            total_gates += len(attempt.gates_passed) + len(attempt.gates_failed)
            passed_gates += len(attempt.gates_passed)
            if attempt.gate_summary:
                latest_gate_summary = attempt.gate_summary
            if attempt.blocking_failures:
                blocking_failures.extend([str(name) for name in attempt.blocking_failures if name])
            if attempt.informational_failures:
                informational_failures.extend([str(name) for name in attempt.informational_failures if name])
        gate_pass_rate = passed_gates / total_gates if total_gates > 0 else 0.0

        signals = PolicySignals(
            phase_completion=phase_completion,
            gates_pass_rate=gate_pass_rate,
            gate_summary=latest_gate_summary,
            blocking_failures=list(dict.fromkeys(blocking_failures)),
            informational_failures=list(dict.fromkeys(informational_failures)),
            consecutive_failures=self._state.consecutive_failures,
            cycles_without_progress=self._state.cycles_without_progress,
        )

        if self.config.collect_dynamics_signals:
            signals = await self._augment_with_dynamics_legacy(signals)

        return signals

    async def _augment_with_dynamics_legacy(self, signals: PolicySignals) -> PolicySignals:
        """Augment signals with dynamics data (legacy mode)."""
        # Basic dynamics integration for legacy mode
        return signals

    # =========================================================================
    # Shared Helpers
    # =========================================================================

    def _create_phase_output(
        self,
        phase: TopologyPhase,
        attempts: list[AttemptSummary],
    ) -> PhaseOutput:
        """Create phase output from attempts."""
        total_tokens = sum(a.tokens_used for a in attempts)
        total_time = sum(a.duration_ms for a in attempts)

        return PhaseOutput(
            phase_name=phase.name,
            synthesized=f"Completed after {len(attempts)} cycles",
            agent_outputs=[
                {"cycle": a.cycle_number, "success": a.success, "approach": a.approach_taken}
                for a in attempts
            ],
            files_written=[f for a in attempts for f in a.files_modified],
            token_usage=total_tokens,
            duration_ms=total_time,
            success=any(a.success for a in attempts),
        )

    def _create_error_result(
        self,
        topology: TaskTopology,
        error: str,
        policy_decisions: list[PolicyAction],
    ) -> CycleExecutionResult:
        """Create result for error case."""
        state = self._state or LegacyCycleState()
        hsm_context = self._hsm_context

        return CycleExecutionResult(
            topology_name=topology.name,
            success=False,
            total_cycles=hsm_context.cycle_count if hsm_context else state.total_cycles,
            cycles_per_phase=hsm_context.get_data("cycles_per_phase", {}) if hsm_context else state.cycles_per_phase,
            phase_outputs=list(state.phase_outputs.values()),
            all_phases_completed=False,
            files_written=hsm_context.files_created if hsm_context else [],
            total_tokens=hsm_context.tokens_used if hsm_context else state.tokens_used,
            total_time_ms=0,
            policy_decisions=policy_decisions,
            escalations=[],
            final_decision=CycleDecision.ABORT,
            final_reasoning=f"Error: {error}",
        )
