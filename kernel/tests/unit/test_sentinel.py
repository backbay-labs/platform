"""Tests for the Sentinel system."""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from cyntra.core.sentinel import (
    BaseSentinel,
    BeadGardenerConfig,
    BeadGardenerSentinel,
    DocSyncConfig,
    DocSyncSentinel,
    SecurityConfig,
    SecuritySentinel,
    SentinelConfig,
    SentinelSchedule,
    SentinelScheduler,
    SentinelState,
    create_sentinel_scheduler_from_config,
)
from cyntra.core.scheduler.routing import SentinelsConfig
from cyntra.core.state.models import BeadsGraph, Dep, Issue


def _now() -> datetime:
    """Get current UTC time."""
    return datetime.now(UTC)


def make_issue(
    id: str,
    status: str = "open",
    priority: str = "P2",
    dk_parent: str | None = None,
    updated: datetime | None = None,
) -> Issue:
    """Helper to create test issues."""
    now = updated or _now()
    return Issue(
        id=id,
        title=f"Issue {id}",
        description=f"Test issue {id}",
        status=status,
        created=now,
        updated=now,
        dk_priority=priority,
        dk_risk="medium",
        dk_size="M",
        dk_speculate=False,
        dk_attempts=0,
        dk_max_attempts=3,
        dk_parent=dk_parent,
    )


def make_dep(from_id: str, to_id: str, dep_type: str = "blocks") -> Dep:
    """Helper to create test deps."""
    return Dep(from_id=from_id, to_id=to_id, dep_type=dep_type, created=_now())


class ConcreteSentinel(BaseSentinel):
    """Concrete sentinel for testing."""

    @property
    def name(self) -> str:
        return "test_sentinel"

    @property
    def description(self) -> str:
        return "A test sentinel"

    async def execute(self) -> None:
        """Default no-op execute."""
        pass


class TestSentinelConfig:
    """Tests for SentinelConfig."""

    def test_default_config(self) -> None:
        """Default config has sensible values."""
        config = SentinelConfig()
        assert config.max_runtime_seconds == 300
        assert config.max_changes_per_run == 10
        assert config.failure_threshold == 3
        assert config.dry_run is False

    def test_schedule_config(self) -> None:
        """Schedule config sets interval correctly."""
        schedule = SentinelSchedule(
            interval_seconds=1800,
            run_on_startup=True,
        )
        assert schedule.interval_seconds == 1800
        assert schedule.run_on_startup is True


class TestBaseSentinelLifecycle:
    """Tests for BaseSentinel state transitions."""

    def test_initial_state_is_idle(self) -> None:
        """New sentinel starts in IDLE state."""
        sentinel = ConcreteSentinel(repo_root=Path("/tmp"))
        assert sentinel.state == SentinelState.IDLE

    @pytest.mark.asyncio
    async def test_successful_run_returns_to_idle(self) -> None:
        """Successful run goes IDLE -> RUNNING -> IDLE."""
        sentinel = ConcreteSentinel(repo_root=Path("/tmp"))

        result = await sentinel.run()

        assert sentinel.state == SentinelState.IDLE
        assert result.success is True
        assert sentinel.metrics.successful_runs == 1
        assert sentinel.metrics.failed_runs == 0

    @pytest.mark.asyncio
    async def test_failed_run_records_failure(self) -> None:
        """Failed run records the failure in metrics."""
        sentinel = ConcreteSentinel(repo_root=Path("/tmp"))

        # Override execute to raise
        async def failing_execute() -> None:
            raise RuntimeError("test error")

        sentinel.execute = failing_execute

        result = await sentinel.run()

        # State goes back to IDLE unless circuit breaker opens
        assert result.success is False
        assert sentinel.metrics.failed_runs == 1


class TestSentinelCircuitBreaker:
    """Tests for circuit breaker behavior."""

    @pytest.mark.asyncio
    async def test_max_changes_triggers_failure(self) -> None:
        """Proposing too many changes causes run to fail."""
        config = SentinelConfig(max_changes_per_run=2, failure_threshold=1)
        sentinel = ConcreteSentinel(config=config, repo_root=Path("/tmp"))

        async def execute_with_many_changes() -> None:
            sentinel.propose_change("type1", "target1", "desc1")
            sentinel.propose_change("type2", "target2", "desc2")
            # This should trigger max changes error
            sentinel.propose_change("type3", "target3", "desc3")

        sentinel.execute = execute_with_many_changes

        result = await sentinel.run()

        assert result.success is False
        assert "max changes" in result.error.lower()
        # With failure_threshold=1, circuit should open
        assert sentinel.state == SentinelState.CIRCUIT_OPEN

    @pytest.mark.asyncio
    async def test_circuit_opens_after_threshold_failures(self) -> None:
        """Circuit breaker opens after consecutive failures."""
        config = SentinelConfig(failure_threshold=2)
        sentinel = ConcreteSentinel(config=config, repo_root=Path("/tmp"))

        async def failing_execute() -> None:
            raise RuntimeError("test error")

        sentinel.execute = failing_execute

        # First failure - check metrics
        result1 = await sentinel.run()
        assert result1.success is False
        assert sentinel.metrics.consecutive_failures == 1

        # Second failure should open circuit
        result2 = await sentinel.run()
        assert result2.success is False
        assert sentinel.state == SentinelState.CIRCUIT_OPEN

    @pytest.mark.asyncio
    async def test_circuit_remains_open_during_cooldown(self) -> None:
        """Circuit breaker stays open for configured period."""
        config = SentinelConfig(
            failure_threshold=1,
            circuit_reset_seconds=3600,
        )
        sentinel = ConcreteSentinel(config=config, repo_root=Path("/tmp"))

        async def failing_execute() -> None:
            raise RuntimeError("test error")

        sentinel.execute = failing_execute

        # First run opens circuit
        await sentinel.run()
        assert sentinel.state == SentinelState.CIRCUIT_OPEN

        # Subsequent run should fail immediately
        sentinel.execute = AsyncMock()
        result = await sentinel.run()
        assert result.success is False
        assert "circuit" in result.error.lower()
        sentinel.execute.assert_not_called()


class TestBeadGardenerSentinel:
    """Tests for BeadGardener checks."""

    def _make_gardener(
        self,
        dry_run: bool = True,
        **gardener_kwargs: bool | int,
    ) -> BeadGardenerSentinel:
        """Create a BeadGardener for testing."""
        config = SentinelConfig(
            dry_run=dry_run,
            max_changes_per_run=50,
        )
        gardener_config = BeadGardenerConfig(**gardener_kwargs)
        return BeadGardenerSentinel(
            config,
            gardener_config=gardener_config,
            repo_root=Path("/tmp/test_repo"),
        )

    @pytest.mark.asyncio
    async def test_detects_orphaned_beads(self) -> None:
        """Finds beads with no parent (except epics)."""
        gardener = self._make_gardener(
            check_orphaned_beads=True,
            check_stale_beads=False,
            check_dependency_graph=False,
            check_ready_promotions=False,
            check_completed_updates=False,
        )

        # Create graph with orphaned bead (no parent, not an epic)
        graph = BeadsGraph(
            issues=[
                make_issue("1", dk_parent=None),  # No parent, not epic = orphaned
                make_issue("2", dk_parent="1"),  # Has parent = not orphaned
            ],
            deps=[make_dep("2", "1", "child-of")],
        )

        mock_state_mgr = MagicMock()
        mock_state_mgr.load_graph.return_value = graph

        with patch.object(
            gardener, "_get_state_manager", return_value=mock_state_mgr
        ):
            await gardener.execute()

        # Should have proposed a change for the orphaned bead
        assert len(gardener._pending_changes) == 1
        assert gardener._pending_changes[0].target == "bead:1"
        assert "orphaned" in gardener._pending_changes[0].description.lower()

    @pytest.mark.asyncio
    async def test_detects_stale_beads(self) -> None:
        """Finds beads that haven't been updated in too long."""
        gardener = self._make_gardener(
            check_orphaned_beads=False,
            check_stale_beads=True,
            stale_days_threshold=7,
            check_dependency_graph=False,
            check_ready_promotions=False,
            check_completed_updates=False,
        )

        stale_time = _now() - timedelta(days=10)
        graph = BeadsGraph(
            issues=[
                make_issue("1", status="open", updated=stale_time),
                make_issue("2", status="open", updated=_now()),  # Fresh
            ],
            deps=[],
        )

        mock_state_mgr = MagicMock()
        mock_state_mgr.load_graph.return_value = graph

        with patch.object(
            gardener, "_get_state_manager", return_value=mock_state_mgr
        ):
            await gardener.execute()

        # Should detect the stale bead
        assert len(gardener._pending_changes) == 1
        assert gardener._pending_changes[0].target == "bead:1"
        assert "stale" in gardener._pending_changes[0].description.lower()

    @pytest.mark.asyncio
    async def test_detects_self_referencing_deps(self) -> None:
        """Finds dependencies that reference themselves."""
        gardener = self._make_gardener(
            check_orphaned_beads=False,
            check_stale_beads=False,
            check_dependency_graph=True,
            check_ready_promotions=False,
            check_completed_updates=False,
        )

        graph = BeadsGraph(
            issues=[make_issue("1")],
            deps=[make_dep("1", "1", "blocks")],  # Self-reference
        )

        mock_state_mgr = MagicMock()
        mock_state_mgr.load_graph.return_value = graph

        with patch.object(
            gardener, "_get_state_manager", return_value=mock_state_mgr
        ):
            await gardener.execute()

        # Self-reference is also a circular dependency, so we may get 2 changes
        assert len(gardener._pending_changes) >= 1
        descriptions = [c.description.lower() for c in gardener._pending_changes]
        assert any("self-referencing" in d for d in descriptions)

    @pytest.mark.asyncio
    async def test_detects_circular_dependencies(self) -> None:
        """Finds circular dependency chains."""
        gardener = self._make_gardener(
            check_orphaned_beads=False,
            check_stale_beads=False,
            check_dependency_graph=True,
            check_ready_promotions=False,
            check_completed_updates=False,
        )

        # Create circular chain: 1 blocks 2 blocks 3 blocks 1
        graph = BeadsGraph(
            issues=[make_issue("1"), make_issue("2"), make_issue("3")],
            deps=[
                make_dep("1", "2", "blocks"),
                make_dep("2", "3", "blocks"),
                make_dep("3", "1", "blocks"),
            ],
        )

        mock_state_mgr = MagicMock()
        mock_state_mgr.load_graph.return_value = graph

        with patch.object(
            gardener, "_get_state_manager", return_value=mock_state_mgr
        ):
            await gardener.execute()

        # Should detect circular dependency
        assert len(gardener._pending_changes) >= 1
        descriptions = [c.description.lower() for c in gardener._pending_changes]
        assert any("circular" in d for d in descriptions)

    @pytest.mark.asyncio
    async def test_promotes_ready_beads(self) -> None:
        """Promotes beads to ready when blockers are done."""
        gardener = self._make_gardener(
            check_orphaned_beads=False,
            check_stale_beads=False,
            check_dependency_graph=False,
            check_ready_promotions=True,
            check_completed_updates=False,
        )

        # Bead 1 is done, bead 2 is open and blocked by 1
        graph = BeadsGraph(
            issues=[
                make_issue("1", status="done"),
                make_issue("2", status="open"),
            ],
            deps=[make_dep("1", "2", "blocks")],  # 1 blocks 2
        )

        mock_state_mgr = MagicMock()
        mock_state_mgr.load_graph.return_value = graph

        with patch.object(
            gardener, "_get_state_manager", return_value=mock_state_mgr
        ):
            await gardener.execute()

        # Should propose promotion for bead 2
        assert len(gardener._pending_changes) == 1
        assert gardener._pending_changes[0].target == "bead:2"
        assert "ready" in gardener._pending_changes[0].description.lower()


class TestSentinelScheduler:
    """Tests for SentinelScheduler."""

    def test_registers_sentinels(self) -> None:
        """Scheduler tracks registered sentinels."""
        scheduler = SentinelScheduler()

        sentinel = ConcreteSentinel(repo_root=Path("/tmp"))
        scheduler.register(sentinel)

        assert sentinel.name in scheduler._sentinels

    def test_rejects_duplicate_registration(self) -> None:
        """Scheduler rejects duplicate sentinel names."""
        scheduler = SentinelScheduler()

        sentinel1 = ConcreteSentinel(repo_root=Path("/tmp"))
        sentinel2 = ConcreteSentinel(repo_root=Path("/tmp"))

        scheduler.register(sentinel1)

        with pytest.raises(ValueError, match="already registered"):
            scheduler.register(sentinel2)

    def test_unregister_removes_sentinel(self) -> None:
        """Unregister removes sentinel from scheduler."""
        scheduler = SentinelScheduler()

        sentinel = ConcreteSentinel(repo_root=Path("/tmp"))
        scheduler.register(sentinel)
        scheduler.unregister("test_sentinel")

        assert "test_sentinel" not in scheduler._sentinels


class TestDocSyncSentinel:
    """Tests for DocSyncSentinel."""

    def _make_doc_sync(
        self,
        tmp_path: Path,
        dry_run: bool = True,
        **doc_config_kwargs: bool | str | list,
    ) -> DocSyncSentinel:
        """Create a DocSyncSentinel for testing."""
        config = SentinelConfig(
            dry_run=dry_run,
            max_changes_per_run=50,
        )
        doc_config = DocSyncConfig(**doc_config_kwargs)
        return DocSyncSentinel(
            config,
            doc_config=doc_config,
            repo_root=tmp_path,
        )

    @pytest.mark.asyncio
    async def test_detects_missing_directories(self, tmp_path: Path) -> None:
        """Finds directories listed in config that don't exist."""
        # Create only some directories
        (tmp_path / "existing_dir").mkdir()

        sentinel = self._make_doc_sync(
            tmp_path,
            check_directory_structure=True,
            check_file_references=False,
            check_mise_version_sync=False,
            check_mise_task_sync=False,
            check_module_existence=False,
            check_dead_doc_links=False,
            expected_directories=["existing_dir", "missing_dir"],
        )

        await sentinel.execute()

        # Should detect the missing directory
        assert len(sentinel._pending_changes) == 1
        assert sentinel._pending_changes[0].target == "dir:missing_dir"
        assert "does not exist" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_missing_files(self, tmp_path: Path) -> None:
        """Finds files listed in config that don't exist."""
        # Create only some files
        (tmp_path / "existing.txt").write_text("content")

        sentinel = self._make_doc_sync(
            tmp_path,
            check_directory_structure=False,
            check_file_references=True,
            check_mise_version_sync=False,
            check_mise_task_sync=False,
            check_module_existence=False,
            check_dead_doc_links=False,
            expected_files=["existing.txt", "missing.txt"],
        )

        await sentinel.execute()

        # Should detect the missing file
        assert len(sentinel._pending_changes) == 1
        assert sentinel._pending_changes[0].target == "file:missing.txt"

    @pytest.mark.asyncio
    async def test_detects_mise_task_mismatch(self, tmp_path: Path) -> None:
        """Finds mise tasks in CLAUDE.md that don't exist in mise.toml."""
        # Create CLAUDE.md with task reference
        claude_md = tmp_path / "CLAUDE.md"
        claude_md.write_text("""
# Commands
```bash
mise run dev
mise run test
mise run nonexistent
```
""")

        # Create mise.toml with only some tasks
        mise_toml = tmp_path / ".mise.toml"
        mise_toml.write_text("""
[tools]
python = "3.12"

[tasks.dev]
run = "echo dev"

[tasks.test]
run = "echo test"
""")

        sentinel = self._make_doc_sync(
            tmp_path,
            check_directory_structure=False,
            check_file_references=False,
            check_mise_version_sync=False,
            check_mise_task_sync=True,
            check_module_existence=False,
            check_dead_doc_links=False,
        )

        await sentinel.execute()

        # Should detect the missing task
        assert len(sentinel._pending_changes) == 1
        assert sentinel._pending_changes[0].target == "task:nonexistent"
        assert "not defined" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_dead_doc_links(self, tmp_path: Path) -> None:
        """Finds broken links in markdown files."""
        # Create a docs directory
        docs_dir = tmp_path / "docs"
        docs_dir.mkdir()

        # Create target file
        (docs_dir / "existing.md").write_text("# Existing")

        # Create markdown file with links
        test_md = docs_dir / "test.md"
        test_md.write_text("""
# Test Doc

[Existing](./existing.md) - this works
[Missing](./missing.md) - this is broken
[External](https://example.com) - this is external
""")

        sentinel = self._make_doc_sync(
            tmp_path,
            check_directory_structure=False,
            check_file_references=False,
            check_mise_version_sync=False,
            check_mise_task_sync=False,
            check_module_existence=False,
            check_dead_doc_links=True,
            doc_directories=["docs"],
        )

        await sentinel.execute()

        # Should detect the dead link
        assert len(sentinel._pending_changes) == 1
        assert "docs/test.md" in sentinel._pending_changes[0].target
        assert "missing.md" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_missing_modules(self, tmp_path: Path) -> None:
        """Finds Python modules that don't exist."""
        # Create only some modules
        kernel_dir = tmp_path / "kernel" / "src" / "cyntra"
        kernel_dir.mkdir(parents=True)
        (kernel_dir / "existing.py").write_text("# existing")

        sentinel = self._make_doc_sync(
            tmp_path,
            check_directory_structure=False,
            check_file_references=False,
            check_mise_version_sync=False,
            check_mise_task_sync=False,
            check_module_existence=True,
            check_dead_doc_links=False,
            expected_modules=[
                "kernel/src/cyntra/existing.py",
                "kernel/src/cyntra/missing.py",
            ],
        )

        await sentinel.execute()

        # Should detect the missing module
        assert len(sentinel._pending_changes) == 1
        assert "missing.py" in sentinel._pending_changes[0].target

    @pytest.mark.asyncio
    async def test_no_changes_when_all_exists(self, tmp_path: Path) -> None:
        """No changes proposed when everything is in sync."""
        # Create all expected directories and files
        (tmp_path / "src").mkdir()
        (tmp_path / "docs").mkdir()
        (tmp_path / "config.yaml").write_text("# config")

        sentinel = self._make_doc_sync(
            tmp_path,
            check_directory_structure=True,
            check_file_references=True,
            check_mise_version_sync=False,
            check_mise_task_sync=False,
            check_module_existence=False,
            check_dead_doc_links=False,
            expected_directories=["src", "docs"],
            expected_files=["config.yaml"],
        )

        await sentinel.execute()

        # No changes should be proposed
        assert len(sentinel._pending_changes) == 0


class TestSecuritySentinel:
    """Tests for SecuritySentinel."""

    def _make_security(
        self,
        tmp_path: Path,
        dry_run: bool = True,
        **security_config_kwargs: bool | str | list | int,
    ) -> SecuritySentinel:
        """Create a SecuritySentinel for testing."""
        config = SentinelConfig(
            dry_run=dry_run,
            max_changes_per_run=50,
        )
        security_config = SecurityConfig(**security_config_kwargs)
        return SecuritySentinel(
            config,
            security_config=security_config,
            repo_root=tmp_path,
        )

    @pytest.mark.asyncio
    async def test_detects_sensitive_files(self, tmp_path: Path) -> None:
        """Finds sensitive files like .env that shouldn't be committed."""
        # Create scan directory with sensitive file
        src_dir = tmp_path / "src"
        src_dir.mkdir()
        (src_dir / ".env").write_text("SECRET=value")
        (src_dir / "app.py").write_text("print('hello')")

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=True,
            check_secrets=False,
            check_insecure_patterns=False,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        # Should detect the .env file
        assert len(sentinel._pending_changes) == 1
        assert ".env" in sentinel._pending_changes[0].target
        assert "sensitive" in sentinel._pending_changes[0].change_type

    @pytest.mark.asyncio
    async def test_detects_api_keys(self, tmp_path: Path) -> None:
        """Finds API keys in code files."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        # Create file with API key pattern
        (src_dir / "config.py").write_text('''
API_KEY = "sk_live_abcdefghijklmnopqrstuvwxyz1234567890"
other_var = "normal value"
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=True,
            check_insecure_patterns=False,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        # Should detect the API key
        assert len(sentinel._pending_changes) == 1
        assert "secret_detected" in sentinel._pending_changes[0].change_type

    @pytest.mark.asyncio
    async def test_detects_github_tokens(self, tmp_path: Path) -> None:
        """Finds GitHub personal access tokens."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        # Create file with GitHub token
        (src_dir / "deploy.py").write_text('''
token = "ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=True,
            check_insecure_patterns=False,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        assert len(sentinel._pending_changes) == 1
        assert "GitHub" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_private_keys(self, tmp_path: Path) -> None:
        """Finds private key headers in files."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        # Create file with private key
        (src_dir / "keys.py").write_text('''
private_key = """-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEA...
-----END RSA PRIVATE KEY-----"""
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=True,
            check_insecure_patterns=False,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        assert len(sentinel._pending_changes) == 1
        assert "Private key" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_insecure_eval(self, tmp_path: Path) -> None:
        """Finds eval() usage in Python files."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        (src_dir / "unsafe.py").write_text('''
def process(data):
    result = eval(data)
    return result
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=False,
            check_insecure_patterns=True,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        assert len(sentinel._pending_changes) == 1
        assert "eval" in sentinel._pending_changes[0].description.lower()

    @pytest.mark.asyncio
    async def test_detects_os_system(self, tmp_path: Path) -> None:
        """Finds os.system() usage."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        (src_dir / "commands.py").write_text('''
import os
def run_cmd(cmd):
    os.system(cmd)
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=False,
            check_insecure_patterns=True,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        assert len(sentinel._pending_changes) == 1
        assert "os.system" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_innerhtml_xss(self, tmp_path: Path) -> None:
        """Finds innerHTML assignments in JavaScript."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        (src_dir / "app.js").write_text('''
function render(html) {
    document.getElementById("content").innerHTML = html;
}
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=False,
            check_insecure_patterns=True,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        assert len(sentinel._pending_changes) == 1
        assert "innerHTML" in sentinel._pending_changes[0].description

    @pytest.mark.asyncio
    async def test_detects_hardcoded_credentials_in_config(self, tmp_path: Path) -> None:
        """Finds hardcoded credentials in config files."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        (src_dir / "config.yaml").write_text('''
database:
  host: localhost
  password: "my_super_secret_password"
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=False,
            check_insecure_patterns=False,
            check_hardcoded_credentials=True,
            scan_directories=["src"],
        )

        await sentinel.execute()

        assert len(sentinel._pending_changes) == 1
        assert "hardcoded" in sentinel._pending_changes[0].change_type.lower()

    @pytest.mark.asyncio
    async def test_skips_example_credentials(self, tmp_path: Path) -> None:
        """Skips credentials that look like examples/templates."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        (src_dir / "config.yaml").write_text('''
database:
  password: "changeme"  # Example password
  token: "your_token_here"
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=False,
            check_insecure_patterns=False,
            check_hardcoded_credentials=True,
            scan_directories=["src"],
        )

        await sentinel.execute()

        # Should skip example-like credentials
        assert len(sentinel._pending_changes) == 0

    @pytest.mark.asyncio
    async def test_excludes_node_modules(self, tmp_path: Path) -> None:
        """Excludes node_modules from scanning."""
        # Create node_modules with a "secret"
        nm_dir = tmp_path / "src" / "node_modules" / "some_pkg"
        nm_dir.mkdir(parents=True)
        (nm_dir / "config.js").write_text('API_KEY = "sk_live_1234567890abcdefghij"')

        # Create src directory
        src_dir = tmp_path / "src"
        (src_dir / "app.py").write_text("print('clean')")

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=False,
            check_secrets=True,
            check_insecure_patterns=False,
            check_hardcoded_credentials=False,
            scan_directories=["src"],
        )

        await sentinel.execute()

        # Should not find anything (node_modules excluded)
        assert len(sentinel._pending_changes) == 0

    @pytest.mark.asyncio
    async def test_no_issues_in_clean_code(self, tmp_path: Path) -> None:
        """No issues found in clean code."""
        src_dir = tmp_path / "src"
        src_dir.mkdir()

        (src_dir / "clean.py").write_text('''
import os
from pathlib import Path

def get_config():
    """Load config from environment."""
    return {
        "api_key": os.environ.get("API_KEY"),
        "debug": False,
    }
''')

        sentinel = self._make_security(
            tmp_path,
            check_sensitive_files=True,
            check_secrets=True,
            check_insecure_patterns=True,
            check_hardcoded_credentials=True,
            scan_directories=["src"],
        )

        await sentinel.execute()

        # No issues should be found
        assert len(sentinel._pending_changes) == 0


class TestSentinelSchedulerAdvanced:
    """Tests for SentinelScheduler helper methods."""

    @pytest.mark.asyncio
    async def test_should_run_any_returns_false_when_empty(self, tmp_path: Path) -> None:
        """should_run_any returns False when no sentinels registered."""
        scheduler = SentinelScheduler(repo_root=tmp_path)
        assert scheduler.should_run_any() is False

    @pytest.mark.asyncio
    async def test_should_run_any_returns_true_when_never_run(self, tmp_path: Path) -> None:
        """should_run_any returns True when sentinel has never run."""
        scheduler = SentinelScheduler(repo_root=tmp_path)

        # Create a simple sentinel
        class SimpleSentinel(BaseSentinel):
            @property
            def name(self) -> str:
                return "simple"

            @property
            def description(self) -> str:
                return "Simple test sentinel"

            async def execute(self) -> None:
                pass

        sentinel = SimpleSentinel(
            config=SentinelConfig(),
            schedule=SentinelSchedule(only_during_idle=False),
            repo_root=tmp_path,
        )
        scheduler.register(sentinel)

        # Never run, should return True
        assert scheduler.should_run_any() is True

    @pytest.mark.asyncio
    async def test_should_run_any_respects_idle_constraint(self, tmp_path: Path) -> None:
        """should_run_any respects idle constraints."""
        scheduler = SentinelScheduler(repo_root=tmp_path)

        class IdleSentinel(BaseSentinel):
            @property
            def name(self) -> str:
                return "idle_only"

            @property
            def description(self) -> str:
                return "Idle-only sentinel"

            async def execute(self) -> None:
                pass

        sentinel = IdleSentinel(
            config=SentinelConfig(),
            schedule=SentinelSchedule(only_during_idle=True, min_idle_seconds=60),
            repo_root=tmp_path,
        )
        scheduler.register(sentinel)

        # Kernel is not idle
        scheduler.set_kernel_idle(False)
        assert scheduler.should_run_any() is False

        # Kernel is idle but not long enough
        scheduler.set_kernel_idle(True)
        assert scheduler.should_run_any() is False  # Just became idle, not 60s yet

    @pytest.mark.asyncio
    async def test_run_due_sentinels_filters_by_name(self, tmp_path: Path) -> None:
        """run_due_sentinels respects filter_names."""
        scheduler = SentinelScheduler(repo_root=tmp_path)

        class CountingSentinel(BaseSentinel):
            run_count = 0

            def __init__(self, sentinel_name: str, **kwargs):
                self._sentinel_name = sentinel_name
                super().__init__(**kwargs)

            @property
            def name(self) -> str:
                return self._sentinel_name

            @property
            def description(self) -> str:
                return f"Counting sentinel {self._sentinel_name}"

            async def execute(self) -> None:
                CountingSentinel.run_count += 1

        CountingSentinel.run_count = 0

        sentinel1 = CountingSentinel(
            sentinel_name="count1",
            config=SentinelConfig(),
            schedule=SentinelSchedule(only_during_idle=False),
            repo_root=tmp_path,
        )
        sentinel2 = CountingSentinel(
            sentinel_name="count2",
            config=SentinelConfig(),
            schedule=SentinelSchedule(only_during_idle=False),
            repo_root=tmp_path,
        )

        scheduler.register(sentinel1)
        scheduler.register(sentinel2)

        # Run only sentinel1
        results = await scheduler.run_due_sentinels(filter_names=["count1"])
        assert len(results) == 1
        assert results[0].sentinel_name == "count1"

    @pytest.mark.asyncio
    async def test_get_sentinel(self, tmp_path: Path) -> None:
        """get_sentinel returns registered sentinel."""
        scheduler = SentinelScheduler(repo_root=tmp_path)

        class TestSentinel(BaseSentinel):
            @property
            def name(self) -> str:
                return "test"

            @property
            def description(self) -> str:
                return "Test"

            async def execute(self) -> None:
                pass

        sentinel = TestSentinel(repo_root=tmp_path)
        scheduler.register(sentinel)

        assert scheduler.get_sentinel("test") is sentinel
        assert scheduler.get_sentinel("nonexistent") is None


class TestSentinelFactoryFunction:
    """Tests for create_sentinel_scheduler_from_config."""

    def test_creates_scheduler_with_defaults(self, tmp_path: Path) -> None:
        """Factory creates scheduler with default sentinels."""
        config = SentinelsConfig(enabled=True)
        scheduler = create_sentinel_scheduler_from_config(config, tmp_path)

        # By default, bead_gardener, doc_sync, and security are enabled
        assert scheduler.get_sentinel("bead_gardener") is not None
        assert scheduler.get_sentinel("doc_sync") is not None
        assert scheduler.get_sentinel("security") is not None
        assert scheduler.get_sentinel("shield_ingest") is not None
        # memory_gardener is disabled by default
        assert scheduler.get_sentinel("memory_gardener") is None

    def test_disabled_config_creates_empty_scheduler(self, tmp_path: Path) -> None:
        """Factory creates empty scheduler when disabled."""
        config = SentinelsConfig(enabled=False)
        scheduler = create_sentinel_scheduler_from_config(config, tmp_path)

        assert scheduler.get_sentinel("bead_gardener") is None
        assert scheduler.get_sentinel("doc_sync") is None
        assert scheduler.get_sentinel("security") is None

    def test_disabling_individual_sentinel(self, tmp_path: Path) -> None:
        """Factory respects individual sentinel enabled flags."""
        config = SentinelsConfig(
            enabled=True,
            bead_gardener={"enabled": False},
            security={"enabled": False},
        )
        scheduler = create_sentinel_scheduler_from_config(config, tmp_path)

        assert scheduler.get_sentinel("bead_gardener") is None
        assert scheduler.get_sentinel("security") is None
        assert scheduler.get_sentinel("doc_sync") is not None

    def test_applies_global_dry_run(self, tmp_path: Path) -> None:
        """Factory applies global dry_run to all sentinels."""
        config = SentinelsConfig(enabled=True, dry_run=True)
        scheduler = create_sentinel_scheduler_from_config(config, tmp_path)

        bead_gardener = scheduler.get_sentinel("bead_gardener")
        assert bead_gardener is not None
        assert bead_gardener.config.dry_run is True

    def test_per_sentinel_schedule_config(self, tmp_path: Path) -> None:
        """Factory applies per-sentinel schedule configuration."""
        config = SentinelsConfig(
            enabled=True,
            bead_gardener={
                "enabled": True,
                "schedule": {
                    "interval_seconds": 1800,
                    "run_on_startup": True,
                    "only_during_idle": False,
                },
            },
            doc_sync={"enabled": False},
            security={"enabled": False},
        )
        scheduler = create_sentinel_scheduler_from_config(config, tmp_path)

        bead_gardener = scheduler.get_sentinel("bead_gardener")
        assert bead_gardener is not None
        assert bead_gardener.schedule.interval_seconds == 1800
        assert bead_gardener.schedule.run_on_startup is True
        assert bead_gardener.schedule.only_during_idle is False
