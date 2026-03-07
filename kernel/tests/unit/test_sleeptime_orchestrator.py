"""
Unit tests for sleeptime orchestrator.

Tests SleeptimeState, trigger conditions, and consolidation flow.
"""

from __future__ import annotations

import json
import time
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


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def tmp_repo(tmp_path: Path) -> Path:
    """Create a minimal repo structure."""
    (tmp_path / ".cyntra" / "runs").mkdir(parents=True)
    (tmp_path / ".cyntra" / "sleeptime").mkdir(parents=True)
    (tmp_path / ".cyntra" / "learned_context").mkdir(parents=True)
    (tmp_path / ".cyntra" / "rollouts").mkdir(parents=True)
    (tmp_path / ".cyntra" / "logs" / "psn").mkdir(parents=True)
    return tmp_path


@pytest.fixture
def mock_config(tmp_path: Path) -> SleeptimeConfig:
    """Create a test config with short timeouts."""
    return SleeptimeConfig(
        enabled=True,
        triggers=SleeptimeTriggers(
            on_workcell_complete=5,
            on_idle_seconds=10,
            on_failure_streak=3,
        ),
        blocks=SleeptimeBlocks(
            max_size=8000,
            history_versions=10,
        ),
        kernelgen=KernelgenConfig(
            enabled=True,
            catalog_check_interval_seconds=3600,
            metrics_check_interval_seconds=3600,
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
def mock_runs_dir(tmp_repo: Path) -> Path:
    """Create sample run manifests."""
    runs_dir = tmp_repo / ".cyntra" / "runs"
    for i in range(10):
        run_dir = runs_dir / f"run_{i:03d}"
        run_dir.mkdir()
        manifest = {
            "run_id": f"run_{i:03d}",
            "started_at": f"2024-01-{i + 1:02d}T00:00:00Z",
            "duration_ms": 1000 + i * 100,
            "outcome": "success" if i % 3 else "failure",
            "toolchain": "claude",
        }
        (run_dir / "manifest.json").write_text(json.dumps(manifest))
    return runs_dir


@pytest.fixture
def mock_skill_runner() -> MagicMock:
    """Stub SkillRunner that returns canned outputs."""
    runner = MagicMock()

    def run_side_effect(skill_name: str, **kwargs: Any) -> MagicMock:
        result = MagicMock()
        if "history-ingester" in skill_name:
            result.output = {
                "run_summaries": [{"run_id": f"run_{i}"} for i in range(5)],
                "watermark": datetime.now(UTC).isoformat(),
            }
        elif "pattern-distiller" in skill_name:
            result.output = {
                "patterns": [{"name": "test_pattern", "confidence": 0.8}],
                "anti_patterns": [],
            }
        elif "trap-detector" in skill_name:
            result.output = {"traps": []}
        elif "psn-skill-canary" in skill_name:
            result.output = {"skipped": True}
        elif "psn-backlog-builder" in skill_name:
            result.output = {"issues_created": []}
        else:
            result.output = {}
        return result

    runner.run.side_effect = run_side_effect
    return runner


# ---------------------------------------------------------------------------
# SleeptimeState Tests
# ---------------------------------------------------------------------------


class TestSleeptimeState:
    """Tests for SleeptimeState persistence."""

    def test_load_missing_file_returns_default(self, tmp_path: Path) -> None:
        """Loading from non-existent path returns default state."""
        state = SleeptimeState.load(tmp_path / "missing.json")

        assert state.last_run_timestamp == ""
        assert state.completions_since_last_run == 0
        assert state.consecutive_failures == 0
        assert state.total_consolidations == 0

    def test_load_corrupt_json_returns_default(self, tmp_path: Path) -> None:
        """Loading corrupt JSON returns default state."""
        corrupt_path = tmp_path / "corrupt.json"
        corrupt_path.write_text("{ not valid json }")

        state = SleeptimeState.load(corrupt_path)

        assert state.last_run_timestamp == ""
        assert state.completions_since_last_run == 0

    def test_save_creates_parent_dirs(self, tmp_path: Path) -> None:
        """Save creates parent directories if they don't exist."""
        state = SleeptimeState(
            last_run_timestamp="2024-01-15T10:00:00Z",
            completions_since_last_run=5,
        )
        save_path = tmp_path / "nested" / "deep" / "state.json"

        state.save(save_path)

        assert save_path.exists()
        loaded = json.loads(save_path.read_text())
        assert loaded["completions_since_last_run"] == 5

    def test_roundtrip_preserves_all_fields(self, tmp_path: Path) -> None:
        """Save and load preserves all state fields."""
        original = SleeptimeState(
            last_run_timestamp="2024-01-15T10:00:00+00:00",
            completions_since_last_run=7,
            consecutive_failures=2,
            total_consolidations=15,
            last_patterns_count=42,
            last_traps_count=3,
            kernelgen_last_catalog_check="2024-01-14T00:00:00+00:00",
            kernelgen_last_metrics_check="2024-01-13T00:00:00+00:00",
            kernelgen_last_etag="abc123",
            kernelgen_last_modified="2024-01-12",
            kernelgen_pending_catalog_update=True,
            kernelgen_pending_metrics_check=False,
        )
        save_path = tmp_path / "state.json"

        original.save(save_path)
        loaded = SleeptimeState.load(save_path)

        assert loaded.last_run_timestamp == original.last_run_timestamp
        assert loaded.completions_since_last_run == original.completions_since_last_run
        assert loaded.consecutive_failures == original.consecutive_failures
        assert loaded.total_consolidations == original.total_consolidations
        assert loaded.last_patterns_count == original.last_patterns_count
        assert loaded.last_traps_count == original.last_traps_count
        assert loaded.kernelgen_last_catalog_check == original.kernelgen_last_catalog_check
        assert loaded.kernelgen_pending_catalog_update == original.kernelgen_pending_catalog_update

    def test_load_ignores_unknown_fields(self, tmp_path: Path) -> None:
        """Loading state ignores unknown fields gracefully."""
        state_path = tmp_path / "state.json"
        data = {
            "last_run_timestamp": "2024-01-15T10:00:00Z",
            "completions_since_last_run": 5,
            "unknown_future_field": "should be ignored",
        }
        state_path.write_text(json.dumps(data))

        state = SleeptimeState.load(state_path)

        assert state.completions_since_last_run == 5
        assert not hasattr(state, "unknown_future_field")


# ---------------------------------------------------------------------------
# ShouldTrigger Tests
# ---------------------------------------------------------------------------


class TestShouldTrigger:
    """Tests for consolidation trigger conditions."""

    def test_disabled_returns_false(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Disabled config never triggers."""
        mock_config.enabled = False
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        assert orchestrator.should_trigger() is False

    def test_completion_count_triggers(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Triggers when completion count reaches threshold."""
        mock_config.kernelgen.enabled = False  # Disable to test only completions
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.completions_since_last_run = 4

        assert orchestrator.should_trigger() is False

        orchestrator.state.completions_since_last_run = 5
        assert orchestrator.should_trigger() is True

    def test_failure_streak_triggers(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Triggers when consecutive failures reach threshold."""
        mock_config.kernelgen.enabled = False  # Disable to test only failures
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.consecutive_failures = 2

        assert orchestrator.should_trigger() is False

        orchestrator.state.consecutive_failures = 3
        assert orchestrator.should_trigger() is True

    def test_idle_time_triggers(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Triggers after idle timeout."""
        mock_config.kernelgen.enabled = False  # Disable to test only idle
        mock_config.triggers.on_idle_seconds = 1
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        # Just created, not idle long enough
        assert orchestrator.should_trigger() is False

        # Simulate time passing
        orchestrator._last_activity = time.monotonic() - 2

        assert orchestrator.should_trigger() is True

    def test_kernelgen_catalog_triggers(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Triggers when pending catalog update is set."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.kernelgen_pending_catalog_update = True

        assert orchestrator.should_trigger() is True

    def test_kernelgen_metrics_triggers(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Triggers when pending metrics check is set."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.kernelgen_pending_metrics_check = True

        assert orchestrator.should_trigger() is True

    def test_kernelgen_disabled_does_not_trigger(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Disabled kernelgen config doesn't trigger on pending flags."""
        mock_config.kernelgen.enabled = False
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.kernelgen_pending_catalog_update = True

        # Should not trigger on kernelgen flags when disabled
        assert orchestrator.should_trigger() is False


# ---------------------------------------------------------------------------
# Consolidate Tests
# ---------------------------------------------------------------------------


class TestConsolidate:
    """Tests for the consolidation pipeline."""

    def test_skips_pattern_extraction_when_few_runs(
        self,
        tmp_repo: Path,
        mock_config: SleeptimeConfig,
        mock_skill_runner: MagicMock,
    ) -> None:
        """Skips pattern distillation when not enough runs processed."""
        mock_config.min_runs_for_patterns = 10

        # Return only 2 runs
        def limited_ingest(*args: Any, **kwargs: Any) -> MagicMock:
            result = MagicMock()
            if "history-ingester" in args[0]:
                result.output = {
                    "run_summaries": [{"run_id": "run_0"}, {"run_id": "run_1"}],
                }
            elif "psn-skill-canary" in args[0]:
                result.output = {"skipped": True}
            elif "psn-backlog-builder" in args[0]:
                result.output = {"issues_created": []}
            else:
                result.output = {}
            return result

        mock_skill_runner.run.side_effect = limited_ingest

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
                result = orchestrator.consolidate()

        assert result.success is True
        assert result.runs_processed == 2
        # Pattern distiller should not have been called
        call_names = [call[0][0] for call in mock_skill_runner.run.call_args_list]
        assert not any("pattern-distiller" in name for name in call_names)

    def test_writes_memory_blocks_on_success(
        self,
        tmp_repo: Path,
        mock_config: SleeptimeConfig,
        mock_skill_runner: MagicMock,
    ) -> None:
        """Writes memory blocks when patterns are found."""
        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
                result = orchestrator.consolidate()

        assert result.success is True
        assert result.runs_processed == 5
        assert result.patterns_found == 1
        assert "successful_patterns" in result.blocks_updated

    def test_returns_error_result_on_exception(
        self,
        tmp_repo: Path,
        mock_config: SleeptimeConfig,
    ) -> None:
        """Returns error result when pipeline fails."""
        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            side_effect=RuntimeError("Test error"),
        ):
            orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
            result = orchestrator.consolidate()

        assert result.success is False
        assert "Test error" in (result.error or "")
        assert result.duration_ms > 0

    def test_updates_state_after_success(
        self,
        tmp_repo: Path,
        mock_config: SleeptimeConfig,
        mock_skill_runner: MagicMock,
    ) -> None:
        """State is updated after successful consolidation."""
        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
                orchestrator.state.completions_since_last_run = 10
                orchestrator.state.consecutive_failures = 5
                orchestrator.state.total_consolidations = 3

                result = orchestrator.consolidate()

        assert result.success is True
        assert orchestrator.state.completions_since_last_run == 0
        assert orchestrator.state.consecutive_failures == 0
        assert orchestrator.state.total_consolidations == 4
        assert orchestrator.state.last_run_timestamp != ""


# ---------------------------------------------------------------------------
# KernelGen Check Due Tests
# ---------------------------------------------------------------------------


class TestKernelgenCheckDue:
    """Tests for _kernelgen_check_due helper."""

    def test_returns_true_when_empty_timestamp(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Returns True when last_check is empty."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        assert orchestrator._kernelgen_check_due("", 3600) is True

    def test_returns_true_when_whitespace_timestamp(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Returns True when last_check is whitespace."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        assert orchestrator._kernelgen_check_due("   ", 3600) is True

    def test_returns_false_when_interval_zero(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Returns False when interval is zero or negative."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        assert orchestrator._kernelgen_check_due("2024-01-01T00:00:00Z", 0) is False
        assert orchestrator._kernelgen_check_due("2024-01-01T00:00:00Z", -1) is False

    def test_returns_true_when_interval_exceeded(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Returns True when interval has passed."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        old_timestamp = (datetime.now(UTC) - timedelta(hours=2)).isoformat()

        assert orchestrator._kernelgen_check_due(old_timestamp, 3600) is True

    def test_returns_false_when_within_interval(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Returns False when still within interval."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        recent_timestamp = (datetime.now(UTC) - timedelta(minutes=30)).isoformat()

        assert orchestrator._kernelgen_check_due(recent_timestamp, 3600) is False

    def test_handles_z_suffix(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Handles timestamps with Z suffix."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        old_timestamp = "2020-01-01T00:00:00Z"

        assert orchestrator._kernelgen_check_due(old_timestamp, 3600) is True

    def test_handles_invalid_timestamp(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Returns True for invalid timestamp format."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        assert orchestrator._kernelgen_check_due("not-a-timestamp", 3600) is True


# ---------------------------------------------------------------------------
# Evolution Input Contract Tests
# ---------------------------------------------------------------------------


class TestEvolutionInputContract:
    """Tests for sleeptime prompt-evolution skill wiring."""

    def test_collect_failed_rollout_inputs_filters_passed(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Only failed rollouts should be collected for reflection."""
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        failed_dir = tmp_repo / ".cyntra" / "archives" / "wc-failed"
        failed_dir.mkdir(parents=True)
        (failed_dir / "rollout.json").write_text(
            json.dumps(
                {
                    "policy": {"prompt_genome_id": "genome-a"},
                    "outcomes": {"verification": {"all_passed": False}},
                }
            )
        )

        passed_dir = tmp_repo / ".cyntra" / "archives" / "wc-passed"
        passed_dir.mkdir(parents=True)
        (passed_dir / "rollout.json").write_text(
            json.dumps(
                {
                    "policy": {"prompt_genome_id": "genome-b"},
                    "outcomes": {"verification": {"all_passed": True}},
                }
            )
        )

        rollout_paths, genome_id = orchestrator._collect_failed_rollout_inputs(max_rollouts=10)

        assert len(rollout_paths) == 1
        assert "wc-failed" in rollout_paths[0]
        assert genome_id == "genome-a"

    def test_try_run_evolution_uses_schema_compatible_inputs(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Evolution should call skills with declared input keys."""
        mock_config.evolution.enabled = True
        mock_config.evolution.consolidation_threshold = 1
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.consolidations_since_last_evolution = 1
        orchestrator.state.save(orchestrator.state_path)

        rollout_dir = tmp_repo / ".cyntra" / "archives" / "wc-failed"
        rollout_dir.mkdir(parents=True)
        (rollout_dir / "rollout.json").write_text(
            json.dumps(
                {
                    "policy": {"prompt_genome_id": "genome-test"},
                    "outcomes": {"verification": {"all_passed": False}},
                }
            )
        )

        genome_path = tmp_repo / "prompts" / "code" / "codex" / "genome-test.yaml"
        genome_path.parent.mkdir(parents=True)
        genome_path.write_text(
            "\n".join(
                [
                    "genome_id: genome-test",
                    "system_prompt: test",
                    "instruction_blocks: []",
                    "tool_use_rules: []",
                ]
            )
            + "\n"
        )

        captured_calls: list[tuple[str, dict[str, Any]]] = []

        def run_side_effect(skill_name: str, **kwargs: Any) -> MagicMock:
            captured_calls.append((skill_name, dict(kwargs.get("inputs") or {})))
            result = MagicMock()
            result.success = True
            if skill_name == "evolution:rollout-reflector":
                result.output = {"success": True, "patches": [{"target": "system_prompt"}]}
            elif skill_name == "evolution:genome-mutator":
                result.output = {"success": True, "genome_id": "mutated-genome"}
            elif skill_name == "evolution:pareto-frontier-updater":
                result.output = {"success": True, "frontier_size": 1}
            else:
                result.output = {"success": True}
            return result

        mock_skill_runner = MagicMock()
        mock_skill_runner.run.side_effect = run_side_effect

        with patch(
            "cyntra.domain.skills.runner.SkillRunner",
            return_value=mock_skill_runner,
        ):
            with patch("cyntra.domain.skills.trace.TraceRecorder"):
                orchestrator._try_run_evolution()

        call_map = {name: inputs for name, inputs in captured_calls}

        reflector_inputs = call_map["evolution:rollout-reflector"]
        assert set(reflector_inputs.keys()) == {"rollout_paths", "genome_id", "reflection_depth"}
        assert "rollouts_dir" not in reflector_inputs
        assert "depth" not in reflector_inputs
        assert "max_rollouts" not in reflector_inputs

        mutator_inputs = call_map["evolution:genome-mutator"]
        assert set(mutator_inputs.keys()) == {
            "genome_path",
            "mutation_type",
            "mutation_spec",
            "output_path",
        }
        assert "reflections" not in mutator_inputs
        assert "prompts_dir" not in mutator_inputs
        assert "max_mutations" not in mutator_inputs

        pareto_inputs = call_map["evolution:pareto-frontier-updater"]
        assert set(pareto_inputs.keys()) == {"frontier_path", "new_genomes"}
        assert "mutations" not in pareto_inputs

        assert orchestrator.state.consolidations_since_last_evolution == 0


# ---------------------------------------------------------------------------
# ConsolidationResult Tests
# ---------------------------------------------------------------------------


class TestConsolidationResult:
    """Tests for ConsolidationResult dataclass."""

    def test_to_dict_includes_all_fields(self) -> None:
        """to_dict includes all result fields."""
        result = ConsolidationResult(
            success=True,
            runs_processed=10,
            patterns_found=5,
            anti_patterns_found=2,
            traps_found=1,
            blocks_updated=["patterns", "traps"],
            duration_ms=1500,
            error=None,
        )

        d = result.to_dict()

        assert d["success"] is True
        assert d["runs_processed"] == 10
        assert d["patterns_found"] == 5
        assert d["anti_patterns_found"] == 2
        assert d["traps_found"] == 1
        assert d["blocks_updated"] == ["patterns", "traps"]
        assert d["duration_ms"] == 1500
        assert d["error"] is None

    def test_to_dict_with_error(self) -> None:
        """to_dict preserves error message."""
        result = ConsolidationResult(
            success=False,
            duration_ms=100,
            error="Something went wrong",
        )

        d = result.to_dict()

        assert d["success"] is False
        assert d["error"] == "Something went wrong"


# ---------------------------------------------------------------------------
# OnWorkcellComplete Tests
# ---------------------------------------------------------------------------


class TestOnWorkcellComplete:
    """Tests for on_workcell_complete callback."""

    def test_increments_completion_count(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Increments completion counter on success."""
        mock_config.triggers.on_workcell_complete = 100  # High threshold
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        assert orchestrator.state.completions_since_last_run == 0

        orchestrator.on_workcell_complete(success=True)

        assert orchestrator.state.completions_since_last_run == 1

    def test_resets_failure_count_on_success(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Resets consecutive failures on success."""
        mock_config.triggers.on_workcell_complete = 100
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)
        orchestrator.state.consecutive_failures = 5

        orchestrator.on_workcell_complete(success=True)

        assert orchestrator.state.consecutive_failures == 0

    def test_increments_failure_count_on_failure(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """Increments consecutive failures on failure."""
        mock_config.triggers.on_workcell_complete = 100
        mock_config.triggers.on_failure_streak = 100
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        orchestrator.on_workcell_complete(success=False)
        orchestrator.on_workcell_complete(success=False)

        assert orchestrator.state.consecutive_failures == 2

    def test_persists_state(
        self, tmp_repo: Path, mock_config: SleeptimeConfig
    ) -> None:
        """State is persisted to disk after callback."""
        mock_config.triggers.on_workcell_complete = 100
        orchestrator = SleeptimeOrchestrator(mock_config, tmp_repo)

        orchestrator.on_workcell_complete(success=True)

        # Reload from disk
        loaded = SleeptimeState.load(orchestrator.state_path)
        assert loaded.completions_since_last_run == 1
