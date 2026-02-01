"""
Episode Quality Gates - Validate playtest traces.

Gates check episode traces for quality, sanity, and training readiness.
Supports both EpisodeTelemetry (trace.json) and FabPlaytest (episode.json + JSONL) formats.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from .trace_loader import TraceLoader, EpisodeTrace, TraceFrame, load_trace


@dataclass
class GateResult:
    """Result of a single gate check."""
    gate_id: str
    result: str  # pass, fail, skip, error
    score: float = 1.0
    metrics: dict = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "gate_id": self.gate_id,
            "result": self.result,
            "score": self.score,
            "metrics": self.metrics,
            "errors": self.errors,
            "warnings": self.warnings,
        }


class EpisodeGateRunner:
    """Run quality gates on an episode trace."""

    def __init__(self, trace_path: Path):
        self.trace_path = Path(trace_path)
        self.episode_trace = self._load_episode_trace()
        # For backwards compatibility, also provide timeline-style access
        self.trace = self.episode_trace.to_legacy_trace()
        self.timeline = self.trace.get("timeline", [])

    def _load_episode_trace(self) -> EpisodeTrace:
        """Load episode trace using unified loader."""
        try:
            return load_trace(self.trace_path)
        except Exception as e:
            # Return empty trace on error
            return EpisodeTrace()

    def run_all(self) -> list[dict]:
        """Run all gates and return results."""
        gates = [
            self.check_completeness(),
            self.check_physics_sanity(),
            self.check_traversability(),
            self.check_frame_quality(),
            self.check_action_diversity(),
        ]
        return [g.to_dict() for g in gates]

    def check_completeness(self) -> GateResult:
        """Check that the trace is complete and well-formed."""
        gate_id = "episode_completeness_v001"
        errors = []
        warnings = []
        metrics = {}

        # Use unified trace data
        et = self.episode_trace

        # Check we have valid trace
        if not et.episode_id and not et.world_hash:
            errors.append("No valid trace data loaded")

        # Check for frames/timeline
        if et.frame_count == 0 and len(et.frames) == 0:
            errors.append("No frames in episode")
        else:
            metrics["frame_count"] = et.frame_count or len(et.frames)

        # Check episode outcome
        outcome = et.outcome
        if outcome not in ["success", "failure", "completed", "timeout"]:
            warnings.append(f"Unexpected outcome: {outcome}")

        # Check duration
        duration = et.duration_s
        if duration < 1.0:
            warnings.append(f"Very short episode: {duration}s")
        metrics["duration_s"] = duration

        # Check for frames with observations (position data)
        frames_with_obs = sum(1 for f in et.frames if f.position is not None)
        metrics["frames_with_observation"] = frames_with_obs
        metrics["observation_rate"] = frames_with_obs / max(1, len(et.frames))

        if len(et.frames) > 0 and frames_with_obs < len(et.frames) * 0.5:
            warnings.append(f"Low observation rate: {metrics['observation_rate']:.2%}")

        # Format-specific info
        metrics["format"] = et.format
        metrics["success_rate"] = et.success_rate

        result = "fail" if errors else "pass"
        score = 1.0 - len(errors) * 0.2 - len(warnings) * 0.05

        return GateResult(
            gate_id=gate_id,
            result=result,
            score=max(0, score),
            metrics=metrics,
            errors=errors,
            warnings=warnings,
        )

    def check_physics_sanity(self) -> GateResult:
        """Check for physics anomalies (penetrations, NaNs, explosions)."""
        gate_id = "physics_sanity_v001"
        errors = []
        warnings = []
        metrics = {
            "total_contacts": 0,
            "penetrations": 0,
            "max_velocity": 0.0,
            "nan_count": 0,
            "explosion_frames": 0,
        }

        et = self.episode_trace
        max_sane_velocity = 100.0  # m/s
        max_sane_impulse = 10000.0

        # Check FabPlaytest physics metrics if available
        fab_physics = et.metrics.get("physics", {})
        if fab_physics:
            metrics["total_contacts"] = fab_physics.get("contact_count", 0)
            metrics["max_velocity"] = fab_physics.get("max_linear_velocity_mps", 0.0)
            metrics["penetrations"] = int(fab_physics.get("max_penetration_m", 0) > 0.1)

            if metrics["max_velocity"] > max_sane_velocity:
                metrics["explosion_frames"] = 1
                warnings.append(f"High velocity detected: {metrics['max_velocity']:.1f} m/s")

        # Also check frame-by-frame if we have frame data
        for frame in et.frames:
            # Count contacts
            contacts = frame.contacts
            metrics["total_contacts"] += len(contacts)

            # Check for extreme impulses
            for contact in contacts:
                impulse = contact.get("impulse", 0)
                if impulse > max_sane_impulse:
                    metrics["explosion_frames"] += 1

            # Check penetrations
            for pen in frame.penetrations:
                depth = pen.get("depth_m", 0)
                if depth > 0.1:  # 10cm penetration
                    metrics["penetrations"] += 1
                    warnings.append(f"Significant penetration: {depth:.3f}m")

            # Check velocities for NaN/explosion
            velocity = frame.velocity or [0, 0, 0]

            for v in velocity:
                if math.isnan(v) or math.isinf(v):
                    metrics["nan_count"] += 1
                    errors.append(f"NaN/Inf velocity at frame {frame.frame_id}")
                    break

            vel_magnitude = math.sqrt(sum(v**2 for v in velocity))
            metrics["max_velocity"] = max(metrics["max_velocity"], vel_magnitude)

            if vel_magnitude > max_sane_velocity:
                metrics["explosion_frames"] += 1

        # Determine result
        if metrics["nan_count"] > 0:
            result = "fail"
        elif metrics["explosion_frames"] > 5:
            result = "fail"
            errors.append(f"Too many physics explosions: {metrics['explosion_frames']}")
        elif metrics["penetrations"] > 10:
            result = "fail"
            errors.append(f"Too many penetrations: {metrics['penetrations']}")
        else:
            result = "pass"

        score = 1.0
        score -= metrics["nan_count"] * 0.5
        score -= metrics["explosion_frames"] * 0.1
        score -= metrics["penetrations"] * 0.02

        return GateResult(
            gate_id=gate_id,
            result=result,
            score=max(0, min(1, score)),
            metrics=metrics,
            errors=errors,
            warnings=warnings,
        )

    def check_traversability(self) -> GateResult:
        """Check that the agent can traverse the environment."""
        gate_id = "traversability_v001"
        errors = []
        warnings = []
        metrics = {
            "distance_traveled_m": 0.0,
            "area_explored_m2": 0.0,
            "stuck_frames": 0,
            "progress_rate": 0.0,
        }

        et = self.episode_trace

        if len(et.frames) < 2:
            return GateResult(
                gate_id=gate_id,
                result="skip",
                score=0.0,
                metrics=metrics,
                errors=["Not enough frames to analyze"],
            )

        # Extract positions directly from unified frames
        positions = []
        for frame in et.frames:
            if frame.position:
                positions.append(np.array(frame.position))

        if len(positions) < 2:
            # Check FabPlaytest metrics for fallback data
            fab_metrics = et.metrics
            if fab_metrics.get("distance_traveled", 0) > 0 or fab_metrics.get("movement_distance", 0) > 0:
                # Use FabPlaytest's own metrics
                metrics["distance_traveled_m"] = fab_metrics.get("distance_traveled", 0) or fab_metrics.get("movement_distance", 0)
                metrics["stuck_ratio"] = fab_metrics.get("stuck_ratio", 0)
                metrics["stuck_frames"] = fab_metrics.get("stuck_episodes", 0)

                stuck_ratio = metrics["stuck_ratio"]
                if stuck_ratio > 0.5:
                    result = "fail"
                    errors.append(f"Agent stuck for {stuck_ratio:.1%} of episode")
                else:
                    result = "pass"
                    if stuck_ratio > 0.2:
                        warnings.append(f"Agent stuck for {stuck_ratio:.1%} of episode")

                return GateResult(
                    gate_id=gate_id,
                    result=result,
                    score=max(0, 1.0 - stuck_ratio),
                    metrics=metrics,
                    errors=errors,
                    warnings=warnings,
                )

            return GateResult(
                gate_id=gate_id,
                result="skip",
                score=0.0,
                metrics=metrics,
                errors=["No position data in frames"],
            )

        # Calculate distance traveled
        total_distance = 0.0
        for i in range(1, len(positions)):
            total_distance += np.linalg.norm(positions[i] - positions[i-1])
        metrics["distance_traveled_m"] = float(total_distance)

        # Calculate area explored (convex hull or grid cells)
        visited_cells = set()
        cell_size = 10.0  # 10m grid
        for pos in positions:
            cell = (int(pos[0] / cell_size), int(pos[2] / cell_size))
            visited_cells.add(cell)
        metrics["area_explored_m2"] = len(visited_cells) * cell_size * cell_size

        # Detect stuck frames (no movement)
        stuck_threshold = 0.01  # 1cm
        window_size = 10  # frames
        stuck_frames = 0

        for i in range(window_size, len(positions)):
            window_dist = np.linalg.norm(positions[i] - positions[i - window_size])
            if window_dist < stuck_threshold:
                stuck_frames += 1

        metrics["stuck_frames"] = stuck_frames
        stuck_ratio = stuck_frames / max(1, len(positions) - window_size)

        # Calculate progress rate
        start_pos = positions[0]
        end_pos = positions[-1]
        straight_line_dist = np.linalg.norm(end_pos - start_pos)
        duration = et.duration_s or 1.0
        metrics["progress_rate"] = straight_line_dist / duration

        # Determine result
        if metrics["distance_traveled_m"] < 1.0:
            result = "fail"
            errors.append(f"Traveled less than 1m: {metrics['distance_traveled_m']:.2f}m")
        elif stuck_ratio > 0.5:
            result = "fail"
            errors.append(f"Agent stuck for {stuck_ratio:.1%} of episode")
        elif stuck_ratio > 0.2:
            result = "pass"
            warnings.append(f"Agent stuck for {stuck_ratio:.1%} of episode")
        else:
            result = "pass"

        score = 1.0 - stuck_ratio
        score *= min(1.0, metrics["distance_traveled_m"] / 10.0)  # Expect at least 10m

        return GateResult(
            gate_id=gate_id,
            result=result,
            score=max(0, min(1, score)),
            metrics=metrics,
            errors=errors,
            warnings=warnings,
        )

    def check_frame_quality(self) -> GateResult:
        """Check that captured frames are usable for training."""
        gate_id = "frame_quality_v001"
        errors = []
        warnings = []
        metrics = {
            "frames_with_rgb": 0,
            "frames_with_depth": 0,
            "rgb_coverage": 0.0,
            "depth_coverage": 0.0,
        }

        et = self.episode_trace
        output_dir = et.output_dir or self.trace_path.parent

        # Check frames from unified trace
        for frame in et.frames:
            # Check RGB
            if frame.rgb_path:
                full_path = output_dir / frame.rgb_path
                if full_path.exists():
                    metrics["frames_with_rgb"] += 1

            # Check depth
            if frame.depth_path:
                full_path = output_dir / frame.depth_path
                if full_path.exists():
                    metrics["frames_with_depth"] += 1

        # If no frames but FabPlaytest format, scan frames directory
        if len(et.frames) == 0 and et.format == "fab_playtest":
            frames_dir = output_dir / "frames"
            if frames_dir.exists():
                metrics["frames_with_rgb"] = len(list(frames_dir.glob("*.png")))

        total_frames = len(et.frames) or et.frame_count or 1
        metrics["rgb_coverage"] = metrics["frames_with_rgb"] / max(1, total_frames)
        metrics["depth_coverage"] = metrics["frames_with_depth"] / max(1, total_frames)

        # Determine result
        if metrics["rgb_coverage"] < 0.5:
            result = "fail"
            errors.append(f"Low RGB coverage: {metrics['rgb_coverage']:.1%}")
        elif metrics["rgb_coverage"] < 0.9:
            result = "pass"
            warnings.append(f"Some missing RGB frames: {metrics['rgb_coverage']:.1%}")
        else:
            result = "pass"

        score = metrics["rgb_coverage"] * 0.7 + metrics["depth_coverage"] * 0.3

        return GateResult(
            gate_id=gate_id,
            result=result,
            score=score,
            metrics=metrics,
            errors=errors,
            warnings=warnings,
        )

    def check_action_diversity(self) -> GateResult:
        """Check that the agent takes diverse actions (for training quality)."""
        gate_id = "action_diversity_v001"
        errors = []
        warnings = []
        metrics = {
            "total_actions": 0,
            "unique_action_types": 0,
            "action_type_distribution": {},
            "noop_ratio": 0.0,
        }

        et = self.episode_trace
        action_counts = {}

        # Use unified frame data
        for frame in et.frames:
            action_type = frame.action_type

            if action_type not in action_counts:
                action_counts[action_type] = 0
            action_counts[action_type] += 1
            metrics["total_actions"] += 1

        metrics["action_type_distribution"] = action_counts
        metrics["unique_action_types"] = len(action_counts)
        metrics["noop_ratio"] = action_counts.get("noop", 0) / max(1, metrics["total_actions"])

        # Determine result
        if metrics["total_actions"] == 0:
            result = "skip"
            warnings.append("No actions recorded")
        elif metrics["noop_ratio"] > 0.9:
            result = "fail"
            errors.append(f"Too many noops: {metrics['noop_ratio']:.1%}")
        elif metrics["unique_action_types"] < 2:
            result = "pass"
            warnings.append("Low action diversity")
        else:
            result = "pass"

        # Compute entropy as score
        if metrics["total_actions"] > 0:
            probs = [c / metrics["total_actions"] for c in action_counts.values()]
            entropy = -sum(p * math.log(p + 1e-10) for p in probs)
            max_entropy = math.log(max(1, len(action_counts)))
            score = entropy / max_entropy if max_entropy > 0 else 0
        else:
            score = 0

        return GateResult(
            gate_id=gate_id,
            result=result,
            score=score,
            metrics=metrics,
            errors=errors,
            warnings=warnings,
        )


class TraversabilityCritic:
    """Critic that evaluates world traversability by running pathfinding."""

    def __init__(self, world_dir: Path):
        self.world_dir = world_dir

    def evaluate(self, spawn_points: list[tuple[float, float, float]], target_points: list[tuple[float, float, float]]) -> dict:
        """
        Evaluate traversability between spawn and target points.

        Returns metrics on path success rate, path lengths, etc.
        """
        # Would integrate with navmesh or A* pathfinding
        # For now, return placeholder
        return {
            "paths_attempted": len(spawn_points) * len(target_points),
            "paths_found": 0,
            "success_rate": 0.0,
            "mean_path_length": 0.0,
            "coverage_percent": 0.0,
        }


class PhysicsSanityCritic:
    """Critic that evaluates physics stability from episode traces."""

    def __init__(self, trace_path: Path):
        self.trace_path = trace_path

    def evaluate(self) -> dict:
        """Evaluate physics stability metrics."""
        runner = EpisodeGateRunner(self.trace_path)
        result = runner.check_physics_sanity()

        return {
            "passed": result.result == "pass",
            "score": result.score,
            "metrics": result.metrics,
            "issues": result.errors + result.warnings,
        }
