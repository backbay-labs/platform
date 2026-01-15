"""
Autonomous Playtest Loop - Closed-loop data collection and training.

Orchestrates the cycle: playtest → package → train → deploy, with
metrics tracking, loss plateau detection, and policy hot-reload.

Architecture:
    ┌─────────────────────────────────────────────────────────┐
    │                   AutonomousPlaytestLoop                │
    └─────────────┬───────────────────────────────────────────┘
                  │
    ┌─────────────▼─────────────┐     ┌──────────────────────┐
    │   PlaytestRunner          │────►│  TemporalDataset     │
    │   (Godot headless)        │     │  (Package episodes)  │
    └───────────────────────────┘     └──────────┬───────────┘
                                                 │
    ┌──────────────────────────┐     ┌───────────▼───────────┐
    │  PolicyServer            │◄────│  TrainingLoop         │
    │  (Hot-reload weights)    │     │  (Detect plateau)     │
    └──────────────────────────┘     └───────────────────────┘
"""

from __future__ import annotations

import asyncio
import json
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Callable

import structlog

from .runner import PlaytestConfig, PlaytestRunner, BatchPlaytestRunner

logger = structlog.get_logger(__name__)


class LoopState(Enum):
    """State of the autonomous loop."""
    IDLE = "idle"
    COLLECTING = "collecting"
    PACKAGING = "packaging"
    TRAINING = "training"
    EVALUATING = "evaluating"
    DEPLOYING = "deploying"
    PAUSED = "paused"
    STOPPED = "stopped"


@dataclass
class LoopMetrics:
    """Metrics for the autonomous loop."""
    total_episodes: int = 0
    total_frames: int = 0
    total_transitions: int = 0
    successful_episodes: int = 0
    failed_episodes: int = 0

    training_steps: int = 0
    current_loss: float = float("inf")
    best_loss: float = float("inf")
    loss_history: list[float] = field(default_factory=list)

    coverage_ratio: float = 0.0  # Estimated world coverage
    exploration_diversity: float = 0.0  # Action diversity metric

    start_time: float = field(default_factory=time.time)
    collection_time_s: float = 0.0
    training_time_s: float = 0.0

    plateau_count: int = 0  # Number of times plateau was detected
    policy_updates: int = 0  # Number of policy hot-reloads

    def to_dict(self) -> dict[str, Any]:
        return {
            "total_episodes": self.total_episodes,
            "total_frames": self.total_frames,
            "total_transitions": self.total_transitions,
            "successful_episodes": self.successful_episodes,
            "failed_episodes": self.failed_episodes,
            "success_rate": self.successful_episodes / max(1, self.total_episodes),
            "frames_per_hour": self.frames_per_hour,
            "training_steps": self.training_steps,
            "current_loss": self.current_loss,
            "best_loss": self.best_loss,
            "coverage_ratio": self.coverage_ratio,
            "exploration_diversity": self.exploration_diversity,
            "plateau_count": self.plateau_count,
            "policy_updates": self.policy_updates,
            "uptime_seconds": time.time() - self.start_time,
        }

    @property
    def frames_per_hour(self) -> float:
        elapsed = time.time() - self.start_time
        if elapsed < 1:
            return 0.0
        return self.total_frames / elapsed * 3600

    @property
    def transitions_per_hour(self) -> float:
        elapsed = time.time() - self.start_time
        if elapsed < 1:
            return 0.0
        return self.total_transitions / elapsed * 3600


@dataclass
class LoopConfig:
    """Configuration for the autonomous loop."""
    # Playtest settings
    world_dir: Path
    project_dir: Path
    scene_path: str

    # Episode collection
    episodes_per_batch: int = 10
    min_episode_frames: int = 50
    episode_duration_s: float = 60.0
    capture_fps: float = 10.0
    capture_resolution: tuple[int, int] = (224, 224)

    # Dataset settings
    datasets_dir: Path | None = None
    train_split: float = 0.8

    # Training settings
    train_after_episodes: int = 50  # Train every N episodes
    max_train_steps_per_cycle: int = 1000
    batch_size: int = 8
    learning_rate: float = 1e-4

    # Plateau detection
    plateau_window: int = 10  # Number of losses to consider
    plateau_threshold: float = 0.001  # Min improvement to not be plateau
    plateau_patience: int = 3  # Cycles without improvement before collecting more

    # Policy deployment
    checkpoint_dir: Path | None = None
    policy_server_endpoint: str | None = None  # e.g., "localhost:8765"

    # Loop control
    max_cycles: int = 0  # 0 = unlimited
    pause_between_cycles_s: float = 5.0

    def __post_init__(self):
        if self.datasets_dir is None:
            self.datasets_dir = self.world_dir / ".cyntra" / "playtest" / "datasets"
        if self.checkpoint_dir is None:
            self.checkpoint_dir = self.world_dir / ".cyntra" / "playtest" / "checkpoints"


class PlateauDetector:
    """Detects training loss plateaus."""

    def __init__(self, window: int = 10, threshold: float = 0.001):
        self.window = window
        self.threshold = threshold
        self.losses: deque[float] = deque(maxlen=window)

    def update(self, loss: float) -> None:
        """Add new loss value."""
        self.losses.append(loss)

    def is_plateau(self) -> bool:
        """Check if loss has plateaued."""
        if len(self.losses) < self.window:
            return False

        # Check if improvement in last window is below threshold
        recent = list(self.losses)
        first_half = sum(recent[:len(recent)//2]) / (len(recent)//2)
        second_half = sum(recent[len(recent)//2:]) / (len(recent) - len(recent)//2)

        improvement = (first_half - second_half) / max(first_half, 1e-6)
        return improvement < self.threshold

    def reset(self) -> None:
        """Reset detector state."""
        self.losses.clear()


class AutonomousPlaytestLoop:
    """
    Main controller for the autonomous playtest loop.

    Orchestrates the cycle:
    1. Collect episodes via PlaytestRunner
    2. Package into TemporalDataset
    3. Train model (detect plateaus)
    4. Deploy updated policy (hot-reload)
    5. Repeat
    """

    def __init__(
        self,
        config: LoopConfig,
        on_metrics: Callable[[LoopMetrics], None] | None = None,
        on_state_change: Callable[[LoopState], None] | None = None,
    ):
        self.config = config
        self.on_metrics = on_metrics
        self.on_state_change = on_state_change

        self.state = LoopState.IDLE
        self.metrics = LoopMetrics()

        self.plateau_detector = PlateauDetector(
            window=config.plateau_window,
            threshold=config.plateau_threshold,
        )

        self._stop_event = asyncio.Event()
        self._pause_event = asyncio.Event()
        self._pause_event.set()  # Not paused initially

        self._current_cycle = 0
        self._episodes_since_train = 0
        self._plateau_cycles = 0

        # Ensure directories exist
        config.datasets_dir.mkdir(parents=True, exist_ok=True)
        config.checkpoint_dir.mkdir(parents=True, exist_ok=True)

    def _set_state(self, state: LoopState) -> None:
        """Update state and notify."""
        self.state = state
        if self.on_state_change:
            self.on_state_change(state)
        logger.info("Loop state changed", state=state.value)

    def _emit_metrics(self) -> None:
        """Emit current metrics."""
        if self.on_metrics:
            self.on_metrics(self.metrics)

    async def run(self) -> None:
        """Run the autonomous loop until stopped."""
        logger.info(
            "Starting autonomous playtest loop",
            world_dir=str(self.config.world_dir),
            episodes_per_batch=self.config.episodes_per_batch,
        )

        self.metrics = LoopMetrics()
        self._current_cycle = 0

        try:
            while not self._stop_event.is_set():
                # Check pause
                await self._pause_event.wait()

                # Check cycle limit
                if self.config.max_cycles > 0 and self._current_cycle >= self.config.max_cycles:
                    logger.info("Max cycles reached", cycles=self._current_cycle)
                    break

                self._current_cycle += 1
                logger.info("Starting cycle", cycle=self._current_cycle)

                # Run one cycle
                await self._run_cycle()

                # Pause between cycles
                await asyncio.sleep(self.config.pause_between_cycles_s)

        except asyncio.CancelledError:
            logger.info("Loop cancelled")
        finally:
            self._set_state(LoopState.STOPPED)
            logger.info("Loop stopped", metrics=self.metrics.to_dict())

    async def _run_cycle(self) -> None:
        """Run one collection → train → deploy cycle."""
        # 1. Collect episodes
        await self._collect_episodes()

        # 2. Package into dataset if enough episodes
        if self._episodes_since_train >= self.config.train_after_episodes:
            await self._package_dataset()

            # 3. Train
            await self._train()

            # 4. Check plateau and maybe deploy
            if self.plateau_detector.is_plateau():
                self._plateau_cycles += 1
                self.metrics.plateau_count += 1
                logger.info(
                    "Training plateau detected",
                    plateau_cycles=self._plateau_cycles,
                    patience=self.config.plateau_patience,
                )

                if self._plateau_cycles >= self.config.plateau_patience:
                    # Deploy best model and collect more data
                    await self._deploy_policy()
                    self._plateau_cycles = 0
            else:
                self._plateau_cycles = 0

            self._episodes_since_train = 0

        self._emit_metrics()

    async def _collect_episodes(self) -> None:
        """Collect a batch of playtest episodes."""
        self._set_state(LoopState.COLLECTING)
        start_time = time.time()

        runner = BatchPlaytestRunner(
            world_dir=self.config.world_dir,
            project_dir=self.config.project_dir,
            scene_path=self.config.scene_path,
            num_episodes=self.config.episodes_per_batch,
            duration_s=self.config.episode_duration_s,
            capture_fps=self.config.capture_fps,
            capture_resolution=self.config.capture_resolution,
            min_episode_frames=self.config.min_episode_frames,
            headless=True,
        )

        results = runner.run()
        summary = runner.summarize(results)

        # Update metrics
        self.metrics.total_episodes += len(results)
        self.metrics.successful_episodes += summary["passed"]
        self.metrics.failed_episodes += summary["failed"]
        self.metrics.total_frames += summary["total_frames"]
        self._episodes_since_train += len(results)

        self.metrics.collection_time_s += time.time() - start_time

        logger.info(
            "Episode collection complete",
            episodes=len(results),
            passed=summary["passed"],
            frames=summary["total_frames"],
        )

    async def _package_dataset(self) -> None:
        """Package collected episodes into temporal dataset."""
        self._set_state(LoopState.PACKAGING)

        # Find unpackaged episodes
        episodes_dir = self.config.world_dir / ".cyntra" / "playtest" / "episodes"
        if not episodes_dir.exists():
            logger.warning("No episodes directory found")
            return

        packager = TemporalDatasetPackager(
            episodes_dir=episodes_dir,
            output_dir=self.config.datasets_dir,
            train_split=self.config.train_split,
        )

        result = packager.package_all()

        self.metrics.total_transitions += result.get("total_transitions", 0)

        # Update coverage metrics from packager
        cumulative = result.get("cumulative_coverage", {})
        if cumulative:
            # Coverage ratio: voxels visited / expected world voxels (estimate)
            voxels = cumulative.get("cumulative_voxels", 0)
            self.metrics.coverage_ratio = min(1.0, voxels / 1000.0)  # Normalize

            # Exploration diversity from mean quality score
            self.metrics.exploration_diversity = result.get("mean_quality_score", 0.0)

        logger.info(
            "Dataset packaging complete",
            datasets=result.get("datasets_created", 0),
            transitions=result.get("total_transitions", 0),
            filtered=result.get("filtered_count", 0),
            mean_quality=result.get("mean_quality_score", 0.0),
        )

    async def _train(self) -> None:
        """Train model on collected data."""
        self._set_state(LoopState.TRAINING)
        start_time = time.time()

        # Check for training data
        train_index = self.config.datasets_dir / "train.jsonl"
        if not train_index.exists():
            logger.warning("No training data found")
            return

        # Lazy import to avoid torch dependency
        try:
            from .training import (
                TrainingConfig,
                create_training_dataloader,
                train_step,
                save_checkpoint,
            )
            from .world_model import GameWorld

            import torch
        except ImportError as e:
            logger.warning("Training dependencies not available", error=str(e))
            return

        # Initialize or load model
        checkpoint_path = self.config.checkpoint_dir / "latest.pt"
        device = "cuda" if torch.cuda.is_available() else "cpu"

        # Create model
        model = GameWorld(
            point_dim=128,
            action_dim=7,
            hidden_dim=256,
        ).to(device)

        optimizer = torch.optim.AdamW(
            model.parameters(),
            lr=self.config.learning_rate,
            weight_decay=1e-5,
        )

        # Load checkpoint if exists
        start_step = 0
        if checkpoint_path.exists():
            from .training import load_checkpoint
            _, start_step = load_checkpoint(model, optimizer, checkpoint_path)
            logger.info("Loaded checkpoint", step=start_step)

        # Create dataloader
        train_config = TrainingConfig(
            batch_size=self.config.batch_size,
            learning_rate=self.config.learning_rate,
            device=device,
        )

        dataloader = create_training_dataloader(
            train_index,
            config=train_config,
            shuffle=True,
        )

        # Training loop
        step = start_step
        losses = []

        for batch in dataloader:
            if step - start_step >= self.config.max_train_steps_per_cycle:
                break

            metrics = train_step(model, batch, optimizer, train_config, step=step)
            losses.append(metrics.loss)
            step += 1

            if step % 100 == 0:
                avg_loss = sum(losses[-100:]) / len(losses[-100:])
                logger.info("Training step", step=step, loss=avg_loss)

        # Update metrics
        if losses:
            avg_loss = sum(losses) / len(losses)
            self.metrics.current_loss = avg_loss
            self.metrics.loss_history.append(avg_loss)
            self.plateau_detector.update(avg_loss)

            if avg_loss < self.metrics.best_loss:
                self.metrics.best_loss = avg_loss
                # Save best checkpoint
                best_path = self.config.checkpoint_dir / "best.pt"
                save_checkpoint(model, optimizer, train_config, 0, step, best_path)

            self.metrics.training_steps = step

        # Save latest checkpoint
        save_checkpoint(model, optimizer, train_config, 0, step, checkpoint_path)

        self.metrics.training_time_s += time.time() - start_time

        logger.info(
            "Training complete",
            steps=step - start_step,
            loss=self.metrics.current_loss,
            best_loss=self.metrics.best_loss,
        )

    async def _deploy_policy(self) -> None:
        """Deploy updated policy to inference server."""
        self._set_state(LoopState.DEPLOYING)

        if not self.config.policy_server_endpoint:
            logger.info("No policy server configured, skipping deploy")
            return

        best_checkpoint = self.config.checkpoint_dir / "best.pt"
        if not best_checkpoint.exists():
            logger.warning("No best checkpoint found")
            return

        # Send hot-reload request to policy server
        try:
            host, port = self.config.policy_server_endpoint.split(":")
            port = int(port)

            reader, writer = await asyncio.open_connection(host, port)

            # Send reload command
            import struct
            command = json.dumps({
                "type": "reload",
                "checkpoint_path": str(best_checkpoint),
            }).encode("utf-8")

            writer.write(struct.pack(">I", len(command)) + command)
            await writer.drain()

            # Read response
            response_len = struct.unpack(">I", await reader.readexactly(4))[0]
            response = json.loads((await reader.readexactly(response_len)).decode("utf-8"))

            writer.close()
            await writer.wait_closed()

            if response.get("status") == "ok":
                self.metrics.policy_updates += 1
                logger.info("Policy deployed successfully")
            else:
                logger.error("Policy deploy failed", response=response)

        except Exception as e:
            logger.error("Failed to deploy policy", error=str(e))

    def stop(self) -> None:
        """Stop the loop."""
        self._stop_event.set()

    def pause(self) -> None:
        """Pause the loop."""
        self._pause_event.clear()
        self._set_state(LoopState.PAUSED)

    def resume(self) -> None:
        """Resume the loop."""
        self._pause_event.set()

    def get_status(self) -> dict[str, Any]:
        """Get current loop status."""
        return {
            "state": self.state.value,
            "cycle": self._current_cycle,
            "episodes_since_train": self._episodes_since_train,
            "plateau_cycles": self._plateau_cycles,
            "metrics": self.metrics.to_dict(),
        }


class TemporalDatasetPackager:
    """Package episode directories into temporal datasets with quality filtering."""

    def __init__(
        self,
        episodes_dir: Path,
        output_dir: Path,
        train_split: float = 0.8,
        filter_quality: bool = True,
        min_quality_score: float = 0.3,
        voxel_size: float = 1.0,
    ):
        self.episodes_dir = episodes_dir
        self.output_dir = output_dir
        self.train_split = train_split
        self.filter_quality = filter_quality
        self.min_quality_score = min_quality_score
        self.voxel_size = voxel_size

        self.output_dir.mkdir(parents=True, exist_ok=True)

        # Track cumulative coverage
        from .exploration_metrics import CumulativeCoverageTracker
        self.coverage_tracker = CumulativeCoverageTracker(voxel_size=voxel_size)

    def package_all(self) -> dict[str, Any]:
        """Package all unpackaged episodes with quality filtering."""
        from .temporal_dataset import TemporalZipEpisode, package_playtest_episode
        from .exploration_metrics import EpisodeQualityAnalyzer

        analyzer = EpisodeQualityAnalyzer(voxel_size=self.voxel_size)

        # Find episode directories that haven't been packaged
        packaged_marker = self.output_dir / ".packaged_episodes"
        packaged_episodes = set()
        if packaged_marker.exists():
            packaged_episodes = set(packaged_marker.read_text().strip().split("\n"))

        # Find new episodes
        new_episodes = []
        for ep_dir in self.episodes_dir.iterdir():
            if not ep_dir.is_dir():
                continue
            if ep_dir.name in packaged_episodes:
                continue
            if not (ep_dir / "poses.jsonl").exists():
                continue
            new_episodes.append(ep_dir)

        if not new_episodes:
            return {"datasets_created": 0, "total_transitions": 0}

        logger.info(f"Found {len(new_episodes)} new episodes to package")

        # Package each episode
        datasets_created = 0
        total_transitions = 0
        filtered_count = 0
        train_entries = []
        val_entries = []
        quality_scores = []

        for ep_dir in new_episodes:
            try:
                # Analyze episode quality
                quality = analyzer.analyze_episode(ep_dir)
                score = quality.compute_score()
                quality_scores.append(score)

                # Filter low-quality episodes
                if self.filter_quality:
                    if not quality.is_valid():
                        reasons = quality.get_rejection_reasons()
                        logger.debug(f"Filtering {ep_dir.name}: {reasons}")
                        filtered_count += 1
                        packaged_episodes.add(ep_dir.name)  # Mark as processed
                        continue

                    if score < self.min_quality_score:
                        logger.debug(f"Filtering {ep_dir.name}: score {score:.2f} < {self.min_quality_score}")
                        filtered_count += 1
                        packaged_episodes.add(ep_dir.name)
                        continue

                # Track cumulative coverage
                self.coverage_tracker.add_episode(quality.coverage, score)

                # Package episode to zip and load for metadata
                zip_path = package_playtest_episode(ep_dir, output_dir=self.output_dir)
                episode = TemporalZipEpisode.load(zip_path)
                dataset_name = episode.manifest.get("dataset_name", ep_dir.name)

                # Create index entry with quality metadata
                entry = {
                    "schema_version": "cyntra.playtest.temporal_dataset_index_entry.v1",
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "zip_path": str(zip_path),
                    "manifest_member": "temporal_dataset_manifest.json",
                    "dataset_name": dataset_name,
                    "metadata": {
                        "source": "playtest_episode",
                        "episode_id": ep_dir.name,
                        "quality_score": score,
                        "coverage_voxels": quality.coverage.unique_voxels,
                        "total_distance": quality.coverage.total_distance,
                        "movement_entropy": quality.diversity.movement_entropy,
                    },
                    "counts": {
                        "frames": episode.frame_count,
                        "depth_frames": episode.depth_frame_count,
                        "poses_frames": len(episode.poses) if episode.poses else 0,
                        "action_steps": len(episode.actions_by_timestep),
                        "state_steps": len(episode.states_by_timestep),
                    },
                }

                # Split train/val
                import random
                if random.random() < self.train_split:
                    train_entries.append(entry)
                else:
                    val_entries.append(entry)

                total_transitions += max(0, episode.frame_count - 1)
                datasets_created += 1

                # Mark as packaged
                packaged_episodes.add(ep_dir.name)

            except Exception as e:
                logger.warning(f"Failed to package {ep_dir.name}: {e}")

        # Write index files
        train_index = self.output_dir / "train.jsonl"
        val_index = self.output_dir / "val.jsonl"

        # Append to existing
        with open(train_index, "a") as f:
            for entry in train_entries:
                f.write(json.dumps(entry) + "\n")

        with open(val_index, "a") as f:
            for entry in val_entries:
                f.write(json.dumps(entry) + "\n")

        # Update packaged marker
        packaged_marker.write_text("\n".join(sorted(packaged_episodes)))

        # Compute mean quality
        mean_quality = sum(quality_scores) / len(quality_scores) if quality_scores else 0.0

        return {
            "datasets_created": datasets_created,
            "total_transitions": total_transitions,
            "train_count": len(train_entries),
            "val_count": len(val_entries),
            "filtered_count": filtered_count,
            "mean_quality_score": mean_quality,
            "cumulative_coverage": self.coverage_tracker.to_dict(),
        }
