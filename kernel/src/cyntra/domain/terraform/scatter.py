"""
Scatter System for Terraform.

Distributes prefabs across terrain using Poisson disk sampling
with terrain-aware constraints (slope, height, layer masks).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np


@dataclass
class ScatterPlacement:
    """A single scatter placement."""
    prefab_id: str
    position: tuple[float, float, float]  # World XYZ
    rotation: tuple[float, float, float]  # Euler XYZ degrees
    scale: tuple[float, float, float]  # Scale XYZ
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "prefab_id": self.prefab_id,
            "position": [float(x) for x in self.position],
            "rotation": [float(x) for x in self.rotation],
            "scale": [float(x) for x in self.scale],
            "metadata": self.metadata,
        }


@dataclass
class ScatterRule:
    """Configuration for scattering a prefab type."""
    prefab_id: str
    display_name: str = ""

    # Density and spacing
    density: float = 0.01  # Instances per m^2
    min_spacing_m: float = 2.0  # Minimum distance between instances
    max_spacing_m: float | None = None  # Maximum (for grid-like distribution)

    # Height constraints
    height_min_m: float = -1000.0
    height_max_m: float = 10000.0

    # Slope constraints (degrees)
    slope_min_deg: float = 0.0
    slope_max_deg: float = 45.0

    # Layer constraints (splatmap layer IDs)
    allowed_layers: list[str] = field(default_factory=list)
    layer_weight_threshold: float = 0.3  # Minimum layer weight to place

    # Variation
    scale_min: float = 0.8
    scale_max: float = 1.2
    rotation_y_random: bool = True  # Random Y rotation
    rotation_align_slope: bool = True  # Align to terrain normal

    # Clustering
    cluster_enabled: bool = False
    cluster_count_min: int = 3
    cluster_count_max: int = 8
    cluster_radius_m: float = 5.0

    # Priority (higher = placed first, claims space)
    priority: int = 0

    @classmethod
    def from_dict(cls, data: dict) -> ScatterRule:
        return cls(
            prefab_id=data["prefab_id"],
            display_name=data.get("display_name", data["prefab_id"]),
            density=data.get("density", 0.01),
            min_spacing_m=data.get("min_spacing_m", 2.0),
            max_spacing_m=data.get("max_spacing_m"),
            height_min_m=data.get("height_min_m", -1000.0),
            height_max_m=data.get("height_max_m", 10000.0),
            slope_min_deg=data.get("slope_min_deg", 0.0),
            slope_max_deg=data.get("slope_max_deg", 45.0),
            allowed_layers=data.get("allowed_layers", []),
            layer_weight_threshold=data.get("layer_weight_threshold", 0.3),
            scale_min=data.get("scale_min", 0.8),
            scale_max=data.get("scale_max", 1.2),
            rotation_y_random=data.get("rotation_y_random", True),
            rotation_align_slope=data.get("rotation_align_slope", True),
            cluster_enabled=data.get("cluster_enabled", False),
            cluster_count_min=data.get("cluster_count_min", 3),
            cluster_count_max=data.get("cluster_count_max", 8),
            cluster_radius_m=data.get("cluster_radius_m", 5.0),
            priority=data.get("priority", 0),
        )


@dataclass
class ScatterConfig:
    """Configuration for scatter system."""
    enabled: bool = True
    seed: int = 42
    method: str = "poisson"  # poisson, grid, random
    rules: list[ScatterRule] = field(default_factory=list)
    global_density_multiplier: float = 1.0
    max_instances_total: int = 100000  # Safety limit

    @classmethod
    def from_dict(cls, data: dict) -> ScatterConfig:
        rules = [ScatterRule.from_dict(r) for r in data.get("rules", [])]
        return cls(
            enabled=data.get("enabled", True),
            seed=data.get("seed", 42),
            method=data.get("method", "poisson"),
            rules=sorted(rules, key=lambda r: -r.priority),
            global_density_multiplier=data.get("global_density_multiplier", 1.0),
            max_instances_total=data.get("max_instances_total", 100000),
        )

    @classmethod
    def load(cls, path: Path) -> ScatterConfig:
        """Load scatter config from YAML file."""
        import yaml

        if path.is_dir():
            path = path / "scatter.yaml"

        with open(path) as f:
            data = yaml.safe_load(f)

        return cls.from_dict(data.get("scatter", data))


@dataclass
class ScatterResult:
    """Result of scatter generation."""
    placements: list[ScatterPlacement]
    prefab_counts: dict[str, int]
    statistics: dict[str, Any]
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        # Ensure all numeric values are JSON serializable
        stats = {}
        for k, v in self.statistics.items():
            if isinstance(v, (tuple, list)):
                stats[k] = [float(x) if hasattr(x, '__float__') else x for x in v]
            elif hasattr(v, '__float__'):
                stats[k] = float(v)
            else:
                stats[k] = v

        return {
            "enabled": True,
            "placement_count": len(self.placements),
            "prefab_counts": self.prefab_counts,
            "placements": [p.to_dict() for p in self.placements],
            "statistics": stats,
        }


class ScatterSystem:
    """Scatter system for distributing prefabs across terrain."""

    def __init__(self, config: ScatterConfig, seed: int | None = None):
        self.config = config
        self.seed = seed if seed is not None else config.seed
        self._rng = np.random.default_rng(self.seed)

    def generate(
        self,
        heightmap: np.ndarray,
        extent_m: tuple[float, float],
        meters_per_pixel: float,
        layer_weights: dict[str, np.ndarray] | None = None,
    ) -> ScatterResult:
        """
        Generate scatter placements.

        Args:
            heightmap: 2D array of height values in meters
            extent_m: World extent (width, height) in meters
            meters_per_pixel: Scale factor
            layer_weights: Optional dict mapping layer_id to weight map

        Returns:
            ScatterResult with placements
        """
        if not self.config.enabled:
            return ScatterResult(
                placements=[],
                prefab_counts={},
                statistics={"enabled": False},
            )

        # Compute terrain properties
        slope = self._compute_slope(heightmap, meters_per_pixel)
        normals = self._compute_normals(heightmap, meters_per_pixel)

        layer_weights = layer_weights or {}

        all_placements: list[ScatterPlacement] = []
        prefab_counts: dict[str, int] = {}
        occupancy_grid = self._create_occupancy_grid(extent_m, min_spacing=1.0)

        # Process rules by priority (highest first)
        for rule in self.config.rules:
            if len(all_placements) >= self.config.max_instances_total:
                break

            # Generate candidate points
            candidates = self._generate_candidates(
                rule, extent_m, heightmap.shape, meters_per_pixel
            )

            # Filter by terrain constraints
            valid_placements = []
            for cx, cy in candidates:
                if len(all_placements) + len(valid_placements) >= self.config.max_instances_total:
                    break

                # Convert to pixel coordinates
                px = int(cx / meters_per_pixel)
                py = int(cy / meters_per_pixel)

                if px < 0 or px >= heightmap.shape[1] or py < 0 or py >= heightmap.shape[0]:
                    continue

                # Check height constraint
                height = heightmap[py, px]
                if height < rule.height_min_m or height > rule.height_max_m:
                    continue

                # Check slope constraint
                point_slope = slope[py, px]
                if point_slope < rule.slope_min_deg or point_slope > rule.slope_max_deg:
                    continue

                # Check layer constraint
                if rule.allowed_layers and layer_weights:
                    layer_ok = False
                    for layer_id in rule.allowed_layers:
                        if layer_id in layer_weights:
                            weight = layer_weights[layer_id][py, px]
                            if weight >= rule.layer_weight_threshold:
                                layer_ok = True
                                break
                    if not layer_ok:
                        continue

                # Check occupancy (spacing)
                if not self._check_occupancy(occupancy_grid, cx, cy, rule.min_spacing_m, extent_m):
                    continue

                # Create placement
                placement = self._create_placement(
                    rule, cx, cy, height, normals, py, px
                )
                valid_placements.append(placement)

                # Mark occupancy
                self._mark_occupancy(occupancy_grid, cx, cy, rule.min_spacing_m, extent_m)

            # Add cluster instances if enabled
            if rule.cluster_enabled:
                clustered = []
                for placement in valid_placements:
                    clustered.append(placement)
                    cluster_count = self._rng.integers(
                        rule.cluster_count_min, rule.cluster_count_max + 1
                    )
                    for _ in range(cluster_count - 1):
                        # Generate offset within cluster radius
                        angle = self._rng.uniform(0, 2 * np.pi)
                        dist = self._rng.uniform(0, rule.cluster_radius_m)
                        cx = placement.position[0] + dist * np.cos(angle)
                        cy = placement.position[1] + dist * np.sin(angle)

                        # Get height at cluster point
                        px = int(cx / meters_per_pixel)
                        py_new = int(cy / meters_per_pixel)
                        if 0 <= px < heightmap.shape[1] and 0 <= py_new < heightmap.shape[0]:
                            height = heightmap[py_new, px]
                            cluster_placement = self._create_placement(
                                rule, cx, cy, height, normals, py_new, px
                            )
                            clustered.append(cluster_placement)
                valid_placements = clustered

            all_placements.extend(valid_placements)
            prefab_counts[rule.prefab_id] = len(valid_placements)

        return ScatterResult(
            placements=all_placements,
            prefab_counts=prefab_counts,
            statistics={
                "total_placements": len(all_placements),
                "rules_processed": len(self.config.rules),
                "extent_m": extent_m,
                "seed": self.seed,
            },
        )

    def _compute_slope(self, heightmap: np.ndarray, mpp: float) -> np.ndarray:
        """Compute slope in degrees."""
        gy, gx = np.gradient(heightmap, mpp)
        slope_rad = np.arctan(np.sqrt(gx**2 + gy**2))
        return np.degrees(slope_rad)

    def _compute_normals(self, heightmap: np.ndarray, mpp: float) -> np.ndarray:
        """Compute terrain normals (HxWx3)."""
        gy, gx = np.gradient(heightmap, mpp)
        h, w = heightmap.shape

        normals = np.zeros((h, w, 3), dtype=np.float32)
        normals[:, :, 0] = -gx
        normals[:, :, 1] = -gy
        normals[:, :, 2] = 1.0

        # Normalize
        length = np.sqrt(normals[:, :, 0]**2 + normals[:, :, 1]**2 + normals[:, :, 2]**2)
        length = np.maximum(length, 1e-8)
        normals /= length[:, :, np.newaxis]

        return normals

    def _create_occupancy_grid(
        self, extent_m: tuple[float, float], min_spacing: float
    ) -> np.ndarray:
        """Create occupancy grid for spacing checks."""
        cell_size = min_spacing / 2  # Use half min_spacing for resolution
        grid_w = int(extent_m[0] / cell_size) + 1
        grid_h = int(extent_m[1] / cell_size) + 1
        return np.zeros((grid_h, grid_w), dtype=np.float32)

    def _check_occupancy(
        self,
        grid: np.ndarray,
        x: float,
        y: float,
        min_spacing: float,
        extent_m: tuple[float, float],
    ) -> bool:
        """Check if position is far enough from existing placements."""
        cell_size = extent_m[0] / (grid.shape[1] - 1)
        gx = int(x / cell_size)
        gy = int(y / cell_size)
        radius_cells = int(min_spacing / cell_size) + 1

        for dy in range(-radius_cells, radius_cells + 1):
            for dx in range(-radius_cells, radius_cells + 1):
                check_x = gx + dx
                check_y = gy + dy
                if 0 <= check_x < grid.shape[1] and 0 <= check_y < grid.shape[0]:
                    if grid[check_y, check_x] > 0:
                        # Check actual distance
                        occupied_x = check_x * cell_size
                        occupied_y = check_y * cell_size
                        dist = math.sqrt((x - occupied_x)**2 + (y - occupied_y)**2)
                        if dist < min_spacing:
                            return False
        return True

    def _mark_occupancy(
        self,
        grid: np.ndarray,
        x: float,
        y: float,
        spacing: float,
        extent_m: tuple[float, float],
    ) -> None:
        """Mark position as occupied."""
        cell_size = extent_m[0] / (grid.shape[1] - 1)
        gx = int(x / cell_size)
        gy = int(y / cell_size)
        if 0 <= gx < grid.shape[1] and 0 <= gy < grid.shape[0]:
            grid[gy, gx] = spacing

    def _generate_candidates(
        self,
        rule: ScatterRule,
        extent_m: tuple[float, float],
        grid_shape: tuple[int, int],
        mpp: float,
    ) -> list[tuple[float, float]]:
        """Generate candidate positions using configured method."""
        density = rule.density * self.config.global_density_multiplier
        area = extent_m[0] * extent_m[1]
        target_count = int(area * density)

        if self.config.method == "poisson":
            return self._poisson_disk_sampling(
                extent_m, rule.min_spacing_m, target_count
            )
        elif self.config.method == "grid":
            return self._grid_sampling(extent_m, rule.min_spacing_m)
        else:  # random
            return self._random_sampling(extent_m, target_count)

    def _poisson_disk_sampling(
        self,
        extent_m: tuple[float, float],
        min_dist: float,
        target_count: int,
    ) -> list[tuple[float, float]]:
        """Generate points using Poisson disk sampling (Bridson's algorithm)."""
        width, height = extent_m
        cell_size = min_dist / math.sqrt(2)

        grid_w = int(width / cell_size) + 1
        grid_h = int(height / cell_size) + 1
        grid: list[list[tuple[float, float] | None]] = [[None] * grid_w for _ in range(grid_h)]

        points: list[tuple[float, float]] = []
        active: list[tuple[float, float]] = []

        # Start with random point
        x0 = self._rng.uniform(0, width)
        y0 = self._rng.uniform(0, height)
        points.append((x0, y0))
        active.append((x0, y0))

        gx, gy = int(x0 / cell_size), int(y0 / cell_size)
        if 0 <= gx < grid_w and 0 <= gy < grid_h:
            grid[gy][gx] = (x0, y0)

        k = 30  # Number of attempts per point

        while active and len(points) < target_count * 2:
            idx = self._rng.integers(0, len(active))
            point = active[idx]

            found = False
            for _ in range(k):
                # Generate random point in annulus
                angle = self._rng.uniform(0, 2 * math.pi)
                r = self._rng.uniform(min_dist, 2 * min_dist)
                nx = point[0] + r * math.cos(angle)
                ny = point[1] + r * math.sin(angle)

                # Check bounds
                if nx < 0 or nx >= width or ny < 0 or ny >= height:
                    continue

                # Check distance to neighbors
                gx = int(nx / cell_size)
                gy = int(ny / cell_size)

                valid = True
                for dy in range(-2, 3):
                    for dx in range(-2, 3):
                        check_x = gx + dx
                        check_y = gy + dy
                        if 0 <= check_x < grid_w and 0 <= check_y < grid_h:
                            neighbor = grid[check_y][check_x]
                            if neighbor is not None:
                                dist = math.sqrt(
                                    (nx - neighbor[0])**2 + (ny - neighbor[1])**2
                                )
                                if dist < min_dist:
                                    valid = False
                                    break
                    if not valid:
                        break

                if valid:
                    points.append((nx, ny))
                    active.append((nx, ny))
                    grid[gy][gx] = (nx, ny)
                    found = True
                    break

            if not found:
                active.pop(idx)

        return points[:target_count]

    def _grid_sampling(
        self,
        extent_m: tuple[float, float],
        spacing: float,
    ) -> list[tuple[float, float]]:
        """Generate points on a jittered grid."""
        width, height = extent_m
        points = []

        x = spacing / 2
        while x < width:
            y = spacing / 2
            while y < height:
                # Add jitter
                jx = x + self._rng.uniform(-spacing * 0.3, spacing * 0.3)
                jy = y + self._rng.uniform(-spacing * 0.3, spacing * 0.3)
                jx = max(0, min(width - 0.01, jx))
                jy = max(0, min(height - 0.01, jy))
                points.append((jx, jy))
                y += spacing
            x += spacing

        return points

    def _random_sampling(
        self,
        extent_m: tuple[float, float],
        count: int,
    ) -> list[tuple[float, float]]:
        """Generate uniformly random points."""
        x = self._rng.uniform(0, extent_m[0], count)
        y = self._rng.uniform(0, extent_m[1], count)
        return list(zip(x, y))

    def _create_placement(
        self,
        rule: ScatterRule,
        x: float,
        y: float,
        height: float,
        normals: np.ndarray,
        py: int,
        px: int,
    ) -> ScatterPlacement:
        """Create a scatter placement with variation."""
        # Random scale
        scale_factor = self._rng.uniform(rule.scale_min, rule.scale_max)
        scale = (scale_factor, scale_factor, scale_factor)

        # Rotation
        rot_x = 0.0
        rot_y = 0.0
        rot_z = 0.0

        if rule.rotation_y_random:
            rot_y = self._rng.uniform(0, 360)

        if rule.rotation_align_slope:
            normal = normals[py, px]
            # Calculate rotation to align with terrain normal
            # Simplified: just tilt X and Z based on normal
            rot_x = math.degrees(math.asin(-normal[1]))  # Pitch
            rot_z = math.degrees(math.asin(normal[0]))   # Roll

        return ScatterPlacement(
            prefab_id=rule.prefab_id,
            position=(x, y, height),
            rotation=(rot_x, rot_y, rot_z),
            scale=scale,
        )


# Default scatter presets
DEFAULT_SCATTER_RULES = {
    "forest": [
        {
            "prefab_id": "tree_oak_01",
            "density": 0.02,
            "min_spacing_m": 4.0,
            "height_min_m": 5,
            "height_max_m": 200,
            "slope_max_deg": 30,
            "allowed_layers": ["grass"],
            "scale_min": 0.7,
            "scale_max": 1.3,
            "priority": 10,
        },
        {
            "prefab_id": "tree_pine_01",
            "density": 0.015,
            "min_spacing_m": 3.5,
            "height_min_m": 100,
            "height_max_m": 300,
            "slope_max_deg": 35,
            "allowed_layers": ["grass", "rock"],
            "priority": 9,
        },
        {
            "prefab_id": "bush_01",
            "density": 0.05,
            "min_spacing_m": 1.5,
            "height_max_m": 200,
            "slope_max_deg": 40,
            "allowed_layers": ["grass"],
            "scale_min": 0.6,
            "scale_max": 1.4,
            "priority": 5,
        },
        {
            "prefab_id": "rock_small_01",
            "density": 0.03,
            "min_spacing_m": 1.0,
            "slope_min_deg": 15,
            "slope_max_deg": 60,
            "allowed_layers": ["rock", "grass"],
            "cluster_enabled": True,
            "cluster_count_min": 2,
            "cluster_count_max": 5,
            "cluster_radius_m": 3.0,
            "priority": 3,
        },
    ],
    "desert": [
        {
            "prefab_id": "cactus_01",
            "density": 0.005,
            "min_spacing_m": 8.0,
            "slope_max_deg": 20,
            "allowed_layers": ["sand"],
            "priority": 10,
        },
        {
            "prefab_id": "rock_desert_01",
            "density": 0.01,
            "min_spacing_m": 5.0,
            "allowed_layers": ["sand", "rock"],
            "cluster_enabled": True,
            "priority": 5,
        },
    ],
}


def get_default_scatter_config(preset: str = "forest") -> ScatterConfig:
    """Get a default scatter configuration preset."""
    if preset not in DEFAULT_SCATTER_RULES:
        preset = "forest"

    return ScatterConfig.from_dict({
        "enabled": True,
        "rules": DEFAULT_SCATTER_RULES[preset],
    })
