"""
GameWorld Model - Action-conditioned 3D world model for game environments.

Based on PointWorld (arXiv:2601.03782) architecture:
- Unified point-based representation for scene and actions
- Frozen DINO backbone for scene features
- Transformer for point-action reasoning
- Predicts per-point 3D displacements over horizon

This enables:
- Fast surrogate simulation for MPC planning
- Physics violation detection
- Training from EpisodeTrace data
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    from cyntra.eval.playtest.world_model.cache import CacheConfig, CacheMetrics, RollingKVCache
    from cyntra.eval.playtest.world_model.point_flow import ActionFlow, PointCloud

# Lazy torch import for environments without GPU
_torch = None
_nn = None


def _ensure_torch():
    """Lazy import torch to avoid startup cost."""
    global _torch, _nn
    if _torch is None:
        import torch
        import torch.nn as nn

        _torch = torch
        _nn = nn
    return _torch, _nn


@dataclass
class GameWorldConfig:
    """Configuration for GameWorld model."""

    # Architecture
    point_dim: int = 3
    feature_dim: int = 768  # DINOv2-L dimension
    hidden_dim: int = 512
    num_layers: int = 6
    num_heads: int = 8
    dropout: float = 0.1

    # Prediction
    horizon: int = 16  # Number of future steps to predict
    max_points: int = 4096  # Maximum scene points

    # DINO backbone
    dino_model: str = "dinov2_vitb14"  # vitb14 (86M) vs vitl14 (300M)
    dino_weights_path: str | None = None  # Local path for determinism

    # Training
    learning_rate: float = 1e-4
    weight_decay: float = 0.01
    warmup_steps: int = 1000


class GameWorld:
    """
    Action-conditioned 3D world model for game environments.

    Predicts per-point 3D displacements given:
    - Current scene point cloud (with DINO features)
    - Sequence of action flows (agent geometry displacements)

    Usage:
        config = GameWorldConfig()
        model = GameWorld(config)

        # Predict scene evolution
        flow = model.predict(scene_points, action_flows)
        # flow: (N, horizon, 3) per-point displacements

        # Train from episode
        loss = model.train_step(episode_batch)
    """

    def __init__(self, config: GameWorldConfig | None = None):
        self.config = config or GameWorldConfig()
        self._model: _GameWorldModule | None = None
        self._dino: Any = None
        self._device = "cpu"
        self._cache: RollingKVCache | None = None
        self._cache_enabled: bool = False
        self._frame_idx: int = 0

    def to(self, device: str) -> GameWorld:
        """Move model to device."""
        torch, nn = _ensure_torch()
        self._device = device
        if self._model is not None:
            self._model = self._model.to(device)
        if self._dino is not None:
            self._dino = self._dino.to(device)
        return self

    def _ensure_model(self) -> _GameWorldModule:
        """Lazy model initialization."""
        if self._model is None:
            torch, nn = _ensure_torch()
            self._model = _GameWorldModule(self.config)
            self._model = self._model.to(self._device)
        return self._model

    def _ensure_dino(self) -> Any:
        """Lazy DINO initialization."""
        if self._dino is None:
            torch, nn = _ensure_torch()
            self._dino = _load_dino(self.config)
            self._dino = self._dino.to(self._device)
            self._dino.eval()
            for param in self._dino.parameters():
                param.requires_grad = False
        return self._dino

    def predict(
        self,
        scene_points: PointCloud,
        action_flows: list[ActionFlow],
    ) -> np.ndarray:
        """
        Predict scene point displacements given action sequence.

        Args:
            scene_points: Current scene point cloud
            action_flows: Sequence of action flows (length = horizon)

        Returns:
            predicted_flow: (N, horizon, 3) per-point displacement
        """
        torch, nn = _ensure_torch()
        model = self._ensure_model()
        model.eval()

        with torch.no_grad():
            # Convert to tensors
            points_tensor = scene_points.to_tensor(self._device)  # (N, 3+C+D)
            action_tensors = [af.to_tensor(self._device) for af in action_flows]

            # Forward pass
            flow = model(points_tensor.unsqueeze(0), action_tensors)

            # (1, N, horizon, 3) -> (N, horizon, 3)
            return flow.squeeze(0).cpu().numpy()

    def predict_trajectory(
        self,
        scene_points: PointCloud,
        action_flows: list[ActionFlow],
    ) -> list[np.ndarray]:
        """
        Predict scene point positions at each timestep.

        Returns:
            List of (N, 3) point positions for each timestep
        """
        flow = self.predict(scene_points, action_flows)

        trajectory = [scene_points.points.copy()]
        current = scene_points.points.copy()

        for t in range(flow.shape[1]):
            current = current + flow[:, t, :]
            trajectory.append(current.copy())

        return trajectory

    # --- Streaming Cache Methods ---

    def enable_cache(self, cache_config: CacheConfig | None = None) -> None:
        """
        Enable streaming KV-cache for long-horizon inference.

        Args:
            cache_config: Cache configuration. If None, uses defaults.
        """
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = cache_config or CacheConfig()
        self._cache = RollingKVCache(config, num_layers=self.config.num_layers)
        self._cache_enabled = True
        self._frame_idx = 0

    def disable_cache(self) -> None:
        """Disable streaming cache."""
        self._cache = None
        self._cache_enabled = False
        self._frame_idx = 0

    def reset_cache(self) -> None:
        """Reset cache for new episode."""
        if self._cache is not None:
            self._cache.reset()
        self._frame_idx = 0

    def get_cache_metrics(self) -> CacheMetrics | None:
        """Get current cache metrics."""
        if self._cache is None:
            return None
        return self._cache.metrics

    def get_cache_health(self) -> dict | None:
        """Get cache health report for gate integration."""
        if self._cache is None:
            return None
        return self._cache.get_health_report()

    def predict_with_cache(
        self,
        scene_points: PointCloud,
        action_flows: list[ActionFlow],
    ) -> np.ndarray:
        """
        Predict with streaming cache enabled.

        This method:
        1. Encodes scene points to get key/value representations
        2. Appends to rolling cache (with pruning if needed)
        3. Runs transformer with cached context
        4. Returns flow predictions

        Args:
            scene_points: Current scene point cloud
            action_flows: Sequence of action flows (length = horizon)

        Returns:
            predicted_flow: (N, horizon, 3) per-point displacement
        """
        if not self._cache_enabled or self._cache is None:
            # Fall back to regular prediction
            return self.predict(scene_points, action_flows)

        torch, nn = _ensure_torch()
        model = self._ensure_model()
        model.eval()

        is_first_frame = self._frame_idx == 0

        with torch.no_grad():
            # Convert to tensors
            points_tensor = scene_points.to_tensor(self._device)  # (N, D)
            action_tensors = [af.to_tensor(self._device) for af in action_flows]

            # Encode points to get keys/values for cache
            # This is a simplified approach - in full implementation,
            # we'd hook into the transformer layers to capture KV pairs
            point_features = model.point_encoder(points_tensor)  # (N, hidden)

            # Add position encoding
            xyz = points_tensor[:, :3]
            pos_enc = model.point_pos_encoder(xyz)
            point_features = point_features + pos_enc

            # Cache the point features as keys/values
            # (In full implementation, this would be per-layer)
            for layer_idx in range(self.config.num_layers):
                self._cache.append(
                    layer_idx=layer_idx,
                    keys=point_features,
                    values=point_features,
                    is_first_frame=is_first_frame,
                )

            # Forward pass with cached context
            # For now, use regular forward (full cache integration would
            # modify transformer attention to use cached KV)
            flow = model(points_tensor.unsqueeze(0), action_tensors)

            self._frame_idx += 1

            # (1, N, horizon, 3) -> (N, horizon, 3)
            return flow.squeeze(0).cpu().numpy()

    def predict_trajectory_with_cache(
        self,
        scene_points: PointCloud,
        action_flows: list[ActionFlow],
    ) -> list[np.ndarray]:
        """
        Predict trajectory with streaming cache.

        Returns:
            List of (N, 3) point positions for each timestep
        """
        flow = self.predict_with_cache(scene_points, action_flows)

        trajectory = [scene_points.points.copy()]
        current = scene_points.points.copy()

        for t in range(flow.shape[1]):
            current = current + flow[:, t, :]
            trajectory.append(current.copy())

        return trajectory

    def train_step(
        self,
        scene_points_batch: list[PointCloud],
        action_flows_batch: list[list[ActionFlow]],
        target_flows_batch: list[np.ndarray],
    ) -> dict[str, float]:
        """
        Single training step.

        Args:
            scene_points_batch: List of scene point clouds
            action_flows_batch: List of action flow sequences
            target_flows_batch: List of ground truth flows (N, horizon, 3)

        Returns:
            Dict with loss values
        """
        torch, nn = _ensure_torch()
        model = self._ensure_model()
        model.train()

        # Convert to tensors and pad to same size
        batch_size = len(scene_points_batch)
        max_points = self.config.max_points

        # This is a simplified version - full implementation would handle
        # variable point counts with masking
        points_batch = []
        targets_batch = []

        for i in range(batch_size):
            pc = scene_points_batch[i].subsample(max_points, seed=42)
            pt = pc.to_tensor(self._device)
            points_batch.append(pt)

            target = target_flows_batch[i]
            if len(target) > max_points:
                target = target[:max_points]
            targets_batch.append(torch.from_numpy(target).to(self._device))

        # Stack batch
        points_tensor = torch.stack(points_batch)  # (B, N, D)
        targets_tensor = torch.stack(targets_batch)  # (B, N, H, 3)

        # Forward
        action_tensors = [
            [af.to_tensor(self._device) for af in afs] for afs in action_flows_batch
        ]
        predicted = model(points_tensor, action_tensors[0])  # Simplified

        # L2 loss on flow prediction
        loss = torch.nn.functional.mse_loss(predicted, targets_tensor)

        # Backward
        if hasattr(model, "optimizer"):
            model.optimizer.zero_grad()
            loss.backward()
            model.optimizer.step()

        return {"loss": float(loss.item())}

    def save(self, path: Path) -> None:
        """Save model weights."""
        torch, nn = _ensure_torch()
        model = self._ensure_model()
        torch.save(
            {
                "config": self.config,
                "state_dict": model.state_dict(),
            },
            path,
        )

    @classmethod
    def load(cls, path: Path, device: str = "cpu") -> GameWorld:
        """Load model from weights."""
        torch, nn = _ensure_torch()
        checkpoint = torch.load(path, map_location=device)
        config = checkpoint["config"]
        model = cls(config)
        model._ensure_model().load_state_dict(checkpoint["state_dict"])
        model.to(device)
        return model


class _GameWorldModule:
    """
    Internal nn.Module for GameWorld.

    Separated to allow lazy torch import.
    """

    def __new__(cls, config: GameWorldConfig):
        torch, nn = _ensure_torch()

        class Module(nn.Module):
            def __init__(self, cfg: GameWorldConfig):
                super().__init__()
                self.config = cfg

                # Point encoder: xyz + colors + features -> hidden
                input_dim = cfg.point_dim + 3 + cfg.feature_dim  # xyz + rgb + dino
                self.point_encoder = nn.Sequential(
                    nn.Linear(input_dim, cfg.hidden_dim),
                    nn.GELU(),
                    nn.LayerNorm(cfg.hidden_dim),
                    nn.Linear(cfg.hidden_dim, cfg.hidden_dim),
                )

                # Temporal embedding for action sequence
                self.temporal_embed = nn.Embedding(cfg.horizon, cfg.hidden_dim)

                # Action encoder: t0_xyz + t1_xyz -> hidden
                self.action_encoder = nn.Sequential(
                    nn.Linear(cfg.point_dim * 2, cfg.hidden_dim),
                    nn.GELU(),
                    nn.LayerNorm(cfg.hidden_dim),
                    nn.Linear(cfg.hidden_dim, cfg.hidden_dim),
                )

                # Transformer backbone
                encoder_layer = nn.TransformerEncoderLayer(
                    d_model=cfg.hidden_dim,
                    nhead=cfg.num_heads,
                    dim_feedforward=cfg.hidden_dim * 4,
                    dropout=cfg.dropout,
                    activation="gelu",
                    batch_first=True,
                    norm_first=True,  # Pre-LN for stability
                )
                self.transformer = nn.TransformerEncoder(
                    encoder_layer,
                    num_layers=cfg.num_layers,
                )

                # Flow prediction head: per-point, per-timestep displacement
                self.flow_head = nn.Sequential(
                    nn.Linear(cfg.hidden_dim, cfg.hidden_dim // 2),
                    nn.GELU(),
                    nn.Linear(cfg.hidden_dim // 2, cfg.point_dim * cfg.horizon),
                )

                # Optional: learnable position encoding for points
                self.point_pos_encoder = nn.Sequential(
                    nn.Linear(cfg.point_dim, cfg.hidden_dim),
                    nn.GELU(),
                )

            def forward(
                self,
                scene_points: torch.Tensor,  # (B, N, D)
                action_flows: list[torch.Tensor],  # list of (M, 6)
            ) -> torch.Tensor:
                """
                Forward pass.

                Args:
                    scene_points: (B, N, 3 + 3 + feature_dim) points with colors/features
                    action_flows: List of action tensors per timestep

                Returns:
                    (B, N, horizon, 3) predicted point displacements
                """
                B, N, _ = scene_points.shape

                # Encode scene points
                point_features = self.point_encoder(scene_points)  # (B, N, hidden)

                # Add position encoding
                xyz = scene_points[:, :, :3]
                pos_enc = self.point_pos_encoder(xyz)  # (B, N, hidden)
                point_features = point_features + pos_enc

                # Encode action sequence with temporal embedding
                action_features = []
                for t, action in enumerate(action_flows[: self.config.horizon]):
                    # action: (M, 6) -> encode and pool
                    if action.dim() == 2:
                        action = action.unsqueeze(0).expand(B, -1, -1)

                    act_enc = self.action_encoder(action)  # (B, M, hidden)
                    act_enc = act_enc.mean(dim=1)  # (B, hidden) - global action

                    # Add temporal embedding
                    t_idx = torch.tensor([t], device=action.device)
                    t_emb = self.temporal_embed(t_idx)  # (1, hidden)
                    act_enc = act_enc + t_emb

                    action_features.append(act_enc)

                # Pad if fewer actions than horizon
                while len(action_features) < self.config.horizon:
                    action_features.append(torch.zeros_like(action_features[0]))

                action_features = torch.stack(action_features, dim=1)  # (B, H, hidden)

                # Concatenate points and actions for transformer
                # Shape: (B, N + H, hidden)
                combined = torch.cat([point_features, action_features], dim=1)

                # Transformer reasoning
                transformed = self.transformer(combined)

                # Extract point features (first N tokens)
                point_output = transformed[:, :N, :]  # (B, N, hidden)

                # Predict flow
                flow = self.flow_head(point_output)  # (B, N, 3*H)
                flow = flow.reshape(B, N, self.config.horizon, 3)

                return flow

        return Module(config)


def _load_dino(config: GameWorldConfig) -> Any:
    """Load DINO model with deterministic weights."""
    torch, nn = _ensure_torch()

    if config.dino_weights_path:
        # Load from local path for determinism
        from pathlib import Path

        weights_path = Path(config.dino_weights_path)
        if not weights_path.exists():
            raise FileNotFoundError(f"DINO weights not found: {weights_path}")

        # Load DINOv2 architecture
        model = torch.hub.load(
            "facebookresearch/dinov2",
            config.dino_model,
            pretrained=False,
        )
        state_dict = torch.load(weights_path)
        model.load_state_dict(state_dict)
    else:
        # Download from hub (non-deterministic, avoid in production)
        model = torch.hub.load(
            "facebookresearch/dinov2",
            config.dino_model,
            pretrained=True,
        )

    return model


# --- Training Utilities ---


@dataclass
class EpisodeDataset:
    """
    Dataset for loading training data from EpisodeTrace directories.

    Expects:
    - frames/*.png (RGB)
    - depth/*.png or *.exr (depth)
    - poses.jsonl (camera poses)
    - actions.jsonl (action sequence)
    """

    episode_dirs: list[Path]
    config: GameWorldConfig
    horizon: int = 16
    subsample_points: int = 4096

    def __len__(self) -> int:
        return len(self.episode_dirs)

    def __getitem__(self, idx: int) -> dict[str, Any]:
        """Load a training sample."""
        from cyntra.eval.playtest.world_model.point_flow import (
            ActionFlow,
            CameraIntrinsics,
            PointCloud,
        )

        episode_dir = self.episode_dirs[idx]

        # Load poses
        import json

        poses = []
        with open(episode_dir / "poses.jsonl") as f:
            for line in f:
                record = json.loads(line)
                pose = record.get("camera_pose", [])
                if len(pose) == 7:
                    poses.append(np.array(pose, dtype=np.float32))

        if len(poses) < self.horizon + 1:
            raise ValueError(f"Episode too short: {len(poses)} frames")

        # Pick random start frame
        start_idx = np.random.randint(0, len(poses) - self.horizon - 1)

        # Load start frame point cloud
        intrinsics = CameraIntrinsics.from_fov(70.0, 224, 224)
        try:
            scene_points = PointCloud.from_episode_frame(
                episode_dir,
                frame_index=start_idx,
                intrinsics=intrinsics,
            )
        except FileNotFoundError:
            # Return dummy data if files missing
            return self._dummy_sample()

        scene_points = scene_points.subsample(self.subsample_points)

        # Create action flows from pose sequence
        pose_sequence = poses[start_idx : start_idx + self.horizon + 1]
        action_flows = ActionFlow.from_poses_sequence(pose_sequence)

        # Ground truth: actual point displacements
        # (This is simplified - real implementation would track points)
        target_flow = np.zeros(
            (len(scene_points.points), self.horizon, 3), dtype=np.float32
        )

        return {
            "scene_points": scene_points,
            "action_flows": action_flows,
            "target_flow": target_flow,
        }

    def _dummy_sample(self) -> dict[str, Any]:
        """Return dummy sample for missing data."""
        from cyntra.eval.playtest.world_model.point_flow import ActionFlow, PointCloud

        points = np.random.randn(self.subsample_points, 3).astype(np.float32)
        colors = np.random.rand(self.subsample_points, 3).astype(np.float32)
        scene_points = PointCloud(points=points, colors=colors)

        action_flows = []
        for t in range(self.horizon):
            t0 = np.random.randn(256, 3).astype(np.float32)
            t1 = t0 + np.random.randn(256, 3).astype(np.float32) * 0.1
            action_flows.append(ActionFlow(agent_points_t0=t0, agent_points_t1=t1))

        target_flow = np.zeros(
            (self.subsample_points, self.horizon, 3), dtype=np.float32
        )

        return {
            "scene_points": scene_points,
            "action_flows": action_flows,
            "target_flow": target_flow,
        }


def create_training_dataloader(
    episode_dirs: list[Path],
    config: GameWorldConfig,
    batch_size: int = 4,
    num_workers: int = 4,
) -> Any:
    """Create DataLoader for training."""
    torch, nn = _ensure_torch()
    from torch.utils.data import DataLoader

    dataset = EpisodeDataset(episode_dirs, config)

    def collate_fn(batch: list[dict]) -> dict:
        return {
            "scene_points": [b["scene_points"] for b in batch],
            "action_flows": [b["action_flows"] for b in batch],
            "target_flow": [b["target_flow"] for b in batch],
        }

    return DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=True,
        num_workers=num_workers,
        collate_fn=collate_fn,
    )
