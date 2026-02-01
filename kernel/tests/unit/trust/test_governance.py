"""
Tests for Aegis Net Phase 3: Governance module.

Tests cover:
- Governance configuration and pause authorities
- Role management
- Parameter bounds and updates
- Incident response runbooks
- Governance audit log with hash chaining
"""

from __future__ import annotations

import pytest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from cyntra.trust.governance.config import (
    GovernanceConfig,
    GovernanceRegistry,
    GovernanceRole,
    ParameterBounds,
    PauseAuthority,
    PauseReason,
    PauseScope,
    RoleAssignment,
)
from cyntra.trust.governance.incidents import (
    IncidentRecord,
    IncidentRegistry,
    IncidentResponse,
    IncidentSeverity,
    IncidentStatus,
    ResponseAction,
    ResponseRunbook,
)
from cyntra.trust.governance.audit import (
    AuditEntry,
    GovernanceAction,
    GovernanceActionType,
    GovernanceAuditLog,
)


# ============================================================================
# Config Tests
# ============================================================================


class TestGovernanceConfig:
    """Tests for GovernanceConfig."""

    def test_create_config(self) -> None:
        """Governance config can be created."""
        config = GovernanceConfig(
            config_id="test_config",
            default_timelock_hours=24,
        )

        assert config.config_id == "test_config"
        assert not config.is_paused

    def test_pause_unpause(self) -> None:
        """Pause and unpause operations work."""
        config = GovernanceConfig(config_id="test")

        config.pause(
            scope=PauseScope.GLOBAL,
            reason=PauseReason.SECURITY_INCIDENT,
            paused_by="admin_pubkey",
            duration_hours=1,
        )

        assert config.is_paused
        assert config.pause_scope == PauseScope.GLOBAL
        assert config.pause_reason == PauseReason.SECURITY_INCIDENT

        config.unpause("admin_pubkey")

        assert not config.is_paused
        assert config.pause_scope is None

    def test_pause_expires(self) -> None:
        """Pause expires automatically after duration."""
        config = GovernanceConfig(config_id="test")

        # Set pause to already expired time
        config.is_paused = True
        config.pause_scope = PauseScope.GLOBAL
        config.pause_reason = PauseReason.SCHEDULED_MAINTENANCE
        config.paused_at = datetime.now(UTC) - timedelta(hours=2)
        config.pause_expires_at = datetime.now(UTC) - timedelta(hours=1)

        is_paused, _, _ = config.check_pause_status()
        assert not is_paused

    def test_config_serialization(self) -> None:
        """Config round-trips through dict."""
        config = GovernanceConfig(
            config_id="test",
            default_timelock_hours=48,
        )

        data = config.to_dict()
        restored = GovernanceConfig.from_dict(data)

        assert restored.config_id == "test"
        assert restored.default_timelock_hours == 48


class TestPauseAuthority:
    """Tests for PauseAuthority."""

    def test_create_authority(self) -> None:
        """Pause authority can be created."""
        authority = PauseAuthority(
            authority_id="guardian_1",
            name="Guardian 1",
            pubkey="0x1234567890abcdef",
            role=GovernanceRole.GUARDIAN,
            allowed_scopes=[PauseScope.NEW_COVERAGE, PauseScope.CLAIMS],
        )

        assert authority.authority_id == "guardian_1"
        assert authority.is_active

    def test_can_pause_checks(self) -> None:
        """Can pause validation works."""
        authority = PauseAuthority(
            authority_id="test",
            name="Test",
            pubkey="0x1234",
            role=GovernanceRole.GUARDIAN,
            allowed_scopes=[PauseScope.NEW_COVERAGE],
        )

        # Allowed scope
        can, _ = authority.can_pause(PauseScope.NEW_COVERAGE)
        assert can

        # Not allowed scope
        can, reason = authority.can_pause(PauseScope.GLOBAL)
        assert not can
        assert "not allowed" in reason

    def test_cooldown_enforced(self) -> None:
        """Cooldown between pauses is enforced."""
        authority = PauseAuthority(
            authority_id="test",
            name="Test",
            pubkey="0x1234",
            role=GovernanceRole.GUARDIAN,
            allowed_scopes=[PauseScope.GLOBAL],
            cooldown_between_pauses_hours=24,
        )

        # Record a pause
        authority.record_pause()

        # Immediate second pause should be blocked
        can, reason = authority.can_pause(PauseScope.GLOBAL)
        assert not can
        assert "Cooldown" in reason


class TestParameterBounds:
    """Tests for ParameterBounds."""

    def test_create_bounds(self) -> None:
        """Parameter bounds can be created."""
        bounds = ParameterBounds(
            parameter_name="max_loss_rate_bps",
            min_value=10,
            max_value=1000,
            default_value=100,
        )

        assert bounds.parameter_name == "max_loss_rate_bps"
        assert bounds.current_value == 100

    def test_validate_change(self) -> None:
        """Change validation works."""
        bounds = ParameterBounds(
            parameter_name="test_param",
            min_value=0,
            max_value=1000,
            default_value=100,
        )

        # Valid change
        valid, _ = bounds.validate_change(500)
        assert valid

        # Below minimum
        valid, error = bounds.validate_change(-10)
        assert not valid
        assert "minimum" in error

        # Above maximum
        valid, error = bounds.validate_change(2000)
        assert not valid
        assert "maximum" in error

    def test_apply_change(self) -> None:
        """Change application works."""
        bounds = ParameterBounds(
            parameter_name="test",
            min_value=0,
            max_value=1000,
            default_value=100,
        )

        bounds.apply_change(250)

        assert bounds.current_value == 250
        assert bounds.change_count == 1
        assert bounds.last_changed_at is not None


class TestGovernanceRegistry:
    """Tests for GovernanceRegistry."""

    def test_grant_role(self) -> None:
        """Roles can be granted."""
        registry = GovernanceRegistry()

        assignment = registry.grant_role(
            pubkey="0x1234",
            role=GovernanceRole.OPERATOR,
            granted_by="0xadmin",
        )

        assert assignment.role == GovernanceRole.OPERATOR
        assert registry.has_role("0x1234", GovernanceRole.OPERATOR)

    def test_revoke_role(self) -> None:
        """Roles can be revoked."""
        registry = GovernanceRegistry()
        assignment = registry.grant_role("0x1234", GovernanceRole.OPERATOR, "admin")

        registry.revoke_role(assignment.assignment_id)

        assert not registry.has_role("0x1234", GovernanceRole.OPERATOR)

    def test_admin_has_all_roles(self) -> None:
        """Admin role implies all other roles."""
        registry = GovernanceRegistry()
        registry.grant_role("0xadmin", GovernanceRole.ADMIN, "system")

        assert registry.has_role("0xadmin", GovernanceRole.ADMIN)
        assert registry.has_role("0xadmin", GovernanceRole.OPERATOR)
        assert registry.has_role("0xadmin", GovernanceRole.GUARDIAN)

    def test_execute_pause(self) -> None:
        """Pause can be executed through registry."""
        registry = GovernanceRegistry()
        registry.register_authority(PauseAuthority(
            authority_id="guardian_1",
            name="Guardian",
            pubkey="0x1234",
            role=GovernanceRole.GUARDIAN,
            allowed_scopes=[PauseScope.GLOBAL],
        ))

        success, _ = registry.execute_pause(
            authority_id="guardian_1",
            scope=PauseScope.GLOBAL,
            reason=PauseReason.SECURITY_INCIDENT,
        )

        assert success
        assert registry.config.is_paused

    def test_update_parameter_checks_role(self) -> None:
        """Parameter updates check role permissions."""
        registry = GovernanceRegistry()
        registry.register_parameter(ParameterBounds(
            parameter_name="test_param",
            min_value=0,
            max_value=1000,
            default_value=100,
            required_role=GovernanceRole.ADMIN,
        ))

        # Non-admin cannot update
        success, error = registry.update_parameter("test_param", 200, "0xnonadmin")
        assert not success
        assert "permissions" in error.lower()

        # Admin can update
        registry.grant_role("0xadmin", GovernanceRole.ADMIN, "system")
        success, _ = registry.update_parameter("test_param", 200, "0xadmin")
        assert success


# ============================================================================
# Incident Tests
# ============================================================================


class TestIncidentRecord:
    """Tests for IncidentRecord."""

    def test_create_incident(self) -> None:
        """Incident record can be created."""
        incident = IncidentRecord(
            incident_id="inc_001",
            title="Test Incident",
            description="Test description",
            severity=IncidentSeverity.P2,
        )

        assert incident.status == IncidentStatus.DETECTED
        assert incident.severity == IncidentSeverity.P2

    def test_incident_lifecycle(self) -> None:
        """Incident goes through full lifecycle."""
        incident = IncidentRecord(
            incident_id="inc_001",
            title="Test Incident",
            description="Test",
            severity=IncidentSeverity.P1,
        )

        # Acknowledge
        incident.acknowledge("responder1")
        assert incident.status == IncidentStatus.INVESTIGATING
        assert incident.time_to_acknowledge_minutes is not None

        # Assign
        incident.assign("responder2")
        assert incident.assigned_to == "responder2"

        # Mitigate
        incident.mark_mitigated()
        assert incident.mitigated_at is not None

        # Resolve
        incident.resolve("Issue was resolved")
        assert incident.status == IncidentStatus.RESOLVED

        # Close
        incident.close(root_cause="Configuration error", lessons="Add validation")
        assert incident.status == IncidentStatus.CLOSED

    def test_false_alarm(self) -> None:
        """Incident can be marked as false alarm."""
        incident = IncidentRecord(
            incident_id="inc_001",
            title="Test",
            description="Test",
            severity=IncidentSeverity.P3,
        )

        incident.mark_false_alarm("Monitoring glitch")

        assert incident.status == IncidentStatus.FALSE_ALARM
        assert "False alarm" in incident.resolution_summary


class TestResponseRunbook:
    """Tests for ResponseRunbook."""

    def test_create_runbook(self) -> None:
        """Runbook can be created."""
        runbook = ResponseRunbook(
            runbook_id="test_runbook",
            name="Test Runbook",
            description="A test runbook",
            severity=IncidentSeverity.P1,
            immediate_actions=[ResponseAction.PAUSE_GLOBAL, ResponseAction.ALERT_TEAM],
            investigation_steps=["Step 1", "Step 2"],
        )

        assert runbook.runbook_id == "test_runbook"
        assert len(runbook.immediate_actions) == 2
        assert runbook.is_active


class TestIncidentRegistry:
    """Tests for IncidentRegistry."""

    def test_create_incident_via_registry(self) -> None:
        """Incidents can be created through registry."""
        registry = IncidentRegistry()

        incident = registry.create_incident(
            title="Security Alert",
            description="Suspicious activity detected",
            severity=IncidentSeverity.P1,
            detected_by="monitoring_system",
        )

        assert incident.incident_id.startswith("inc_")
        assert registry.get_incident(incident.incident_id) is not None

    def test_get_active_incidents(self) -> None:
        """Active incidents can be listed."""
        registry = IncidentRegistry()

        inc1 = registry.create_incident("Test 1", "Desc", IncidentSeverity.P2, "system")
        inc2 = registry.create_incident("Test 2", "Desc", IncidentSeverity.P3, "system")

        # Close one
        inc2.resolve("Fixed")
        inc2.close()

        active = registry.get_active_incidents()
        assert len(active) == 1
        assert active[0].incident_id == inc1.incident_id

    def test_record_response(self) -> None:
        """Response actions can be recorded."""
        registry = IncidentRegistry()
        incident = registry.create_incident("Test", "Desc", IncidentSeverity.P2, "system")

        response = registry.record_response(
            incident_id=incident.incident_id,
            action=ResponseAction.PAUSE_GLOBAL,
            performed_by="admin",
            description="Paused all operations",
        )

        assert response is not None
        assert len(incident.responses) == 1

    def test_default_runbooks_exist(self) -> None:
        """Default runbooks are initialized."""
        registry = IncidentRegistry()

        assert registry.get_runbook("security_breach") is not None
        assert registry.get_runbook("economic_attack") is not None
        assert registry.get_runbook("circuit_breaker") is not None

    def test_metrics(self) -> None:
        """Metrics are computed correctly."""
        registry = IncidentRegistry()

        registry.create_incident("P1", "Desc", IncidentSeverity.P1, "system")
        registry.create_incident("P2a", "Desc", IncidentSeverity.P2, "system")
        registry.create_incident("P2b", "Desc", IncidentSeverity.P2, "system")

        metrics = registry.get_metrics()

        assert metrics["total_incidents"] == 3
        assert metrics["by_severity"]["p1"] == 1
        assert metrics["by_severity"]["p2"] == 2


# ============================================================================
# Audit Tests
# ============================================================================


class TestGovernanceAction:
    """Tests for GovernanceAction."""

    def test_create_action(self) -> None:
        """Governance action can be created."""
        action = GovernanceAction(
            action_type=GovernanceActionType.PAUSE,
            performed_by="0xadmin",
            target="global",
            details={"reason": "security"},
        )

        assert action.action_type == GovernanceActionType.PAUSE
        assert action.success


class TestAuditEntry:
    """Tests for AuditEntry."""

    def test_create_entry(self) -> None:
        """Audit entry can be created with hash."""
        action = GovernanceAction(
            action_type=GovernanceActionType.GRANT_ROLE,
            performed_by="0xadmin",
            target="0x1234",
        )

        entry = AuditEntry.create(action, prev_hash="0x" + "00" * 32)

        assert entry.entry_hash.startswith("0x")
        assert len(entry.entry_hash) == 66  # 0x + 64 hex chars

    def test_verify_hash(self) -> None:
        """Entry hash verification works."""
        action = GovernanceAction(
            action_type=GovernanceActionType.UPDATE_PARAMETER,
            performed_by="0xadmin",
            target="max_loss_rate_bps",
        )

        entry = AuditEntry.create(action, "0x" + "00" * 32)

        assert entry.verify_hash()

        # Tamper with entry
        entry.action.target = "tampered"
        assert not entry.verify_hash()

    def test_entry_serialization(self) -> None:
        """Entry round-trips through dict."""
        action = GovernanceAction(
            action_type=GovernanceActionType.PAUSE,
            performed_by="0xadmin",
            target="global",
        )
        entry = AuditEntry.create(action, "0x" + "00" * 32)

        data = entry.to_dict()
        restored = AuditEntry.from_dict(data)

        assert restored.entry_id == entry.entry_id
        assert restored.entry_hash == entry.entry_hash
        assert restored.verify_hash()


class TestGovernanceAuditLog:
    """Tests for GovernanceAuditLog."""

    def test_append_entries(self) -> None:
        """Entries can be appended to log."""
        log = GovernanceAuditLog()

        action = GovernanceAction(
            action_type=GovernanceActionType.GRANT_ROLE,
            performed_by="admin",
            target="user1",
        )

        entry = log.append(action)

        assert log.entry_count == 1
        assert entry.prev_hash == GovernanceAuditLog.GENESIS_HASH

    def test_chain_integrity(self) -> None:
        """Hash chain maintains integrity."""
        log = GovernanceAuditLog()

        # Append several entries
        for i in range(5):
            log.append(GovernanceAction(
                action_type=GovernanceActionType.UPDATE_PARAMETER,
                performed_by="admin",
                target=f"param_{i}",
            ))

        valid, errors = log.verify_chain()

        assert valid
        assert len(errors) == 0

    def test_query_by_actor(self) -> None:
        """Entries can be queried by actor."""
        log = GovernanceAuditLog()

        log.append(GovernanceAction(
            action_type=GovernanceActionType.GRANT_ROLE,
            performed_by="admin1",
            target="user1",
        ))
        log.append(GovernanceAction(
            action_type=GovernanceActionType.REVOKE_ROLE,
            performed_by="admin2",
            target="user2",
        ))
        log.append(GovernanceAction(
            action_type=GovernanceActionType.UPDATE_PARAMETER,
            performed_by="admin1",
            target="param",
        ))

        admin1_entries = log.get_by_actor("admin1")
        assert len(admin1_entries) == 2

    def test_query_by_type(self) -> None:
        """Entries can be queried by action type."""
        log = GovernanceAuditLog()

        log.append(GovernanceAction(
            action_type=GovernanceActionType.PAUSE,
            performed_by="admin",
            target="global",
        ))
        log.append(GovernanceAction(
            action_type=GovernanceActionType.PAUSE,
            performed_by="admin",
            target="claims",
        ))
        log.append(GovernanceAction(
            action_type=GovernanceActionType.UNPAUSE,
            performed_by="admin",
            target="global",
        ))

        pause_entries = log.get_by_type(GovernanceActionType.PAUSE)
        assert len(pause_entries) == 2

    def test_persistence(self) -> None:
        """Log persists to file and reloads."""
        with TemporaryDirectory() as tmpdir:
            log_path = Path(tmpdir) / "audit.jsonl"

            # Create log and add entries
            log1 = GovernanceAuditLog(log_path=log_path)
            log1.append(GovernanceAction(
                action_type=GovernanceActionType.GRANT_ROLE,
                performed_by="admin",
                target="user1",
            ))
            log1.append(GovernanceAction(
                action_type=GovernanceActionType.UPDATE_PARAMETER,
                performed_by="admin",
                target="param1",
            ))

            # Reload from file
            log2 = GovernanceAuditLog(log_path=log_path)

            assert log2.entry_count == 2
            assert log2.last_hash == log1.last_hash

            # Verify chain integrity after reload
            valid, errors = log2.verify_chain()
            assert valid

    def test_log_action_convenience(self) -> None:
        """Convenience method creates action and logs."""
        log = GovernanceAuditLog()

        entry = log.log_action(
            action_type=GovernanceActionType.EMERGENCY_PAUSE,
            performed_by="guardian",
            target="all",
            reason="Security incident detected",
        )

        assert entry.action.reason == "Security incident detected"
        assert log.entry_count == 1

    def test_summary_statistics(self) -> None:
        """Summary statistics are computed."""
        log = GovernanceAuditLog()

        log.log_action(GovernanceActionType.PAUSE, "admin", "global", success=True)
        log.log_action(GovernanceActionType.UNPAUSE, "admin", "global", success=True)
        log.log_action(GovernanceActionType.UPDATE_PARAMETER, "admin", "param", success=False, error_message="Failed")

        summary = log.get_summary()

        assert summary["total_entries"] == 3
        assert summary["by_success"]["success"] == 2
        assert summary["by_success"]["failure"] == 1
        assert summary["unique_actors"] == 1
