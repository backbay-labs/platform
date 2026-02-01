"""Tests for the autonomous playtest loop module."""

from __future__ import annotations

import asyncio
import json
import time
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from cyntra.eval.playtest.autonomous_loop import (
    AutonomousPlaytestLoop,
    LoopConfig,
    LoopMetrics,
    LoopState,
    PlateauDetector,
    TemporalDatasetPackager,
)


class TestLoopMetrics:
    """Tests for LoopMetrics dataclass."""

    def test_default_values(self):
        """Test default metric values."""
        metrics = LoopMetrics()

        assert metrics.total_episodes == 0
        assert metrics.total_frames == 0
        assert metrics.total_transitions == 0
        assert metrics.successful_episodes == 0
        assert metrics.failed_episodes == 0
        assert metrics.training_steps == 0
        assert metrics.current_loss == float("inf")
        assert metrics.best_loss == float("inf")
        assert metrics.loss_history == []
        assert metrics.coverage_ratio == 0.0
        assert metrics.exploration_diversity == 0.0
        assert metrics.plateau_count == 0
        assert metrics.policy_updates == 0

    def test_to_dict(self):
        """Test serialization to dict."""
        metrics = LoopMetrics(
            total_episodes=10,
            total_frames=500,
            successful_episodes=8,
            failed_episodes=2,
            current_loss=0.5,
            best_loss=0.3,
        )

        result = metrics.to_dict()

        assert result["total_episodes"] == 10
        assert result["total_frames"] == 500
        assert result["successful_episodes"] == 8
        assert result["failed_episodes"] == 2
        assert result["success_rate"] == 0.8
        assert result["current_loss"] == 0.5
        assert result["best_loss"] == 0.3
        assert "uptime_seconds" in result
        assert "frames_per_hour" in result

    def test_success_rate_zero_episodes(self):
        """Test success rate with zero episodes."""
        metrics = LoopMetrics()
        result = metrics.to_dict()
        assert result["success_rate"] == 0.0

    def test_frames_per_hour_short_duration(self):
        """Test frames per hour with very short duration."""
        metrics = LoopMetrics()
        metrics.start_time = time.time()  # Just started
        assert metrics.frames_per_hour == 0.0

    def test_frames_per_hour_calculation(self):
        """Test frames per hour calculation."""
        metrics = LoopMetrics()
        metrics.start_time = time.time() - 3600  # 1 hour ago
        metrics.total_frames = 36000

        # Should be approximately 36000 frames/hour
        assert 35000 < metrics.frames_per_hour < 37000

    def test_transitions_per_hour_calculation(self):
        """Test transitions per hour calculation."""
        metrics = LoopMetrics()
        metrics.start_time = time.time() - 1800  # 30 minutes ago
        metrics.total_transitions = 5000

        # Should be approximately 10000 transitions/hour
        assert 9000 < metrics.transitions_per_hour < 11000


class TestLoopConfig:
    """Tests for LoopConfig dataclass."""

    def test_required_fields(self, tmp_path):
        """Test required configuration fields."""
        config = LoopConfig(
            world_dir=tmp_path / "world",
            project_dir=tmp_path / "project",
            scene_path="res://scenes/Main.tscn",
        )

        assert config.world_dir == tmp_path / "world"
        assert config.project_dir == tmp_path / "project"
        assert config.scene_path == "res://scenes/Main.tscn"

    def test_default_values(self, tmp_path):
        """Test default configuration values."""
        config = LoopConfig(
            world_dir=tmp_path / "world",
            project_dir=tmp_path / "project",
            scene_path="res://scenes/Main.tscn",
        )

        assert config.episodes_per_batch == 10
        assert config.min_episode_frames == 50
        assert config.episode_duration_s == 60.0
        assert config.capture_fps == 10.0
        assert config.capture_resolution == (224, 224)
        assert config.train_split == 0.8
        assert config.train_after_episodes == 50
        assert config.max_train_steps_per_cycle == 1000
        assert config.batch_size == 8
        assert config.learning_rate == 1e-4
        assert config.plateau_window == 10
        assert config.plateau_threshold == 0.001
        assert config.plateau_patience == 3
        assert config.max_cycles == 0
        assert config.pause_between_cycles_s == 5.0

    def test_post_init_directories(self, tmp_path):
        """Test __post_init__ sets default directories."""
        world_dir = tmp_path / "world"
        world_dir.mkdir()

        config = LoopConfig(
            world_dir=world_dir,
            project_dir=tmp_path / "project",
            scene_path="res://scenes/Main.tscn",
        )

        assert config.datasets_dir == world_dir / ".cyntra" / "playtest" / "datasets"
        assert config.checkpoint_dir == world_dir / ".cyntra" / "playtest" / "checkpoints"

    def test_custom_directories(self, tmp_path):
        """Test custom directory configuration."""
        custom_datasets = tmp_path / "custom_datasets"
        custom_checkpoints = tmp_path / "custom_checkpoints"

        config = LoopConfig(
            world_dir=tmp_path / "world",
            project_dir=tmp_path / "project",
            scene_path="res://scenes/Main.tscn",
            datasets_dir=custom_datasets,
            checkpoint_dir=custom_checkpoints,
        )

        assert config.datasets_dir == custom_datasets
        assert config.checkpoint_dir == custom_checkpoints


class TestPlateauDetector:
    """Tests for PlateauDetector."""

    def test_init(self):
        """Test detector initialization."""
        detector = PlateauDetector(window=5, threshold=0.01)

        assert detector.window == 5
        assert detector.threshold == 0.01
        assert len(detector.losses) == 0

    def test_update(self):
        """Test adding loss values."""
        detector = PlateauDetector(window=5)

        detector.update(1.0)
        detector.update(0.9)
        detector.update(0.8)

        assert len(detector.losses) == 3
        assert list(detector.losses) == [1.0, 0.9, 0.8]

    def test_update_exceeds_window(self):
        """Test that window limit is respected."""
        detector = PlateauDetector(window=3)

        for i in range(5):
            detector.update(float(i))

        assert len(detector.losses) == 3
        assert list(detector.losses) == [2.0, 3.0, 4.0]

    def test_is_plateau_insufficient_data(self):
        """Test plateau detection with insufficient data."""
        detector = PlateauDetector(window=10)

        for i in range(5):
            detector.update(1.0 - i * 0.1)

        assert detector.is_plateau() is False

    def test_is_plateau_improving(self):
        """Test plateau detection when loss is improving."""
        detector = PlateauDetector(window=10, threshold=0.001)

        # Steadily decreasing loss
        for i in range(10):
            detector.update(1.0 - i * 0.05)

        # First half avg: ~0.775, Second half avg: ~0.525
        # Improvement: (0.775 - 0.525) / 0.775 ≈ 0.32 > 0.001
        assert detector.is_plateau() is False

    def test_is_plateau_flat(self):
        """Test plateau detection with flat loss."""
        detector = PlateauDetector(window=10, threshold=0.001)

        # Constant loss
        for _ in range(10):
            detector.update(0.5)

        # No improvement
        assert detector.is_plateau() is True

    def test_is_plateau_oscillating(self):
        """Test plateau detection with oscillating loss."""
        detector = PlateauDetector(window=10, threshold=0.01)

        # Oscillating around 0.5
        for i in range(10):
            detector.update(0.5 + (0.01 if i % 2 == 0 else -0.01))

        # Average stays roughly the same
        assert detector.is_plateau() is True

    def test_reset(self):
        """Test resetting the detector."""
        detector = PlateauDetector(window=10)

        for i in range(5):
            detector.update(float(i))

        detector.reset()

        assert len(detector.losses) == 0

    def test_threshold_sensitivity(self):
        """Test different threshold sensitivities."""
        # Very small improvement
        detector_sensitive = PlateauDetector(window=4, threshold=0.1)
        detector_loose = PlateauDetector(window=4, threshold=0.001)

        losses = [1.0, 0.99, 0.98, 0.97]
        for loss in losses:
            detector_sensitive.update(loss)
            detector_loose.update(loss)

        # Improvement: (0.995 - 0.975) / 0.995 ≈ 0.02
        # Sensitive threshold (0.1) should detect plateau
        # Loose threshold (0.001) should not
        assert detector_sensitive.is_plateau() is True
        assert detector_loose.is_plateau() is False


class TestTemporalDatasetPackager:
    """Tests for TemporalDatasetPackager."""

    def test_init(self, tmp_path):
        """Test packager initialization."""
        episodes_dir = tmp_path / "episodes"
        output_dir = tmp_path / "output"

        packager = TemporalDatasetPackager(
            episodes_dir=episodes_dir,
            output_dir=output_dir,
            train_split=0.7,
        )

        assert packager.episodes_dir == episodes_dir
        assert packager.output_dir == output_dir
        assert packager.train_split == 0.7
        assert output_dir.exists()

    def test_package_all_no_episodes(self, tmp_path):
        """Test packaging with no episodes."""
        episodes_dir = tmp_path / "episodes"
        episodes_dir.mkdir()
        output_dir = tmp_path / "output"

        packager = TemporalDatasetPackager(
            episodes_dir=episodes_dir,
            output_dir=output_dir,
        )

        result = packager.package_all()

        assert result["datasets_created"] == 0
        assert result["total_transitions"] == 0

    def test_package_all_skips_already_packaged(self, tmp_path):
        """Test that already packaged episodes are skipped."""
        episodes_dir = tmp_path / "episodes"
        episodes_dir.mkdir()
        output_dir = tmp_path / "output"
        output_dir.mkdir()

        # Create episode that's already in marker
        ep_dir = episodes_dir / "ep_001"
        ep_dir.mkdir()
        (ep_dir / "poses.jsonl").write_text('{"frame": 0}\n')

        # Mark as already packaged
        marker = output_dir / ".packaged_episodes"
        marker.write_text("ep_001\n")

        packager = TemporalDatasetPackager(
            episodes_dir=episodes_dir,
            output_dir=output_dir,
        )

        result = packager.package_all()

        assert result["datasets_created"] == 0

    def test_package_all_skips_incomplete_episodes(self, tmp_path):
        """Test that episodes without poses.jsonl are skipped."""
        episodes_dir = tmp_path / "episodes"
        episodes_dir.mkdir()
        output_dir = tmp_path / "output"

        # Create episode without poses.jsonl
        ep_dir = episodes_dir / "ep_incomplete"
        ep_dir.mkdir()
        (ep_dir / "actions.jsonl").write_text('{"timestep": 0}\n')

        packager = TemporalDatasetPackager(
            episodes_dir=episodes_dir,
            output_dir=output_dir,
        )

        result = packager.package_all()

        assert result["datasets_created"] == 0

    @patch("cyntra.playtest.autonomous_loop.TemporalDatasetPackager.package_all")
    def test_package_all_with_mock(self, mock_package, tmp_path):
        """Test packager with mocked packaging."""
        mock_package.return_value = {
            "datasets_created": 5,
            "total_transitions": 100,
            "train_count": 4,
            "val_count": 1,
        }

        episodes_dir = tmp_path / "episodes"
        episodes_dir.mkdir()
        output_dir = tmp_path / "output"

        packager = TemporalDatasetPackager(
            episodes_dir=episodes_dir,
            output_dir=output_dir,
        )

        result = packager.package_all()

        assert result["datasets_created"] == 5
        assert result["total_transitions"] == 100


class TestAutonomousPlaytestLoop:
    """Tests for AutonomousPlaytestLoop."""

    @pytest.fixture
    def loop_config(self, tmp_path):
        """Create a test loop configuration."""
        world_dir = tmp_path / "world"
        world_dir.mkdir()
        project_dir = tmp_path / "project"
        project_dir.mkdir()

        return LoopConfig(
            world_dir=world_dir,
            project_dir=project_dir,
            scene_path="res://scenes/Main.tscn",
            episodes_per_batch=2,
            train_after_episodes=4,
            max_cycles=2,
            pause_between_cycles_s=0.01,
        )

    def test_init(self, loop_config):
        """Test loop initialization."""
        loop = AutonomousPlaytestLoop(loop_config)

        assert loop.state == LoopState.IDLE
        assert loop.metrics.total_episodes == 0
        assert loop._current_cycle == 0
        assert loop._episodes_since_train == 0

    def test_init_creates_directories(self, loop_config):
        """Test that initialization creates required directories."""
        loop = AutonomousPlaytestLoop(loop_config)

        assert loop_config.datasets_dir.exists()
        assert loop_config.checkpoint_dir.exists()

    def test_callbacks(self, loop_config):
        """Test state and metrics callbacks."""
        state_changes = []
        metrics_updates = []

        def on_state(state):
            state_changes.append(state)

        def on_metrics(metrics):
            metrics_updates.append(metrics.total_episodes)

        loop = AutonomousPlaytestLoop(
            loop_config,
            on_metrics=on_metrics,
            on_state_change=on_state,
        )

        # Trigger state change
        loop._set_state(LoopState.COLLECTING)
        assert LoopState.COLLECTING in state_changes

        # Trigger metrics emit
        loop.metrics.total_episodes = 5
        loop._emit_metrics()
        assert 5 in metrics_updates

    def test_stop(self, loop_config):
        """Test stopping the loop."""
        loop = AutonomousPlaytestLoop(loop_config)

        assert not loop._stop_event.is_set()
        loop.stop()
        assert loop._stop_event.is_set()

    def test_pause_resume(self, loop_config):
        """Test pausing and resuming the loop."""
        loop = AutonomousPlaytestLoop(loop_config)

        # Initially not paused
        assert loop._pause_event.is_set()

        loop.pause()
        assert not loop._pause_event.is_set()
        assert loop.state == LoopState.PAUSED

        loop.resume()
        assert loop._pause_event.is_set()

    def test_get_status(self, loop_config):
        """Test getting loop status."""
        loop = AutonomousPlaytestLoop(loop_config)
        loop._current_cycle = 3
        loop._episodes_since_train = 10
        loop._plateau_cycles = 1
        loop.metrics.total_episodes = 30

        status = loop.get_status()

        assert status["state"] == "idle"
        assert status["cycle"] == 3
        assert status["episodes_since_train"] == 10
        assert status["plateau_cycles"] == 1
        assert status["metrics"]["total_episodes"] == 30

    @pytest.mark.asyncio
    async def test_run_respects_max_cycles(self, loop_config):
        """Test that run respects max_cycles limit."""
        loop_config.max_cycles = 2

        loop = AutonomousPlaytestLoop(loop_config)

        # Mock _run_cycle to avoid actual Godot/training
        loop._run_cycle = AsyncMock()

        await loop.run()

        assert loop._current_cycle == 2
        assert loop._run_cycle.call_count == 2
        assert loop.state == LoopState.STOPPED

    @pytest.mark.asyncio
    async def test_run_can_be_stopped(self, loop_config):
        """Test that run can be stopped mid-execution."""
        loop_config.max_cycles = 100  # Would take forever

        loop = AutonomousPlaytestLoop(loop_config)

        async def stop_after_delay():
            await asyncio.sleep(0.05)
            loop.stop()

        loop._run_cycle = AsyncMock()

        # Run with stop task
        await asyncio.gather(
            loop.run(),
            stop_after_delay(),
        )

        assert loop.state == LoopState.STOPPED
        assert loop._current_cycle < 100

    @pytest.mark.asyncio
    async def test_collect_episodes_updates_metrics(self, loop_config):
        """Test that episode collection updates metrics."""
        loop = AutonomousPlaytestLoop(loop_config)

        # Mock BatchPlaytestRunner
        mock_results = [MagicMock(success=True), MagicMock(success=False)]
        mock_summary = {
            "passed": 1,
            "failed": 1,
            "total_frames": 100,
        }

        with patch("cyntra.playtest.autonomous_loop.BatchPlaytestRunner") as MockRunner:
            mock_runner = MockRunner.return_value
            mock_runner.run.return_value = mock_results
            mock_runner.summarize.return_value = mock_summary

            await loop._collect_episodes()

        assert loop.metrics.total_episodes == 2
        assert loop.metrics.successful_episodes == 1
        assert loop.metrics.failed_episodes == 1
        assert loop.metrics.total_frames == 100
        assert loop._episodes_since_train == 2
        assert loop.state == LoopState.COLLECTING

    @pytest.mark.asyncio
    async def test_package_dataset_no_episodes_dir(self, loop_config):
        """Test packaging when episodes dir doesn't exist."""
        loop = AutonomousPlaytestLoop(loop_config)

        # Episodes dir doesn't exist
        await loop._package_dataset()

        # Should just log warning and return
        assert loop.state == LoopState.PACKAGING

    @pytest.mark.asyncio
    async def test_run_cycle_triggers_training(self, loop_config):
        """Test that run_cycle triggers training after enough episodes."""
        loop_config.train_after_episodes = 2

        loop = AutonomousPlaytestLoop(loop_config)
        loop._episodes_since_train = 3  # Above threshold

        # Mock all async methods
        loop._collect_episodes = AsyncMock()
        loop._package_dataset = AsyncMock()
        loop._train = AsyncMock()

        await loop._run_cycle()

        loop._collect_episodes.assert_called_once()
        loop._package_dataset.assert_called_once()
        loop._train.assert_called_once()

    @pytest.mark.asyncio
    async def test_run_cycle_skips_training_if_not_enough_episodes(self, loop_config):
        """Test that run_cycle skips training if not enough episodes."""
        loop_config.train_after_episodes = 10

        loop = AutonomousPlaytestLoop(loop_config)
        loop._episodes_since_train = 3  # Below threshold

        loop._collect_episodes = AsyncMock()
        loop._package_dataset = AsyncMock()
        loop._train = AsyncMock()

        await loop._run_cycle()

        loop._collect_episodes.assert_called_once()
        loop._package_dataset.assert_not_called()
        loop._train.assert_not_called()

    @pytest.mark.asyncio
    async def test_plateau_detection_triggers_deploy(self, loop_config):
        """Test that plateau detection triggers policy deployment."""
        loop_config.train_after_episodes = 1
        loop_config.plateau_patience = 1

        loop = AutonomousPlaytestLoop(loop_config)
        loop._episodes_since_train = 2

        # Mock plateau detector to return True
        loop.plateau_detector.is_plateau = MagicMock(return_value=True)

        loop._collect_episodes = AsyncMock()
        loop._package_dataset = AsyncMock()
        loop._train = AsyncMock()
        loop._deploy_policy = AsyncMock()

        await loop._run_cycle()

        assert loop.metrics.plateau_count == 1
        loop._deploy_policy.assert_called_once()

    @pytest.mark.asyncio
    async def test_deploy_policy_no_server(self, loop_config):
        """Test deploy with no policy server configured."""
        loop_config.policy_server_endpoint = None

        loop = AutonomousPlaytestLoop(loop_config)

        await loop._deploy_policy()

        # Should just skip
        assert loop.metrics.policy_updates == 0

    @pytest.mark.asyncio
    async def test_deploy_policy_no_checkpoint(self, loop_config):
        """Test deploy with no checkpoint available."""
        loop_config.policy_server_endpoint = "localhost:8765"

        loop = AutonomousPlaytestLoop(loop_config)

        await loop._deploy_policy()

        # Should just skip
        assert loop.metrics.policy_updates == 0

    @pytest.mark.asyncio
    async def test_train_no_data(self, loop_config):
        """Test training with no data available."""
        loop = AutonomousPlaytestLoop(loop_config)

        # No train.jsonl exists
        await loop._train()

        # Should just skip
        assert loop.state == LoopState.TRAINING


class TestLoopState:
    """Tests for LoopState enum."""

    def test_all_states_defined(self):
        """Test all expected states are defined."""
        assert LoopState.IDLE.value == "idle"
        assert LoopState.COLLECTING.value == "collecting"
        assert LoopState.PACKAGING.value == "packaging"
        assert LoopState.TRAINING.value == "training"
        assert LoopState.EVALUATING.value == "evaluating"
        assert LoopState.DEPLOYING.value == "deploying"
        assert LoopState.PAUSED.value == "paused"
        assert LoopState.STOPPED.value == "stopped"


class TestIntegration:
    """Integration tests for the autonomous loop."""

    @pytest.mark.asyncio
    async def test_full_cycle_mocked(self, tmp_path):
        """Test a full cycle with all components mocked."""
        world_dir = tmp_path / "world"
        world_dir.mkdir()
        project_dir = tmp_path / "project"
        project_dir.mkdir()

        config = LoopConfig(
            world_dir=world_dir,
            project_dir=project_dir,
            scene_path="res://scenes/Main.tscn",
            episodes_per_batch=2,
            train_after_episodes=2,
            max_cycles=1,
            pause_between_cycles_s=0.001,
        )

        states_seen = []
        metrics_seen = []

        loop = AutonomousPlaytestLoop(
            config,
            on_state_change=lambda s: states_seen.append(s),
            on_metrics=lambda m: metrics_seen.append(m.to_dict()),
        )

        # Mock all external dependencies
        with patch("cyntra.playtest.autonomous_loop.BatchPlaytestRunner") as MockRunner:
            mock_runner = MockRunner.return_value
            mock_runner.run.return_value = [MagicMock(success=True)] * 2
            mock_runner.summarize.return_value = {
                "passed": 2,
                "failed": 0,
                "total_frames": 100,
            }

            # Create episodes dir for packaging
            episodes_dir = world_dir / ".cyntra" / "playtest" / "episodes"
            episodes_dir.mkdir(parents=True)

            await loop.run()

        # Verify states were transitioned
        assert LoopState.COLLECTING in states_seen
        assert LoopState.STOPPED in states_seen

        # Verify metrics were emitted
        assert len(metrics_seen) >= 1
        assert metrics_seen[-1]["total_episodes"] == 2

    @pytest.mark.asyncio
    async def test_pause_during_run(self, tmp_path):
        """Test pausing during loop execution."""
        world_dir = tmp_path / "world"
        world_dir.mkdir()
        project_dir = tmp_path / "project"
        project_dir.mkdir()

        config = LoopConfig(
            world_dir=world_dir,
            project_dir=project_dir,
            scene_path="res://scenes/Main.tscn",
            max_cycles=10,
            pause_between_cycles_s=0.001,
        )

        loop = AutonomousPlaytestLoop(config)
        loop._run_cycle = AsyncMock()

        async def pause_then_stop():
            await asyncio.sleep(0.005)
            loop.pause()
            await asyncio.sleep(0.005)
            loop.stop()

        # Use asyncio.wait_for to prevent hanging
        try:
            await asyncio.wait_for(
                asyncio.gather(
                    loop.run(),
                    pause_then_stop(),
                ),
                timeout=1.0,
            )
        except asyncio.TimeoutError:
            loop.stop()

        # Should have been stopped
        assert loop.state == LoopState.STOPPED
