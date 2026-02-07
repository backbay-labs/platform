"""Tests for Ralph PTY session tracking and workcell PTY cleanup."""

from __future__ import annotations

import os
import signal
import time
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from cyntra.core.circuit_breaker import (
    CircuitBreaker,
    CircuitBreakerConfig,
    CircuitState,
)
from cyntra.core.session_manager import SessionManager


class TestSessionManagerPTY:
    """Tests for PTY session registration, unregistration, and health checks."""

    def test_register_pty_session(self) -> None:
        """Registering a PTY session stores the info and is retrievable."""
        mgr = SessionManager()
        info = {
            "pid": 12345,
            "start_time": time.monotonic(),
            "workcell_path": "/tmp/wc-test",
        }
        mgr.register_pty_session("issue-1", info)

        stored = mgr.get_pty_session_info("issue-1")
        assert stored is not None
        assert stored["pid"] == 12345
        assert stored["workcell_path"] == "/tmp/wc-test"
        assert "registered_at" in stored

    def test_register_pty_session_missing_keys(self) -> None:
        """Registering with missing required keys raises ValueError."""
        mgr = SessionManager()
        with pytest.raises(ValueError, match="missing required keys"):
            mgr.register_pty_session("issue-1", {"pid": 123})

    def test_unregister_pty_session(self) -> None:
        """Unregistering removes the PTY session tracking."""
        mgr = SessionManager()
        info = {
            "pid": 12345,
            "start_time": time.monotonic(),
            "workcell_path": "/tmp/wc-test",
        }
        mgr.register_pty_session("issue-1", info)
        mgr.unregister_pty_session("issue-1")

        assert mgr.get_pty_session_info("issue-1") is None

    def test_unregister_nonexistent_is_noop(self) -> None:
        """Unregistering a non-existent PTY session does nothing."""
        mgr = SessionManager()
        mgr.unregister_pty_session("nonexistent")  # Should not raise

    def test_get_pty_session_info_nonexistent(self) -> None:
        """Getting info for unregistered issue returns None."""
        mgr = SessionManager()
        assert mgr.get_pty_session_info("nonexistent") is None

    @patch("os.kill")
    def test_check_pty_health_alive_process(self, mock_kill: MagicMock) -> None:
        """Health check returns healthy when process is alive."""
        mock_kill.return_value = None  # os.kill(pid, 0) succeeds
        mgr = SessionManager()
        info = {
            "pid": 12345,
            "start_time": time.monotonic(),
            "workcell_path": "/tmp/wc-test",
        }
        mgr.register_pty_session("issue-1", info)

        result = mgr.check_pty_health("issue-1")

        assert result["healthy"] is True
        assert result["pid_alive"] is True
        assert result["reason"] is None
        mock_kill.assert_called_once_with(12345, 0)

    @patch("os.kill", side_effect=ProcessLookupError("No such process"))
    def test_check_pty_health_dead_process(self, mock_kill: MagicMock) -> None:
        """Health check returns unhealthy when process is dead."""
        mgr = SessionManager()
        info = {
            "pid": 99999,
            "start_time": time.monotonic(),
            "workcell_path": "/tmp/wc-test",
        }
        mgr.register_pty_session("issue-1", info)

        result = mgr.check_pty_health("issue-1")

        assert result["healthy"] is False
        assert result["pid_alive"] is False
        assert result["reason"] == "process_dead"

    def test_check_pty_health_no_session(self) -> None:
        """Health check for unregistered issue returns unhealthy."""
        mgr = SessionManager()

        result = mgr.check_pty_health("nonexistent")

        assert result["healthy"] is False
        assert result["pid_alive"] is False
        assert result["reason"] == "no_pty_session_registered"

    @patch("os.kill")
    def test_check_pty_health_exceeded_max_age(self, mock_kill: MagicMock) -> None:
        """Health check detects session that exceeded max age."""
        mock_kill.return_value = None  # Process alive
        mgr = SessionManager()
        info = {
            "pid": 12345,
            "start_time": time.monotonic(),
            "workcell_path": "/tmp/wc-test",
            "max_session_age": 0,  # Expire immediately
        }
        mgr.register_pty_session("issue-1", info)
        # Manually backdate the registered_at to ensure age > max_session_age
        mgr._pty_sessions["issue-1"]["registered_at"] = time.time() - 10

        result = mgr.check_pty_health("issue-1")

        assert result["healthy"] is False
        assert result["pid_alive"] is True
        assert "session_exceeded_max_age" in result["reason"]


class TestCircuitBreakerPTYHang:
    """Tests for circuit breaker PTY hang detection."""

    def test_record_pty_hang_increments_failures(self) -> None:
        """Recording a PTY hang increments consecutive failures."""
        cb = CircuitBreaker(config=CircuitBreakerConfig(consecutive_failure_threshold=5))

        cb.record_pty_hang("issue-1")

        assert cb.metrics.consecutive_failures == 1
        assert cb.metrics.last_error_signature == "pty_hang"
        assert cb.metrics.same_error_count == 1
        assert cb.state == CircuitState.CLOSED

    def test_record_pty_hang_trips_on_threshold(self) -> None:
        """Repeated PTY hangs trip the circuit breaker."""
        cb = CircuitBreaker(config=CircuitBreakerConfig(consecutive_failure_threshold=3))

        cb.record_pty_hang("issue-1")
        cb.record_pty_hang("issue-1")
        assert cb.state == CircuitState.CLOSED

        cb.record_pty_hang("issue-1")
        assert cb.state == CircuitState.OPEN

    def test_record_pty_hang_tracks_same_error(self) -> None:
        """Repeated PTY hangs accumulate same_error_count."""
        cb = CircuitBreaker(
            config=CircuitBreakerConfig(
                consecutive_failure_threshold=100,
                same_error_threshold=3,
            )
        )

        cb.record_pty_hang("issue-1")
        cb.record_pty_hang("issue-1")
        assert cb.metrics.same_error_count == 2
        assert cb.state == CircuitState.CLOSED

        cb.record_pty_hang("issue-1")
        assert cb.metrics.same_error_count == 3
        assert cb.state == CircuitState.OPEN

    def test_record_pty_hang_reopens_half_open(self) -> None:
        """A PTY hang in half-open state reopens the circuit."""
        cb = CircuitBreaker(
            config=CircuitBreakerConfig(
                consecutive_failure_threshold=100,
                same_error_threshold=100,
            )
        )
        # Force into half-open state
        cb.state = CircuitState.HALF_OPEN

        cb.record_pty_hang("issue-1")

        assert cb.state == CircuitState.OPEN
        assert cb.opened_at is not None

    def test_record_pty_hang_success_resets_count(self) -> None:
        """A success after PTY hang resets failure counters."""
        cb = CircuitBreaker(config=CircuitBreakerConfig(consecutive_failure_threshold=5))

        cb.record_pty_hang("issue-1")
        cb.record_pty_hang("issue-1")
        assert cb.metrics.consecutive_failures == 2

        cb.record_success(issue_id="issue-1", files_changed=1)
        assert cb.metrics.consecutive_failures == 0
        assert cb.metrics.same_error_count == 0


class TestWorkcellKillOrphanedPTY:
    """Tests for workcell cleanup killing orphaned PTY processes."""

    def _make_workcell(self, tmp_path: Path, pty_pid: int | None = None) -> Path:
        """Create a minimal workcell directory for testing."""
        wc = tmp_path / "wc-test-001"
        wc.mkdir(parents=True)
        logs = wc / "logs"
        logs.mkdir()

        marker = {"id": "wc-test-001", "issue_id": "test-issue"}
        if pty_pid is not None:
            marker["pty_pid"] = pty_pid
        (wc / ".workcell").write_text(__import__("json").dumps(marker))

        return wc

    @patch("os.kill")
    @patch("os.killpg")
    @patch("os.getpgid", return_value=12345)
    def test_kill_orphaned_pty_from_marker(
        self,
        mock_getpgid: MagicMock,
        mock_killpg: MagicMock,
        mock_kill: MagicMock,
        tmp_path: Path,
    ) -> None:
        """Kills PTY process found in .workcell marker."""
        from cyntra.core.workcell.manager import WorkcellManager

        wc_path = self._make_workcell(tmp_path, pty_pid=12345)

        # First os.kill(pid, 0) check says alive, then after SIGTERM says dead
        mock_kill.side_effect = [
            None,  # alive check
            ProcessLookupError(),  # dead after SIGTERM
        ]

        mgr = MagicMock(spec=WorkcellManager)
        mgr.get_workcell_info = WorkcellManager.get_workcell_info.__get__(mgr)

        # Call the method directly
        WorkcellManager._kill_orphaned_pty(mgr, wc_path)

        mock_killpg.assert_called_once_with(12345, signal.SIGTERM)

    @patch("os.kill")
    def test_kill_orphaned_pty_from_pid_file(
        self,
        mock_kill: MagicMock,
        tmp_path: Path,
    ) -> None:
        """Reads PID from logs/pty_pid file when not in marker."""
        from cyntra.core.workcell.manager import WorkcellManager

        wc_path = self._make_workcell(tmp_path, pty_pid=None)
        (wc_path / "logs" / "pty_pid").write_text("54321")

        # Process is already dead
        mock_kill.side_effect = ProcessLookupError()

        mgr = MagicMock(spec=WorkcellManager)
        mgr.get_workcell_info = WorkcellManager.get_workcell_info.__get__(mgr)

        WorkcellManager._kill_orphaned_pty(mgr, wc_path)

        # Should have checked if process is alive
        mock_kill.assert_called_once_with(54321, 0)

    @patch("os.kill")
    def test_kill_orphaned_pty_no_pid(
        self,
        mock_kill: MagicMock,
        tmp_path: Path,
    ) -> None:
        """Does nothing when no PID is found."""
        from cyntra.core.workcell.manager import WorkcellManager

        wc_path = self._make_workcell(tmp_path, pty_pid=None)

        mgr = MagicMock(spec=WorkcellManager)
        mgr.get_workcell_info = WorkcellManager.get_workcell_info.__get__(mgr)

        WorkcellManager._kill_orphaned_pty(mgr, wc_path)

        mock_kill.assert_not_called()

    def test_archive_logs_includes_pty_log(self, tmp_path: Path) -> None:
        """_archive_logs copies claude-pty.log to the archive."""
        from cyntra.core.workcell.manager import WorkcellManager

        wc_path = tmp_path / "wc-test-archive"
        wc_path.mkdir()
        logs_path = wc_path / "logs"
        logs_path.mkdir()

        # Create a PTY log file
        pty_log = wc_path / "claude-pty.log"
        pty_log.write_text("PTY session output here")

        archives = tmp_path / "archives"
        archives.mkdir()

        mgr = MagicMock(spec=WorkcellManager)
        mgr.archives_dir = archives
        mgr.get_workcell_info = WorkcellManager.get_workcell_info.__get__(mgr)

        WorkcellManager._archive_logs(mgr, wc_path)

        archive_pty_log = archives / "wc-test-archive" / "claude-pty.log"
        assert archive_pty_log.exists()
        assert archive_pty_log.read_text() == "PTY session output here"
