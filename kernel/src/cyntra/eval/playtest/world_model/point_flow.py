"""
Point Flow Representations for GameWorld.

Based on PointWorld (arXiv:2601.03782) which represents both scene state and
actions as 3D point flows, enabling embodiment-agnostic world modeling.

Key concepts:
- PointCloud: Scene represented as 3D points with DINO-class features
- ActionFlow: Action represented as 3D displacement of agent geometry
- Both share a unified point-based representation for transformer processing
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    import torch
    import torch.nn as nn


@dataclass
class CameraIntrinsics:
    """Camera intrinsic parameters for depth unprojection."""

    fx: float  # Focal length x (pixels)
    fy: float  # Focal length y (pixels)
    cx: float  # Principal point x (pixels)
    cy: float  # Principal point y (pixels)
    width: int
    height: int

    @classmethod
    def from_fov(cls, fov_degrees: float, width: int, height: int) -> CameraIntrinsics:
        """Create intrinsics from a vertical field-of-view (common in games)."""
        fov_rad = np.radians(fov_degrees)
        fy = height / (2.0 * np.tan(fov_rad / 2.0))
        fx = fy * (width / float(height))  # Square pixels, derived from aspect ratio
        cx = width / 2.0
        cy = height / 2.0
        return cls(fx=fx, fy=fy, cx=cx, cy=cy, width=width, height=height)

    def to_matrix(self) -> np.ndarray:
        """Return 3x3 camera matrix K."""
        return np.array(
            [
                [self.fx, 0.0, self.cx],
                [0.0, self.fy, self.cy],
                [0.0, 0.0, 1.0],
            ],
            dtype=np.float32,
        )

    @classmethod
    def from_episode_metadata(cls, metadata: dict) -> CameraIntrinsics:
        """Create intrinsics from episode.json camera metadata."""
        camera = metadata.get("camera", {})
        intrinsics = camera.get("intrinsics", {})

        if intrinsics:
            return cls(
                fx=float(intrinsics.get("fx", 160.0)),
                fy=float(intrinsics.get("fy", 160.0)),
                cx=float(intrinsics.get("cx", 112.0)),
                cy=float(intrinsics.get("cy", 112.0)),
                width=int(intrinsics.get("width", 224)),
                height=int(intrinsics.get("height", 224)),
            )
        else:
            # Fallback to FOV-based computation
            fov = camera.get("fov_degrees", 70.0)
            resolution = camera.get("resolution", [224, 224])
            return cls.from_fov(fov, resolution[0], resolution[1])


def decode_depth_rgb24(
    depth_rgb: np.ndarray,
    far_clip: float = 100.0,
) -> np.ndarray:
    """
    Decode 24-bit RGB-encoded depth from Godot shader.

    The Godot depth shader encodes normalized linear depth (0-1) into
    RGB channels using 24-bit precision:
        scaled = normalized_depth * 16777215
        R = floor(scaled / 65536) / 255
        G = floor((scaled % 65536) / 256) / 255
        B = (scaled % 256) / 255

    Args:
        depth_rgb: (H, W, 3) RGB image with encoded depth, uint8 or float [0, 1]
        far_clip: Far clipping plane distance in meters

    Returns:
        (H, W) linear depth in meters
    """
    if depth_rgb.dtype == np.uint8:
        r = depth_rgb[:, :, 0].astype(np.float32)
        g = depth_rgb[:, :, 1].astype(np.float32)
        b = depth_rgb[:, :, 2].astype(np.float32)
    else:
        r = depth_rgb[:, :, 0] * 255.0
        g = depth_rgb[:, :, 1] * 255.0
        b = depth_rgb[:, :, 2] * 255.0

    # Reconstruct normalized depth from 24-bit encoding
    scaled = r * 65536.0 + g * 256.0 + b
    normalized = scaled / 16777215.0

    # Convert to linear depth in meters
    depth = normalized * far_clip

    return depth.astype(np.float32)


def load_depth_frame(
    depth_path: Path,
    far_clip: float = 100.0,
) -> np.ndarray:
    """
    Load depth frame from PNG file.

    Automatically detects encoding:
    - 24-bit RGB: Godot shader encoding
    - 16-bit grayscale: Depth in mm
    - 8-bit grayscale: Normalized depth

    Args:
        depth_path: Path to depth PNG file
        far_clip: Far clipping plane for RGB24 decoding

    Returns:
        (H, W) depth in meters
    """
    from PIL import Image

    img = Image.open(depth_path)
    arr = np.array(img)

    if arr.ndim == 3 and arr.shape[2] >= 3:
        # RGB encoded depth
        return decode_depth_rgb24(arr[:, :, :3], far_clip)
    elif arr.dtype == np.uint16:
        # 16-bit depth in mm
        return arr.astype(np.float32) / 1000.0
    else:
        # 8-bit normalized
        return arr.astype(np.float32) / 255.0 * far_clip


@dataclass
class PointCloud:
    """
    3D point cloud with optional features.

    Used to represent scene state for the world model.
    Points are in world coordinates unless specified otherwise.
    """

    points: np.ndarray  # (N, 3) xyz coordinates
    colors: np.ndarray | None = None  # (N, 3) RGB colors [0, 1]
    features: np.ndarray | None = None  # (N, D) per-point features (e.g., DINO)
    normals: np.ndarray | None = None  # (N, 3) surface normals

    # Metadata
    frame_index: int = 0
    timestamp_ms: float = 0.0
    camera_pose: np.ndarray | None = None  # (7,) [x, y, z, qx, qy, qz, qw]

    def __post_init__(self) -> None:
        """Validate array shapes."""
        if self.points.ndim != 2 or self.points.shape[1] != 3:
            raise ValueError(f"points must be (N, 3), got {self.points.shape}")
        n = len(self.points)
        if self.colors is not None and self.colors.shape != (n, 3):
            raise ValueError(f"colors must be ({n}, 3), got {self.colors.shape}")
        if self.normals is not None and self.normals.shape != (n, 3):
            raise ValueError(f"normals must be ({n}, 3), got {self.normals.shape}")

    def __len__(self) -> int:
        return len(self.points)

    @classmethod
    def from_rgbd(
        cls,
        rgb: np.ndarray,
        depth: np.ndarray,
        intrinsics: CameraIntrinsics,
        camera_pose: np.ndarray | None = None,
        dino_model: nn.Module | None = None,
        max_depth: float = 100.0,
        subsample: int = 1,
    ) -> PointCloud:
        """
        Create point cloud from RGB-D frame.

        Args:
            rgb: (H, W, 3) RGB image, uint8 or float [0, 1]
            depth: (H, W) depth map in meters
            intrinsics: Camera intrinsic parameters
            camera_pose: (7,) [x, y, z, qx, qy, qz, qw] world-space pose
            dino_model: Optional DINO model for feature extraction
            max_depth: Maximum valid depth value
            subsample: Subsample factor for reducing point count

        Returns:
            PointCloud with points in camera space (or world space if pose given)
        """
        import torch

        h, w = depth.shape[:2]

        # Normalize RGB
        if rgb.dtype == np.uint8:
            rgb_float = rgb.astype(np.float32) / 255.0
        else:
            rgb_float = rgb.astype(np.float32)

        # Create pixel grid
        v, u = np.meshgrid(
            np.arange(0, h, subsample),
            np.arange(0, w, subsample),
            indexing="ij",
        )
        u = u.astype(np.float32).ravel()
        v = v.astype(np.float32).ravel()

        # Sample depth
        depth_sampled = depth[::subsample, ::subsample].ravel()

        # Filter invalid depths
        valid = (depth_sampled > 0) & (depth_sampled < max_depth) & np.isfinite(depth_sampled)
        u = u[valid]
        v = v[valid]
        z = depth_sampled[valid]

        # Back-project to 3D (camera coordinates)
        x = (u - intrinsics.cx) * z / intrinsics.fx
        y = (v - intrinsics.cy) * z / intrinsics.fy
        points_cam = np.stack([x, y, z], axis=-1)

        # Transform to world coordinates if pose given
        if camera_pose is not None:
            points_world = _transform_points(points_cam, camera_pose)
        else:
            points_world = points_cam

        # Sample colors
        u_idx = (u / subsample).astype(np.int32)
        v_idx = (v / subsample).astype(np.int32)
        rgb_sampled = rgb_float[::subsample, ::subsample]
        colors = rgb_sampled[v_idx, u_idx]

        # Extract DINO features if model provided
        features = None
        if dino_model is not None:
            features = _extract_dino_features(rgb, dino_model, u, v, subsample)

        return cls(
            points=points_world.astype(np.float32),
            colors=colors.astype(np.float32),
            features=features,
            camera_pose=camera_pose,
        )

    @classmethod
    def from_episode_frame(
        cls,
        episode_dir: Path,
        frame_index: int,
        intrinsics: CameraIntrinsics | None = None,
        dino_model: nn.Module | None = None,
    ) -> PointCloud:
        """
        Load point cloud from an EpisodeTrace frame.

        Expects:
        - episode_dir/frames/{frame_index:06d}.png (RGB)
        - episode_dir/depth/{frame_index:06d}.exr or .png (depth)
        - episode_dir/poses.jsonl (camera poses)
        - episode_dir/episode.json (metadata with camera intrinsics)
        """
        import json

        from PIL import Image

        # Load episode metadata for camera intrinsics and depth config
        episode_json = episode_dir / "episode.json"
        metadata: dict = {}
        far_clip = 100.0

        if episode_json.exists():
            try:
                metadata = json.loads(episode_json.read_text())
                depth_cfg = metadata.get("depth", {})
                far_clip = depth_cfg.get("far_clip", 100.0)
            except Exception:
                pass

        # Load RGB
        rgb_path = episode_dir / "frames" / f"{frame_index:06d}.png"
        if not rgb_path.exists():
            raise FileNotFoundError(f"RGB frame not found: {rgb_path}")
        rgb = np.array(Image.open(rgb_path))

        # Load depth using smart loader
        depth_exr = episode_dir / "depth" / f"{frame_index:06d}.exr"
        depth_png = episode_dir / "depth" / f"{frame_index:06d}.png"

        if depth_exr.exists():
            depth = _load_exr_depth(depth_exr)
        elif depth_png.exists():
            depth = load_depth_frame(depth_png, far_clip=far_clip)
        else:
            raise FileNotFoundError(f"Depth frame not found: {depth_exr} or {depth_png}")

        # Load camera pose from poses.jsonl
        camera_pose = None
        poses_path = episode_dir / "poses.jsonl"
        if poses_path.exists():
            with open(poses_path) as f:
                for line in f:
                    record = json.loads(line)
                    if record.get("frame") == frame_index:
                        pose_list = record.get("camera_pose", [])
                        if len(pose_list) == 7:
                            camera_pose = np.array(pose_list, dtype=np.float32)
                        break

        # Load intrinsics from episode metadata or use defaults
        if intrinsics is None:
            if metadata:
                intrinsics = CameraIntrinsics.from_episode_metadata(metadata)
            else:
                intrinsics = CameraIntrinsics.from_fov(70.0, rgb.shape[1], rgb.shape[0])

        return cls.from_rgbd(
            rgb=rgb,
            depth=depth,
            intrinsics=intrinsics,
            camera_pose=camera_pose,
            dino_model=dino_model,
        )

    def to_tensor(self, device: str = "cpu") -> torch.Tensor:
        """Convert to PyTorch tensor (N, 3 + C + D)."""
        import torch

        components = [self.points]
        if self.colors is not None:
            components.append(self.colors)
        if self.features is not None:
            components.append(self.features)

        combined = np.concatenate(components, axis=-1)
        return torch.from_numpy(combined).to(device)

    def subsample(self, n_points: int, seed: int | None = None) -> PointCloud:
        """Random subsample to fixed number of points."""
        rng = np.random.default_rng(seed)
        if len(self.points) <= n_points:
            return self

        indices = rng.choice(len(self.points), size=n_points, replace=False)
        return PointCloud(
            points=self.points[indices],
            colors=self.colors[indices] if self.colors is not None else None,
            features=self.features[indices] if self.features is not None else None,
            normals=self.normals[indices] if self.normals is not None else None,
            frame_index=self.frame_index,
            timestamp_ms=self.timestamp_ms,
            camera_pose=self.camera_pose,
        )


@dataclass
class ActionFlow:
    """
    Action represented as 3D point flow.

    Instead of embodiment-specific joint positions, actions are represented
    as the 3D displacement of agent geometry over time. This enables
    embodiment-agnostic world modeling.
    """

    agent_points_t0: np.ndarray  # (M, 3) agent geometry at t=0
    agent_points_t1: np.ndarray  # (M, 3) agent geometry at t=1

    # Original action for reference
    action_dict: dict[str, Any] = field(default_factory=dict)
    timestep: int = 0

    def __post_init__(self) -> None:
        if self.agent_points_t0.shape != self.agent_points_t1.shape:
            raise ValueError("t0 and t1 point arrays must have same shape")

    @property
    def flow(self) -> np.ndarray:
        """3D displacement vectors (M, 3)."""
        return self.agent_points_t1 - self.agent_points_t0

    @property
    def mean_displacement(self) -> np.ndarray:
        """Mean displacement vector (3,)."""
        return self.flow.mean(axis=0)

    @property
    def displacement_magnitude(self) -> float:
        """Mean displacement magnitude."""
        return float(np.linalg.norm(self.flow, axis=-1).mean())

    @classmethod
    def from_action(
        cls,
        action: dict[str, Any],
        agent_pose_t0: np.ndarray,
        agent_pose_t1: np.ndarray,
        agent_bbox_size: tuple[float, float, float] = (0.6, 1.8, 0.6),
        n_sample_points: int = 256,
        seed: int | None = None,
    ) -> ActionFlow:
        """
        Convert discrete action to point flow.

        For game agents, we sample points on a bounding box representing
        the agent's geometry and compute their displacement.

        Args:
            action: Action dictionary with move_vector, look_delta, etc.
            agent_pose_t0: (7,) pose before action [x, y, z, qx, qy, qz, qw]
            agent_pose_t1: (7,) pose after action
            agent_bbox_size: (w, h, d) agent bounding box dimensions
            n_sample_points: Number of points to sample on agent geometry
            seed: Random seed for deterministic sampling

        Returns:
            ActionFlow with sampled point displacements
        """
        rng = np.random.default_rng(seed)

        # Sample points uniformly in agent bounding box (local coordinates)
        w, h, d = agent_bbox_size
        local_points = rng.uniform(
            low=[-w / 2, 0, -d / 2],
            high=[w / 2, h, d / 2],
            size=(n_sample_points, 3),
        ).astype(np.float32)

        # Transform to world coordinates at t0 and t1
        points_t0 = _transform_points(local_points, agent_pose_t0)
        points_t1 = _transform_points(local_points, agent_pose_t1)

        return cls(
            agent_points_t0=points_t0,
            agent_points_t1=points_t1,
            action_dict=action,
        )

    @classmethod
    def from_poses_sequence(
        cls,
        poses: list[np.ndarray],
        agent_bbox_size: tuple[float, float, float] = (0.6, 1.8, 0.6),
        n_sample_points: int = 256,
        seed: int = 42,
    ) -> list[ActionFlow]:
        """
        Create action flow sequence from pose sequence.

        Args:
            poses: List of (7,) poses [x, y, z, qx, qy, qz, qw]
            agent_bbox_size: Agent bounding box dimensions
            n_sample_points: Points per flow
            seed: Random seed

        Returns:
            List of ActionFlow for each transition
        """
        if len(poses) < 2:
            return []

        flows = []
        for i in range(len(poses) - 1):
            flow = cls.from_action(
                action={},
                agent_pose_t0=poses[i],
                agent_pose_t1=poses[i + 1],
                agent_bbox_size=agent_bbox_size,
                n_sample_points=n_sample_points,
                seed=seed,
            )
            flow.timestep = i
            flows.append(flow)

        return flows

    def to_tensor(self, device: str = "cpu") -> torch.Tensor:
        """Convert to tensor (M, 6) with [t0_xyz, t1_xyz]."""
        import torch

        combined = np.concatenate([self.agent_points_t0, self.agent_points_t1], axis=-1)
        return torch.from_numpy(combined).to(device)


# --- Helper Functions ---


def _transform_points(points: np.ndarray, pose: np.ndarray) -> np.ndarray:
    """
    Transform points by pose [x, y, z, qx, qy, qz, qw].

    Args:
        points: (N, 3) points in local coordinates
        pose: (7,) pose vector

    Returns:
        (N, 3) points in world coordinates
    """
    from scipy.spatial.transform import Rotation

    translation = pose[:3]
    quat = pose[3:]  # [qx, qy, qz, qw]

    # scipy expects [x, y, z, w] which matches our format
    rot = Rotation.from_quat(quat)
    rotated = rot.apply(points)

    return rotated + translation


def _extract_dino_features(
    rgb: np.ndarray,
    dino_model: nn.Module,
    u: np.ndarray,
    v: np.ndarray,
    subsample: int,
) -> np.ndarray:
    """
    Extract DINO features for sampled points.

    Args:
        rgb: (H, W, 3) RGB image
        dino_model: DINO model
        u, v: Pixel coordinates of sampled points
        subsample: Subsample factor used

    Returns:
        (N, D) per-point features
    """
    import torch
    import torch.nn.functional as F

    # Prepare image for DINO
    if rgb.dtype == np.uint8:
        rgb_tensor = torch.from_numpy(rgb).float() / 255.0
    else:
        rgb_tensor = torch.from_numpy(rgb).float()

    # DINO expects (B, C, H, W)
    rgb_tensor = rgb_tensor.permute(2, 0, 1).unsqueeze(0)

    # ImageNet normalization
    mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
    rgb_tensor = (rgb_tensor - mean) / std

    # Extract features
    with torch.no_grad():
        # DINOv2 returns dict with 'x_norm_patchtokens'
        out = dino_model(rgb_tensor)
        if isinstance(out, dict):
            features = out.get("x_norm_patchtokens", out.get("x_prenorm", None))
            if features is None:
                # Fallback: use last hidden state
                features = list(out.values())[0]
        else:
            features = out

    # features: (1, n_patches, D)
    # Reshape to spatial grid
    h, w = rgb.shape[:2]
    patch_size = 14  # DINOv2 default
    h_patches = h // patch_size
    w_patches = w // patch_size
    d = features.shape[-1]

    features = features.reshape(1, h_patches, w_patches, d).permute(0, 3, 1, 2)

    # Interpolate to full resolution
    features = F.interpolate(features, size=(h, w), mode="bilinear", align_corners=False)
    features = features.squeeze(0).permute(1, 2, 0)  # (H, W, D)

    # Sample at point locations
    u_idx = (u / subsample).astype(np.int32).clip(0, w - 1)
    v_idx = (v / subsample).astype(np.int32).clip(0, h - 1)
    point_features = features[v_idx, u_idx].numpy()

    return point_features


def _load_exr_depth(path: Path) -> np.ndarray:
    """Load depth from EXR file."""
    try:
        import OpenEXR
        import Imath

        exr = OpenEXR.InputFile(str(path))
        header = exr.header()
        dw = header["dataWindow"]
        w = dw.max.x - dw.min.x + 1
        h = dw.max.y - dw.min.y + 1

        # Read Z channel
        z_str = exr.channel("Z", Imath.PixelType(Imath.PixelType.FLOAT))
        depth = np.frombuffer(z_str, dtype=np.float32).reshape(h, w)
        return depth

    except ImportError:
        # Fallback: try imageio
        import os

        os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
        import imageio.v3 as iio

        depth = iio.imread(str(path))
        if depth.ndim == 3:
            depth = depth[:, :, 0]
        return depth.astype(np.float32)
