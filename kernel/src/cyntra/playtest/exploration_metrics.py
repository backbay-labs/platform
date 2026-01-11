"""
Exploration Quality Metrics - Measure episode quality for training.

Provides metrics to quantify:
- Spatial coverage (how much of the world was explored)
- Action diversity (variety of actions taken)
- Trajectory quality (movement patterns, interaction density)

These metrics enable filtering low-quality episodes and tracking exploration progress.
"""

from __future__ import annotations

import json
import math
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np


@dataclass
class SpatialCoverage:
    """Tracks spatial coverage using voxel hashing."""

    voxel_size: float = 1.0  # Size of each voxel in world units
    visited_voxels: set[tuple[int, int, int]] = field(default_factory=set)
    position_history: list[tuple[float, float, float]] = field(default_factory=list)

    def add_position(self, x: float, y: float, z: float) -> None:
        """Record a visited position."""
        self.position_history.append((x, y, z))
        voxel = self._position_to_voxel(x, y, z)
        self.visited_voxels.add(voxel)

    def _position_to_voxel(self, x: float, y: float, z: float) -> tuple[int, int, int]:
        """Convert world position to voxel coordinates."""
        return (
            int(math.floor(x / self.voxel_size)),
            int(math.floor(y / self.voxel_size)),
            int(math.floor(z / self.voxel_size)),
        )

    @property
    def unique_voxels(self) -> int:
        """Number of unique voxels visited."""
        return len(self.visited_voxels)

    @property
    def total_distance(self) -> float:
        """Total distance traveled."""
        if len(self.position_history) < 2:
            return 0.0

        total = 0.0
        for i in range(1, len(self.position_history)):
            p1 = self.position_history[i - 1]
            p2 = self.position_history[i]
            total += math.sqrt((p2[0] - p1[0]) ** 2 + (p2[1] - p1[1]) ** 2 + (p2[2] - p1[2]) ** 2)
        return total

    @property
    def bounding_box_volume(self) -> float:
        """Volume of bounding box containing all visited positions."""
        if not self.position_history:
            return 0.0

        xs = [p[0] for p in self.position_history]
        ys = [p[1] for p in self.position_history]
        zs = [p[2] for p in self.position_history]

        return (max(xs) - min(xs)) * (max(ys) - min(ys) + 0.1) * (max(zs) - min(zs))

    @property
    def coverage_density(self) -> float:
        """Ratio of visited voxels to bounding box voxels."""
        if not self.visited_voxels:
            return 0.0

        # Compute bounding box in voxel space
        vx = [v[0] for v in self.visited_voxels]
        vy = [v[1] for v in self.visited_voxels]
        vz = [v[2] for v in self.visited_voxels]

        bbox_voxels = (max(vx) - min(vx) + 1) * (max(vy) - min(vy) + 1) * (max(vz) - min(vz) + 1)

        return len(self.visited_voxels) / max(1, bbox_voxels)

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dict."""
        return {
            "voxel_size": self.voxel_size,
            "unique_voxels": self.unique_voxels,
            "total_distance": self.total_distance,
            "bounding_box_volume": self.bounding_box_volume,
            "coverage_density": self.coverage_density,
            "position_count": len(self.position_history),
        }

    def merge(self, other: SpatialCoverage) -> SpatialCoverage:
        """Merge coverage from another instance (for aggregation)."""
        merged = SpatialCoverage(voxel_size=self.voxel_size)
        merged.visited_voxels = self.visited_voxels | other.visited_voxels
        merged.position_history = self.position_history + other.position_history
        return merged


@dataclass
class ActionDiversity:
    """Measures diversity of actions taken."""

    action_counts: Counter = field(default_factory=Counter)
    continuous_actions: list[tuple[float, float, float, float]] = field(default_factory=list)
    button_counts: Counter = field(default_factory=Counter)

    def add_action(self, action: dict) -> None:
        """Record an action."""
        # Track continuous actions (movement, look)
        # Support both flat keys (move_x, move_y) and move_vector format [x, 0, z]
        if "move_vector" in action:
            mv = action["move_vector"]
            move_x = mv[0] if len(mv) > 0 else 0.0
            move_y = mv[2] if len(mv) > 2 else 0.0  # z component is forward/back
        else:
            move_x = action.get("move_x", 0.0)
            move_y = action.get("move_y", 0.0)

        # Support both flat keys and look_delta format
        if "look_delta" in action:
            ld = action["look_delta"]
            look_x = ld[0] if len(ld) > 0 else 0.0
            look_y = ld[1] if len(ld) > 1 else 0.0
        else:
            look_x = action.get("look_x", 0.0)
            look_y = action.get("look_y", 0.0)

        self.continuous_actions.append((move_x, move_y, look_x, look_y))

        # Discretize movement direction for counting
        move_dir = self._discretize_direction(move_x, move_y)
        self.action_counts[f"move_{move_dir}"] += 1

        # Track button presses
        for button in ["jump", "interact", "sprint", "crouch", "attack", "use"]:
            if action.get(button, False):
                self.button_counts[button] += 1

    def _discretize_direction(self, x: float, y: float, bins: int = 8) -> str:
        """Discretize direction vector into named direction."""
        if abs(x) < 0.1 and abs(y) < 0.1:
            return "idle"

        angle = math.atan2(y, x)
        # Convert to 0-2pi range
        if angle < 0:
            angle += 2 * math.pi

        # Discretize into bins
        bin_size = 2 * math.pi / bins
        bin_idx = int(angle / bin_size) % bins

        directions = ["E", "NE", "N", "NW", "W", "SW", "S", "SE"]
        return directions[bin_idx]

    @property
    def movement_entropy(self) -> float:
        """Shannon entropy of movement direction distribution."""
        total = sum(self.action_counts.values())
        if total == 0:
            return 0.0

        entropy = 0.0
        for count in self.action_counts.values():
            if count > 0:
                p = count / total
                entropy -= p * math.log2(p)

        return entropy

    @property
    def movement_std(self) -> tuple[float, float]:
        """Standard deviation of continuous movement values."""
        if not self.continuous_actions:
            return (0.0, 0.0)

        move_x = [a[0] for a in self.continuous_actions]
        move_y = [a[1] for a in self.continuous_actions]

        return (np.std(move_x), np.std(move_y))

    @property
    def look_std(self) -> tuple[float, float]:
        """Standard deviation of look values."""
        if not self.continuous_actions:
            return (0.0, 0.0)

        look_x = [a[2] for a in self.continuous_actions]
        look_y = [a[3] for a in self.continuous_actions]

        return (np.std(look_x), np.std(look_y))

    @property
    def idle_ratio(self) -> float:
        """Ratio of idle frames to total frames."""
        total = sum(self.action_counts.values())
        if total == 0:
            return 1.0
        return self.action_counts.get("move_idle", 0) / total

    @property
    def button_diversity(self) -> int:
        """Number of different buttons pressed."""
        return len(self.button_counts)

    @property
    def total_button_presses(self) -> int:
        """Total number of button presses."""
        return sum(self.button_counts.values())

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dict."""
        move_std = self.movement_std
        look_std = self.look_std
        return {
            "movement_entropy": self.movement_entropy,
            "movement_std_x": move_std[0],
            "movement_std_y": move_std[1],
            "look_std_x": look_std[0],
            "look_std_y": look_std[1],
            "idle_ratio": self.idle_ratio,
            "button_diversity": self.button_diversity,
            "total_button_presses": self.total_button_presses,
            "action_distribution": dict(self.action_counts),
            "button_distribution": dict(self.button_counts),
        }


@dataclass
class TrajectoryQuality:
    """Measures trajectory quality indicators."""

    velocities: list[float] = field(default_factory=list)
    accelerations: list[float] = field(default_factory=list)
    stuck_frames: int = 0
    teleport_frames: int = 0
    interaction_count: int = 0

    # Thresholds
    stuck_threshold: float = 0.01  # Velocity below this = stuck
    teleport_threshold: float = 5.0  # Distance jump above this = teleport

    def add_frame(
        self,
        position: tuple[float, float, float],
        prev_position: tuple[float, float, float] | None,
        dt: float = 0.1,
    ) -> None:
        """Record a frame for quality analysis."""
        if prev_position is None:
            return

        # Compute velocity
        dx = position[0] - prev_position[0]
        dy = position[1] - prev_position[1]
        dz = position[2] - prev_position[2]
        distance = math.sqrt(dx * dx + dy * dy + dz * dz)
        velocity = distance / max(dt, 0.001)

        self.velocities.append(velocity)

        # Check for stuck
        if velocity < self.stuck_threshold:
            self.stuck_frames += 1

        # Check for teleport
        if distance > self.teleport_threshold:
            self.teleport_frames += 1

        # Compute acceleration if we have previous velocity
        if len(self.velocities) >= 2:
            accel = abs(self.velocities[-1] - self.velocities[-2]) / dt
            self.accelerations.append(accel)

    def add_interaction(self) -> None:
        """Record an interaction event."""
        self.interaction_count += 1

    @property
    def mean_velocity(self) -> float:
        """Average velocity."""
        if not self.velocities:
            return 0.0
        return sum(self.velocities) / len(self.velocities)

    @property
    def max_velocity(self) -> float:
        """Maximum velocity."""
        if not self.velocities:
            return 0.0
        return max(self.velocities)

    @property
    def velocity_std(self) -> float:
        """Velocity standard deviation."""
        if not self.velocities:
            return 0.0
        return float(np.std(self.velocities))

    @property
    def stuck_ratio(self) -> float:
        """Ratio of stuck frames."""
        if not self.velocities:
            return 1.0
        return self.stuck_frames / len(self.velocities)

    @property
    def teleport_ratio(self) -> float:
        """Ratio of teleport frames."""
        if not self.velocities:
            return 0.0
        return self.teleport_frames / len(self.velocities)

    @property
    def smoothness(self) -> float:
        """Trajectory smoothness (inverse of mean acceleration)."""
        if not self.accelerations:
            return 1.0
        mean_accel = sum(self.accelerations) / len(self.accelerations)
        return 1.0 / (1.0 + mean_accel)

    @property
    def interaction_density(self) -> float:
        """Interactions per 100 frames."""
        if not self.velocities:
            return 0.0
        return self.interaction_count / len(self.velocities) * 100

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dict."""
        return {
            "mean_velocity": self.mean_velocity,
            "max_velocity": self.max_velocity,
            "velocity_std": self.velocity_std,
            "stuck_ratio": self.stuck_ratio,
            "teleport_ratio": self.teleport_ratio,
            "smoothness": self.smoothness,
            "interaction_density": self.interaction_density,
            "frame_count": len(self.velocities),
            "stuck_frames": self.stuck_frames,
            "teleport_frames": self.teleport_frames,
            "interaction_count": self.interaction_count,
        }


@dataclass
class EpisodeQualityScore:
    """Aggregate quality score for an episode."""

    coverage: SpatialCoverage = field(default_factory=SpatialCoverage)
    diversity: ActionDiversity = field(default_factory=ActionDiversity)
    trajectory: TrajectoryQuality = field(default_factory=TrajectoryQuality)

    # Quality thresholds
    min_frames: int = 50
    min_distance: float = 5.0
    max_stuck_ratio: float = 0.5
    max_idle_ratio: float = 0.7
    min_entropy: float = 1.0

    def compute_score(self) -> float:
        """Compute aggregate quality score [0, 1]."""
        scores = []

        # Coverage score (0-1)
        coverage_score = min(1.0, self.coverage.unique_voxels / 50.0)
        scores.append(coverage_score)

        # Distance score (0-1)
        distance_score = min(1.0, self.coverage.total_distance / 100.0)
        scores.append(distance_score)

        # Diversity score based on entropy (0-1)
        max_entropy = 3.0  # log2(8 directions)
        diversity_score = min(1.0, self.diversity.movement_entropy / max_entropy)
        scores.append(diversity_score)

        # Anti-stuck score (0-1)
        anti_stuck_score = 1.0 - self.trajectory.stuck_ratio
        scores.append(anti_stuck_score)

        # Anti-idle score (0-1)
        anti_idle_score = 1.0 - self.diversity.idle_ratio
        scores.append(anti_idle_score)

        # Smoothness score (already 0-1)
        scores.append(self.trajectory.smoothness)

        # Weighted average
        weights = [0.2, 0.15, 0.2, 0.2, 0.15, 0.1]
        weighted_sum = sum(s * w for s, w in zip(scores, weights, strict=True))
        total_weight = sum(weights)

        return weighted_sum / total_weight

    def is_valid(self) -> bool:
        """Check if episode meets minimum quality thresholds."""
        if len(self.trajectory.velocities) < self.min_frames:
            return False
        if self.coverage.total_distance < self.min_distance:
            return False
        if self.trajectory.stuck_ratio > self.max_stuck_ratio:
            return False
        return self.diversity.idle_ratio <= self.max_idle_ratio

    def get_rejection_reasons(self) -> list[str]:
        """Get list of reasons why episode would be rejected."""
        reasons = []

        if len(self.trajectory.velocities) < self.min_frames:
            reasons.append(f"Too few frames: {len(self.trajectory.velocities)} < {self.min_frames}")
        if self.coverage.total_distance < self.min_distance:
            reasons.append(
                f"Too short distance: {self.coverage.total_distance:.1f} < {self.min_distance}"
            )
        if self.trajectory.stuck_ratio > self.max_stuck_ratio:
            reasons.append(
                f"Too stuck: {self.trajectory.stuck_ratio:.1%} > {self.max_stuck_ratio:.1%}"
            )
        if self.diversity.idle_ratio > self.max_idle_ratio:
            reasons.append(f"Too idle: {self.diversity.idle_ratio:.1%} > {self.max_idle_ratio:.1%}")

        return reasons

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dict."""
        return {
            "score": self.compute_score(),
            "is_valid": self.is_valid(),
            "rejection_reasons": self.get_rejection_reasons(),
            "coverage": self.coverage.to_dict(),
            "diversity": self.diversity.to_dict(),
            "trajectory": self.trajectory.to_dict(),
        }


class EpisodeQualityAnalyzer:
    """Analyzes episode quality from trace files."""

    def __init__(self, voxel_size: float = 1.0):
        self.voxel_size = voxel_size

    def analyze_episode(self, episode_dir: Path) -> EpisodeQualityScore:
        """Analyze episode quality from directory contents."""
        score = EpisodeQualityScore(
            coverage=SpatialCoverage(voxel_size=self.voxel_size),
        )

        # Load poses
        poses_path = episode_dir / "poses.jsonl"
        if poses_path.exists():
            self._process_poses(poses_path, score)

        # Load actions
        actions_path = episode_dir / "actions.jsonl"
        if actions_path.exists():
            self._process_actions(actions_path, score)

        return score

    def _process_poses(self, poses_path: Path, score: EpisodeQualityScore) -> None:
        """Process poses file for coverage and trajectory."""
        prev_position = None
        prev_time = None

        with open(poses_path) as f:
            for line in f:
                if not line.strip():
                    continue

                pose = json.loads(line)
                camera_pose = pose.get("camera_pose", [])

                if len(camera_pose) >= 3:
                    x, y, z = camera_pose[0], camera_pose[1], camera_pose[2]
                    position = (x, y, z)

                    # Update coverage
                    score.coverage.add_position(x, y, z)

                    # Update trajectory
                    timestamp = pose.get("timestamp_ms", 0) / 1000.0
                    if prev_position is not None and prev_time is not None:
                        dt = timestamp - prev_time if timestamp > prev_time else 0.1
                        score.trajectory.add_frame(position, prev_position, dt)

                    prev_position = position
                    prev_time = timestamp

    def _process_actions(self, actions_path: Path, score: EpisodeQualityScore) -> None:
        """Process actions file for diversity."""
        with open(actions_path) as f:
            for line in f:
                if not line.strip():
                    continue

                action = json.loads(line)
                score.diversity.add_action(action)

                # Track interactions
                if action.get("interact", False):
                    score.trajectory.add_interaction()


class CumulativeCoverageTracker:
    """Tracks cumulative coverage across multiple episodes."""

    def __init__(self, voxel_size: float = 1.0):
        self.voxel_size = voxel_size
        self.global_coverage = SpatialCoverage(voxel_size=voxel_size)
        self.episode_scores: list[float] = []
        self.episode_count = 0

    def add_episode(self, episode_coverage: SpatialCoverage, score: float) -> None:
        """Add episode coverage to global tracker."""
        self.global_coverage = self.global_coverage.merge(episode_coverage)
        self.episode_scores.append(score)
        self.episode_count += 1

    @property
    def cumulative_voxels(self) -> int:
        """Total unique voxels visited across all episodes."""
        return self.global_coverage.unique_voxels

    @property
    def mean_episode_score(self) -> float:
        """Mean quality score across episodes."""
        if not self.episode_scores:
            return 0.0
        return sum(self.episode_scores) / len(self.episode_scores)

    @property
    def coverage_growth_rate(self) -> float:
        """Average new voxels per episode."""
        if self.episode_count == 0:
            return 0.0
        return self.cumulative_voxels / self.episode_count

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dict."""
        return {
            "episode_count": self.episode_count,
            "cumulative_voxels": self.cumulative_voxels,
            "mean_episode_score": self.mean_episode_score,
            "coverage_growth_rate": self.coverage_growth_rate,
            "global_coverage": self.global_coverage.to_dict(),
        }


def compute_episode_quality(episode_dir: Path, voxel_size: float = 1.0) -> dict[str, Any]:
    """Convenience function to compute episode quality."""
    analyzer = EpisodeQualityAnalyzer(voxel_size=voxel_size)
    score = analyzer.analyze_episode(episode_dir)
    return score.to_dict()
