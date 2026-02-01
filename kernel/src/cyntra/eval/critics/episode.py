"""
Episode Critics - Evaluate playtest episode traces for quality.

Critics for:
- Traversability: Can the agent navigate the environment?
- Physics Sanity: Are physics stable and realistic?
- Training Readiness: Is the episode suitable for training?
- Coverage: How much of the world was explored?
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np


@dataclass
class CriticResult:
    """Result from a critic evaluation."""
    critic_id: str
    passed: bool
    score: float  # 0-1
    metrics: dict = field(default_factory=dict)
    issues: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    details: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "critic_id": self.critic_id,
            "passed": self.passed,
            "score": self.score,
            "metrics": self.metrics,
            "issues": self.issues,
            "warnings": self.warnings,
            "details": self.details,
        }


class TraversabilityCritic:
    """
    Evaluates environment traversability from episode traces.

    Checks:
    - Can the agent move through the environment?
    - Are there unreachable areas?
    - Is the agent getting stuck?
    - What's the exploration coverage?
    """

    def __init__(
        self,
        min_distance_m: float = 5.0,
        max_stuck_ratio: float = 0.3,
        cell_size_m: float = 10.0,
        min_coverage_cells: int = 3,
    ):
        self.min_distance_m = min_distance_m
        self.max_stuck_ratio = max_stuck_ratio
        self.cell_size_m = cell_size_m
        self.min_coverage_cells = min_coverage_cells

    def evaluate(self, trace_path: Path) -> CriticResult:
        """Evaluate traversability from an episode trace."""
        with open(trace_path) as f:
            trace = json.load(f)

        timeline = trace.get("timeline", [])
        metrics = {
            "total_frames": len(timeline),
            "distance_traveled_m": 0.0,
            "area_explored_m2": 0.0,
            "cells_visited": 0,
            "stuck_frames": 0,
            "stuck_ratio": 0.0,
            "max_displacement_m": 0.0,
            "mean_velocity_mps": 0.0,
        }
        issues = []
        warnings = []
        details = {
            "position_samples": [],
            "velocity_histogram": [],
            "stuck_regions": [],
        }

        if len(timeline) < 2:
            return CriticResult(
                critic_id="traversability_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["Insufficient frames for analysis"],
            )

        # Extract positions
        positions = []
        velocities = []
        for frame in timeline:
            obs = frame.get("observation", {})
            pose = obs.get("pose", {})
            pos = pose.get("position")
            vel = pose.get("velocity")
            if pos:
                positions.append(np.array(pos))
            if vel:
                velocities.append(np.linalg.norm(vel))

        if len(positions) < 2:
            return CriticResult(
                critic_id="traversability_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["No position data in timeline"],
            )

        # Calculate distance traveled
        total_distance = 0.0
        for i in range(1, len(positions)):
            total_distance += np.linalg.norm(positions[i] - positions[i-1])
        metrics["distance_traveled_m"] = float(total_distance)

        # Calculate area explored using grid cells
        visited_cells = set()
        for pos in positions:
            cell = (int(pos[0] / self.cell_size_m), int(pos[2] / self.cell_size_m))
            visited_cells.add(cell)

        metrics["cells_visited"] = len(visited_cells)
        metrics["area_explored_m2"] = len(visited_cells) * self.cell_size_m * self.cell_size_m

        # Calculate max displacement from start
        start_pos = positions[0]
        max_disp = 0.0
        for pos in positions:
            disp = np.linalg.norm(pos - start_pos)
            max_disp = max(max_disp, disp)
        metrics["max_displacement_m"] = float(max_disp)

        # Calculate mean velocity
        if velocities:
            metrics["mean_velocity_mps"] = float(np.mean(velocities))

        # Detect stuck frames
        window_size = 10
        stuck_threshold = 0.05  # 5cm over 10 frames
        stuck_frames = 0
        stuck_regions = []
        current_stuck_start = None

        for i in range(window_size, len(positions)):
            window_dist = np.linalg.norm(positions[i] - positions[i - window_size])
            if window_dist < stuck_threshold:
                stuck_frames += 1
                if current_stuck_start is None:
                    current_stuck_start = i - window_size
            else:
                if current_stuck_start is not None:
                    stuck_regions.append({
                        "start_frame": current_stuck_start,
                        "end_frame": i - 1,
                        "position": positions[current_stuck_start].tolist(),
                        "duration_frames": (i - 1) - current_stuck_start,
                    })
                    current_stuck_start = None

        # Close any open stuck region
        if current_stuck_start is not None:
            stuck_regions.append({
                "start_frame": current_stuck_start,
                "end_frame": len(positions) - 1,
                "position": positions[current_stuck_start].tolist(),
                "duration_frames": (len(positions) - 1) - current_stuck_start,
            })

        metrics["stuck_frames"] = stuck_frames
        stuck_ratio = stuck_frames / max(1, len(positions) - window_size)
        metrics["stuck_ratio"] = stuck_ratio
        details["stuck_regions"] = stuck_regions

        # Sample positions for visualization
        sample_interval = max(1, len(positions) // 50)
        details["position_samples"] = [
            pos.tolist() for i, pos in enumerate(positions)
            if i % sample_interval == 0
        ]

        # Velocity histogram
        if velocities:
            vel_hist, _ = np.histogram(velocities, bins=10, range=(0, 10))
            details["velocity_histogram"] = vel_hist.tolist()

        # Determine pass/fail
        if metrics["distance_traveled_m"] < self.min_distance_m:
            issues.append(f"Distance traveled ({metrics['distance_traveled_m']:.1f}m) below minimum ({self.min_distance_m}m)")

        if stuck_ratio > self.max_stuck_ratio:
            issues.append(f"Stuck ratio ({stuck_ratio:.1%}) exceeds maximum ({self.max_stuck_ratio:.1%})")

        if metrics["cells_visited"] < self.min_coverage_cells:
            warnings.append(f"Low area coverage: {metrics['cells_visited']} cells visited")

        if max_disp < self.min_distance_m / 2:
            warnings.append(f"Agent stayed close to spawn (max displacement: {max_disp:.1f}m)")

        # Score calculation
        distance_score = min(1.0, metrics["distance_traveled_m"] / (self.min_distance_m * 2))
        stuck_score = 1.0 - min(1.0, stuck_ratio / self.max_stuck_ratio)
        coverage_score = min(1.0, metrics["cells_visited"] / (self.min_coverage_cells * 2))

        score = (distance_score * 0.4 + stuck_score * 0.4 + coverage_score * 0.2)
        passed = len(issues) == 0

        return CriticResult(
            critic_id="traversability_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class PhysicsSanityCritic:
    """
    Evaluates physics stability from episode traces.

    Checks:
    - Are there NaN/Inf values?
    - Are velocities within sane bounds?
    - Are there physics explosions?
    - Are penetrations excessive?
    """

    def __init__(
        self,
        max_velocity_mps: float = 50.0,
        max_angular_velocity: float = 20.0,
        max_impulse: float = 5000.0,
        max_penetration_m: float = 0.1,
        max_explosion_frames: int = 5,
    ):
        self.max_velocity_mps = max_velocity_mps
        self.max_angular_velocity = max_angular_velocity
        self.max_impulse = max_impulse
        self.max_penetration_m = max_penetration_m
        self.max_explosion_frames = max_explosion_frames

    def evaluate(self, trace_path: Path) -> CriticResult:
        """Evaluate physics sanity from an episode trace."""
        with open(trace_path) as f:
            trace = json.load(f)

        timeline = trace.get("timeline", [])
        metrics = {
            "total_frames": len(timeline),
            "nan_count": 0,
            "inf_count": 0,
            "velocity_max": 0.0,
            "angular_velocity_max": 0.0,
            "high_velocity_frames": 0,
            "explosion_frames": 0,
            "total_contacts": 0,
            "total_penetrations": 0,
            "max_penetration_m": 0.0,
            "high_impulse_count": 0,
        }
        issues = []
        warnings = []
        details = {
            "anomaly_frames": [],
            "penetration_samples": [],
            "velocity_profile": [],
        }

        velocity_profile = []

        for i, frame in enumerate(timeline):
            frame_id = frame.get("frame_id", i)
            obs = frame.get("observation", {})
            pose = obs.get("pose", {})
            physics = frame.get("physics", {})

            # Check velocities
            velocity = pose.get("velocity", [0, 0, 0])
            angular_velocity = pose.get("angular_velocity", [0, 0, 0])

            # Check for NaN/Inf
            for v in velocity + angular_velocity:
                if isinstance(v, float):
                    if math.isnan(v):
                        metrics["nan_count"] += 1
                        details["anomaly_frames"].append({
                            "frame_id": frame_id,
                            "type": "nan_velocity",
                        })
                    elif math.isinf(v):
                        metrics["inf_count"] += 1
                        details["anomaly_frames"].append({
                            "frame_id": frame_id,
                            "type": "inf_velocity",
                        })

            # Calculate velocity magnitude
            vel_mag = math.sqrt(sum(v**2 for v in velocity if isinstance(v, (int, float)) and not math.isnan(v)))
            ang_vel_mag = math.sqrt(sum(v**2 for v in angular_velocity if isinstance(v, (int, float)) and not math.isnan(v)))

            metrics["velocity_max"] = max(metrics["velocity_max"], vel_mag)
            metrics["angular_velocity_max"] = max(metrics["angular_velocity_max"], ang_vel_mag)

            if vel_mag > self.max_velocity_mps:
                metrics["high_velocity_frames"] += 1
                if vel_mag > self.max_velocity_mps * 2:
                    metrics["explosion_frames"] += 1
                    details["anomaly_frames"].append({
                        "frame_id": frame_id,
                        "type": "explosion",
                        "velocity": vel_mag,
                    })

            # Sample velocity for profile
            if i % max(1, len(timeline) // 100) == 0:
                velocity_profile.append({
                    "frame_id": frame_id,
                    "velocity": vel_mag,
                    "angular_velocity": ang_vel_mag,
                })

            # Check physics contacts and penetrations
            contacts = physics.get("contacts", [])
            metrics["total_contacts"] += len(contacts)

            for contact in contacts:
                impulse = contact.get("impulse", 0)
                if impulse > self.max_impulse:
                    metrics["high_impulse_count"] += 1

            penetrations = physics.get("penetrations", [])
            for pen in penetrations:
                depth = pen.get("depth_m", 0)
                metrics["total_penetrations"] += 1
                metrics["max_penetration_m"] = max(metrics["max_penetration_m"], depth)

                if depth > self.max_penetration_m:
                    if len(details["penetration_samples"]) < 10:
                        details["penetration_samples"].append({
                            "frame_id": frame_id,
                            "depth_m": depth,
                            "position": pen.get("position"),
                            "bodies": [pen.get("body_a"), pen.get("body_b")],
                        })

        details["velocity_profile"] = velocity_profile

        # Determine pass/fail
        if metrics["nan_count"] > 0:
            issues.append(f"NaN velocities detected: {metrics['nan_count']} frames")

        if metrics["inf_count"] > 0:
            issues.append(f"Infinite velocities detected: {metrics['inf_count']} frames")

        if metrics["explosion_frames"] > self.max_explosion_frames:
            issues.append(f"Physics explosions: {metrics['explosion_frames']} frames exceed threshold")

        if metrics["max_penetration_m"] > self.max_penetration_m:
            warnings.append(f"Significant penetrations: max {metrics['max_penetration_m']:.3f}m")

        if metrics["high_velocity_frames"] > len(timeline) * 0.1:
            warnings.append(f"High velocity in {metrics['high_velocity_frames']} frames ({metrics['high_velocity_frames']/len(timeline):.1%})")

        # Score calculation
        nan_inf_penalty = (metrics["nan_count"] + metrics["inf_count"]) * 0.5
        explosion_penalty = metrics["explosion_frames"] / max(1, self.max_explosion_frames)
        penetration_penalty = min(1.0, metrics["max_penetration_m"] / (self.max_penetration_m * 3))

        score = max(0, 1.0 - nan_inf_penalty - explosion_penalty * 0.3 - penetration_penalty * 0.2)
        passed = len(issues) == 0

        return CriticResult(
            critic_id="physics_sanity_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class TrainingReadinessCritic:
    """
    Evaluates if an episode is suitable for training.

    Checks:
    - Sufficient frame coverage
    - Action diversity
    - Observation quality
    - Reward signal presence
    """

    def __init__(
        self,
        min_frames: int = 50,
        min_observation_rate: float = 0.8,
        min_action_diversity: int = 2,
        max_noop_ratio: float = 0.9,
    ):
        self.min_frames = min_frames
        self.min_observation_rate = min_observation_rate
        self.min_action_diversity = min_action_diversity
        self.max_noop_ratio = max_noop_ratio

    def evaluate(self, trace_path: Path) -> CriticResult:
        """Evaluate training readiness from an episode trace."""
        with open(trace_path) as f:
            trace = json.load(f)

        timeline = trace.get("timeline", [])
        metrics = {
            "total_frames": len(timeline),
            "frames_with_observation": 0,
            "frames_with_action": 0,
            "frames_with_reward": 0,
            "observation_rate": 0.0,
            "unique_action_types": 0,
            "noop_ratio": 0.0,
            "mean_reward": 0.0,
            "rgb_coverage": 0.0,
            "depth_coverage": 0.0,
        }
        issues = []
        warnings = []

        action_counts = {}
        total_reward = 0.0
        reward_count = 0

        for frame in timeline:
            obs = frame.get("observation", {})
            action = frame.get("action", {})
            reward = frame.get("reward")

            if obs:
                metrics["frames_with_observation"] += 1
                if obs.get("rgb"):
                    metrics["rgb_coverage"] += 1
                if obs.get("depth"):
                    metrics["depth_coverage"] += 1

            if action:
                metrics["frames_with_action"] += 1
                action_type = action.get("type", "noop")
                action_counts[action_type] = action_counts.get(action_type, 0) + 1

            if reward is not None:
                metrics["frames_with_reward"] += 1
                total_reward += reward
                reward_count += 1

        # Calculate rates
        total = max(1, len(timeline))
        metrics["observation_rate"] = metrics["frames_with_observation"] / total
        metrics["rgb_coverage"] = metrics["rgb_coverage"] / total
        metrics["depth_coverage"] = metrics["depth_coverage"] / total
        metrics["unique_action_types"] = len(action_counts)

        if action_counts:
            metrics["noop_ratio"] = action_counts.get("noop", 0) / sum(action_counts.values())

        if reward_count > 0:
            metrics["mean_reward"] = total_reward / reward_count

        # Determine pass/fail
        if len(timeline) < self.min_frames:
            issues.append(f"Insufficient frames: {len(timeline)} < {self.min_frames}")

        if metrics["observation_rate"] < self.min_observation_rate:
            issues.append(f"Low observation rate: {metrics['observation_rate']:.1%} < {self.min_observation_rate:.1%}")

        if metrics["unique_action_types"] < self.min_action_diversity:
            warnings.append(f"Low action diversity: {metrics['unique_action_types']} types")

        if metrics["noop_ratio"] > self.max_noop_ratio:
            warnings.append(f"High noop ratio: {metrics['noop_ratio']:.1%}")

        if metrics["rgb_coverage"] < 0.5:
            warnings.append(f"Low RGB coverage: {metrics['rgb_coverage']:.1%}")

        # Score calculation
        frame_score = min(1.0, len(timeline) / (self.min_frames * 2))
        obs_score = min(1.0, metrics["observation_rate"] / self.min_observation_rate)
        action_score = min(1.0, metrics["unique_action_types"] / (self.min_action_diversity * 2))
        noop_penalty = max(0, (metrics["noop_ratio"] - self.max_noop_ratio) * 2)

        score = (frame_score * 0.3 + obs_score * 0.3 + action_score * 0.2 + (1 - noop_penalty) * 0.2)
        passed = len(issues) == 0

        return CriticResult(
            critic_id="training_readiness_v001",
            passed=passed,
            score=max(0, float(score)),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
        )


class CoverageCritic:
    """
    Evaluates exploration coverage of the environment.

    Compares episode positions against known bounds or spawn points.
    """

    def __init__(
        self,
        cell_size_m: float = 5.0,
        min_coverage_ratio: float = 0.1,
    ):
        self.cell_size_m = cell_size_m
        self.min_coverage_ratio = min_coverage_ratio

    def evaluate(
        self,
        trace_path: Path,
        world_bounds: tuple[tuple[float, float, float], tuple[float, float, float]] | None = None,
    ) -> CriticResult:
        """Evaluate coverage from an episode trace."""
        with open(trace_path) as f:
            trace = json.load(f)

        timeline = trace.get("timeline", [])
        metrics = {
            "total_frames": len(timeline),
            "cells_visited": 0,
            "total_cells": 0,
            "coverage_ratio": 0.0,
            "bounding_box": None,
            "exploration_efficiency": 0.0,
        }
        issues = []
        warnings = []
        details = {
            "visited_cells": [],
            "heatmap_cells": {},
        }

        # Extract positions
        positions = []
        for frame in timeline:
            obs = frame.get("observation", {})
            pose = obs.get("pose", {})
            pos = pose.get("position")
            if pos:
                positions.append(np.array(pos))

        if len(positions) < 2:
            return CriticResult(
                critic_id="coverage_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["No position data"],
            )

        # Calculate bounding box of visited area
        positions_array = np.array(positions)
        min_pos = positions_array.min(axis=0)
        max_pos = positions_array.max(axis=0)
        metrics["bounding_box"] = {
            "min": min_pos.tolist(),
            "max": max_pos.tolist(),
            "size": (max_pos - min_pos).tolist(),
        }

        # Build visit grid
        visited_cells = {}
        for pos in positions:
            cell = (
                int((pos[0] - min_pos[0]) / self.cell_size_m),
                int((pos[2] - min_pos[2]) / self.cell_size_m),  # Use X-Z plane
            )
            visited_cells[cell] = visited_cells.get(cell, 0) + 1

        metrics["cells_visited"] = len(visited_cells)
        details["visited_cells"] = list(visited_cells.keys())
        details["heatmap_cells"] = {f"{k[0]}_{k[1]}": v for k, v in visited_cells.items()}

        # Calculate total possible cells if world bounds provided
        if world_bounds:
            world_size = (
                world_bounds[1][0] - world_bounds[0][0],
                world_bounds[1][2] - world_bounds[0][2],
            )
            metrics["total_cells"] = int(
                (world_size[0] / self.cell_size_m) *
                (world_size[1] / self.cell_size_m)
            )
            if metrics["total_cells"] > 0:
                metrics["coverage_ratio"] = metrics["cells_visited"] / metrics["total_cells"]
        else:
            # Estimate from visited bounding box
            bbox_cells = int(
                ((max_pos[0] - min_pos[0]) / self.cell_size_m + 1) *
                ((max_pos[2] - min_pos[2]) / self.cell_size_m + 1)
            )
            metrics["total_cells"] = bbox_cells
            if bbox_cells > 0:
                metrics["coverage_ratio"] = metrics["cells_visited"] / bbox_cells

        # Exploration efficiency: unique cells / total frames
        metrics["exploration_efficiency"] = metrics["cells_visited"] / max(1, len(positions))

        # Check thresholds
        if metrics["coverage_ratio"] < self.min_coverage_ratio and world_bounds:
            warnings.append(f"Low coverage ratio: {metrics['coverage_ratio']:.1%}")

        if metrics["cells_visited"] < 3:
            warnings.append(f"Very limited exploration: {metrics['cells_visited']} cells")

        # Score
        coverage_score = min(1.0, metrics["coverage_ratio"] / (self.min_coverage_ratio * 2))
        efficiency_score = min(1.0, metrics["exploration_efficiency"] * 10)

        score = coverage_score * 0.7 + efficiency_score * 0.3
        passed = len(issues) == 0

        return CriticResult(
            critic_id="coverage_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class EpisodeCriticRunner:
    """Run all episode critics and aggregate results."""

    def __init__(self):
        self.critics = {
            "traversability": TraversabilityCritic(),
            "physics_sanity": PhysicsSanityCritic(),
            "training_readiness": TrainingReadinessCritic(),
            "coverage": CoverageCritic(),
        }

    def run_all(self, trace_path: Path) -> dict:
        """Run all critics and return aggregated results."""
        results = {}
        total_score = 0.0
        all_passed = True

        for name, critic in self.critics.items():
            result = critic.evaluate(trace_path)
            results[name] = result.to_dict()
            total_score += result.score
            if not result.passed:
                all_passed = False

        return {
            "overall_passed": all_passed,
            "overall_score": total_score / len(self.critics),
            "critics": results,
        }
