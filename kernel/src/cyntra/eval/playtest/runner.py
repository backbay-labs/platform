"""
Playtest Runner - Orchestrates headless Godot playtest sessions.

Launches Godot in headless mode, captures episode traces, and runs gates.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from cyntra.fab.godot import find_godot


@dataclass
class PlaytestConfig:
    """Configuration for a playtest run."""
    world_dir: Path
    project_dir: Path
    scene_path: str  # res://... path
    agent_type: str = "scripted"
    agent_config: dict = field(default_factory=dict)
    duration_s: float = 60.0
    capture_fps: float = 10.0
    capture_resolution: tuple[int, int] = (224, 224)  # Match training resolution
    headless: bool = True
    seed: int = 42
    output_dir: Path | None = None
    frame_save_rate: int = 1  # Save every Nth frame (1 = all)
    min_episode_frames: int = 50  # Minimum frames for valid episode
    capture_depth: bool = True  # Capture depth maps for training

    @classmethod
    def from_dict(cls, data: dict) -> PlaytestConfig:
        return cls(
            world_dir=Path(data["world_dir"]),
            project_dir=Path(data["project_dir"]),
            scene_path=data["scene_path"],
            agent_type=data.get("agent_type", "scripted"),
            agent_config=data.get("agent_config", {}),
            duration_s=data.get("duration_s", 60.0),
            capture_fps=data.get("capture_fps", 10.0),
            capture_resolution=tuple(data.get("capture_resolution", [224, 224])),
            headless=data.get("headless", True),
            seed=data.get("seed", 42),
            output_dir=Path(data["output_dir"]) if data.get("output_dir") else None,
            frame_save_rate=data.get("frame_save_rate", 1),
            min_episode_frames=data.get("min_episode_frames", 50),
            capture_depth=data.get("capture_depth", True),
        )


@dataclass
class PlaytestResult:
    """Result of a playtest run."""
    success: bool
    episode_id: str
    output_dir: Path
    trace_path: Path | None
    duration_s: float
    frame_count: int
    gate_results: list[dict] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


class PlaytestRunner:
    """Runs playtest sessions in headless Godot."""

    def __init__(self, config: PlaytestConfig):
        self.config = config
        self.godot_path = find_godot()

    def run(self) -> PlaytestResult:
        """Execute a playtest session."""
        errors = []
        warnings = []

        # Validate inputs
        if not self.config.project_dir.exists():
            errors.append(f"Project directory not found: {self.config.project_dir}")
            return PlaytestResult(
                success=False,
                episode_id="",
                output_dir=Path(),
                trace_path=None,
                duration_s=0,
                frame_count=0,
                errors=errors,
            )

        if not self.godot_path:
            errors.append("Godot executable not found")
            return PlaytestResult(
                success=False,
                episode_id="",
                output_dir=Path(),
                trace_path=None,
                duration_s=0,
                frame_count=0,
                errors=errors,
            )

        # Setup output directory
        if self.config.output_dir:
            output_base = self.config.output_dir
        else:
            output_base = self.config.world_dir / ".cyntra" / "playtest" / "episodes"
        output_base.mkdir(parents=True, exist_ok=True)

        # Generate episode ID
        now = datetime.now(timezone.utc)
        episode_id = f"ep_{now.strftime('%Y%m%d_%H%M%S')}_{os.urandom(4).hex()}"
        output_dir = output_base / episode_id
        output_dir.mkdir(parents=True, exist_ok=True)

        # Create playtest config file for Godot
        playtest_config = {
            "episode_id": episode_id,
            "world_dir": str(self.config.world_dir),
            "scene_path": self.config.scene_path,
            "agent_type": self.config.agent_type,
            "agent_config": self.config.agent_config,
            "duration_s": self.config.duration_s,
            "capture_fps": self.config.capture_fps,
            "capture_resolution": list(self.config.capture_resolution),
            "seed": self.config.seed,
            "output_dir": str(output_dir),
        }

        config_path = output_dir / "playtest_config.json"
        with open(config_path, "w") as f:
            json.dump(playtest_config, f, indent=2)

        # Build Godot command (use absolute paths)
        project_dir = self.config.project_dir.absolute()
        cmd = [
            str(self.godot_path),
            "--path", str(project_dir),
        ]

        if self.config.headless:
            cmd.append("--headless")

        # Add scene and config (use absolute paths for Godot)
        # Build capture size string
        capture_size = f"{self.config.capture_resolution[0]}x{self.config.capture_resolution[1]}"

        cmd.extend([
            self.config.scene_path,
            "--",  # Custom args separator
            f"--playtest-config={config_path.absolute()}",
            f"--duration={self.config.duration_s}",
            f"--seed={self.config.seed}",
            f"--episode-dir={output_dir.absolute()}",
            f"--frame-rate={self.config.capture_fps}",
            f"--frame-save-rate={self.config.frame_save_rate}",
            f"--min-frames={self.config.min_episode_frames}",
            f"--capture-size={capture_size}",
            "--offline",  # Use scripted agent (no VLA server required)
        ])

        if self.config.capture_depth:
            cmd.append("--capture-depth")

        # Run Godot
        print(f"[PlaytestRunner] Running: {' '.join(cmd)}")
        start_time = time.time()
        try:
            result = subprocess.run(
                cmd,
                cwd=project_dir,
                capture_output=True,
                text=True,
                timeout=self.config.duration_s + 30,  # Extra time for startup/shutdown
            )

            if result.returncode != 0:
                errors.append(f"Godot exited with code {result.returncode}")
                # Check stdout for Godot errors (Godot logs to stdout, not stderr)
                if result.stdout and "ERROR:" in result.stdout:
                    errors.append(f"Godot output: {result.stdout[-2000:]}")
                elif result.stderr:
                    errors.append(f"Stderr: {result.stderr[:1000]}")

        except subprocess.TimeoutExpired:
            warnings.append("Godot process timed out")
        except Exception as e:
            errors.append(f"Failed to run Godot: {e}")

        duration = time.time() - start_time

        # Check for trace file - FabPlaytest saves to {episode_dir}/{godot_episode_id}/episode.json
        trace_path = None
        godot_episode_id = None

        # FabPlaytest creates subdirectories in the episode_dir with its own episode_id
        # Scan for the most recently created episode.json in output_dir
        if output_dir.exists():
            for subdir in sorted(output_dir.iterdir(), key=lambda p: p.stat().st_mtime if p.is_dir() else 0, reverse=True):
                if subdir.is_dir():
                    candidate = subdir / "episode.json"
                    if candidate.exists():
                        trace_path = candidate
                        godot_episode_id = subdir.name
                        # Move contents up to output_dir and remove subdir
                        for item in subdir.iterdir():
                            target = output_dir / item.name
                            if not target.exists():
                                shutil.move(str(item), str(target))
                        subdir.rmdir()
                        trace_path = output_dir / "episode.json"
                        break

        # Also check directly in output_dir
        if not trace_path or not trace_path.exists():
            for trace_name in ["episode.json", "trace.json"]:
                candidate = output_dir / trace_name
                if candidate.exists():
                    trace_path = candidate
                    break

        # Try Godot user:// location on macOS if not found in output_dir
        if not trace_path or not trace_path.exists():
            user_base = Path.home() / "Library" / "Application Support" / "Godot" / "app_userdata"
            project_name = "FabGameTemplate"  # Default
            project_godot = self.config.project_dir / "project.godot"
            if project_godot.exists():
                with open(project_godot) as f:
                    for line in f:
                        if line.startswith("config/name="):
                            project_name = line.split("=", 1)[1].strip().strip('"')
                            break

            user_episodes_base = user_base / project_name / output_dir.name
            if user_episodes_base.exists():
                # Look for most recent episode
                for subdir in sorted(user_episodes_base.iterdir(), key=lambda p: p.stat().st_mtime if p.is_dir() else 0, reverse=True):
                    if subdir.is_dir() and (subdir / "episode.json").exists():
                        shutil.copytree(subdir, output_dir, dirs_exist_ok=True)
                        trace_path = output_dir / "episode.json"
                        godot_episode_id = subdir.name
                        break

        if not trace_path or not trace_path.exists():
            errors.append("No trace file generated")
            return PlaytestResult(
                success=False,
                episode_id=episode_id,
                output_dir=output_dir,
                trace_path=None,
                duration_s=duration,
                frame_count=0,
                errors=errors,
                warnings=warnings,
            )

        # Load and validate trace
        try:
            with open(trace_path) as f:
                trace = json.load(f)

            # Handle both FabPlaytest (episode.json) and EpisodeTelemetry (trace.json) formats
            if "frames" in trace:
                # FabPlaytest format
                frame_count = trace.get("frames", {}).get("count", 0)
            else:
                # EpisodeTelemetry format
                frame_count = len(trace.get("timeline", []))

            gate_results = trace.get("gates", [])

        except Exception as e:
            errors.append(f"Failed to load trace: {e}")
            frame_count = 0
            gate_results = []

        # Validate episode data quality
        is_valid, validation_errors, validation_warnings = self._validate_episode(output_dir)
        errors.extend(validation_errors)
        warnings.extend(validation_warnings)

        # Run additional gates
        additional_gates = self._run_gates(output_dir, trace_path)
        gate_results.extend(additional_gates)

        # Determine success
        success = len(errors) == 0 and all(
            g.get("result") in ["pass", "skip"] for g in gate_results
        )

        return PlaytestResult(
            success=success,
            episode_id=episode_id,
            output_dir=output_dir,
            trace_path=trace_path,
            duration_s=duration,
            frame_count=frame_count,
            gate_results=gate_results,
            errors=errors,
            warnings=warnings,
        )

    def _run_gates(self, output_dir: Path, trace_path: Path) -> list[dict]:
        """Run quality gates on the episode trace."""
        from .gates import EpisodeGateRunner

        runner = EpisodeGateRunner(trace_path)
        return runner.run_all()

    def _validate_episode(self, output_dir: Path) -> tuple[bool, list[str], list[str]]:
        """Validate episode data quality.

        Returns:
            (is_valid, errors, warnings)
        """
        errors = []
        warnings = []

        # Check for required files
        poses_path = output_dir / "poses.jsonl"
        actions_path = output_dir / "actions.jsonl"
        states_path = output_dir / "states.jsonl"

        if not poses_path.exists():
            errors.append("Missing poses.jsonl")
        if not actions_path.exists():
            errors.append("Missing actions.jsonl")
        if not states_path.exists():
            warnings.append("Missing states.jsonl (optional)")

        if errors:
            return False, errors, warnings

        # Load poses and actions
        poses = []
        actions = []

        with open(poses_path) as f:
            for line in f:
                if line.strip():
                    poses.append(json.loads(line))

        with open(actions_path) as f:
            for line in f:
                if line.strip():
                    actions.append(json.loads(line))

        # Check minimum frame count
        if len(poses) < self.config.min_episode_frames:
            errors.append(
                f"Episode has {len(poses)} frames, minimum is {self.config.min_episode_frames}"
            )

        # Check pose/action alignment
        pose_frames = {p.get("scene_frame", p.get("frame")) for p in poses}
        action_frames = {a.get("timestep") for a in actions}

        # Find frame files
        frame_files = set()
        for pattern in ["frame_*.png", "rgb_*.png"]:
            for f in output_dir.glob(pattern):
                # Extract frame number from filename
                name = f.stem
                for prefix in ["frame_", "rgb_"]:
                    if name.startswith(prefix):
                        try:
                            frame_num = int(name[len(prefix):])
                            frame_files.add(frame_num)
                        except ValueError:
                            pass

        # Check alignment
        if frame_files:
            missing_poses = frame_files - pose_frames
            if missing_poses:
                warnings.append(
                    f"Frames without poses: {sorted(missing_poses)[:5]}{'...' if len(missing_poses) > 5 else ''}"
                )

            orphan_poses = pose_frames - frame_files
            if orphan_poses:
                warnings.append(
                    f"Poses without frames: {sorted(orphan_poses)[:5]}{'...' if len(orphan_poses) > 5 else ''}"
                )

        # Check for action diversity (not just constant movement)
        if actions:
            move_x_values = [a.get("move_x", 0) for a in actions]
            move_y_values = [a.get("move_y", 0) for a in actions]

            move_x_std = self._std(move_x_values)
            move_y_std = self._std(move_y_values)

            if move_x_std < 0.1 and move_y_std < 0.1:
                warnings.append("Low action diversity (agent may be stuck)")

        is_valid = len(errors) == 0
        return is_valid, errors, warnings

    def _std(self, values: list[float]) -> float:
        """Calculate standard deviation."""
        if not values:
            return 0.0
        mean = sum(values) / len(values)
        variance = sum((v - mean) ** 2 for v in values) / len(values)
        return variance ** 0.5


class BatchPlaytestRunner:
    """Run multiple playtest sessions."""

    def __init__(
        self,
        world_dir: Path,
        project_dir: Path,
        scene_path: str,
        num_episodes: int = 10,
        **kwargs,
    ):
        self.world_dir = world_dir
        self.project_dir = project_dir
        self.scene_path = scene_path
        self.num_episodes = num_episodes
        self.kwargs = kwargs

    def run(self) -> list[PlaytestResult]:
        """Run batch of playtest sessions."""
        results = []

        for i in range(self.num_episodes):
            seed = self.kwargs.get("seed", 42) + i

            config = PlaytestConfig(
                world_dir=self.world_dir,
                project_dir=self.project_dir,
                scene_path=self.scene_path,
                seed=seed,
                **{k: v for k, v in self.kwargs.items() if k != "seed"},
            )

            runner = PlaytestRunner(config)
            result = runner.run()
            results.append(result)

            print(f"Episode {i+1}/{self.num_episodes}: {result.episode_id} - {'PASS' if result.success else 'FAIL'}")

        return results

    def summarize(self, results: list[PlaytestResult]) -> dict:
        """Summarize batch results."""
        passed = sum(1 for r in results if r.success)
        failed = len(results) - passed

        total_frames = sum(r.frame_count for r in results)
        total_duration = sum(r.duration_s for r in results)

        gate_stats = {}
        for result in results:
            for gate in result.gate_results:
                gate_id = gate.get("gate_id", "unknown")
                if gate_id not in gate_stats:
                    gate_stats[gate_id] = {"pass": 0, "fail": 0, "skip": 0, "error": 0}
                gate_stats[gate_id][gate.get("result", "error")] += 1

        return {
            "total_episodes": len(results),
            "passed": passed,
            "failed": failed,
            "pass_rate": passed / len(results) if results else 0,
            "total_frames": total_frames,
            "total_duration_s": total_duration,
            "mean_duration_s": total_duration / len(results) if results else 0,
            "gate_stats": gate_stats,
        }
