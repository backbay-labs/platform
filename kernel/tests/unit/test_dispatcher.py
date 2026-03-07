"""Tests for the Dispatcher."""

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from subprocess import CompletedProcess

import pytest

from cyntra.core.adapters.base import PatchProof
from cyntra.core.scheduler.routing import GatesConfig, KernelConfig
from cyntra.core.dispatcher import Dispatcher, DispatchResult
from cyntra.core.state.models import Issue


def _now() -> datetime:
    """Get current UTC time."""
    return datetime.now(UTC)


def make_issue(
    id: str = "42",
    title: str = "Test Issue",
    tool_hint: str | None = None,
    tags: list[str] | None = None,
    lease_hash: str | None = None,
) -> Issue:
    """Helper to create test issues."""
    now = _now()
    return Issue(
        id=id,
        title=title,
        description="Test description",
        status="open",
        created=now,
        updated=now,
        dk_priority="P2",
        dk_tool_hint=tool_hint,
        tags=tags or [],
        dk_lease_hash=lease_hash,
    )


@pytest.fixture
def config() -> KernelConfig:
    """Default config for tests."""
    cfg = KernelConfig(
        max_concurrent_workcells=3,
        toolchain_priority=["codex", "claude"],
        gates=GatesConfig(
            test_command="pytest",
            typecheck_command="mypy .",
            lint_command="ruff check .",
        ),
    )
    return cfg


class TestDispatcher:
    """Tests for Dispatcher."""

    def test_route_toolchain_uses_priority(self, config: KernelConfig) -> None:
        """Routes to first available toolchain by priority."""
        dispatcher = Dispatcher(config)
        issue = make_issue()

        toolchain = dispatcher._route_toolchain(issue)

        # Should return first in priority that has an adapter
        assert toolchain in ["codex", "claude"]

    def test_route_toolchain_respects_hint(self, config: KernelConfig) -> None:
        """Respects dk_tool_hint if specified."""
        dispatcher = Dispatcher(config)
        issue = make_issue(tool_hint="claude")

        toolchain = dispatcher._route_toolchain(issue)

        assert toolchain == "claude"

    def test_build_manifest(self, config: KernelConfig) -> None:
        """Builds correct manifest structure."""
        dispatcher = Dispatcher(config)
        issue = make_issue(id="42", title="Test Issue")

        manifest = dispatcher._build_manifest(issue, "wc-42-123", "codex", None)

        assert manifest["schema_version"] == "1.0.0"
        assert manifest["workcell_id"] == "wc-42-123"
        assert manifest["issue"]["id"] == "42"
        assert manifest["issue"]["title"] == "Test Issue"
        assert manifest["toolchain"] == "codex"
        assert manifest["speculate_mode"] is False
        assert "quality_gates" in manifest
        assert "metadata" in manifest
        assert manifest["metadata"]["lease_hash"] is None

    def test_build_manifest_with_speculate(self, config: KernelConfig) -> None:
        """Manifest includes speculate info when specified."""
        dispatcher = Dispatcher(config)
        issue = make_issue()

        manifest = dispatcher._build_manifest(issue, "wc-42", "codex", "spec-0")

        assert manifest["speculate_mode"] is True
        assert manifest["speculate_tag"] == "spec-0"

    def test_build_manifest_includes_lease_hash(self, config: KernelConfig) -> None:
        """Manifest metadata includes lease hash when provided."""
        dispatcher = Dispatcher(config)
        issue = make_issue(lease_hash="lease_1234abcd")

        manifest = dispatcher._build_manifest(issue, "wc-42", "codex", None)

        assert manifest["metadata"]["lease_hash"] == "lease_1234abcd"

    def test_build_manifest_world_job(self, config: KernelConfig) -> None:
        """World-tagged issues get a fab-world job manifest."""
        dispatcher = Dispatcher(config)
        issue = make_issue(tags=["asset:world", "world:outora_library", "seed:1337"])

        manifest = dispatcher._build_manifest(issue, "wc-42-123", "codex", None)

        assert manifest["job_type"] == "fab-world"
        assert manifest["quality_gates"] == {}
        assert "world_config" in manifest
        world_cfg = manifest["world_config"]
        assert world_cfg["world_path"] == "fab/worlds/outora_library"
        assert world_cfg["seed"] == 1337
        assert "quality_gates" in world_cfg

    def test_get_available_toolchains(self, config: KernelConfig) -> None:
        """Returns list of available toolchains."""
        dispatcher = Dispatcher(config)

        available = dispatcher.get_available_toolchains()

        # Will be empty if CLIs aren't installed, but should be a list
        assert isinstance(available, list)

    def test_get_branch_worktree_returns_matching_path(
        self, config: KernelConfig, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        """Resolves the path for a branch already checked out in another worktree."""
        dispatcher = Dispatcher(config)
        repo_root = tmp_path / "repo"
        repo_root.mkdir()
        dispatcher.config.repo_root = repo_root

        main_worktree = tmp_path / "repo-main"
        output = "\n".join(
            [
                f"worktree {repo_root}",
                "HEAD deadbeef",
                "branch refs/heads/master",
                "",
                f"worktree {main_worktree}",
                "HEAD cafe0000",
                "branch refs/heads/main",
                "",
            ]
        )

        def fake_run(*_args, **_kwargs) -> CompletedProcess[str]:
            return CompletedProcess(
                args=["git", "worktree", "list", "--porcelain"],
                returncode=0,
                stdout=output,
                stderr="",
            )

        monkeypatch.setattr("cyntra.core.dispatcher.dispatcher.subprocess.run", fake_run)

        assert dispatcher._get_branch_worktree("main") == main_worktree

    def test_apply_patch_merges_from_main_worktree_when_available(
        self, config: KernelConfig, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        """Runs merge in the worktree that owns main instead of forcing checkout in repo root."""
        repo_root = tmp_path / "repo"
        repo_root.mkdir(parents=True)
        (repo_root / ".cyntra" / "locks").mkdir(parents=True)

        main_worktree = tmp_path / "repo-main"
        main_worktree.mkdir(parents=True)

        config.repo_root = repo_root
        dispatcher = Dispatcher(config)

        workcell_path = tmp_path / "wc-1"
        workcell_path.mkdir(parents=True)

        proof = PatchProof(
            schema_version="1.0.0",
            workcell_id="wc-1",
            issue_id="1",
            status="success",
            patch={"branch": "wc/1/abc"},
            verification={"all_passed": True},
            metadata={},
        )

        calls: list[tuple[list[str], Path]] = []
        worktree_stdout = "\n".join(
            [
                f"worktree {repo_root}",
                "HEAD deadbeef",
                "branch refs/heads/master",
                "",
                f"worktree {main_worktree}",
                "HEAD cafe0000",
                "branch refs/heads/main",
                "",
            ]
        )

        def fake_run(args: list[str], cwd: Path, capture_output: bool, text: bool) -> CompletedProcess[str]:
            calls.append((args, cwd))

            if args[:4] == ["git", "worktree", "list", "--porcelain"]:
                return CompletedProcess(args=args, returncode=0, stdout=worktree_stdout, stderr="")
            if args[:3] == ["git", "status", "--porcelain"]:
                return CompletedProcess(args=args, returncode=0, stdout="", stderr="")
            if args[:4] == ["git", "rev-parse", "--abbrev-ref", "HEAD"]:
                return CompletedProcess(args=args, returncode=0, stdout="main\n", stderr="")
            if args[:2] == ["git", "merge"]:
                return CompletedProcess(args=args, returncode=0, stdout="", stderr="")
            if args[:2] == ["git", "checkout"]:
                return CompletedProcess(args=args, returncode=0, stdout="", stderr="")
            if args[:2] == ["git", "stash"]:
                return CompletedProcess(args=args, returncode=0, stdout="No local changes to save\n", stderr="")
            return CompletedProcess(args=args, returncode=0, stdout="", stderr="")

        monkeypatch.setattr("cyntra.core.dispatcher.dispatcher.subprocess.run", fake_run)

        ok = dispatcher.apply_patch(proof, workcell_path)
        assert ok is True

        merge_call = next((c for c in calls if c[0][:2] == ["git", "merge"]), None)
        assert merge_call is not None
        assert merge_call[1] == main_worktree

        checkout_calls = [c for c in calls if c[0][:2] == ["git", "checkout"]]
        assert checkout_calls == []

    @pytest.mark.asyncio
    async def test_dispatch_async_respects_timeout_override(
        self, config: KernelConfig, tmp_path: Path
    ) -> None:
        class StubAdapter:
            available = True

            def __init__(self) -> None:
                self.last_timeout: timedelta | None = None

            async def execute(
                self, manifest: dict, workcell_path: Path, timeout: timedelta
            ) -> PatchProof:
                self.last_timeout = timeout
                return PatchProof(
                    schema_version="1.0.0",
                    workcell_id=str(manifest.get("workcell_id") or "wc-test"),
                    issue_id=str((manifest.get("issue") or {}).get("id") or "unknown"),
                    status="failed",
                    patch={
                        "files_modified": [],
                        "diff_stats": {"files_changed": 0, "insertions": 0, "deletions": 0},
                    },
                    verification={"gates": {}, "all_passed": False, "blocking_failures": []},
                    metadata={"toolchain": "stub", "duration_ms": 1},
                    confidence=0.1,
                    risk_classification="low",
                )

        dispatcher = Dispatcher(config)
        stub = StubAdapter()
        dispatcher._adapters["codex"] = stub  # type: ignore[attr-defined]

        issue = make_issue(tool_hint="codex")
        workcell_path = tmp_path / "wc-42"
        workcell_path.mkdir()

        await dispatcher.dispatch_async(
            issue,
            workcell_path,
            toolchain_override="codex",
            manifest_overrides={"planner": {"timeout_seconds_override": 60}},
        )

        assert stub.last_timeout == timedelta(seconds=60)


class TestDispatchResult:
    """Tests for DispatchResult dataclass."""

    def test_creation(self) -> None:
        """Can create DispatchResult."""
        result = DispatchResult(
            success=True,
            proof=None,
            workcell_id="wc-42",
            issue_id="42",
            toolchain="codex",
            duration_ms=1000,
        )

        assert result.success is True
        assert result.workcell_id == "wc-42"
        assert result.duration_ms == 1000

    def test_with_error(self) -> None:
        """Can create failed DispatchResult with error."""
        result = DispatchResult(
            success=False,
            proof=None,
            workcell_id="wc-42",
            issue_id="42",
            toolchain="codex",
            error="Timeout",
        )

        assert result.success is False
        assert result.error == "Timeout"


class TestManifestWriting:
    """Tests for manifest file writing."""

    def test_writes_manifest_to_workcell(self, config: KernelConfig, tmp_path: Path) -> None:
        """Writes manifest.json to workcell path."""
        dispatcher = Dispatcher(config)
        issue = make_issue()

        # Create workcell directory
        workcell_path = tmp_path / "wc-42"
        workcell_path.mkdir()

        # Build manifest manually (since dispatch would need real adapter)
        manifest = dispatcher._build_manifest(issue, "wc-42", "codex", None)
        manifest_path = workcell_path / "manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2))

        # Verify
        assert manifest_path.exists()
        loaded = json.loads(manifest_path.read_text())
        assert loaded["issue"]["id"] == "42"
