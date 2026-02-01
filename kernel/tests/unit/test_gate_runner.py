"""Tests for GateRunner parallel execution."""

import asyncio
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest

from cyntra.core.gates.runner import GateConfig, GateResult, GateRunner


@pytest.fixture
def gate_runner(tmp_path: Path) -> GateRunner:
    """Create a GateRunner with test configuration."""
    logs_dir = tmp_path / "logs"
    logs_dir.mkdir()
    return GateRunner(
        logs_dir=logs_dir,
        cwd=tmp_path,
        gates_config={
            "test": "echo test",
            "lint": "echo lint",
            "typecheck": "echo typecheck",
        },
    )


class TestParallelGateExecution:
    """Tests for parallel gate execution."""

    @pytest.mark.asyncio
    async def test_parallel_runs_all_gates_concurrently(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should run all gates in parallel."""
        gates = {
            "test": "echo test",
            "lint": "echo lint",
            "typecheck": "echo typecheck",
        }

        results = await gate_runner.run_all_gates(tmp_path, gates, parallel=True)

        assert len(results) == 3
        assert all(r.passed for r in results.values())
        assert set(results.keys()) == {"test", "lint", "typecheck"}

    @pytest.mark.asyncio
    async def test_parallel_handles_failures(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should handle failures in parallel mode."""
        gates = {
            "pass": "exit 0",
            "fail": "exit 1",
        }

        results = await gate_runner.run_all_gates(tmp_path, gates, parallel=True)

        assert len(results) == 2
        assert results["pass"].passed is True
        assert results["fail"].passed is False

    @pytest.mark.asyncio
    async def test_sequential_runs_gates_in_order(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should run gates sequentially when parallel=False."""
        gates = {
            "test": "echo test",
            "lint": "echo lint",
        }

        results = await gate_runner.run_all_gates(tmp_path, gates, parallel=False)

        assert len(results) == 2
        assert all(r.passed for r in results.values())

    @pytest.mark.asyncio
    async def test_parallel_handles_empty_gates(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should handle empty gate list."""
        results = await gate_runner.run_all_gates(tmp_path, {}, parallel=True)
        assert len(results) == 0

    @pytest.mark.asyncio
    async def test_parallel_with_gate_configs(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should work with GateConfig objects."""
        gates = [
            GateConfig(name="test", command="echo test", timeout=60),
            GateConfig(name="lint", command="echo lint", timeout=60),
        ]

        results = await gate_runner.run_all_gates(tmp_path, gates, parallel=True)

        assert len(results) == 2
        assert all(r.passed for r in results.values())

    @pytest.mark.asyncio
    async def test_parallel_handles_exception_in_task(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should handle exceptions from individual gate tasks."""
        # Patch run_gate_async to raise an exception for one gate
        original_run = gate_runner.run_gate_async

        async def mock_run(name: str, *args, **kwargs):
            if name == "fail_gate":
                raise RuntimeError("Test exception")
            return await original_run(name, *args, **kwargs)

        with patch.object(gate_runner, "run_gate_async", side_effect=mock_run):
            gates = [
                GateConfig(name="pass_gate", command="echo pass"),
                GateConfig(name="fail_gate", command="echo fail"),
            ]

            results = await gate_runner.run_all_gates(tmp_path, gates, parallel=True)

            # The failing gate should have a result indicating failure
            assert "fail_gate" in results
            assert results["fail_gate"].passed is False

    @pytest.mark.asyncio
    async def test_parallel_retries_on_failure(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should retry failed gates in parallel mode."""
        # Create a gate that fails first time, succeeds second time
        call_count = 0

        async def flaky_gate(*args, **kwargs):
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                return GateResult(
                    name="flaky",
                    passed=False,
                    exit_code=1,
                    duration_ms=100,
                )
            return GateResult(
                name="flaky",
                passed=True,
                exit_code=0,
                duration_ms=100,
            )

        with patch.object(gate_runner, "run_gate_async", side_effect=flaky_gate):
            gates = [GateConfig(name="flaky", command="echo flaky", retries=2)]

            results = await gate_runner.run_all_gates(tmp_path, gates, parallel=True)

            assert results["flaky"].passed is True
            assert results["flaky"].flaky_detected is True
            assert call_count == 2


class TestSequentialGateExecution:
    """Tests for sequential gate execution (default behavior)."""

    @pytest.mark.asyncio
    async def test_sequential_default(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should use sequential execution by default."""
        gates = {"test": "echo test"}

        # Default is parallel=False
        results = await gate_runner.run_all_gates(tmp_path, gates)

        assert len(results) == 1
        assert results["test"].passed is True

    @pytest.mark.asyncio
    async def test_sequential_retries_on_failure(
        self, gate_runner: GateRunner, tmp_path: Path
    ) -> None:
        """Should retry failed gates in sequential mode."""
        call_count = 0

        async def flaky_gate(*args, **kwargs):
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                return GateResult(
                    name="flaky",
                    passed=False,
                    exit_code=1,
                    duration_ms=100,
                )
            return GateResult(
                name="flaky",
                passed=True,
                exit_code=0,
                duration_ms=100,
            )

        with patch.object(gate_runner, "run_gate_async", side_effect=flaky_gate):
            gates = [GateConfig(name="flaky", command="echo flaky", retries=2)]

            results = await gate_runner.run_all_gates(tmp_path, gates, parallel=False)

            assert results["flaky"].passed is True
            assert results["flaky"].flaky_detected is True
