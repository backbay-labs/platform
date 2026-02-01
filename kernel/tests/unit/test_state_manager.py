"""Tests for StateManager."""

import json
import threading
import time
from pathlib import Path

import pytest

from cyntra.core.state.manager import FileLock, LockManager, StateManager
from cyntra.core.state.models import VersionConflictError


@pytest.fixture
def fixtures_dir() -> Path:
    """Path to test fixtures."""
    return Path(__file__).parent.parent / "fixtures"


@pytest.fixture
def beads_dir(fixtures_dir: Path) -> Path:
    """Path to test Beads directory."""
    return fixtures_dir / "beads"


@pytest.fixture
def state_manager(beads_dir: Path, tmp_path: Path) -> StateManager:
    """Create StateManager with test fixtures."""
    # Copy fixtures to tmp_path
    import shutil

    tmp_beads = tmp_path / ".beads"
    shutil.copytree(beads_dir, tmp_beads)

    return StateManager(repo_root=tmp_path)


class TestLoadGraph:
    """Tests for load_graph method."""

    def test_loads_issues_from_jsonl(self, state_manager: StateManager) -> None:
        """Should load issues from issues.jsonl."""
        graph = state_manager.load_graph()

        assert len(graph.issues) == 8
        assert graph.get_issue("1") is not None
        assert graph.get_issue("2") is not None

    def test_loads_deps_from_jsonl(self, state_manager: StateManager) -> None:
        """Should load dependencies from deps.jsonl."""
        graph = state_manager.load_graph()

        assert len(graph.deps) == 4

    def test_issue_fields_parsed_correctly(self, state_manager: StateManager) -> None:
        """Should parse all issue fields correctly."""
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")

        assert issue is not None
        assert issue.id == "2"
        assert issue.title == "Implement user authentication"
        assert issue.status == "ready"
        assert issue.dk_priority == "P1"
        assert issue.dk_risk == "high"
        assert issue.dk_size == "L"
        assert issue.dk_speculate is True
        assert "src/auth/" in (issue.context_files or [])
        assert "src/auth/secrets.ts" in issue.dk_forbidden_paths


class TestGetBlockingDeps:
    """Tests for dependency resolution."""

    def test_finds_blocking_issues(self, state_manager: StateManager) -> None:
        """Should find issues that block another issue."""
        graph = state_manager.load_graph()

        # Issue 2 is blocked by issue 1
        blockers = graph.get_blocking_deps("2")
        assert len(blockers) == 1
        assert blockers[0].id == "1"

    def test_finds_blocked_issues(self, state_manager: StateManager) -> None:
        """Should find issues blocked by an issue."""
        graph = state_manager.load_graph()

        # Issue 2 blocks issues 3 and 5
        blocked = graph.get_blocked_by("2")
        assert len(blocked) == 2
        blocked_ids = {i.id for i in blocked}
        assert "3" in blocked_ids
        assert "5" in blocked_ids


class TestGetReadyIssues:
    """Tests for ready issue computation."""

    def test_finds_ready_issues(self, state_manager: StateManager) -> None:
        """Should find issues that are ready to work on."""
        ready = state_manager.get_ready_issues()

        # Issue 2 should be ready (blocked by done issue 1)
        # Issue 4 should be ready (no blockers)
        # Issue 6 should be ready (no blockers)
        ready_ids = {i.id for i in ready}

        assert "2" in ready_ids  # blocked by done issue
        assert "4" in ready_ids  # no deps
        assert "6" in ready_ids  # no deps

        # Issue 3 should NOT be ready (blocked by ready issue 2)
        assert "3" not in ready_ids


class TestCreateIssue:
    """Tests for issue creation."""

    def test_creates_issue_in_file(self, state_manager: StateManager) -> None:
        """Should create a new issue in the JSONL file."""
        # Force file mode
        state_manager._bd_available = False

        issue_id = state_manager.create_issue(
            title="New test issue",
            description="Test description",
            priority="P1",
            tags=["test"],
        )

        assert issue_id is not None

        # Reload and verify
        graph = state_manager.load_graph()
        issue = graph.get_issue(issue_id)

        assert issue is not None
        assert issue.title == "New test issue"
        assert issue.dk_priority == "P1"


class TestUpdateIssue:
    """Tests for issue updates."""

    def test_updates_status_in_file(self, state_manager: StateManager) -> None:
        """Should update issue status in the JSONL file."""
        # Force file mode
        state_manager._bd_available = False

        # Use "running" with workcell_id (ephemeral state)
        success = state_manager.update_issue(
            "2", status="running", workcell_id="wc-test-123"
        )
        assert success is True

        # Reload and verify - ephemeral state merges to show running
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")

        assert issue is not None
        assert issue.status == "running"


class TestUpdateIssueWhitelist:
    """Tests for field whitelist validation in file-based updates."""

    def test_rejects_unknown_fields_in_file_update(
        self, state_manager: StateManager
    ) -> None:
        """Should reject unknown fields (verify they are not written to file)."""
        # Force file mode
        state_manager._bd_available = False

        # Try to update with an unknown field
        success = state_manager.update_issue(
            "2",
            status="ready",
            unknown_malicious_field="payload",  # type: ignore[arg-type]
            another_bad_field="value",  # type: ignore[arg-type]
        )

        # Update should still succeed (for allowed fields)
        assert success is True

        # Reload and verify rejected fields were NOT written
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")
        assert issue is not None

        # Check raw JSON to ensure fields weren't written
        issues_file = state_manager.beads_dir / "issues.jsonl"
        with open(issues_file) as f:
            for line in f:
                data = json.loads(line)
                if data.get("id") == "2":
                    assert "unknown_malicious_field" not in data
                    assert "another_bad_field" not in data
                    break

    def test_allows_whitelisted_fields_in_file_update(
        self, state_manager: StateManager
    ) -> None:
        """Should allow whitelisted fields through."""
        # Force file mode
        state_manager._bd_available = False

        # Update with whitelisted fields
        success = state_manager.update_issue(
            "2",
            dk_priority="P0",
            dk_risk="critical",
            description="Updated description",
        )

        assert success is True

        # Reload and verify fields were written
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")

        assert issue is not None
        assert issue.dk_priority == "P0"
        assert issue.dk_risk == "critical"
        assert issue.description == "Updated description"


class TestAddDep:
    """Tests for dependency creation."""

    def test_adds_dep_to_file(self, state_manager: StateManager) -> None:
        """Should add a dependency to the deps file."""
        # Force file mode
        state_manager._bd_available = False

        success = state_manager.add_dep("4", "6", dep_type="blocks")
        assert success is True

        # Reload and verify
        graph = state_manager.load_graph()
        blockers = graph.get_blocking_deps("6")

        assert len(blockers) == 1
        assert blockers[0].id == "4"


class TestFilterToIssue:
    """Tests for graph filtering."""

    def test_filters_to_related_issues(self, state_manager: StateManager) -> None:
        """Should filter graph to issue and its deps."""
        graph = state_manager.load_graph()
        filtered = graph.filter_to_issue("3")

        # Issue 3 is blocked by 2 and 10
        # So filtered should have 3, 2, and 10
        issue_ids = {i.id for i in filtered.issues}

        assert "3" in issue_ids
        assert "2" in issue_ids
        assert "10" in issue_ids
        assert "1" not in issue_ids  # Not directly related


class TestFileLock:
    """Tests for file locking functionality."""

    def test_acquire_and_release(self, tmp_path: Path) -> None:
        """Should acquire and release a lock successfully."""
        lock = FileLock(tmp_path / "test.lock")

        acquired = lock.acquire(exclusive=True)
        assert acquired is True

        # Lock file should exist
        assert (tmp_path / "test.lock").exists()

        lock.release()

    def test_context_manager(self, tmp_path: Path) -> None:
        """Should work as a context manager."""
        lock = FileLock(tmp_path / "test.lock")

        with lock.locked(exclusive=True) as acquired:
            assert acquired is True
            # Inside the context, lock is held

        # After context, lock is released

    def test_timeout_on_contention(self, tmp_path: Path) -> None:
        """Should timeout if lock is held by another."""
        lock1 = FileLock(tmp_path / "contention.lock", timeout=0.1)
        lock2 = FileLock(tmp_path / "contention.lock", timeout=0.2)

        # First lock acquires
        acquired1 = lock1.acquire(exclusive=True)
        assert acquired1 is True

        # Second lock should timeout
        acquired2 = lock2.acquire(exclusive=True)
        assert acquired2 is False

        # Clean up
        lock1.release()

    def test_concurrent_access_serialized(self, tmp_path: Path) -> None:
        """Should serialize concurrent access to protected resource."""
        results: list[str] = []
        lock_path = tmp_path / "concurrent.lock"

        def worker(name: str) -> None:
            lock = FileLock(lock_path, timeout=5.0)
            with lock.locked(exclusive=True) as acquired:
                if acquired:
                    results.append(f"{name}_start")
                    time.sleep(0.1)
                    results.append(f"{name}_end")

        # Start two threads
        t1 = threading.Thread(target=worker, args=("A",))
        t2 = threading.Thread(target=worker, args=("B",))

        t1.start()
        time.sleep(0.05)  # Give t1 a head start
        t2.start()

        t1.join()
        t2.join()

        # Results should show serialized access (one completes before other starts)
        assert len(results) == 4
        # Either A_start, A_end, B_start, B_end OR B_start, B_end, A_start, A_end
        assert results[0].endswith("_start")
        assert results[1].endswith("_end")
        assert results[2].endswith("_start")
        assert results[3].endswith("_end")


class TestLockManager:
    """Tests for LockManager."""

    def test_get_lock_creates_lock(self, tmp_path: Path) -> None:
        """Should create and return a lock for a resource."""
        manager = LockManager(tmp_path / "locks")

        lock = manager.get_lock("issues")
        assert lock is not None
        assert lock.lock_path == tmp_path / "locks" / "issues.lock"

    def test_get_lock_returns_same_lock(self, tmp_path: Path) -> None:
        """Should return the same lock object for the same resource."""
        manager = LockManager(tmp_path / "locks")

        lock1 = manager.get_lock("issues")
        lock2 = manager.get_lock("issues")

        assert lock1 is lock2

    def test_context_manager(self, tmp_path: Path) -> None:
        """Should work as a context manager."""
        manager = LockManager(tmp_path / "locks")

        with manager.lock("events", exclusive=True) as acquired:
            assert acquired is True


class TestOptimisticLocking:
    """Tests for optimistic locking with version field."""

    def test_update_increments_version(self, state_manager: StateManager) -> None:
        """Should increment version on every update."""
        state_manager._bd_available = False

        # Get initial issue
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")
        initial_version = issue.version if issue else 0

        # Update the issue with a terminal status (writes to file)
        success = state_manager.update_issue("2", status="done")
        assert success is True

        # Check version was incremented
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")
        assert issue is not None
        assert issue.version == initial_version + 1

    def test_update_with_expected_version_succeeds(
        self, state_manager: StateManager
    ) -> None:
        """Should succeed when expected_version matches current version."""
        state_manager._bd_available = False

        # Get initial version
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")
        current_version = issue.version if issue else 0

        # Update with correct expected version (use terminal status)
        success = state_manager.update_issue(
            "2",
            status="done",
            expected_version=current_version,
        )
        assert success is True

    def test_update_with_wrong_version_raises_error(
        self, state_manager: StateManager
    ) -> None:
        """Should raise VersionConflictError when versions don't match."""
        state_manager._bd_available = False

        # Try to update with wrong expected version (use terminal status)
        with pytest.raises(VersionConflictError) as exc_info:
            state_manager.update_issue(
                "2",
                status="done",
                expected_version=999,  # Wrong version
            )

        # Check error details
        assert exc_info.value.issue_id == "2"
        assert exc_info.value.expected_version == 999
        assert exc_info.value.actual_version >= 0

    def test_concurrent_updates_detected(self, state_manager: StateManager) -> None:
        """Should detect when another process modified the issue."""
        state_manager._bd_available = False

        # Get initial version
        graph = state_manager.load_graph()
        issue = graph.get_issue("2")
        version_at_read = issue.version if issue else 0

        # Simulate another process updating the issue
        state_manager.update_issue("2", status="paused")

        # Now try to update with the stale version (use terminal status)
        with pytest.raises(VersionConflictError):
            state_manager.update_issue(
                "2",
                status="done",
                expected_version=version_at_read,
            )

    def test_new_issue_starts_with_version_zero(
        self, state_manager: StateManager
    ) -> None:
        """Should create new issues with version 0."""
        state_manager._bd_available = False

        issue_id = state_manager.create_issue(
            title="Versioned issue",
            description="Test",
        )

        graph = state_manager.load_graph()
        issue = graph.get_issue(issue_id) if issue_id else None

        assert issue is not None
        assert issue.version == 0


class TestFileLockingIntegration:
    """Tests for file locking in StateManager."""

    def test_update_creates_lock_dir(self, state_manager: StateManager) -> None:
        """Should create locks directory on update."""
        state_manager._bd_available = False

        locks_dir = state_manager.repo_root / ".cyntra" / "locks"
        assert not locks_dir.exists()

        # Use terminal status to trigger file write
        state_manager.update_issue("2", status="done")

        # Lock directory should be created
        assert locks_dir.exists()

    def test_concurrent_updates_serialized(self, tmp_path: Path, beads_dir: Path) -> None:
        """Should serialize concurrent update operations."""
        import shutil

        # Create two state managers pointing to same repo
        tmp_beads = tmp_path / ".beads"
        shutil.copytree(beads_dir, tmp_beads)

        manager1 = StateManager(repo_root=tmp_path)
        manager2 = StateManager(repo_root=tmp_path)
        manager1._bd_available = False
        manager2._bd_available = False

        results: list[str] = []

        def update_with_delay(manager: StateManager, name: str) -> None:
            # This will be serialized by the lock
            manager.update_issue("2", status=f"status_{name}")
            results.append(name)

        t1 = threading.Thread(target=update_with_delay, args=(manager1, "A"))
        t2 = threading.Thread(target=update_with_delay, args=(manager2, "B"))

        t1.start()
        t2.start()

        t1.join()
        t2.join()

        # Both should complete (serialized)
        assert len(results) == 2
        assert set(results) == {"A", "B"}


class TestGraphCaching:
    """Tests for BeadsGraph caching."""

    def test_cache_returns_same_graph(self, state_manager: StateManager) -> None:
        """Should return cached graph on subsequent calls within TTL."""
        # First load populates cache
        graph1 = state_manager.load_graph()

        # Second load should return cached version
        graph2 = state_manager.load_graph()

        # Same object reference means it was cached
        assert graph1 is graph2

    def test_cache_respects_ttl(self, state_manager: StateManager) -> None:
        """Should reload after cache TTL expires."""
        # Set very short TTL
        state_manager._cache_ttl = 0.01

        # First load
        graph1 = state_manager.load_graph()

        # Wait for TTL to expire
        time.sleep(0.02)

        # Second load should be fresh (different object)
        graph2 = state_manager.load_graph()
        assert graph1 is not graph2

    def test_cache_invalidated_on_update(self, state_manager: StateManager) -> None:
        """Should invalidate cache when issue is updated."""
        state_manager._bd_available = False

        # Load and cache
        graph1 = state_manager.load_graph()

        # Update issue with running status (ephemeral state also invalidates cache)
        state_manager.update_issue("2", status="running", workcell_id="wc-test-123")

        # Next load should be fresh
        graph2 = state_manager.load_graph()
        assert graph1 is not graph2

    def test_cache_invalidated_on_create(self, state_manager: StateManager) -> None:
        """Should invalidate cache when issue is created."""
        state_manager._bd_available = False

        # Load and cache
        graph1 = state_manager.load_graph()

        # Create issue (should invalidate cache)
        state_manager.create_issue(title="New issue")

        # Next load should be fresh
        graph2 = state_manager.load_graph()
        assert graph1 is not graph2

    def test_cache_invalidated_on_add_dep(self, state_manager: StateManager) -> None:
        """Should invalidate cache when dependency is added."""
        state_manager._bd_available = False

        # Load and cache
        graph1 = state_manager.load_graph()

        # Add dependency (should invalidate cache)
        state_manager.add_dep("1", "4", dep_type="blocks")

        # Next load should be fresh
        graph2 = state_manager.load_graph()
        assert graph1 is not graph2

    def test_bypass_cache_forces_reload(self, state_manager: StateManager) -> None:
        """Should force reload when bypass_cache=True."""
        # Load and cache
        graph1 = state_manager.load_graph()

        # Bypass cache should give fresh object
        graph2 = state_manager.load_graph(bypass_cache=True)
        assert graph1 is not graph2

    def test_invalidate_cache_method(self, state_manager: StateManager) -> None:
        """Should clear cache when invalidate_cache is called."""
        # Load and cache
        graph1 = state_manager.load_graph()
        assert state_manager._cached_graph is not None

        # Invalidate
        state_manager.invalidate_cache()
        assert state_manager._cached_graph is None

        # Next load should be fresh
        graph2 = state_manager.load_graph()
        assert graph1 is not graph2
