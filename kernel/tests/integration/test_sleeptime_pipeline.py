"""
Integration tests for the sleeptime consolidation pipeline.

Tests the full pipeline: ingest -> distill -> write.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import pytest

from cyntra.cognition.sleeptime.config import (
    KernelgenConfig,
    SleeptimeBlocks,
    SleeptimeConfig,
    SleeptimeTriggers,
)
from cyntra.cognition.sleeptime.orchestrator import (
    ConsolidationResult,
    SleeptimeOrchestrator,
    SleeptimeState,
)


@pytest.fixture
def populated_runs_dir(tmp_path: Path) -> Path:
    """Create 10 mock runs with varied outcomes."""
    runs_dir = tmp_path / ".cyntra" / "runs"
    runs_dir.mkdir(parents=True)

    for i in range(10):
        run_dir = runs_dir / f"run_{i:03d}"
        run_dir.mkdir()

        # Determine outcome (mix of success/failure)
        outcome = "success" if i % 3 else "failure"
        started_at = (datetime.now(UTC) - timedelta(hours=10 - i)).isoformat()

        manifest = {
            "run_id": f"run_{i:03d}",
            "started_at": started_at,
            "duration_ms": 1000 + i * 100,
            "outcome": outcome,
            "toolchain": "claude" if i % 2 else "codex",
            "genome_id": f"genome_{i % 3}",
        }
        (run_dir / "manifest.json").write_text(json.dumps(manifest))

        # Add tool logs
        tools_log = []
        for j in range(3):
            tools_log.append({
                "tool": ["Read", "Edit", "Bash", "Write"][j % 4],
                "timestamp": started_at,
                "duration_ms": 100 + j * 50,
                "success": True,
            })
        (run_dir / "tools.jsonl").write_text(
            "\n".join(json.dumps(t) for t in tools_log)
        )

        # Add gate results for some runs
        if outcome == "success":
            (run_dir / "gates.json").write_text(
                json.dumps({"pytest": True, "mypy": True, "ruff": True})
            )
        else:
            (run_dir / "gates.json").write_text(
                json.dumps({"pytest": False, "mypy": True})
            )
            (run_dir / "error.txt").write_text(
                f"Test failure in test_example.py:42\nAssertionError: expected True"
            )

    return tmp_path


@pytest.fixture
def integration_config(tmp_path: Path) -> SleeptimeConfig:
    """Config for integration testing."""
    return SleeptimeConfig(
        enabled=True,
        triggers=SleeptimeTriggers(
            on_workcell_complete=5,
            on_idle_seconds=300,
            on_failure_streak=3,
        ),
        blocks=SleeptimeBlocks(
            max_size=8000,
            history_versions=10,
        ),
        kernelgen=KernelgenConfig(
            enabled=False,  # Disable for integration test
        ),
        learned_context_dir=Path(".cyntra/learned_context"),
        sleeptime_state_dir=Path(".cyntra/sleeptime"),
        runs_dir=Path(".cyntra/runs"),
        rollouts_dir=Path(".cyntra/rollouts"),
        max_runs_per_batch=20,
        min_runs_for_patterns=3,
        pattern_min_frequency=2,
    )


@pytest.fixture
def mock_skill_runner() -> MagicMock:
    """Stub SkillRunner that simulates realistic pipeline behavior."""
    runner = MagicMock()

    def run_side_effect(skill_name: str, **kwargs: Any) -> MagicMock:
        result = MagicMock()
        inputs = kwargs.get("inputs", {})

        if "history-ingester" in skill_name:
            # Simulate ingested run summaries
            result.output = {
                "run_summaries": [
                    {
                        "run_id": f"run_{i:03d}",
                        "outcome": "success" if i % 3 else "failure",
                        "toolchain": "claude",
                        "tool_sequence": ["Read", "Edit", "Bash"],
                        "duration_ms": 1000 + i * 100,
                    }
                    for i in range(7)
                ],
                "watermark": datetime.now(UTC).isoformat(),
            }
        elif "pattern-distiller" in skill_name:
            # Simulate pattern extraction
            run_summaries = inputs.get("run_summaries", [])
            result.output = {
                "patterns": [
                    {
                        "name": "read_edit_bash_sequence",
                        "confidence": 0.85,
                        "frequency": 5,
                        "tool_chain": ["Read", "Edit", "Bash"],
                    },
                    {
                        "name": "successful_gate_pattern",
                        "confidence": 0.72,
                        "frequency": 4,
                        "context": "pytest passes after Bash",
                    },
                ],
                "anti_patterns": [
                    {
                        "name": "edit_without_read",
                        "confidence": 0.65,
                        "frequency": 2,
                    },
                ],
            }
        elif "trap-detector" in skill_name:
            # Simulate trap detection
            result.output = {
                "traps": [
                    {
                        "state_id": "stuck_loop_abc123",
                        "trap_type": "oscillation",
                        "severity": "warning",
                        "message": "Repeated read-edit-read pattern without progress",
                    },
                ],
            }
        elif "memory-block-writer" in skill_name:
            # Simulate block writing
            block_name = inputs.get("block_name", "unknown")
            result.output = {
                "success": True,
                "block_name": block_name,
                "bytes_written": 500,
            }
        elif "psn-skill-canary" in skill_name:
            result.output = {"skipped": True}
        elif "psn-backlog-builder" in skill_name:
            result.output = {"issues_created": []}
        else:
            result.output = {}

        return result

    runner.run.side_effect = run_side_effect
    return runner


class TestSleeptimePipeline:
    """Integration test: ingest -> distill -> write."""

    def test_full_pipeline(
        self,
        populated_runs_dir: Path,
        integration_config: SleeptimeConfig,
        mock_skill_runner: MagicMock,
    ) -> None:
        """Run complete consolidation and verify outputs."""
        # Setup directories
        (populated_runs_dir / ".cyntra" / "sleeptime").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "learned_context").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "rollouts").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "logs" / "psn").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "dynamics").mkdir(parents=True, exist_ok=True)

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(integration_config, populated_runs_dir)
                result = orchestrator.consolidate()

        assert result.success is True
        assert result.runs_processed >= 3
        assert result.patterns_found >= 1
        assert result.traps_found >= 1
        assert len(result.blocks_updated) >= 1
        assert result.duration_ms >= 0  # May be 0 on fast systems with mocking

        # Verify state was updated
        state_path = populated_runs_dir / ".cyntra" / "sleeptime" / "state.json"
        assert state_path.exists()

        loaded_state = SleeptimeState.load(state_path)
        assert loaded_state.total_consolidations == 1
        assert loaded_state.last_run_timestamp != ""
        assert loaded_state.last_patterns_count >= 1

    def test_pipeline_skips_when_few_runs(
        self,
        populated_runs_dir: Path,
        integration_config: SleeptimeConfig,
    ) -> None:
        """Pipeline skips pattern extraction when not enough runs."""
        integration_config.min_runs_for_patterns = 100  # High threshold

        # Setup directories
        (populated_runs_dir / ".cyntra" / "sleeptime").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "learned_context").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "rollouts").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "logs" / "psn").mkdir(parents=True, exist_ok=True)

        # Runner that returns few runs
        runner = MagicMock()

        def limited_run(*args: Any, **kwargs: Any) -> MagicMock:
            result = MagicMock()
            if "history-ingester" in args[0]:
                result.output = {
                    "run_summaries": [{"run_id": "run_001"}],
                    "watermark": datetime.now(UTC).isoformat(),
                }
            elif "psn-skill-canary" in args[0]:
                result.output = {"skipped": True}
            elif "psn-backlog-builder" in args[0]:
                result.output = {"issues_created": []}
            else:
                result.output = {}
            return result

        runner.run.side_effect = limited_run

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(integration_config, populated_runs_dir)
                result = orchestrator.consolidate()

        assert result.success is True
        assert result.runs_processed == 1
        assert result.patterns_found == 0
        assert result.traps_found == 0

        # Pattern-distiller should not have been called
        call_names = [call[0][0] for call in runner.run.call_args_list]
        assert not any("pattern-distiller" in name for name in call_names)

    def test_pipeline_handles_skill_failures_gracefully(
        self,
        populated_runs_dir: Path,
        integration_config: SleeptimeConfig,
    ) -> None:
        """Pipeline continues even when individual skills fail."""
        # Setup directories
        (populated_runs_dir / ".cyntra" / "sleeptime").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "learned_context").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "rollouts").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "logs" / "psn").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "dynamics").mkdir(parents=True, exist_ok=True)

        runner = MagicMock()
        call_count = [0]

        def flaky_run(skill_name: str, **kwargs: Any) -> MagicMock:
            result = MagicMock()
            call_count[0] += 1

            if "history-ingester" in skill_name:
                result.output = {
                    "run_summaries": [{"run_id": f"run_{i}"} for i in range(5)],
                    "watermark": datetime.now(UTC).isoformat(),
                }
            elif "pattern-distiller" in skill_name:
                # Simulate failure - empty output
                result.output = {}
            elif "trap-detector" in skill_name:
                result.output = {"traps": []}
            elif "psn-skill-canary" in skill_name:
                result.output = {"skipped": True}
            elif "psn-backlog-builder" in skill_name:
                result.output = {"issues_created": []}
            else:
                result.output = {}
            return result

        runner.run.side_effect = flaky_run

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(integration_config, populated_runs_dir)
                result = orchestrator.consolidate()

        # Pipeline should still complete successfully
        assert result.success is True
        assert result.runs_processed == 5
        # Patterns may be 0 due to distiller failure
        assert result.patterns_found == 0

    def test_multiple_consolidation_runs(
        self,
        populated_runs_dir: Path,
        integration_config: SleeptimeConfig,
        mock_skill_runner: MagicMock,
    ) -> None:
        """Multiple consolidation runs update state correctly."""
        # Setup directories
        (populated_runs_dir / ".cyntra" / "sleeptime").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "learned_context").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "rollouts").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "logs" / "psn").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "dynamics").mkdir(parents=True, exist_ok=True)

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(integration_config, populated_runs_dir)

                # First consolidation
                result1 = orchestrator.consolidate()
                assert result1.success is True
                assert orchestrator.state.total_consolidations == 1

                # Simulate some workcell completions
                orchestrator.on_workcell_complete(success=True)
                orchestrator.on_workcell_complete(success=True)

                # Second consolidation
                result2 = orchestrator.consolidate()
                assert result2.success is True
                assert orchestrator.state.total_consolidations == 2

        # State should track both consolidations
        state_path = populated_runs_dir / ".cyntra" / "sleeptime" / "state.json"
        loaded_state = SleeptimeState.load(state_path)
        assert loaded_state.total_consolidations == 2

    def test_dynamics_report_updated(
        self,
        populated_runs_dir: Path,
        integration_config: SleeptimeConfig,
        mock_skill_runner: MagicMock,
    ) -> None:
        """Consolidation updates the dynamics report."""
        # Setup directories
        (populated_runs_dir / ".cyntra" / "sleeptime").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "learned_context").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "rollouts").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "logs" / "psn").mkdir(parents=True, exist_ok=True)
        (populated_runs_dir / ".cyntra" / "dynamics").mkdir(parents=True, exist_ok=True)

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(integration_config, populated_runs_dir)
                result = orchestrator.consolidate()

        assert result.success is True

        # Check dynamics report was updated
        report_path = populated_runs_dir / ".cyntra" / "dynamics" / "dynamics_report.json"
        assert report_path.exists()

        report = json.loads(report_path.read_text())
        assert "sleeptime" in report
        assert report["sleeptime"]["total_consolidations"] == 1
        assert report["sleeptime"]["patterns_found"] >= 1
