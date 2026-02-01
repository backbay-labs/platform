"""
Integration tests for Full-Scale Ralph feedback loops.

Tests the closed-loop learning system where:
- Every execution informs future decisions
- Stagnation is detected early using learned patterns
- Exit signals are validated by multiple systems
- Memory and dynamics integrate with Ralph components
- Sleeptime discoveries feed back to Ralph

These tests validate the architecture described in:
docs/RALPH_FULL_SCALE_ARCHITECTURE.md
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import MagicMock

import pytest

from cyntra.cognition.dynamics.transition_db import TransitionDB
from cyntra.core.circuit_breaker import CircuitBreaker, CircuitBreakerConfig, CircuitState
from cyntra.core.scheduler.routing import KernelConfig, SpeculationConfig
from cyntra.core.ralph import (
    EnsembleExitDecision,
    EnsembleExitDetector,
    RalphConfig,
    RalphIntegration,
)
from cyntra.core.response_analyzer import AnalysisResult, CompletionSignal, ResponseAnalyzer
from cyntra.core.scheduler import Scheduler, SchedulingSignals, SchedulingSignalsBuilder
from cyntra.core.state.models import BeadsGraph, Issue


def _now() -> datetime:
    """Get current UTC time."""
    return datetime.now(UTC)


def make_issue(
    id: str,
    status: str = "open",
    priority: str = "P2",
    risk: str = "medium",
    size: str = "M",
    title: str | None = None,
) -> Issue:
    """Helper to create test issues."""
    now = _now()
    return Issue(
        id=id,
        title=title or f"Issue {id}",
        description=f"Test issue {id}",
        status=status,
        created=now,
        updated=now,
        dk_priority=priority,
        dk_risk=risk,
        dk_size=size,
        dk_attempts=0,
        dk_max_attempts=3,
    )


class MockMemoryBridge:
    """Mock KernelMemoryBridge for testing."""

    def __init__(self, observations: list[dict] | None = None):
        self.observations = observations or []
        self.hooks = MagicMock()
        self.hooks.db = MagicMock()
        self.hooks.db.get_observations = MagicMock(return_value=self.observations)
        self._session_id = "test-session"

    def get_observations(
        self,
        session_id: str | None = None,
        issue_id: str | None = None,
        limit: int = 50,
    ) -> list[dict]:
        return self.observations[:limit]

    def get_success_rate(self, domain: str | None = None) -> float:
        if not self.observations:
            return 0.5
        successes = sum(1 for o in self.observations if o.get("outcome") == "passed")
        return successes / len(self.observations) if self.observations else 0.5


# =============================================================================
# Test Suite 1: Memory → Ralph Integration
# =============================================================================


class TestMemoryToRalphIntegration:
    """Tests for Memory → Ralph feedback loop (Week 1 architecture)."""

    def test_circuit_breaker_loads_memory_bridge(self, tmp_path: Path) -> None:
        """Circuit breaker accepts memory bridge injection."""
        config = CircuitBreakerConfig(use_memory_context=True)
        memory_bridge = MockMemoryBridge()

        cb = CircuitBreaker(
            config=config,
            persist_path=tmp_path / "cb.json",
            memory_bridge=memory_bridge,
        )

        assert cb.memory_bridge is not None
        assert cb.config.use_memory_context is True

    def test_circuit_breaker_discovery_prevents_no_progress_trip(self, tmp_path: Path) -> None:
        """
        When memory shows recent discoveries, circuit breaker should not trip
        on no-progress cycles (conceptual progress counts).
        """
        # Create memory bridge with recent discoveries
        memory_bridge = MockMemoryBridge(
            observations=[
                {"type": "discovery", "content": "Found a pattern", "concept": "PATTERN"},
                {"type": "decision", "content": "Chose approach A"},
            ]
        )

        config = CircuitBreakerConfig(
            no_progress_threshold=2,
            use_memory_context=True,
            discovery_resets_no_progress=True,
        )

        cb = CircuitBreaker(
            config=config,
            persist_path=tmp_path / "cb.json",
            memory_bridge=memory_bridge,
        )

        # Simulate multiple no-progress cycles
        for _ in range(5):
            cb.record_success(
                issue_id="test-1",
                files_changed=0,  # No file changes
                output_tokens=1000,
                session_id="test-session",
            )

        # Circuit should stay closed because discoveries count as progress
        assert cb.state == CircuitState.CLOSED
        assert cb.metrics.consecutive_no_progress == 0

    def test_circuit_breaker_trips_without_discoveries(self, tmp_path: Path) -> None:
        """
        Without memory discoveries, circuit breaker should trip on
        repeated no-progress cycles.
        """
        # Empty observations - no discoveries
        memory_bridge = MockMemoryBridge(observations=[])

        config = CircuitBreakerConfig(
            no_progress_threshold=2,
            use_memory_context=True,
            discovery_resets_no_progress=True,
        )

        cb = CircuitBreaker(
            config=config,
            persist_path=tmp_path / "cb.json",
            memory_bridge=memory_bridge,
        )

        # Simulate no-progress cycles
        cb.record_success(issue_id="test-1", files_changed=0, output_tokens=1000)
        cb.record_success(issue_id="test-1", files_changed=0, output_tokens=1000)

        # Circuit should trip after threshold
        assert cb.state == CircuitState.OPEN

    def test_response_analyzer_loads_learned_patterns(self, tmp_path: Path) -> None:
        """Response analyzer loads anti-patterns from learned context."""
        # Create learned context directory with failure modes
        learned_dir = tmp_path / "learned_context"
        learned_dir.mkdir(parents=True)

        failure_modes = """# Failure Modes

- **timeout error**: API calls timing out frequently
- **rate limit**: Too many requests in short period
- **import error**: Missing module dependencies
"""
        (learned_dir / "failure_modes.md").write_text(failure_modes)

        analyzer = ResponseAnalyzer(learned_context_dir=learned_dir)

        # Should have loaded the anti-patterns (use internal attribute or stats)
        stats = analyzer.get_learned_pattern_stats()
        assert stats["anti_patterns_count"] >= 2

    def test_response_analyzer_reduces_confidence_on_anti_pattern(self, tmp_path: Path) -> None:
        """
        Response analyzer should reduce confidence when detecting
        learned anti-patterns in response.
        """
        learned_dir = tmp_path / "learned_context"
        learned_dir.mkdir(parents=True)
        (learned_dir / "failure_modes.md").write_text(
            "- **connection refused error**: Network issues"
        )

        analyzer = ResponseAnalyzer(learned_context_dir=learned_dir)

        # Response containing the anti-pattern
        response = """
        I attempted to connect but got a connection refused error.
        The task is complete.
        """

        result = analyzer.analyze(response)

        # Should have detected anti-pattern and reduced confidence
        assert result.completion_confidence < 1.0
        # Anti-pattern warning should be recorded
        assert len(result.anti_pattern_warnings) > 0 or result.completion_confidence < 0.8


# =============================================================================
# Test Suite 2: Dynamics → Ralph Integration
# =============================================================================


class TestDynamicsToRalphIntegration:
    """Tests for Dynamics → Ralph feedback loop (Week 2 architecture)."""

    def test_circuit_breaker_loads_transition_db(self, tmp_path: Path) -> None:
        """Circuit breaker accepts TransitionDB injection."""
        db_path = tmp_path / "dynamics.db"
        transition_db = TransitionDB(db_path)

        config = CircuitBreakerConfig(use_dynamics_traps=True)

        cb = CircuitBreaker(
            config=config,
            persist_path=tmp_path / "cb.json",
            transition_db=transition_db,
        )

        assert cb.transition_db is not None
        assert cb.config.use_dynamics_traps is True

        transition_db.close()

    def test_circuit_breaker_trips_on_known_trap_state(self, tmp_path: Path) -> None:
        """
        When dynamics identifies a trap state, circuit breaker should
        trip immediately on revisiting that state.
        """
        # Create dynamics report with trap warnings
        dynamics_dir = tmp_path / ".cyntra" / "dynamics"
        dynamics_dir.mkdir(parents=True)

        trap_report = {
            "trap_warnings": [
                {
                    "state_id": "trap-state-001",
                    "domain": "code",
                    "reason": "Low action rate, stuck in loop",
                    "action_rate": 0.1,
                    "delta_v": 0.02,
                }
            ]
        }
        (dynamics_dir / "dynamics_report.json").write_text(json.dumps(trap_report))

        config = CircuitBreakerConfig(
            use_dynamics_traps=True,
            trap_immediate_trip=True,
        )

        # Patch _find_dynamics_report to return our test path
        cb = CircuitBreaker(config=config, persist_path=tmp_path / "cb.json")

        # Manually inject the trap state
        cb._known_traps["trap-state-001"] = {
            "reason": "Low action rate",
            "action_rate": 0.1,
        }

        # Record success with known trap state
        cb.record_success(
            issue_id="test-1",
            files_changed=0,
            output_tokens=1000,
            state_id="trap-state-001",
        )

        # Should have tripped immediately
        assert cb.state == CircuitState.OPEN

    def test_transition_db_trap_query(self, tmp_path: Path) -> None:
        """TransitionDB can query for trap states."""
        db_path = tmp_path / "dynamics.db"
        db = TransitionDB(db_path)

        # Insert a trap warning using the proper API
        db.insert_trap_warning(
            state_id="trap-001",
            trap_type="stagnation",
            source="test",
            action_metric=0.05,
            potential_v=0.01,
            severity="warning",
            message="Stuck in test loop",
        )

        # Query trap states
        trap_ids = db.get_trap_state_ids()
        assert "trap-001" in trap_ids

        db.close()


# =============================================================================
# Test Suite 3: Exit Detection Ensemble
# =============================================================================


class TestExitDetectionEnsemble:
    """Tests for Exit Detection Ensemble (Week 3 architecture)."""

    def test_ensemble_detector_creation(self) -> None:
        """Ensemble exit detector can be created with threshold."""
        detector = EnsembleExitDetector(exit_threshold=0.75)
        assert detector.exit_threshold == 0.75

    def test_ensemble_combines_multiple_signals(self, tmp_path: Path) -> None:
        """
        Ensemble detector should combine signals from multiple sources
        (response analyzer, circuit breaker, memory, dynamics).
        """
        detector = EnsembleExitDetector(exit_threshold=0.75)

        # Create mock analysis result with strong completion signal
        analysis = AnalysisResult(
            completion_signal=CompletionSignal.STRONG,
            completion_confidence=0.9,
        )

        # Create circuit breaker
        cb = CircuitBreaker(
            config=CircuitBreakerConfig(),
            persist_path=tmp_path / "cb.json",
        )

        decision = detector.evaluate(
            analysis=analysis,
            circuit_breaker=cb,
            memory_bridge=None,
            transition_db=None,
        )

        assert isinstance(decision, EnsembleExitDecision)
        assert decision.confidence >= 0.0
        assert decision.confidence <= 1.0
        assert len(decision.signals) > 0

    def test_ensemble_requires_high_confidence_to_exit(self, tmp_path: Path) -> None:
        """
        Ensemble should only recommend exit when combined confidence
        exceeds threshold.
        """
        detector = EnsembleExitDetector(exit_threshold=0.9)

        # Moderate completion signal - shouldn't trigger exit
        analysis = AnalysisResult(
            completion_signal=CompletionSignal.MODERATE,
            completion_confidence=0.6,
        )

        cb = CircuitBreaker(
            config=CircuitBreakerConfig(),
            persist_path=tmp_path / "cb.json",
        )

        decision = detector.evaluate(analysis=analysis, circuit_breaker=cb)

        # Should not exit with moderate confidence
        assert decision.should_exit is False or decision.confidence < 0.9


# =============================================================================
# Test Suite 4: Sleeptime → Ralph Feedback
# =============================================================================


class TestSleeptimeToRalphFeedback:
    """Tests for Sleeptime → Ralph feedback loop (Week 4 architecture)."""

    def test_sleeptime_orchestrator_has_notify_ralph(self) -> None:
        """Sleeptime orchestrator should have notify_ralph method."""
        from cyntra.cognition.sleeptime.orchestrator import SleeptimeOrchestrator

        assert hasattr(SleeptimeOrchestrator, "notify_ralph")

    def test_notify_ralph_refreshes_patterns(self, tmp_path: Path) -> None:
        """
        After sleeptime consolidation, notify_ralph should refresh
        Ralph's learned patterns.
        """
        from cyntra.cognition.sleeptime.config import SleeptimeConfig
        from cyntra.cognition.sleeptime.orchestrator import ConsolidationResult, SleeptimeOrchestrator

        # Create mock Ralph integration
        ralph = MagicMock()
        ralph.response_analyzer = MagicMock()
        ralph.response_analyzer._refresh_learned_patterns = MagicMock()
        ralph.circuit_breaker = MagicMock()
        ralph.circuit_breaker._refresh_known_traps = MagicMock()

        # Create consolidation result with correct field names
        result = ConsolidationResult(
            success=True,
            runs_processed=10,
            patterns_found=5,
            anti_patterns_found=2,
            traps_found=2,
            blocks_updated=["block1", "block2", "block3"],
        )

        # Create orchestrator
        config = SleeptimeConfig()
        orchestrator = SleeptimeOrchestrator(
            config=config,
            repo_root=tmp_path,
        )

        # Notify Ralph (signature is: ralph_integration, result)
        orchestrator.notify_ralph(ralph, result)

        # Should have refreshed patterns
        ralph.response_analyzer._refresh_learned_patterns.assert_called_once()
        ralph.circuit_breaker._refresh_known_traps.assert_called_once()

    def test_pattern_storage_for_ralph_consumption(self, tmp_path: Path) -> None:
        """
        Sleeptime should store patterns in a format Ralph can consume.
        """
        learned_dir = tmp_path / ".cyntra" / "learned_context"
        learned_dir.mkdir(parents=True)

        # Simulate sleeptime writing failure modes
        failure_modes = """# Failure Modes

Discovered patterns from recent runs:

- **test loop stagnation**: Agent stuck running same tests repeatedly
- **import resolution failure**: Unable to resolve Python imports
"""
        (learned_dir / "failure_modes.md").write_text(failure_modes)

        # Ralph's response analyzer should be able to load these
        analyzer = ResponseAnalyzer(learned_context_dir=learned_dir)

        stats = analyzer.get_learned_pattern_stats()
        assert stats["anti_patterns_count"] >= 2


# =============================================================================
# Test Suite 5: Scheduler Priority Enrichment
# =============================================================================


class TestSchedulerPriorityEnrichment:
    """Tests for Scheduler Enhancement (Week 5 architecture)."""

    @pytest.fixture
    def config(self) -> KernelConfig:
        """Default config for tests."""
        return KernelConfig(
            max_concurrent_workcells=3,
            max_concurrent_tokens=200_000,
            speculation=SpeculationConfig(enabled=False),
        )

    def test_signals_builder_loads_learned_context(
        self, config: KernelConfig, tmp_path: Path
    ) -> None:
        """Signals builder should load learned context for enrichment."""
        learned_dir = tmp_path / "learned_context"
        learned_dir.mkdir(parents=True, exist_ok=True)
        (learned_dir / "anti_patterns.md").write_text(
            "## Sample\n- Keywords: loop, retry\n- Weight: 0.8\n"
        )

        builder = SchedulingSignalsBuilder(config=config, learned_context_dir=learned_dir)
        signals = builder.build(
            graph=BeadsGraph(issues=[], deps=[]),
            running_task_ids=set(),
            cycle_started_at=datetime.now(UTC),
        )

        assert signals.anti_patterns

    def test_signals_builder_accepts_transition_db(
        self, config: KernelConfig, tmp_path: Path
    ) -> None:
        """Signals builder should accept transition DB for enrichment."""
        db_path = tmp_path / "dynamics.db"
        transition_db = TransitionDB(db_path)

        transition_db.insert_trap_warning(
            state_id="trap-state-code",
            trap_type="stagnation",
            source="test",
            action_metric=0.05,
            potential_v=0.01,
            severity="warning",
            message="Stuck in trap",
        )

        builder = SchedulingSignalsBuilder(config=config, transition_db=transition_db)
        signals = builder.build(
            graph=BeadsGraph(issues=[], deps=[]),
            running_task_ids=set(),
            cycle_started_at=datetime.now(UTC),
        )

        assert "trap-state-code" in signals.trap_state_ids

        transition_db.close()

    def test_scheduler_computes_priority_adjustments(self, config: KernelConfig) -> None:
        """
        Scheduler should compute priority adjustments based on
        memory/dynamics signals.
        """
        scheduler = Scheduler(config)

        graph = BeadsGraph(
            issues=[
                make_issue("1", status="open"),
                make_issue("2", status="open"),
            ],
            deps=[],
        )

        signals = SchedulingSignals(
            cycle_started_at=datetime.now(UTC),
            priority_weights={"1": 1.0},
        )
        result = scheduler.schedule(graph, signals)

        # Should have computed some adjustments (may be empty if no signals)
        assert hasattr(result, "priority_adjustments")

    def test_scheduler_deprioritizes_trap_states(self, config: KernelConfig) -> None:
        """
        Scheduler should deprioritize issues in known trap states.
        """
        scheduler = Scheduler(config)

        graph = BeadsGraph(
            issues=[
                make_issue("1", status="open"),  # Normal
                make_issue("2", status="open"),  # Would be in trap
            ],
            deps=[],
        )

        signals = SchedulingSignals(
            cycle_started_at=datetime.now(UTC),
            trap_state_ids={"2"},
        )
        result = scheduler.schedule(graph, signals)
        assert len(result.ready_issue_ids) >= 1
        trap_adjustment = next(
            (a for a in result.priority_adjustments if a.issue_id == "2"),
            None,
        )
        assert trap_adjustment is not None

# =============================================================================
# Test Suite 6: Full Integration Tests
# =============================================================================


class TestFullRalphIntegration:
    """End-to-end tests for the complete Ralph integration."""

    def test_ralph_integration_with_all_components(self, tmp_path: Path) -> None:
        """
        RalphIntegration should wire all components together:
        - Circuit breaker with memory/dynamics
        - Response analyzer with learned patterns
        - Session manager
        - Rate limiter
        """
        # Setup
        db_path = tmp_path / "dynamics.db"
        transition_db = TransitionDB(db_path)
        memory_bridge = MockMemoryBridge()

        learned_dir = tmp_path / "learned_context"
        learned_dir.mkdir(parents=True)
        (learned_dir / "failure_modes.md").write_text("- **test error**: test")

        config = RalphConfig(
            enabled=True,
            use_memory_context=True,
            use_dynamics_traps=True,
            learned_context_dir=str(learned_dir),
        )

        ralph = RalphIntegration(
            config=config,
            repo_root=tmp_path,
            memory_bridge=memory_bridge,
            transition_db=transition_db,
        )

        # Verify all components are wired
        assert ralph.circuit_breaker.memory_bridge is not None
        assert ralph.circuit_breaker.transition_db is not None
        assert ralph.response_analyzer.learned_context_dir == learned_dir
        assert ralph.ensemble_detector is not None

        transition_db.close()

    def test_ralph_before_dispatch_checks_all_systems(self, tmp_path: Path) -> None:
        """
        before_dispatch should check circuit breaker, rate limiter,
        and exit conditions.
        """
        config = RalphConfig(enabled=True)

        ralph = RalphIntegration(config=config, repo_root=tmp_path)

        issue = make_issue("1")

        decision = ralph.before_dispatch(issue, toolchain="codex")

        # Should allow the request initially
        assert decision.allow is True

    def test_ralph_after_dispatch_updates_all_systems(self, tmp_path: Path) -> None:
        """
        after_dispatch should update circuit breaker, analyze response,
        and evaluate ensemble exit detection.
        """
        config = RalphConfig(enabled=True)

        ralph = RalphIntegration(config=config, repo_root=tmp_path)

        issue = make_issue("1")

        # Simulate dispatch
        ralph.before_dispatch(issue, toolchain="codex")

        # After dispatch
        analysis = ralph.after_dispatch(
            issue=issue,
            toolchain="codex",
            success=True,
            response_text="Task completed successfully. All tests pass.",
            files_changed=["src/main.py"],
            tokens_used=5000,
        )

        # Should have analyzed the response
        assert analysis is not None
        assert isinstance(analysis, AnalysisResult)

        # Should have updated rate limiter
        status = ralph.get_status()
        assert status["rate_limiter"]["hourly"]["calls"] >= 1

    def test_ralph_full_cycle_with_stagnation_detection(self, tmp_path: Path) -> None:
        """
        Full cycle test: multiple dispatches leading to stagnation
        detection and circuit breaker trip.
        """
        config = RalphConfig(
            enabled=True,
            use_memory_context=False,  # Disable memory to force pure no-progress detection
        )
        config.circuit_breaker.no_progress_threshold = 2

        ralph = RalphIntegration(config=config, repo_root=tmp_path)

        issue = make_issue("1")

        # Multiple no-progress dispatches
        for _ in range(3):
            decision = ralph.before_dispatch(issue, toolchain="codex")
            if not decision.allow:
                break

            ralph.after_dispatch(
                issue=issue,
                toolchain="codex",
                success=True,
                response_text="Working on it...",
                files_changed=[],  # No changes
                tokens_used=1000,
            )

        # Circuit breaker should have tripped
        assert ralph.circuit_breaker.state == CircuitState.OPEN

    def test_ralph_status_includes_all_integration_info(self, tmp_path: Path) -> None:
        """
        get_status should include information about all integrations.
        """
        config = RalphConfig(
            enabled=True,
            use_memory_context=True,
            use_dynamics_traps=True,
        )

        ralph = RalphIntegration(config=config, repo_root=tmp_path)

        status = ralph.get_status()

        # Should have integration info
        assert "integrations" in status
        assert status["integrations"]["use_memory_context"] is True
        assert status["integrations"]["use_dynamics_traps"] is True

        # Should have ensemble info
        assert "ensemble" in status

        # Should have learned patterns info
        assert "learned_patterns" in status
