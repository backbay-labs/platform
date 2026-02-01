"""
Training utilities for GameWorld using temporal datasets.

Provides DataLoader factories, collate functions, and training loops
for the PointWorld-based action-conditioned world model.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import numpy as np

# Lazy imports to avoid torch dependency at module load
_torch = None
_DataLoader = None


def _ensure_torch():
    """Lazy import torch."""
    global _torch, _DataLoader
    if _torch is None:
        import torch
        from torch.utils.data import DataLoader

        _torch = torch
        _DataLoader = DataLoader
    return _torch


@dataclass
class TrainingConfig:
    """Configuration for GameWorld training."""

    batch_size: int = 8
    num_workers: int = 4
    learning_rate: float = 1e-4
    weight_decay: float = 1e-5
    max_epochs: int = 100
    grad_clip: float = 1.0
    warmup_steps: int = 1000
    log_interval: int = 100
    eval_interval: int = 1000
    checkpoint_interval: int = 5000
    load_depth: bool = True
    device: str = "cuda"


@dataclass
class TrainingMetrics:
    """Metrics from a training step or epoch."""

    loss: float
    num_samples: int
    learning_rate: float = 0.0
    grad_norm: float = 0.0
    epoch: int = 0
    step: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "loss": self.loss,
            "num_samples": self.num_samples,
            "learning_rate": self.learning_rate,
            "grad_norm": self.grad_norm,
            "epoch": self.epoch,
            "step": self.step,
        }


def load_index_entries(index_path: Path) -> list[dict[str, Any]]:
    """Load entries from a JSONL index file."""
    entries = []
    with open(index_path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                entries.append(json.loads(line))
    return entries


def create_training_dataloader(
    index_path: Path,
    config: TrainingConfig | None = None,
    split: str | None = None,
    shuffle: bool = True,
    collate_fn: Callable | None = None,
):
    """Create DataLoader from temporal dataset index.

    Args:
        index_path: Path to JSONL index file
        config: Training configuration
        split: If specified, load from {split}.jsonl in same directory
        shuffle: Whether to shuffle data
        collate_fn: Custom collate function (default: collate_transitions)

    Returns:
        PyTorch DataLoader
    """
    _ensure_torch()
    from cyntra.eval.playtest.temporal_dataset import TemporalZipTransitionDataset

    config = config or TrainingConfig()

    # Handle split files
    if split is not None:
        split_path = index_path.parent / f"{split}.jsonl"
        if split_path.exists():
            index_path = split_path

    # Load dataset
    entries = load_index_entries(index_path)
    zip_paths = [Path(e["zip_path"]) for e in entries]

    from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode

    episodes = []
    for zp in zip_paths:
        if zp.exists():
            try:
                episodes.append(TemporalZipEpisode.load(zp))
            except Exception:
                pass  # Skip invalid episodes

    dataset = TemporalZipTransitionDataset(
        episodes=episodes,
        load_depth=config.load_depth,
    )

    return _DataLoader(
        dataset,
        batch_size=config.batch_size,
        num_workers=config.num_workers,
        shuffle=shuffle,
        collate_fn=collate_fn or collate_transitions,
        pin_memory=config.device == "cuda",
    )


def collate_transitions(batch: list[dict[str, Any]]) -> dict[str, Any]:
    """Collate transitions into batched tensors.

    Args:
        batch: List of transition dicts from TemporalZipTransitionDataset

    Returns:
        Batched dict with tensors
    """
    torch = _ensure_torch()

    # Stack RGB images
    rgb_batch = torch.stack([
        torch.from_numpy(b["rgb_t"]).permute(2, 0, 1).float() / 255.0
        for b in batch
    ])

    # Stack depth if available
    depth_batch = None
    if batch[0]["depth_t"] is not None:
        try:
            depth_batch = torch.stack([
                torch.from_numpy(b["depth_t"]).unsqueeze(0)
                for b in batch
                if b["depth_t"] is not None
            ])
        except Exception:
            pass

    # Stack poses
    pose_t_batch = torch.stack([
        torch.from_numpy(b["pose_t"])
        for b in batch
    ])
    pose_tp1_batch = torch.stack([
        torch.from_numpy(b["pose_tp1"])
        for b in batch
    ])

    # Collect actions (may be None)
    actions = [b["action_t"] for b in batch]

    # Use first intrinsics (assume consistent within batch)
    intrinsics = batch[0]["intrinsics"]

    return {
        "rgb": rgb_batch,              # (B, 3, H, W)
        "depth": depth_batch,          # (B, 1, H, W) or None
        "pose_t": pose_t_batch,        # (B, 7)
        "pose_tp1": pose_tp1_batch,    # (B, 7)
        "actions": actions,            # list of action dicts
        "intrinsics": intrinsics,      # CameraIntrinsics
        "batch_size": len(batch),
    }


def compute_flow_target(
    pose_t: np.ndarray,
    pose_tp1: np.ndarray,
) -> np.ndarray:
    """Compute target flow from pose delta.

    Args:
        pose_t: Current pose (7,) [x, y, z, qx, qy, qz, qw]
        pose_tp1: Next pose (7,)

    Returns:
        Flow vector (3,) representing position delta
    """
    return pose_tp1[:3] - pose_t[:3]


def train_step(
    model,
    batch: dict[str, Any],
    optimizer,
    config: TrainingConfig,
    step: int = 0,
) -> TrainingMetrics:
    """Execute single training step.

    Args:
        model: GameWorld model
        batch: Collated batch from DataLoader
        optimizer: PyTorch optimizer
        config: Training configuration
        step: Current global step

    Returns:
        TrainingMetrics for this step
    """
    torch = _ensure_torch()

    model.train()
    device = torch.device(config.device)

    # Move to device
    rgb = batch["rgb"].to(device)
    pose_t = batch["pose_t"].to(device)
    pose_tp1 = batch["pose_tp1"].to(device)
    depth = batch["depth"].to(device) if batch["depth"] is not None else None

    # Compute target flows
    target_flows = pose_tp1[:, :3] - pose_t[:, :3]  # (B, 3)

    # Forward pass
    optimizer.zero_grad()

    # Build point clouds from depth if available
    if depth is not None and hasattr(model, "forward_from_rgbd"):
        # Model supports direct RGBD input
        predicted_flows = model.forward_from_rgbd(
            rgb, depth, batch["intrinsics"],
            actions=batch["actions"],
        )
    else:
        # Fallback: use model's predict method
        # This path requires point clouds to be pre-built
        predicted_flows = model(rgb, pose_t)

    # Compute loss (MSE on position delta)
    # Reshape predicted to match target if needed
    if predicted_flows.dim() == 3:
        # (B, N, 3) -> take mean per point
        predicted_mean = predicted_flows.mean(dim=1)
    else:
        predicted_mean = predicted_flows

    loss = torch.nn.functional.mse_loss(predicted_mean, target_flows)

    # Backward
    loss.backward()

    # Gradient clipping
    grad_norm = 0.0
    if config.grad_clip > 0:
        grad_norm = torch.nn.utils.clip_grad_norm_(
            model.parameters(), config.grad_clip
        ).item()

    optimizer.step()

    # Get learning rate
    lr = optimizer.param_groups[0]["lr"]

    return TrainingMetrics(
        loss=loss.item(),
        num_samples=batch["batch_size"],
        learning_rate=lr,
        grad_norm=grad_norm,
        step=step,
    )


def train_epoch(
    model,
    dataloader,
    optimizer,
    config: TrainingConfig,
    epoch: int = 0,
    global_step: int = 0,
    log_fn: Callable[[TrainingMetrics], None] | None = None,
) -> tuple[TrainingMetrics, int]:
    """Train model for one epoch.

    Args:
        model: GameWorld model
        dataloader: Training DataLoader
        optimizer: PyTorch optimizer
        config: Training configuration
        epoch: Current epoch number
        global_step: Starting global step
        log_fn: Optional logging callback

    Returns:
        Tuple of (epoch metrics, final global step)
    """
    total_loss = 0.0
    total_samples = 0
    step = global_step

    for batch in dataloader:
        metrics = train_step(model, batch, optimizer, config, step=step)

        total_loss += metrics.loss * metrics.num_samples
        total_samples += metrics.num_samples
        step += 1

        # Logging
        if log_fn is not None and step % config.log_interval == 0:
            metrics.epoch = epoch
            log_fn(metrics)

    epoch_metrics = TrainingMetrics(
        loss=total_loss / max(1, total_samples),
        num_samples=total_samples,
        epoch=epoch,
        step=step,
    )

    return epoch_metrics, step


def evaluate(
    model,
    dataloader,
    config: TrainingConfig,
) -> TrainingMetrics:
    """Evaluate model on validation set.

    Args:
        model: GameWorld model
        dataloader: Validation DataLoader
        config: Training configuration

    Returns:
        Evaluation metrics
    """
    torch = _ensure_torch()

    model.eval()
    device = torch.device(config.device)

    total_loss = 0.0
    total_samples = 0

    with torch.no_grad():
        for batch in dataloader:
            rgb = batch["rgb"].to(device)
            pose_t = batch["pose_t"].to(device)
            pose_tp1 = batch["pose_tp1"].to(device)
            depth = batch["depth"].to(device) if batch["depth"] is not None else None

            target_flows = pose_tp1[:, :3] - pose_t[:, :3]

            if depth is not None and hasattr(model, "forward_from_rgbd"):
                predicted_flows = model.forward_from_rgbd(
                    rgb, depth, batch["intrinsics"],
                    actions=batch["actions"],
                )
            else:
                predicted_flows = model(rgb, pose_t)

            if predicted_flows.dim() == 3:
                predicted_mean = predicted_flows.mean(dim=1)
            else:
                predicted_mean = predicted_flows

            loss = torch.nn.functional.mse_loss(predicted_mean, target_flows)

            total_loss += loss.item() * batch["batch_size"]
            total_samples += batch["batch_size"]

    return TrainingMetrics(
        loss=total_loss / max(1, total_samples),
        num_samples=total_samples,
    )


def save_checkpoint(
    model,
    optimizer,
    config: TrainingConfig,
    epoch: int,
    step: int,
    path: Path,
    metrics: TrainingMetrics | None = None,
) -> None:
    """Save training checkpoint.

    Args:
        model: GameWorld model
        optimizer: PyTorch optimizer
        config: Training configuration
        epoch: Current epoch
        step: Global step
        path: Checkpoint file path
        metrics: Optional metrics to include
    """
    torch = _ensure_torch()

    checkpoint = {
        "epoch": epoch,
        "step": step,
        "model_state_dict": model.state_dict(),
        "optimizer_state_dict": optimizer.state_dict(),
        "config": {
            "batch_size": config.batch_size,
            "learning_rate": config.learning_rate,
            "weight_decay": config.weight_decay,
        },
    }

    if metrics is not None:
        checkpoint["metrics"] = metrics.to_dict()

    path.parent.mkdir(parents=True, exist_ok=True)
    torch.save(checkpoint, path)


def load_checkpoint(
    model,
    optimizer,
    path: Path,
) -> tuple[int, int]:
    """Load training checkpoint.

    Args:
        model: GameWorld model
        optimizer: PyTorch optimizer
        path: Checkpoint file path

    Returns:
        Tuple of (epoch, step)
    """
    torch = _ensure_torch()

    checkpoint = torch.load(path, map_location="cpu")

    model.load_state_dict(checkpoint["model_state_dict"])
    optimizer.load_state_dict(checkpoint["optimizer_state_dict"])

    return checkpoint.get("epoch", 0), checkpoint.get("step", 0)
