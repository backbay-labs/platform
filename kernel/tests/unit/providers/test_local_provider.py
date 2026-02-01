"""Tests for LocalProvider."""

import asyncio
import os
import pytest
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch, MagicMock, AsyncMock

from cyntra.core.providers.local import LocalProvider
from cyntra.core.providers.base import ExecutionContext, ExecutionResult
from cyntra.core.providers.capabilities import ExecutionCapabilities
from cyntra.core.manifests.schema import ToolchainManifest, TaskSpec, RuntimeConfig, GateSpec


@pytest.fixture
def temp_dir():
    """Create a temporary directory for tests."""
    with tempfile.TemporaryDirectory() as tmpdir:
        yield Path(tmpdir)


@pytest.fixture
def local_provider(temp_dir):
    """Create a LocalProvider instance."""
    return LocalProvider({
        "working_dir": str(temp_dir),
        "use_workcells": False,
    })


@pytest.fixture
def basic_manifest():
    """Create a basic manifest for testing."""
    return ToolchainManifest(
        toolchain="echo",
        task=TaskSpec(
            issue_id="TEST-001",
            title="Test task",
            entrypoint="echo",
            entrypoint_args=["hello", "world"],
        ),
        runtime=RuntimeConfig(
            timeout=timedelta(seconds=30),
        ),
    )


@pytest.fixture
def basic_context(basic_manifest):
    """Create a basic execution context."""
    return ExecutionContext(
        run_id="test-run-001",
        step_id="step-001",
        manifest=basic_manifest,
        secrets={},
    )


class TestLocalProviderInit:
    """Test LocalProvider initialization."""

    def test_default_init(self):
        """Test default initialization."""
        provider = LocalProvider()

        assert provider.name == "local"
        assert provider.use_workcells is False

    def test_init_with_config(self, temp_dir):
        """Test initialization with config."""
        config = {
            "working_dir": str(temp_dir),
            "use_workcells": True,
            "workcell_base": str(temp_dir / "workcells"),
            "max_concurrent": 8,
        }
        provider = LocalProvider(config)

        # Use resolve() to handle macOS /var -> /private/var symlink
        assert provider.working_dir.resolve() == temp_dir.resolve()
        assert provider.use_workcells is True
        assert provider.workcell_base.resolve() == (temp_dir / "workcells").resolve()
        assert provider.max_concurrent == 8


class TestLocalProviderCapabilities:
    """Test LocalProvider capabilities."""

    def test_capabilities(self):
        """Test provider capabilities."""
        provider = LocalProvider()

        assert provider.capabilities.gpu is False
        assert provider.capabilities.isolation_level == "process"
        assert provider.capabilities.persistent_volume is True
        assert provider.capabilities.network_egress is True

    def test_capabilities_match_basic(self):
        """Test capability matching for basic requirements."""
        provider = LocalProvider()
        requirements = ExecutionCapabilities()

        matches, unmet = provider.capabilities.matches(requirements)

        assert matches is True
        assert unmet == []

    def test_capabilities_match_gpu_fails(self):
        """Test capability matching fails for GPU requirements."""
        provider = LocalProvider()
        requirements = ExecutionCapabilities(gpu=True)

        matches, unmet = provider.capabilities.matches(requirements)

        assert matches is False
        assert "gpu" in unmet


class TestLocalProviderExecution:
    """Test LocalProvider execution."""

    @pytest.mark.asyncio
    async def test_execute_simple_command(self, local_provider, basic_context):
        """Test executing a simple command."""
        result = await local_provider.execute(basic_context)

        assert result.status == "success"
        assert result.exit_code == 0
        assert "hello world" in result.stdout

    @pytest.mark.asyncio
    async def test_execute_failing_command(self, local_provider, basic_manifest):
        """Test executing a failing command."""
        basic_manifest.task.entrypoint = "false"  # Always fails
        basic_manifest.task.entrypoint_args = []
        context = ExecutionContext(
            run_id="test-fail",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        assert result.status == "failed"
        assert result.exit_code != 0

    @pytest.mark.asyncio
    async def test_execute_with_env_vars(self, local_provider, basic_manifest):
        """Test executing with environment variables."""
        basic_manifest.task.entrypoint = "sh"
        basic_manifest.task.entrypoint_args = ["-c", "echo $TEST_VAR"]
        basic_manifest.runtime.env_vars = {"TEST_VAR": "hello_env"}
        context = ExecutionContext(
            run_id="test-env",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        assert result.status == "success"
        assert "hello_env" in result.stdout

    @pytest.mark.asyncio
    async def test_execute_with_secrets(self, local_provider, basic_manifest):
        """Test executing with secrets injection."""
        basic_manifest.task.entrypoint = "sh"
        basic_manifest.task.entrypoint_args = ["-c", "echo $SECRET_KEY"]
        basic_manifest.runtime.secrets = ["SECRET_KEY"]
        context = ExecutionContext(
            run_id="test-secrets",
            manifest=basic_manifest,
            secrets={"SECRET_KEY": "super_secret_value"},
        )

        result = await local_provider.execute(context)

        assert result.status == "success"
        assert "super_secret_value" in result.stdout

    @pytest.mark.asyncio
    async def test_execute_timeout(self, local_provider, basic_manifest):
        """Test execution timeout."""
        basic_manifest.task.entrypoint = "sleep"
        basic_manifest.task.entrypoint_args = ["10"]
        basic_manifest.runtime.timeout = timedelta(seconds=1)
        context = ExecutionContext(
            run_id="test-timeout",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        assert result.status == "timeout"
        assert result.exit_code == -1

    @pytest.mark.asyncio
    async def test_execute_captures_stderr(self, local_provider, basic_manifest):
        """Test that stderr is captured."""
        basic_manifest.task.entrypoint = "sh"
        basic_manifest.task.entrypoint_args = ["-c", "echo error >&2"]
        context = ExecutionContext(
            run_id="test-stderr",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        assert "error" in result.stderr

    @pytest.mark.asyncio
    async def test_execute_records_metrics(self, local_provider, basic_context):
        """Test that execution records metrics."""
        result = await local_provider.execute(basic_context)

        assert "duration_ms" in result.metrics
        assert result.metrics["duration_ms"] > 0
        assert result.started_at is not None
        assert result.completed_at is not None


class TestLocalProviderGates:
    """Test LocalProvider quality gate execution."""

    @pytest.mark.asyncio
    async def test_execute_with_passing_gate(self, local_provider, basic_manifest):
        """Test execution with passing quality gate."""
        basic_manifest.gates = [
            GateSpec(
                name="test-gate",
                command="true",  # Always succeeds
                timeout=timedelta(seconds=10),
            )
        ]
        context = ExecutionContext(
            run_id="test-gates",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        assert result.status == "success"
        assert result.metrics["gates_run"] == 1
        assert result.metrics["gates_passed"] == 1

    @pytest.mark.asyncio
    async def test_execute_with_failing_blocking_gate(self, local_provider, basic_manifest):
        """Test execution with failing blocking gate."""
        basic_manifest.gates = [
            GateSpec(
                name="failing-gate",
                command="false",  # Always fails
                blocking=True,
                timeout=timedelta(seconds=10),
            )
        ]
        context = ExecutionContext(
            run_id="test-failing-gate",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        # Gate failure should cause overall failure
        assert result.status == "failed"
        assert result.metrics["gates_passed"] == 0

    @pytest.mark.asyncio
    async def test_execute_with_failing_nonblocking_gate(self, local_provider, basic_manifest):
        """Test execution with failing non-blocking gate."""
        basic_manifest.gates = [
            GateSpec(
                name="nonblocking-gate",
                command="false",
                blocking=False,
                timeout=timedelta(seconds=10),
            ),
            GateSpec(
                name="passing-gate",
                command="true",
                blocking=True,
                timeout=timedelta(seconds=10),
            ),
        ]
        context = ExecutionContext(
            run_id="test-nonblocking",
            manifest=basic_manifest,
        )

        result = await local_provider.execute(context)

        # Non-blocking gate failure shouldn't prevent other gates
        assert result.metrics["gates_run"] == 2
        assert result.metrics["gates_passed"] == 1

    @pytest.mark.asyncio
    async def test_gate_with_pattern_matching(self, local_provider, basic_manifest, temp_dir):
        """Test gate with pass/fail pattern matching."""
        basic_manifest.gates = [
            GateSpec(
                name="pattern-gate",
                command="echo 'All tests passed'",
                pass_pattern=r"tests passed",
                timeout=timedelta(seconds=10),
            )
        ]
        context = ExecutionContext(
            run_id="test-pattern",
            manifest=basic_manifest,
            working_dir=temp_dir,
        )

        result = await local_provider.execute(context)

        assert result.status == "success"


class TestLocalProviderHealthCheck:
    """Test LocalProvider health check."""

    @pytest.mark.asyncio
    async def test_health_check(self, local_provider):
        """Test health check returns True."""
        healthy = await local_provider.health_check()

        assert healthy is True


class TestLocalProviderCancel:
    """Test LocalProvider cancellation."""

    @pytest.mark.asyncio
    async def test_cancel_nonexistent(self, local_provider, basic_context):
        """Test cancelling nonexistent run."""
        cancelled = await local_provider.cancel(basic_context)

        assert cancelled is False


class TestLocalProviderSandbox:
    """Test LocalProvider sandbox functionality."""

    @pytest.mark.asyncio
    async def test_create_sandbox(self, temp_dir):
        """Test creating a sandbox/workcell."""
        provider = LocalProvider({
            "working_dir": str(temp_dir),
            "workcell_base": str(temp_dir / "workcells"),
        })
        manifest = ToolchainManifest(
            toolchain="test",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        context = ExecutionContext(
            run_id="sandbox-test",
            manifest=manifest,
        )

        sandbox_id = await provider.create_sandbox(context)

        assert sandbox_id == "sandbox-test"
        assert (temp_dir / "workcells" / "sandbox-test").exists()

    @pytest.mark.asyncio
    async def test_destroy_sandbox(self, temp_dir):
        """Test destroying a sandbox."""
        provider = LocalProvider({
            "working_dir": str(temp_dir),
            "workcell_base": str(temp_dir / "workcells"),
        })
        manifest = ToolchainManifest(
            toolchain="test",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )
        context = ExecutionContext(
            run_id="destroy-test",
            manifest=manifest,
        )

        # Create sandbox
        sandbox_id = await provider.create_sandbox(context)
        sandbox_path = temp_dir / "workcells" / sandbox_id

        assert sandbox_path.exists()

        # Destroy sandbox
        await provider.destroy_sandbox(sandbox_id)

        assert not sandbox_path.exists()


class TestLocalProviderWithWorkcells:
    """Test LocalProvider with workcell isolation enabled."""

    @pytest.mark.asyncio
    async def test_execute_with_workcells(self, temp_dir, basic_manifest):
        """Test execution with workcell isolation."""
        provider = LocalProvider({
            "working_dir": str(temp_dir),
            "use_workcells": True,
            "workcell_base": str(temp_dir / "workcells"),
            "persist_workcells": False,
        })
        context = ExecutionContext(
            run_id="workcell-test",
            manifest=basic_manifest,
        )

        result = await provider.execute(context)

        assert result.status == "success"
        # Workcell should be cleaned up (persist_workcells=False)
        workcell_path = temp_dir / "workcells" / "workcell-test"
        assert not workcell_path.exists()

    @pytest.mark.asyncio
    async def test_execute_with_persistent_workcells(self, temp_dir, basic_manifest):
        """Test execution with persistent workcells."""
        provider = LocalProvider({
            "working_dir": str(temp_dir),
            "use_workcells": True,
            "workcell_base": str(temp_dir / "workcells"),
            "persist_workcells": True,
        })
        context = ExecutionContext(
            run_id="persist-test",
            manifest=basic_manifest,
        )

        result = await provider.execute(context)

        assert result.status == "success"
        # Workcell should still exist
        workcell_path = temp_dir / "workcells" / "persist-test"
        assert workcell_path.exists()


class TestLocalProviderToolchainCommand:
    """Test toolchain command mapping."""

    def test_get_toolchain_command_claude(self, local_provider):
        """Test command for claude toolchain."""
        manifest = ToolchainManifest(
            toolchain="claude",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )

        cmd = local_provider._get_toolchain_command(manifest)

        assert cmd == "claude-code"

    def test_get_toolchain_command_codex(self, local_provider):
        """Test command for codex toolchain."""
        manifest = ToolchainManifest(
            toolchain="codex",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )

        cmd = local_provider._get_toolchain_command(manifest)

        assert cmd == "codex"

    def test_get_toolchain_command_unknown(self, local_provider):
        """Test command for unknown toolchain uses name as-is."""
        manifest = ToolchainManifest(
            toolchain="custom-tool",
            task=TaskSpec(issue_id="TEST", title="Test"),
        )

        cmd = local_provider._get_toolchain_command(manifest)

        assert cmd == "custom-tool"


class TestLocalProviderProof:
    """Test execution proof generation."""

    @pytest.mark.asyncio
    async def test_proof_generation(self, local_provider, basic_context):
        """Test that execution generates proof."""
        result = await local_provider.execute(basic_context)

        assert result.proof is not None
        assert result.proof["provider"] == "local"
        assert result.proof["manifest_id"] == basic_context.manifest.manifest_id
        assert "completed_at" in result.proof
