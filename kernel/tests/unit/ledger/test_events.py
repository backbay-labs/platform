"""Tests for ledger events."""

import pytest
import json
from datetime import datetime

from cyntra.trust.ledger.events import (
    EventType,
    LedgerEvent,
    RunStartedEvent,
    StepStartedEvent,
    StepCompletedEvent,
    ToolCallEvent,
    ArtifactWrittenEvent,
    GateEvent,
    ErrorEvent,
    PolicyViolationEvent,
    ContainmentActionEvent,
    ShieldActionEvent,
    ShieldAlertEvent,
    ShieldExportEvent,
)


class TestEventType:
    """Test EventType enum."""

    def test_event_types_exist(self):
        """Test that expected event types exist."""
        assert EventType.RUN_STARTED.value == "run_started"
        assert EventType.RUN_COMPLETED.value == "run_completed"
        assert EventType.STEP_STARTED.value == "step_started"
        assert EventType.STEP_COMPLETED.value == "step_completed"
        assert EventType.TOOL_CALL.value == "tool_call"
        assert EventType.ARTIFACT_WRITTEN.value == "artifact_written"
        assert EventType.GATE_STARTED.value == "gate_started"
        assert EventType.GATE_PASSED.value == "gate_passed"
        assert EventType.GATE_FAILED.value == "gate_failed"
        assert EventType.ERROR.value == "error"
        assert EventType.POLICY_VIOLATION.value == "policy_violation"
        assert EventType.CONTAINMENT_ACTION.value == "containment_action"
        assert EventType.SHIELD_ALERT.value == "shield_alert"
        assert EventType.SHIELD_ACTION.value == "shield_action"
        assert EventType.SHIELD_EXPORT.value == "shield_export"


class TestLedgerEvent:
    """Test LedgerEvent dataclass."""

    def test_default_event(self):
        """Test creating event with defaults."""
        event = LedgerEvent(run_id="test-run")

        assert event.run_id == "test-run"
        assert event.type == EventType.ERROR  # Default
        assert event.event_id is not None
        assert event.timestamp is not None

    def test_custom_event(self):
        """Test creating event with custom values."""
        timestamp = datetime.utcnow()
        event = LedgerEvent(
            event_id="custom-id",
            type=EventType.RUN_STARTED,
            timestamp=timestamp,
            run_id="run-123",
            step_id="step-456",
            data={"key": "value"},
            provider="local",
            source="test",
            trace_id="trace-789",
        )

        assert event.event_id == "custom-id"
        assert event.type == EventType.RUN_STARTED
        assert event.timestamp == timestamp
        assert event.run_id == "run-123"
        assert event.step_id == "step-456"
        assert event.data == {"key": "value"}
        assert event.provider == "local"
        assert event.trace_id == "trace-789"

    def test_to_dict(self):
        """Test event serialization to dict."""
        event = LedgerEvent(
            type=EventType.STEP_STARTED,
            run_id="run-001",
            step_id="step-001",
            data={"manifest_id": "manifest-001"},
            provider="e2b",
        )

        data = event.to_dict()

        assert data["type"] == "step_started"
        assert data["run_id"] == "run-001"
        assert data["step_id"] == "step-001"
        assert data["data"]["manifest_id"] == "manifest-001"
        assert data["provider"] == "e2b"
        assert "timestamp" in data
        assert "event_id" in data

    def test_to_json(self):
        """Test event serialization to JSON."""
        event = LedgerEvent(
            type=EventType.TOOL_CALL,
            run_id="run-002",
            data={"tool": "read_file"},
        )

        json_str = event.to_json()

        # Should be valid JSON
        parsed = json.loads(json_str)
        assert parsed["type"] == "tool_call"
        assert parsed["run_id"] == "run-002"

    def test_from_dict(self):
        """Test event deserialization from dict."""
        data = {
            "event_id": "evt-001",
            "type": "gate_passed",
            "timestamp": "2024-01-15T10:30:00",
            "run_id": "run-003",
            "step_id": "step-003",
            "data": {"gate": "pytest"},
            "provider": "local",
        }

        event = LedgerEvent.from_dict(data)

        assert event.event_id == "evt-001"
        assert event.type == EventType.GATE_PASSED
        assert event.run_id == "run-003"
        assert event.data["gate"] == "pytest"

    def test_serialization_roundtrip(self):
        """Test that serialization round-trips correctly."""
        original = LedgerEvent(
            type=EventType.ARTIFACT_WRITTEN,
            run_id="run-004",
            step_id="step-004",
            data={"path": "/output/file.txt", "size": 1024},
            provider="modal",
            trace_id="trace-004",
        )

        data = original.to_dict()
        restored = LedgerEvent.from_dict(data)

        assert restored.type == original.type
        assert restored.run_id == original.run_id
        assert restored.step_id == original.step_id
        assert restored.data == original.data
        assert restored.provider == original.provider
        assert restored.trace_id == original.trace_id


class TestEventFactories:
    """Test event factory functions."""

    def test_run_started_event(self):
        """Test RunStartedEvent factory."""
        event = RunStartedEvent(
            run_id="run-001",
            manifest_id="manifest-001",
            toolchain="claude",
            issue_id="TEST-001",
        )

        assert event.type == EventType.RUN_STARTED
        assert event.run_id == "run-001"
        assert event.data["manifest_id"] == "manifest-001"
        assert event.data["toolchain"] == "claude"
        assert event.data["issue_id"] == "TEST-001"

    def test_run_started_event_with_extras(self):
        """Test RunStartedEvent with extra data in kwargs."""
        event = RunStartedEvent(
            run_id="run-002",
            manifest_id="manifest-002",
            toolchain="codex",
            issue_id="TEST-002",
            extra_field="extra_value",
        )

        # Extra kwargs end up in the data dict
        assert event.data["extra_field"] == "extra_value"
        assert event.data["toolchain"] == "codex"

    def test_step_started_event(self):
        """Test StepStartedEvent factory."""
        event = StepStartedEvent(
            run_id="run-003",
            step_id="step-003",
            provider="local",
            manifest_id="manifest-003",
        )

        assert event.type == EventType.STEP_STARTED
        assert event.run_id == "run-003"
        assert event.step_id == "step-003"
        assert event.provider == "local"
        assert event.data["manifest_id"] == "manifest-003"

    def test_step_completed_event(self):
        """Test StepCompletedEvent factory."""
        event = StepCompletedEvent(
            run_id="run-004",
            step_id="step-004",
            status="success",
            exit_code=0,
            duration_ms=1500,
        )

        assert event.type == EventType.STEP_COMPLETED
        assert event.data["status"] == "success"
        assert event.data["exit_code"] == 0
        assert event.data["duration_ms"] == 1500

    def test_step_completed_event_with_artifacts(self):
        """Test StepCompletedEvent with artifacts."""
        event = StepCompletedEvent(
            run_id="run-005",
            step_id="step-005",
            status="success",
            duration_ms=1000,
            exit_code=0,
            artifacts={"output.txt": "/path/to/output.txt"},
        )

        assert event.data["artifacts"] == {"output.txt": "/path/to/output.txt"}

    def test_policy_violation_event(self):
        """Test PolicyViolationEvent factory."""
        event = PolicyViolationEvent(
            run_id="run-006",
            step_id="step-006",
            guard="forbidden_path_guard",
            severity="high",
            message="Write to forbidden path",
            action="cancel",
        )

        assert event.type == EventType.POLICY_VIOLATION
        assert event.data["guard"] == "forbidden_path_guard"
        assert event.data["severity"] == "high"
        assert event.data["action"] == "cancel"

    def test_containment_action_event(self):
        """Test ContainmentActionEvent factory."""
        event = ContainmentActionEvent(
            run_id="run-007",
            step_id="step-007",
            action="isolate",
            status="success",
        )

        assert event.type == EventType.CONTAINMENT_ACTION
        assert event.data["action"] == "isolate"
        assert event.data["status"] == "success"

    def test_shield_action_event(self):
        """Test ShieldActionEvent factory."""
        event = ShieldActionEvent(
            run_id="run-008",
            step_id="step-008",
            shield="aegis",
            action="cancel",
            reason="Policy violation",
        )

        assert event.type == EventType.SHIELD_ACTION
        assert event.data["shield"] == "aegis"
        assert event.data["action"] == "cancel"
        assert event.data["reason"] == "Policy violation"

    def test_shield_alert_event(self):
        """Test ShieldAlertEvent factory."""
        event = ShieldAlertEvent(
            run_id="run-009",
            step_id="step-009",
            shield="elastic",
            severity="high",
            summary="Suspicious behavior",
        )

        assert event.type == EventType.SHIELD_ALERT
        assert event.data["shield"] == "elastic"
        assert event.data["severity"] == "high"
        assert event.data["summary"] == "Suspicious behavior"

    def test_shield_export_event(self):
        """Test ShieldExportEvent factory."""
        event = ShieldExportEvent(
            run_id="run-010",
            step_id="step-010",
            shield="webhook_exporter",
            status="success",
        )

        assert event.type == EventType.SHIELD_EXPORT
        assert event.data["shield"] == "webhook_exporter"
        assert event.data["status"] == "success"

    def test_tool_call_event(self):
        """Test ToolCallEvent factory."""
        event = ToolCallEvent(
            run_id="run-006",
            step_id="step-006",
            tool="read_file",
            arguments={"path": "/src/main.py"},
        )

        assert event.type == EventType.TOOL_CALL
        assert event.data["tool"] == "read_file"
        assert event.data["arguments"]["path"] == "/src/main.py"

    def test_tool_call_event_with_extra_data(self):
        """Test ToolCallEvent with extra data."""
        event = ToolCallEvent(
            run_id="run-007",
            step_id="step-007",
            tool="bash",
            arguments={"command": "ls -la"},
            duration_ms=50,
        )

        assert event.data["tool"] == "bash"
        assert event.data["duration_ms"] == 50

    def test_artifact_written_event(self):
        """Test ArtifactWrittenEvent factory."""
        event = ArtifactWrittenEvent(
            run_id="run-008",
            step_id="step-008",
            name="changes.patch",
            path="/output/changes.patch",
            size_bytes=2048,
        )

        assert event.type == EventType.ARTIFACT_WRITTEN
        assert event.data["name"] == "changes.patch"
        assert event.data["path"] == "/output/changes.patch"
        assert event.data["size_bytes"] == 2048

    def test_gate_event_passed(self):
        """Test GateEvent for passed gate."""
        event = GateEvent(
            run_id="run-009",
            step_id="step-009",
            gate_name="pytest",
            passed=True,
            duration_ms=5000,
        )

        assert event.type == EventType.GATE_PASSED
        assert event.data["gate"] == "pytest"
        assert event.data["passed"] is True
        assert event.data["duration_ms"] == 5000

    def test_gate_event_failed(self):
        """Test GateEvent for failed gate."""
        event = GateEvent(
            run_id="run-010",
            step_id="step-010",
            gate_name="mypy",
            passed=False,
            duration_ms=3000,
            output="error: Found 3 errors",
        )

        assert event.type == EventType.GATE_FAILED
        assert event.data["passed"] is False
        assert event.data["output"] == "error: Found 3 errors"

    def test_error_event(self):
        """Test ErrorEvent factory."""
        event = ErrorEvent(
            run_id="run-011",
            step_id="step-011",
            error_type="TimeoutError",
            error_message="Execution timed out after 30 minutes",
        )

        assert event.type == EventType.ERROR
        assert event.data["error_type"] == "TimeoutError"
        assert event.data["error_message"] == "Execution timed out after 30 minutes"

    def test_error_event_with_traceback(self):
        """Test ErrorEvent with traceback."""
        event = ErrorEvent(
            run_id="run-012",
            error_type="ValueError",
            error_message="Invalid input",
            traceback="Traceback (most recent call last):\n  ...",
            recoverable=True,
        )

        assert event.data["traceback"].startswith("Traceback")
        assert event.data["recoverable"] is True


class TestEventTimestamps:
    """Test event timestamp handling."""

    def test_auto_timestamp(self):
        """Test that events get auto-generated timestamps."""
        before = datetime.utcnow()
        event = LedgerEvent(run_id="test")
        after = datetime.utcnow()

        assert before <= event.timestamp <= after

    def test_custom_timestamp(self):
        """Test that custom timestamps are preserved."""
        custom_time = datetime(2024, 1, 15, 10, 30, 0)
        event = LedgerEvent(
            run_id="test",
            timestamp=custom_time,
        )

        assert event.timestamp == custom_time


class TestEventIDs:
    """Test event ID generation."""

    def test_auto_event_id(self):
        """Test that events get auto-generated IDs."""
        event = LedgerEvent(run_id="test")

        assert event.event_id is not None
        assert len(event.event_id) > 0

    def test_unique_event_ids(self):
        """Test that event IDs are unique."""
        ids = set()
        for _ in range(100):
            event = LedgerEvent(run_id="test")
            ids.add(event.event_id)

        assert len(ids) == 100

    def test_custom_event_id(self):
        """Test that custom event IDs are preserved."""
        event = LedgerEvent(
            event_id="custom-id-123",
            run_id="test",
        )

        assert event.event_id == "custom-id-123"
