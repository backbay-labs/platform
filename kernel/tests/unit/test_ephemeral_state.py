"""Tests for EphemeralState module."""

from __future__ import annotations

import json
import tempfile
import threading
import time
from pathlib import Path

import pytest

from cyntra.core.state.ephemeral import EphemeralState, RunningIssue


@pytest.fixture
def state_dir(tmp_path: Path) -> Path:
    """Create a temporary state directory."""
    state_dir = tmp_path / ".cyntra" / "state"
    state_dir.mkdir(parents=True)
    return state_dir


@pytest.fixture
def ephemeral(state_dir: Path) -> EphemeralState:
    """Create an EphemeralState instance."""
    return EphemeralState(state_dir=state_dir)


class TestEphemeralState:
    """Tests for EphemeralState class."""

    def test_mark_running(self, ephemeral: EphemeralState) -> None:
        """Should mark an issue as running."""
        ephemeral.mark_running(
            issue_id="test-1",
            workcell_id="wc-test-1",
            toolchain="claude",
        )

        assert ephemeral.is_running("test-1")
        running = ephemeral.get_running("test-1")
        assert running is not None
        assert running.issue_id == "test-1"
        assert running.workcell_id == "wc-test-1"
        assert running.toolchain == "claude"

    def test_mark_complete(self, ephemeral: EphemeralState) -> None:
        """Should remove running status when completed."""
        ephemeral.mark_running("test-1", "wc-test-1")
        assert ephemeral.is_running("test-1")

        result = ephemeral.mark_complete("test-1")
        assert result is not None
        assert result.issue_id == "test-1"
        assert not ephemeral.is_running("test-1")

    def test_mark_complete_nonexistent(self, ephemeral: EphemeralState) -> None:
        """Should return None when completing non-running issue."""
        result = ephemeral.mark_complete("nonexistent")
        assert result is None

    def test_get_all_running(self, ephemeral: EphemeralState) -> None:
        """Should return all running issues."""
        ephemeral.mark_running("test-1", "wc-1")
        ephemeral.mark_running("test-2", "wc-2")
        ephemeral.mark_running("test-3", "wc-3")

        all_running = ephemeral.get_all_running()
        assert len(all_running) == 3
        assert "test-1" in all_running
        assert "test-2" in all_running
        assert "test-3" in all_running

    def test_get_running_count(self, ephemeral: EphemeralState) -> None:
        """Should return count of running issues."""
        assert ephemeral.get_running_count() == 0

        ephemeral.mark_running("test-1", "wc-1")
        assert ephemeral.get_running_count() == 1

        ephemeral.mark_running("test-2", "wc-2")
        assert ephemeral.get_running_count() == 2

        ephemeral.mark_complete("test-1")
        assert ephemeral.get_running_count() == 1

    def test_persistence(self, state_dir: Path) -> None:
        """Should persist state across instances."""
        # Create and populate first instance
        ephemeral1 = EphemeralState(state_dir=state_dir)
        ephemeral1.mark_running("test-1", "wc-1", toolchain="claude")
        ephemeral1.mark_running("test-2", "wc-2", toolchain="codex")

        # Create new instance - should load persisted state
        ephemeral2 = EphemeralState(state_dir=state_dir)
        assert ephemeral2.get_running_count() == 2
        assert ephemeral2.is_running("test-1")
        assert ephemeral2.is_running("test-2")

        running = ephemeral2.get_running("test-1")
        assert running is not None
        assert running.toolchain == "claude"

    def test_cleanup_stale(self, ephemeral: EphemeralState) -> None:
        """Should cleanup running entries for non-existent workcells."""
        ephemeral.mark_running("test-1", "wc-active")
        ephemeral.mark_running("test-2", "wc-stale-1")
        ephemeral.mark_running("test-3", "wc-stale-2")

        # Only wc-active exists
        active_workcells = {"wc-active"}
        cleaned = ephemeral.cleanup_stale(active_workcells)

        assert len(cleaned) == 2
        assert "test-2" in cleaned
        assert "test-3" in cleaned
        assert ephemeral.is_running("test-1")
        assert not ephemeral.is_running("test-2")
        assert not ephemeral.is_running("test-3")

    def test_clear(self, ephemeral: EphemeralState) -> None:
        """Should clear all running state."""
        ephemeral.mark_running("test-1", "wc-1")
        ephemeral.mark_running("test-2", "wc-2")
        assert ephemeral.get_running_count() == 2

        ephemeral.clear()
        assert ephemeral.get_running_count() == 0

    def test_get_running_for_workcell(self, ephemeral: EphemeralState) -> None:
        """Should find running issue for a specific workcell."""
        ephemeral.mark_running("test-1", "wc-alpha")
        ephemeral.mark_running("test-2", "wc-beta")

        result = ephemeral.get_running_for_workcell("wc-alpha")
        assert result is not None
        assert result.issue_id == "test-1"

        result = ephemeral.get_running_for_workcell("wc-beta")
        assert result is not None
        assert result.issue_id == "test-2"

        result = ephemeral.get_running_for_workcell("wc-nonexistent")
        assert result is None

    def test_recover_from_workcells(self, tmp_path: Path, ephemeral: EphemeralState) -> None:
        """Should recover running state from workcell manifests."""
        # Create mock workcells directory with manifests
        workcells_dir = tmp_path / ".workcells"
        workcells_dir.mkdir()

        # Create two workcells with manifests
        wc1 = workcells_dir / "wc-issue-1"
        wc1.mkdir()
        (wc1 / "manifest.json").write_text(json.dumps({
            "issue_id": "issue-1",
            "workcell_id": "wc-issue-1",
            "toolchain": "claude",
        }))

        wc2 = workcells_dir / "wc-issue-2"
        wc2.mkdir()
        (wc2 / "manifest.json").write_text(json.dumps({
            "issue_id": "issue-2",
            "workcell_id": "wc-issue-2",
            "toolchain": "codex",
        }))

        # Empty workcell without manifest
        wc3 = workcells_dir / "wc-empty"
        wc3.mkdir()

        # Recover
        recovered = ephemeral.recover_from_workcells(workcells_dir)
        assert recovered == 2

        assert ephemeral.is_running("issue-1")
        assert ephemeral.is_running("issue-2")

    def test_thread_safety(self, ephemeral: EphemeralState) -> None:
        """Should handle concurrent access safely."""
        results: list[bool] = []
        errors: list[Exception] = []

        def worker(issue_id: str) -> None:
            try:
                ephemeral.mark_running(issue_id, f"wc-{issue_id}")
                time.sleep(0.01)
                ephemeral.mark_complete(issue_id)
                results.append(True)
            except Exception as e:
                errors.append(e)

        threads = [
            threading.Thread(target=worker, args=(f"issue-{i}",))
            for i in range(10)
        ]

        for t in threads:
            t.start()
        for t in threads:
            t.join()

        assert len(errors) == 0
        assert len(results) == 10


class TestRunningIssue:
    """Tests for RunningIssue dataclass."""

    def test_to_dict(self) -> None:
        """Should serialize to dictionary."""
        from datetime import UTC, datetime

        running = RunningIssue(
            issue_id="test-1",
            workcell_id="wc-test-1",
            started_at=datetime(2026, 1, 24, 12, 0, 0, tzinfo=UTC),
            toolchain="claude",
            speculate_tag="tag-1",
        )

        data = running.to_dict()
        assert data["issue_id"] == "test-1"
        assert data["workcell_id"] == "wc-test-1"
        assert "2026-01-24" in data["started_at"]
        assert data["toolchain"] == "claude"
        assert data["speculate_tag"] == "tag-1"

    def test_from_dict(self) -> None:
        """Should deserialize from dictionary."""
        data = {
            "issue_id": "test-1",
            "workcell_id": "wc-test-1",
            "started_at": "2026-01-24T12:00:00Z",
            "toolchain": "claude",
            "speculate_tag": None,
        }

        running = RunningIssue.from_dict(data)
        assert running.issue_id == "test-1"
        assert running.workcell_id == "wc-test-1"
        assert running.toolchain == "claude"
        assert running.speculate_tag is None


class TestIntegrationWithStateManager:
    """Integration tests with StateManager."""

    def test_running_status_uses_ephemeral(self, tmp_path: Path) -> None:
        """Should use ephemeral state for running status."""
        from cyntra.core.state.manager import StateManager

        # Setup
        beads_dir = tmp_path / ".beads"
        beads_dir.mkdir()
        cyntra_dir = tmp_path / ".cyntra"
        cyntra_dir.mkdir()
        workcells_dir = tmp_path / ".workcells"
        workcells_dir.mkdir()
        (workcells_dir / "wc-test-1").mkdir()

        # Create issue
        (beads_dir / "issues.jsonl").write_text(
            '{"id": "test-1", "title": "Test Issue", "status": "open"}\n'
        )

        sm = StateManager(repo_root=tmp_path)
        sm._bd_available = False

        # Mark as running
        success = sm.update_issue("test-1", status="running", workcell_id="wc-test-1")
        assert success

        # Issue should show as running
        graph = sm.load_graph()
        issue = graph.get_issue("test-1")
        assert issue is not None
        assert issue.status == "running"

        # Canonical file should NOT be modified (still "open")
        content = (beads_dir / "issues.jsonl").read_text()
        assert '"status": "open"' in content
        assert '"status": "running"' not in content

    def test_done_status_updates_canonical(self, tmp_path: Path) -> None:
        """Should update canonical file for done status."""
        from cyntra.core.state.manager import StateManager

        # Setup
        beads_dir = tmp_path / ".beads"
        beads_dir.mkdir()
        cyntra_dir = tmp_path / ".cyntra"
        cyntra_dir.mkdir()

        (beads_dir / "issues.jsonl").write_text(
            '{"id": "test-1", "title": "Test Issue", "status": "open"}\n'
        )

        sm = StateManager(repo_root=tmp_path)
        sm._bd_available = False

        # Mark as done
        success = sm.update_issue("test-1", status="done")
        assert success

        # Canonical file should be updated
        content = (beads_dir / "issues.jsonl").read_text()
        assert '"status": "done"' in content

    def test_ready_status_clears_ephemeral_running(self, tmp_path: Path) -> None:
        """Should clear ephemeral running state when status changes to ready."""
        from cyntra.core.state.manager import StateManager

        beads_dir = tmp_path / ".beads"
        beads_dir.mkdir()
        cyntra_dir = tmp_path / ".cyntra"
        cyntra_dir.mkdir()

        (beads_dir / "issues.jsonl").write_text(
            '{"id": "test-1", "title": "Test Issue", "status": "open"}\n'
        )

        sm = StateManager(repo_root=tmp_path)
        sm._bd_available = False

        assert sm.update_issue("test-1", status="running", workcell_id="wc-test-1")
        assert sm._ephemeral.is_running("test-1")

        assert sm.update_issue("test-1", status="ready")
        assert not sm._ephemeral.is_running("test-1")

        graph = sm.load_graph()
        issue = graph.get_issue("test-1")
        assert issue is not None
        assert issue.status == "ready"

    def test_no_dirty_repo_during_execution(self, tmp_path: Path) -> None:
        """Should not dirty git repo during normal execution."""
        from cyntra.core.state.manager import StateManager
        import subprocess

        # Setup as git repo
        beads_dir = tmp_path / ".beads"
        beads_dir.mkdir()
        cyntra_dir = tmp_path / ".cyntra"
        cyntra_dir.mkdir()

        (beads_dir / "issues.jsonl").write_text(
            '{"id": "test-1", "title": "Test Issue", "status": "open"}\n'
        )

        # Initialize git repo
        subprocess.run(["git", "init"], cwd=tmp_path, capture_output=True)
        subprocess.run(["git", "add", "."], cwd=tmp_path, capture_output=True)
        subprocess.run(
            ["git", "commit", "-m", "Initial"],
            cwd=tmp_path,
            capture_output=True,
            env={"GIT_AUTHOR_NAME": "Test", "GIT_AUTHOR_EMAIL": "test@test.com",
                 "GIT_COMMITTER_NAME": "Test", "GIT_COMMITTER_EMAIL": "test@test.com"},
        )

        sm = StateManager(repo_root=tmp_path)
        sm._bd_available = False

        # Mark as running (should use ephemeral state)
        sm.update_issue("test-1", status="running", workcell_id="wc-test-1")

        # Check git status - should be clean
        result = subprocess.run(
            ["git", "status", "--porcelain"],
            cwd=tmp_path,
            capture_output=True,
            text=True,
        )

        # .cyntra is gitignored in real repos, but in test we check
        # that .beads/issues.jsonl is not modified
        assert ".beads/issues.jsonl" not in result.stdout
