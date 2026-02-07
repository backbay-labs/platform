"""Tests for ClaudeAdapter interactive PTY execution mode."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest

from cyntra.core.adapters.base import PatchProof
from cyntra.core.adapters.claude import ClaudeAdapter
from cyntra.core.adapters.pty_output_parser import TurnResult

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def interactive_config() -> dict:
    """Config with interactive mode enabled."""
    return {
        "path": "claude",
        "model": "opus",
        "enable_topology": False,
        "interactive": {
            "enabled": True,
            "mode": "auto",
            "quiescence_timeout_seconds": 5.0,
            "max_turn_duration_seconds": 600,
            "log_raw_output": True,
        },
        "teams": {
            "enabled": True,
            "env": {"CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"},
            "teammate_mode": "in-process",
        },
    }


@pytest.fixture
def disabled_config() -> dict:
    """Config with interactive mode disabled."""
    return {
        "path": "claude",
        "model": "opus",
        "enable_topology": False,
    }


@pytest.fixture
def always_interactive_config() -> dict:
    """Config with interactive mode set to 'always'."""
    return {
        "path": "claude",
        "model": "opus",
        "enable_topology": False,
        "interactive": {
            "enabled": True,
            "mode": "always",
        },
        "teams": {"enabled": True, "env": {}, "teammate_mode": "in-process"},
    }


@pytest.fixture
def never_interactive_config() -> dict:
    """Config with interactive mode set to 'never'."""
    return {
        "path": "claude",
        "model": "opus",
        "enable_topology": False,
        "interactive": {
            "enabled": True,
            "mode": "never",
        },
    }


def _make_manifest(
    dk_size: str = "M",
    dk_risk: str = "low",
    execution_mode: str | None = None,
) -> dict:
    """Build a minimal manifest with configurable labels."""
    labels = [f"dk_size:{dk_size}", f"dk_risk:{dk_risk}"]
    manifest: dict[str, Any] = {
        "workcell_id": "wc-test-001",
        "issue": {
            "id": "test-issue-1",
            "title": "Test task",
            "description": "A test description",
            "labels": labels,
        },
        "toolchain": "claude",
        "toolchain_config": {"model": "opus"},
        "branch_name": "wc/test/001",
    }
    if execution_mode:
        manifest["toolchain_config"]["execution_mode"] = execution_mode
    return manifest


def _make_turn_result(
    status: str = "completed",
    error: str | None = None,
    files_modified: list[str] | None = None,
    tool_calls: list[dict] | None = None,
    teams_activity: dict | None = None,
) -> TurnResult:
    """Build a TurnResult for testing."""
    return TurnResult(
        raw_output="raw pty output",
        clean_output="clean output",
        files_modified=files_modified or [],
        tool_calls=tool_calls or [],
        status=status,
        error=error,
        duration_ms=1234,
        teams_activity=teams_activity,
    )


# ---------------------------------------------------------------------------
# _resolve_execution_mode tests
# ---------------------------------------------------------------------------

class TestResolveExecutionMode:
    """Tests for ClaudeAdapter._resolve_execution_mode."""

    def test_default_disabled_returns_print(self, disabled_config: dict) -> None:
        adapter = ClaudeAdapter(disabled_config)
        manifest = _make_manifest(dk_size="XL")
        assert adapter._resolve_execution_mode(manifest) == "print"

    def test_never_mode_returns_print(self, never_interactive_config: dict) -> None:
        adapter = ClaudeAdapter(never_interactive_config)
        manifest = _make_manifest(dk_size="XL")
        assert adapter._resolve_execution_mode(manifest) == "print"

    def test_always_mode_returns_interactive(self, always_interactive_config: dict) -> None:
        adapter = ClaudeAdapter(always_interactive_config)
        manifest = _make_manifest(dk_size="S")
        assert adapter._resolve_execution_mode(manifest) == "interactive"

    def test_auto_large_task_returns_interactive(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="L")
        assert adapter._resolve_execution_mode(manifest) == "interactive"

    def test_auto_xl_task_returns_interactive(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="XL")
        assert adapter._resolve_execution_mode(manifest) == "interactive"

    def test_auto_small_task_returns_print(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="S")
        assert adapter._resolve_execution_mode(manifest) == "print"

    def test_auto_medium_task_returns_print(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="M")
        assert adapter._resolve_execution_mode(manifest) == "print"

    def test_auto_topology_match_returns_interactive(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="M")
        with patch.object(adapter, "_has_topology_match", return_value=True):
            assert adapter._resolve_execution_mode(manifest) == "interactive"

    def test_auto_no_topology_match_returns_print(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="M")
        with patch.object(adapter, "_has_topology_match", return_value=False):
            assert adapter._resolve_execution_mode(manifest) == "print"

    def test_explicit_interactive_override(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="S", execution_mode="interactive")
        assert adapter._resolve_execution_mode(manifest) == "interactive"

    def test_explicit_print_override(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="XL", execution_mode="print")
        assert adapter._resolve_execution_mode(manifest) == "print"

    def test_explicit_interactive_blocked_when_disabled(self, disabled_config: dict) -> None:
        """Even explicit 'interactive' mode is blocked if not enabled."""
        adapter = ClaudeAdapter(disabled_config)
        manifest = _make_manifest(dk_size="XL", execution_mode="interactive")
        assert adapter._resolve_execution_mode(manifest) == "print"


# ---------------------------------------------------------------------------
# _build_env interactive mode tests
# ---------------------------------------------------------------------------

class TestBuildEnvInteractive:
    """Tests for _build_env with interactive mode derived from manifest."""

    def test_interactive_sets_agent_teams_env(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        wc = tmp_path / "workcell"
        wc.mkdir()
        (tmp_path / ".cyntra").mkdir()  # So run dir resolves under tmp_path
        # L-size task resolves to interactive in "auto" mode
        manifest = _make_manifest(dk_size="L")
        env = adapter._build_env(manifest, wc)
        assert env.get("CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS") == "1"
        assert env.get("CLAUDE_CODE_TEAMMATE_MODE") == "in-process"

    def test_non_interactive_no_teammate_mode(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        wc = tmp_path / "workcell"
        wc.mkdir()
        (tmp_path / ".cyntra").mkdir()
        # M-size task resolves to "print" in "auto" mode
        manifest = _make_manifest(dk_size="M")
        env = adapter._build_env(manifest, wc)
        # teams_enabled is True, so teams_env is injected, but TEAMMATE_MODE is not
        assert "CLAUDE_CODE_TEAMMATE_MODE" not in env

    def test_disabled_teams_interactive_still_injects(
        self, tmp_path: Path,
    ) -> None:
        """Even if teams.enabled=False, interactive mode injects agent teams env."""
        config = {
            "path": "claude",
            "model": "opus",
            "enable_topology": False,
            "interactive": {"enabled": True, "mode": "always"},
            # teams explicitly disabled
            "teams": {"enabled": False, "env": {}, "teammate_mode": "in-process"},
        }
        adapter = ClaudeAdapter(config)
        wc = tmp_path / "workcell"
        wc.mkdir()
        (tmp_path / ".cyntra").mkdir()
        manifest = _make_manifest()
        env = adapter._build_env(manifest, wc)
        assert env.get("CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS") == "1"


# ---------------------------------------------------------------------------
# _build_proof_from_interactive tests
# ---------------------------------------------------------------------------

class TestBuildProofFromInteractive:
    """Tests for converting TurnResult to PatchProof."""

    def _call(
        self,
        adapter: ClaudeAdapter,
        tr: TurnResult,
        manifest: dict,
        tmp_path: Path,
    ) -> PatchProof:
        """Helper to call _build_proof_from_interactive with mocked patch_info."""
        wc = tmp_path / "workcell"
        wc.mkdir(exist_ok=True)
        (tmp_path / ".cyntra").mkdir(exist_ok=True)
        now = datetime.now(UTC)
        with patch.object(adapter, "_get_patch_info", return_value=_stub_patch_info()):
            return adapter._build_proof_from_interactive(
                tr, manifest, wc, now, now, 1000
            )

    def test_completed_turn_maps_to_success(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        tr = _make_turn_result(status="completed")
        proof = self._call(adapter, tr, _make_manifest(), tmp_path)

        assert proof.status == "success"
        assert proof.confidence == 0.8
        assert proof.metadata["execution_mode"] == "interactive"

    def test_error_turn_maps_to_failed(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        tr = _make_turn_result(status="error", error="Something broke")
        proof = self._call(adapter, tr, _make_manifest(), tmp_path)

        assert proof.status == "failed"
        assert proof.confidence == 0.2
        assert proof.metadata.get("error") == "Something broke"

    def test_timeout_turn_maps_to_timeout(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        tr = _make_turn_result(status="timeout", error="Exceeded max duration")
        proof = self._call(adapter, tr, _make_manifest(), tmp_path)

        assert proof.status == "timeout"
        assert proof.confidence == 0.0

    def test_waiting_turn_maps_to_partial(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        tr = _make_turn_result(status="waiting")
        proof = self._call(adapter, tr, _make_manifest(), tmp_path)

        assert proof.status == "partial"
        assert proof.confidence == 0.5

    def test_teams_activity_included_in_metadata(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        teams_act = {"teammate_spawned": ["researcher"], "message_sent": ["implementer"]}
        tr = _make_turn_result(
            status="completed",
            teams_activity=teams_act,
            files_modified=["src/foo.py"],
            tool_calls=[{"tool": "Write", "arg": "src/foo.py"}],
        )
        proof = self._call(adapter, tr, _make_manifest(), tmp_path)

        assert proof.metadata["teams_activity"] == teams_act
        assert proof.metadata["files_modified_pty"] == ["src/foo.py"]
        assert len(proof.metadata["tool_calls_pty"]) == 1

    def test_no_teams_activity_omitted(
        self, interactive_config: dict, tmp_path: Path
    ) -> None:
        adapter = ClaudeAdapter(interactive_config)
        tr = _make_turn_result(status="completed")
        proof = self._call(adapter, tr, _make_manifest(), tmp_path)

        assert "teams_activity" not in proof.metadata


# ---------------------------------------------------------------------------
# execute() dispatch tests
# ---------------------------------------------------------------------------

class TestExecuteDispatch:
    """Tests that execute() dispatches to the correct path."""

    def test_small_task_dispatches_to_print(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="S")

        with patch.object(adapter, "_execute_print", new_callable=AsyncMock) as mock_print, \
             patch.object(adapter, "_execute_interactive", new_callable=AsyncMock) as mock_inter:
            mock_print.return_value = _stub_proof()
            asyncio.run(adapter.execute(manifest, Path("/tmp/wc"), timedelta(minutes=30)))

        mock_print.assert_called_once()
        mock_inter.assert_not_called()

    def test_large_task_dispatches_to_interactive(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="L")

        with patch.object(adapter, "_execute_print", new_callable=AsyncMock) as mock_print, \
             patch.object(adapter, "_execute_interactive", new_callable=AsyncMock) as mock_inter:
            mock_inter.return_value = _stub_proof()
            asyncio.run(adapter.execute(manifest, Path("/tmp/wc"), timedelta(minutes=30)))

        mock_inter.assert_called_once()
        mock_print.assert_not_called()

    def test_explicit_print_always_dispatches_to_print(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        manifest = _make_manifest(dk_size="XL", execution_mode="print")

        with patch.object(adapter, "_execute_print", new_callable=AsyncMock) as mock_print, \
             patch.object(adapter, "_execute_interactive", new_callable=AsyncMock) as mock_inter:
            mock_print.return_value = _stub_proof()
            asyncio.run(adapter.execute(manifest, Path("/tmp/wc"), timedelta(minutes=30)))

        mock_print.assert_called_once()
        mock_inter.assert_not_called()


# ---------------------------------------------------------------------------
# __init__ config parsing tests
# ---------------------------------------------------------------------------

class TestConfigParsing:
    """Tests that __init__ correctly parses the interactive config block."""

    def test_interactive_config_parsed(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        assert adapter.interactive_enabled is True
        assert adapter.interactive_mode == "auto"
        assert adapter.quiescence_seconds == 5.0
        assert adapter.max_turn_seconds == 600

    def test_defaults_when_no_interactive_block(self, disabled_config: dict) -> None:
        adapter = ClaudeAdapter(disabled_config)
        assert adapter.interactive_enabled is False
        assert adapter.interactive_mode == "never"
        assert adapter.quiescence_seconds == 10.0
        assert adapter.max_turn_seconds == 1800

    def test_teams_teammate_mode_parsed(self, interactive_config: dict) -> None:
        adapter = ClaudeAdapter(interactive_config)
        assert adapter.teams_teammate_mode == "in-process"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _stub_patch_info() -> dict:
    """Return a minimal patch_info dict for testing."""
    return {
        "branch": "wc/test/001",
        "base_commit": "abc123",
        "head_commit": "def456",
        "diff_stats": {"files_changed": 1, "insertions": 10, "deletions": 2},
        "files_modified": ["src/foo.py"],
        "forbidden_path_violations": [],
    }


def _stub_proof() -> PatchProof:
    """Return a minimal PatchProof for mocking."""
    return PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-test",
        issue_id="test-issue",
        status="success",
        patch=_stub_patch_info(),
        verification={"gates": {}, "all_passed": True, "blocking_failures": []},
        metadata={"toolchain": "claude"},
        confidence=0.8,
        risk_classification="low",
    )
