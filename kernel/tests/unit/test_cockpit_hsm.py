"""
Unit tests for the Cockpit-HSM integration.

Tests that CockpitSession properly creates and manages an HSM,
and that cockpit configuration feeds into HSM guards and policies.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from cyntra.core.topology.cycle import PolicySignals
from cyntra.core.topology.hsm_engine import (
    HierarchicalStateMachine,
    PhaseStateMachine,
    _autonomy_allows,
    _has_skill,
)
from cyntra.core.topology.hsm_schema import (
    PhaseState,
    StateContext,
    TaskState,
)
from cyntra.domain.cockpit.hsm_bridge import (
    AUTONOMY_GUARD_THRESHOLDS,
    RISK_TO_FAILURES,
    CockpitHSMConfig,
    cockpit_to_state_context,
    create_cockpit_guards,
    create_cockpit_hsm,
    get_hsm_status,
)
from cyntra.domain.cockpit.schema_v2 import (
    AutonomyLevel,
    CockpitConfigV2,
    LimitsConfig,
    PersonalityConfig,
    RiskTolerance,
    RoutingConfig,
    SkillRef,
    SkillsConfig,
    SpeculationConfig,
    SpeculationThreshold,
)


# =============================================================================
# Fixtures
# =============================================================================


@pytest.fixture
def minimal_cockpit_config() -> CockpitConfigV2:
    """Create a minimal cockpit configuration for testing."""
    return CockpitConfigV2(
        id="test-cockpit",
        name="Test Cockpit",
        description="A test cockpit",
    )


@pytest.fixture
def full_cockpit_config() -> CockpitConfigV2:
    """Create a fully configured cockpit for testing."""
    return CockpitConfigV2(
        id="full-test-cockpit",
        name="Full Test Cockpit",
        description="A fully configured test cockpit",
        skills=SkillsConfig(
            core=[
                SkillRef(id="skill-a"),
                SkillRef(id="skill-b"),
            ],
            optional=[
                SkillRef(id="skill-c", enabled=True),
                SkillRef(id="skill-d", enabled=False),
            ],
        ),
        personality=PersonalityConfig(
            autonomy=AutonomyLevel.HIGH,
            risk_tolerance=RiskTolerance.AGGRESSIVE,
        ),
        routing=RoutingConfig(
            speculation=SpeculationConfig(
                enabled=True,
                threshold=SpeculationThreshold.LOW,
                max_parallel=4,
            ),
            limits=LimitsConfig(
                max_tokens_per_task=100000,
            ),
        ),
    )


@pytest.fixture
def mock_session():
    """Create a mock CockpitSession."""
    session = MagicMock()
    session.id = "sess_test_20240101T000000Z_abc123"
    session.cockpit_id = "test-cockpit"
    session.workcell_path = Path("/tmp/test-workcell")
    return session


# =============================================================================
# CockpitHSMConfig Tests
# =============================================================================


class TestCockpitHSMConfig:
    """Tests for CockpitHSMConfig dataclass and factory."""

    def test_from_minimal_cockpit(self, minimal_cockpit_config):
        """Test creating config from minimal cockpit."""
        config = CockpitHSMConfig.from_cockpit(minimal_cockpit_config)

        assert config.max_cycles == 5
        assert config.max_failures == 3  # MODERATE default
        assert config.speculation_enabled is True
        assert config.autonomy_level == AutonomyLevel.HIGH  # default
        assert config.risk_tolerance == RiskTolerance.MODERATE  # default

    def test_from_full_cockpit(self, full_cockpit_config):
        """Test creating config from fully configured cockpit."""
        config = CockpitHSMConfig.from_cockpit(full_cockpit_config)

        # AGGRESSIVE risk tolerance -> 5 max failures
        assert config.max_failures == 5
        assert config.speculation_enabled is True
        assert config.speculation_count == 4
        # LOW threshold -> 1 failure before speculation
        assert config.speculation_threshold_failures == 1
        assert config.autonomy_level == AutonomyLevel.HIGH
        assert config.token_budget == 100000

    def test_available_skills_extraction(self, full_cockpit_config):
        """Test that skills are correctly extracted."""
        config = CockpitHSMConfig.from_cockpit(full_cockpit_config)

        # Should include enabled skills only
        assert "skill-a" in config.available_skills
        assert "skill-b" in config.available_skills
        assert "skill-c" in config.available_skills
        # skill-d is disabled
        assert "skill-d" not in config.available_skills


class TestRiskToFailuresMapping:
    """Tests for RISK_TO_FAILURES mapping."""

    def test_conservative_has_lowest_failures(self):
        assert RISK_TO_FAILURES[RiskTolerance.CONSERVATIVE] == 2

    def test_moderate_is_default(self):
        assert RISK_TO_FAILURES[RiskTolerance.MODERATE] == 3

    def test_aggressive_has_highest_failures(self):
        assert RISK_TO_FAILURES[RiskTolerance.AGGRESSIVE] == 5


class TestAutonomyGuardThresholds:
    """Tests for AUTONOMY_GUARD_THRESHOLDS mapping."""

    def test_low_is_most_restrictive(self):
        assert AUTONOMY_GUARD_THRESHOLDS[AutonomyLevel.LOW] == 1

    def test_full_is_least_restrictive(self):
        assert AUTONOMY_GUARD_THRESHOLDS[AutonomyLevel.FULL] == 4

    def test_ordering(self):
        thresholds = AUTONOMY_GUARD_THRESHOLDS
        assert thresholds[AutonomyLevel.LOW] < thresholds[AutonomyLevel.MEDIUM]
        assert thresholds[AutonomyLevel.MEDIUM] < thresholds[AutonomyLevel.HIGH]
        assert thresholds[AutonomyLevel.HIGH] < thresholds[AutonomyLevel.FULL]


# =============================================================================
# StateContext Factory Tests
# =============================================================================


class TestCockpitToStateContext:
    """Tests for cockpit_to_state_context function."""

    def test_creates_context_with_task_info(
        self, minimal_cockpit_config, mock_session
    ):
        """Test that context includes task information."""
        context = cockpit_to_state_context(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task-123",
            task_description="Test task description",
            total_phases=3,
        )

        assert context.task_id == "test-task-123"
        assert context.task_description == "Test task description"
        assert context.total_phases == 3

    def test_stores_cockpit_data(self, minimal_cockpit_config, mock_session):
        """Test that cockpit data is stored in context."""
        context = cockpit_to_state_context(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        assert context.get_data("cockpit_id") == "test-cockpit"
        assert context.get_data("session_id") == mock_session.id

    def test_stores_personality_settings(self, full_cockpit_config, mock_session):
        """Test that personality settings are stored."""
        context = cockpit_to_state_context(
            cockpit=full_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        assert context.get_data("autonomy_level") == "high"
        assert context.get_data("risk_tolerance") == "aggressive"

    def test_stores_speculation_settings(self, full_cockpit_config, mock_session):
        """Test that speculation settings are stored."""
        context = cockpit_to_state_context(
            cockpit=full_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        assert context.get_data("speculation_enabled") is True
        assert context.get_data("speculation_count") == 4
        assert context.get_data("speculation_threshold_failures") == 1

    def test_stores_available_skills(self, full_cockpit_config, mock_session):
        """Test that available skills are stored."""
        context = cockpit_to_state_context(
            cockpit=full_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        skills = context.get_data("available_skills")
        assert "skill-a" in skills
        assert "skill-b" in skills

    def test_sets_token_budget(self, full_cockpit_config, mock_session):
        """Test that token budget is set from routing limits."""
        context = cockpit_to_state_context(
            cockpit=full_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        assert context.token_budget == 100000


# =============================================================================
# Guard Factory Tests
# =============================================================================


class TestAutonomyAllowsGuard:
    """Tests for _autonomy_allows guard factory."""

    def test_full_autonomy_allows_everything(self):
        """Test that FULL autonomy passes all checks."""
        guard = _autonomy_allows("low")
        signals = PolicySignals()
        ctx = StateContext(task_id="test", autonomy_level="full")

        assert guard(signals, ctx) is True

    def test_low_autonomy_blocks_high_requirements(self):
        """Test that LOW autonomy blocks HIGH requirements."""
        guard = _autonomy_allows("high")
        signals = PolicySignals()
        ctx = StateContext(task_id="test", autonomy_level="low")

        assert guard(signals, ctx) is False

    def test_matching_level_passes(self):
        """Test that matching autonomy level passes."""
        guard = _autonomy_allows("medium")
        signals = PolicySignals()
        ctx = StateContext(task_id="test", autonomy_level="medium")

        assert guard(signals, ctx) is True

    def test_defaults_to_high_if_not_set(self):
        """Test that missing autonomy defaults to HIGH."""
        guard = _autonomy_allows("high")
        signals = PolicySignals()
        ctx = StateContext(task_id="test")  # No autonomy_level set

        assert guard(signals, ctx) is True


class TestHasSkillGuard:
    """Tests for _has_skill guard factory."""

    def test_skill_present_passes(self):
        """Test that guard passes when skill is present."""
        guard = _has_skill("my-skill")
        signals = PolicySignals()
        ctx = StateContext(task_id="test", available_skills=["my-skill", "other-skill"])

        assert guard(signals, ctx) is True

    def test_skill_absent_fails(self):
        """Test that guard fails when skill is absent."""
        guard = _has_skill("missing-skill")
        signals = PolicySignals()
        ctx = StateContext(task_id="test", available_skills=["other-skill"])

        assert guard(signals, ctx) is False

    def test_empty_skills_fails(self):
        """Test that guard fails when no skills available."""
        guard = _has_skill("any-skill")
        signals = PolicySignals()
        ctx = StateContext(task_id="test")

        assert guard(signals, ctx) is False

    def test_uses_data_dict_fallback(self):
        """Test that guard checks data dict if field is empty."""
        guard = _has_skill("skill-from-data")
        signals = PolicySignals()
        ctx = StateContext(task_id="test")
        ctx.set_data("available_skills", ["skill-from-data"])

        assert guard(signals, ctx) is True


# =============================================================================
# create_cockpit_guards Tests
# =============================================================================


class TestCreateCockpitGuards:
    """Tests for create_cockpit_guards function."""

    def test_returns_speculation_transition_when_enabled(self, full_cockpit_config):
        """Test that speculation transition is created when enabled."""
        transitions = create_cockpit_guards(full_cockpit_config)

        assert len(transitions) >= 1
        spec_transition = next(
            (t for t in transitions if t.name == "cockpit_speculation"), None
        )
        assert spec_transition is not None
        assert spec_transition.from_state == PhaseState.EVALUATE
        assert spec_transition.to_state == PhaseState.SPECULATE

    def test_no_speculation_transition_when_disabled(self, minimal_cockpit_config):
        """Test that no speculation transition when disabled."""
        minimal_cockpit_config.routing.speculation.enabled = False
        transitions = create_cockpit_guards(minimal_cockpit_config)

        spec_transitions = [t for t in transitions if "speculation" in t.name]
        assert len(spec_transitions) == 0


# =============================================================================
# create_cockpit_hsm Tests
# =============================================================================


class TestCreateCockpitHSM:
    """Tests for create_cockpit_hsm factory function."""

    def test_creates_hsm_and_context(self, minimal_cockpit_config, mock_session):
        """Test that factory creates HSM and context."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        assert isinstance(hsm, HierarchicalStateMachine)
        assert isinstance(context, StateContext)

    def test_hsm_starts_in_idle(self, minimal_cockpit_config, mock_session):
        """Test that HSM starts in IDLE state."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        assert hsm.task.current_state == TaskState.IDLE
        assert not hsm.is_terminal

    def test_context_has_correct_task_info(
        self, minimal_cockpit_config, mock_session
    ):
        """Test that context has correct task information."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="my-task",
            task_description="My task description",
            total_phases=2,
        )

        assert context.task_id == "my-task"
        assert context.task_description == "My task description"
        assert context.total_phases == 2

    def test_hsm_can_step(self, minimal_cockpit_config, mock_session):
        """Test that HSM can be stepped."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        signals = PolicySignals()
        result = hsm.step(signals, context)

        assert result.success
        assert hsm.task.current_state == TaskState.RUNNING

    def test_risk_tolerance_affects_phase_config(
        self, full_cockpit_config, mock_session
    ):
        """Test that risk tolerance affects phase configuration."""
        # AGGRESSIVE risk tolerance should allow more failures
        hsm, context = create_cockpit_hsm(
            cockpit=full_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        # Step to create a phase
        signals = PolicySignals()
        hsm.step(signals, context)  # IDLE -> RUNNING
        hsm.step(signals, context)  # Creates phase

        # The phase should tolerate more failures (5 for AGGRESSIVE)
        assert hsm.current_phase is not None
        assert hsm.current_phase.max_failures == 5


# =============================================================================
# get_hsm_status Tests
# =============================================================================


class TestGetHSMStatus:
    """Tests for get_hsm_status helper function."""

    def test_returns_status_dict(self, minimal_cockpit_config, mock_session):
        """Test that status is returned as dict."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        status = get_hsm_status(hsm)

        assert isinstance(status, dict)
        assert "state_path" in status
        assert "is_terminal" in status
        assert "task_state" in status

    def test_shows_idle_state_initially(self, minimal_cockpit_config, mock_session):
        """Test that initial state is shown correctly."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        status = get_hsm_status(hsm)

        assert status["task_state"] == "IDLE"
        assert status["phase_state"] is None
        assert status["is_terminal"] is False

    def test_includes_phase_progress_when_active(
        self, minimal_cockpit_config, mock_session
    ):
        """Test that phase progress is included when phase is active."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        # Step to create a phase
        signals = PolicySignals()
        hsm.step(signals, context)  # IDLE -> RUNNING
        hsm.step(signals, context)  # Creates phase

        status = get_hsm_status(hsm)

        assert "phase_progress" in status
        assert "cycle_count" in status["phase_progress"]


# =============================================================================
# StateContext.from_cockpit Tests
# =============================================================================


class TestStateContextFromCockpit:
    """Tests for StateContext.from_cockpit classmethod."""

    def test_creates_context_with_all_fields(self):
        """Test that from_cockpit creates fully configured context."""
        context = StateContext.from_cockpit(
            cockpit_id="my-cockpit",
            task_id="my-task",
            task_description="My description",
            total_phases=3,
            available_skills=["skill-a", "skill-b"],
            autonomy_level="high",
            token_budget=50000,
            max_cycles=10,
        )

        assert context.cockpit_id == "my-cockpit"
        assert context.task_id == "my-task"
        assert context.task_description == "My description"
        assert context.total_phases == 3
        assert context.available_skills == ["skill-a", "skill-b"]
        assert context.autonomy_level == "high"
        assert context.token_budget == 50000
        assert context.max_cycles == 10

    def test_defaults_are_sensible(self):
        """Test that defaults are sensible."""
        context = StateContext.from_cockpit(
            cockpit_id="test",
            task_id="test-task",
        )

        assert context.total_phases == 1
        assert context.autonomy_level == "high"
        assert context.available_skills == []
        assert context.token_budget == 1_000_000


# =============================================================================
# Integration Tests
# =============================================================================


class TestCockpitHSMIntegration:
    """Integration tests for the full cockpit-HSM workflow."""

    def test_full_session_lifecycle(self, full_cockpit_config, mock_session):
        """Test a complete session lifecycle with HSM."""
        # Create HSM
        hsm, context = create_cockpit_hsm(
            cockpit=full_cockpit_config,
            session=mock_session,
            task_id="integration-test",
            total_phases=1,
        )

        signals = PolicySignals()

        # Step 1: Start task
        result = hsm.step(signals, context)
        assert result.success
        assert hsm.task.current_state == TaskState.RUNNING

        # Step 2: Create and start phase
        result = hsm.step(signals, context)
        assert result.success
        assert hsm.current_phase is not None
        assert hsm.current_phase.current_state == PhaseState.EXECUTE

        # Step 3: Create cycle (simulated)
        result = hsm.step(signals, context)
        assert hsm.current_cycle is not None

        # Verify cockpit settings are accessible
        assert context.get_data("cockpit_id") == "full-test-cockpit"
        assert context.get_data("speculation_enabled") is True

    def test_personality_affects_guard_decisions(self):
        """Test that personality settings affect guard decisions."""
        # Create a LOW autonomy cockpit
        cockpit = CockpitConfigV2(
            id="low-autonomy-cockpit",
            name="Low Autonomy Cockpit",
            personality=PersonalityConfig(
                autonomy=AutonomyLevel.LOW,
            ),
        )

        mock_session = MagicMock()
        mock_session.id = "test-session"

        hsm, context = create_cockpit_hsm(
            cockpit=cockpit,
            session=mock_session,
            task_id="test-task",
        )

        # Verify autonomy level is stored
        assert context.get_data("autonomy_level") == "low"

        # Test that HIGH requirement guard fails
        high_guard = _autonomy_allows("high")
        signals = PolicySignals()
        assert high_guard(signals, context) is False

        # Test that LOW requirement guard passes
        low_guard = _autonomy_allows("low")
        assert low_guard(signals, context) is True

    def test_speculation_threshold_from_cockpit(self):
        """Test that speculation threshold comes from cockpit config."""
        cockpit = CockpitConfigV2(
            id="spec-cockpit",
            name="Speculation Cockpit",
            routing=RoutingConfig(
                speculation=SpeculationConfig(
                    enabled=True,
                    threshold=SpeculationThreshold.HIGH,  # 3 failures
                ),
            ),
        )

        mock_session = MagicMock()
        mock_session.id = "test-session"

        hsm, context = create_cockpit_hsm(
            cockpit=cockpit,
            session=mock_session,
            task_id="test-task",
        )

        # HIGH threshold means 3 failures before speculation
        assert context.get_data("speculation_threshold_failures") == 3

    def test_hsm_reset_clears_state(self, minimal_cockpit_config, mock_session):
        """Test that HSM reset clears all state."""
        hsm, context = create_cockpit_hsm(
            cockpit=minimal_cockpit_config,
            session=mock_session,
            task_id="test-task",
        )

        signals = PolicySignals()

        # Make progress
        hsm.step(signals, context)  # IDLE -> RUNNING
        hsm.step(signals, context)  # Creates phase

        assert hsm.task.current_state == TaskState.RUNNING
        assert hsm.current_phase is not None

        # Reset
        hsm.reset()

        assert hsm.task.current_state == TaskState.IDLE
        assert hsm.current_phase is None
        assert hsm.current_cycle is None
