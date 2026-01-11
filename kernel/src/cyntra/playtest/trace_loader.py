"""
Unified Trace Loader - Support both EpisodeTelemetry and FabPlaytest formats.

EpisodeTelemetry format (trace.json):
- Single JSON file with timeline array containing all frame data

FabPlaytest format:
- episode.json: Main metadata
- poses.jsonl: Camera poses per frame
- actions.jsonl: Agent actions per frame
- states.jsonl: Game states per frame
- frames/: RGB images
- depth/: Depth images (optional)
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterator


@dataclass
class TraceFrame:
    """Unified frame representation."""
    frame_id: int
    timestamp_ms: float

    # Camera pose
    position: list[float] | None = None  # [x, y, z]
    rotation: list[float] | None = None  # [qx, qy, qz, qw] quaternion
    velocity: list[float] | None = None  # [vx, vy, vz]

    # Action
    action_type: str = "noop"
    move_vector: list[float] | None = None
    look_delta: list[float] | None = None
    jump: bool = False
    sprint: bool = False
    interact: bool = False
    action_confidence: float = 0.0

    # Observations
    rgb_path: str | None = None
    depth_path: str | None = None

    # Physics
    contacts: list[dict] = field(default_factory=list)
    penetrations: list[dict] = field(default_factory=list)

    # Raw data for format-specific access
    raw: dict = field(default_factory=dict)

    def to_legacy_timeline_entry(self) -> dict:
        """Convert to EpisodeTelemetry timeline format for gate compatibility."""
        return {
            "frame_id": self.frame_id,
            "timestamp_ms": self.timestamp_ms,
            "observation": {
                "pose": {
                    "position": self.position,
                    "rotation": self.rotation,
                    "velocity": self.velocity or [0, 0, 0],
                },
                "rgb": self.rgb_path,
                "depth": self.depth_path,
            },
            "action": {
                "type": self.action_type,
                "move_vector": self.move_vector,
                "look_delta": self.look_delta,
                "jump": self.jump,
                "sprint": self.sprint,
                "interact": self.interact,
                "confidence": self.action_confidence,
            },
            "physics": {
                "contacts": self.contacts,
                "penetrations": self.penetrations,
            },
        }


@dataclass
class EpisodeTrace:
    """Unified episode trace representation."""
    # Metadata
    episode_id: str = ""
    schema_version: str = "1.0.0"
    world_hash: str = ""
    seed: int = 42

    # Episode info
    duration_s: float = 0.0
    outcome: str = "unknown"  # success, failure, timeout
    success_rate: float = 0.0

    # Goal
    goal_type: str = ""
    goal_description: str = ""
    goal_timeout_s: float = 0.0

    # Metrics (from FabPlaytest)
    metrics: dict = field(default_factory=dict)

    # Frame data
    frames: list[TraceFrame] = field(default_factory=list)
    frame_count: int = 0

    # Paths
    trace_path: Path | None = None
    output_dir: Path | None = None

    # Camera info
    camera_fov: float = 75.0
    camera_resolution: tuple[int, int] = (640, 480)

    # Format info
    format: str = "unknown"  # "episode_telemetry" or "fab_playtest"

    def to_legacy_trace(self) -> dict:
        """Convert to EpisodeTelemetry format for gate compatibility."""
        return {
            "schema_version": self.schema_version,
            "episode": {
                "id": self.episode_id,
                "duration_s": self.duration_s,
                "outcome": self.outcome,
                "seed": self.seed,
            },
            "world": {
                "hash": self.world_hash,
            },
            "goal": {
                "type": self.goal_type,
                "description": self.goal_description,
                "timeout_s": self.goal_timeout_s,
            },
            "camera": {
                "fov_degrees": self.camera_fov,
                "resolution": list(self.camera_resolution),
            },
            "metrics": self.metrics,
            "timeline": [f.to_legacy_timeline_entry() for f in self.frames],
        }


class TraceLoader:
    """Load episode traces from either format."""

    def __init__(self, path: Path):
        """
        Initialize loader with path to trace file or directory.

        Args:
            path: Path to episode.json, trace.json, or episode directory
        """
        self.path = Path(path)

        if self.path.is_file():
            self.episode_dir = self.path.parent
            self.trace_file = self.path
        else:
            self.episode_dir = self.path
            self.trace_file = self._find_trace_file()

    def _find_trace_file(self) -> Path:
        """Find the main trace file in the episode directory."""
        for name in ["episode.json", "trace.json"]:
            candidate = self.episode_dir / name
            if candidate.exists():
                return candidate
        raise FileNotFoundError(f"No trace file found in {self.episode_dir}")

    def detect_format(self) -> str:
        """Detect which format the trace is in."""
        if not self.trace_file.exists():
            return "unknown"

        with open(self.trace_file) as f:
            data = json.load(f)

        # EpisodeTelemetry has a timeline array
        if "timeline" in data:
            return "episode_telemetry"

        # FabPlaytest has frames metadata and separate JSONL files
        if "frames" in data and "poses" in data:
            return "fab_playtest"

        # Check for JSONL files as fallback
        if (self.episode_dir / "poses.jsonl").exists():
            return "fab_playtest"

        return "unknown"

    def load(self) -> EpisodeTrace:
        """Load the episode trace."""
        format = self.detect_format()

        if format == "episode_telemetry":
            return self._load_episode_telemetry()
        elif format == "fab_playtest":
            return self._load_fab_playtest()
        else:
            raise ValueError(f"Unknown trace format for {self.trace_file}")

    def _load_episode_telemetry(self) -> EpisodeTrace:
        """Load EpisodeTelemetry format (trace.json with timeline)."""
        with open(self.trace_file) as f:
            data = json.load(f)

        episode = data.get("episode", {})
        world = data.get("world", {})
        goal = data.get("goal", {})
        camera = data.get("camera", {})
        timeline = data.get("timeline", [])

        # Parse frames from timeline
        frames = []
        for i, entry in enumerate(timeline):
            obs = entry.get("observation", {})
            pose = obs.get("pose", {})
            action = entry.get("action", {})
            physics = entry.get("physics", {})

            frame = TraceFrame(
                frame_id=entry.get("frame_id", i),
                timestamp_ms=entry.get("timestamp_ms", i * 100),
                position=pose.get("position"),
                rotation=pose.get("rotation"),
                velocity=pose.get("velocity"),
                action_type=action.get("type", "noop"),
                move_vector=action.get("move_vector"),
                look_delta=action.get("look_delta"),
                jump=action.get("jump", False),
                sprint=action.get("sprint", False),
                interact=action.get("interact", False),
                action_confidence=action.get("confidence", 0.0),
                rgb_path=obs.get("rgb"),
                depth_path=obs.get("depth"),
                contacts=physics.get("contacts", []),
                penetrations=physics.get("penetrations", []),
                raw=entry,
            )
            frames.append(frame)

        resolution = camera.get("resolution", [640, 480])

        return EpisodeTrace(
            episode_id=episode.get("id", ""),
            schema_version=data.get("schema_version", "1.0.0"),
            world_hash=world.get("hash", ""),
            seed=episode.get("seed", 42),
            duration_s=episode.get("duration_s", 0.0),
            outcome=episode.get("outcome", "unknown"),
            goal_type=goal.get("type", ""),
            goal_description=goal.get("description", ""),
            goal_timeout_s=goal.get("timeout_s", 0.0),
            metrics=data.get("metrics", {}),
            frames=frames,
            frame_count=len(frames),
            trace_path=self.trace_file,
            output_dir=self.episode_dir,
            camera_fov=camera.get("fov_degrees", 75.0),
            camera_resolution=tuple(resolution),
            format="episode_telemetry",
        )

    def _load_fab_playtest(self) -> EpisodeTrace:
        """Load FabPlaytest format (episode.json + JSONL files)."""
        with open(self.trace_file) as f:
            data = json.load(f)

        # Load main metadata
        outcome_data = data.get("outcome", {})
        goal_data = data.get("goal", {})
        camera_data = data.get("camera", {})
        frames_data = data.get("frames", {})
        metrics = data.get("metrics", {})

        # Get frame count
        frame_count = frames_data.get("count", 0)

        # Load poses from JSONL
        poses_by_frame = {}
        poses_file = self.episode_dir / "poses.jsonl"
        if poses_file.exists():
            for line in poses_file.read_text().strip().split("\n"):
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                    frame_id = entry.get("frame", 0)
                    poses_by_frame[frame_id] = entry
                except json.JSONDecodeError:
                    continue

        # Load actions from JSONL
        actions_by_frame = {}
        actions_file = self.episode_dir / "actions.jsonl"
        if actions_file.exists():
            for line in actions_file.read_text().strip().split("\n"):
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                    # Support both "frame" and "timestep" keys (FabPlaytest uses "timestep")
                    frame_id = entry.get("frame", entry.get("timestep", 0))
                    actions_by_frame[frame_id] = entry
                except json.JSONDecodeError:
                    continue

        # Load states from JSONL (for physics data)
        states_by_frame = {}
        states_file = self.episode_dir / "states.jsonl"
        if states_file.exists():
            for line in states_file.read_text().strip().split("\n"):
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                    # Support both "frame" and "timestep" keys (FabPlaytest uses "timestep")
                    frame_id = entry.get("frame", entry.get("timestep", 0))
                    states_by_frame[frame_id] = entry
                except json.JSONDecodeError:
                    continue

        # Build unified frames
        frames = []
        all_frame_ids = set(poses_by_frame.keys()) | set(actions_by_frame.keys()) | set(states_by_frame.keys())

        # If no JSONL data, generate frame IDs from frame_count
        if not all_frame_ids and frame_count > 0:
            all_frame_ids = set(range(frame_count))

        for frame_id in sorted(all_frame_ids):
            pose_entry = poses_by_frame.get(frame_id, {})
            action_entry = actions_by_frame.get(frame_id, {})
            state_entry = states_by_frame.get(frame_id, {})

            # Parse camera pose [x, y, z, qx, qy, qz, qw]
            camera_pose = pose_entry.get("camera_pose", [])
            position = camera_pose[:3] if len(camera_pose) >= 3 else None
            rotation = camera_pose[3:7] if len(camera_pose) >= 7 else None

            # Parse velocity if present
            velocity = pose_entry.get("velocity")

            # Determine action type from move vector
            move_vector = action_entry.get("move_vector", [0, 0, 0])
            look_delta = action_entry.get("look_delta", [0, 0])
            jump = action_entry.get("jump", False)
            sprint = action_entry.get("sprint", False)
            interact = action_entry.get("interact", False)

            # Infer action type
            if interact:
                action_type = "interact"
            elif jump:
                action_type = "jump"
            elif any(abs(v) > 0.01 for v in move_vector):
                action_type = "move"
            elif any(abs(v) > 0.01 for v in look_delta):
                action_type = "look"
            else:
                action_type = "noop"

            # Check for RGB frame - try multiple naming conventions
            frames_dir = self.episode_dir / frames_data.get("directory", "frames/")
            rgb_path = None
            for ext in ["png", "jpg"]:
                # Try FabPlaytest format: 000000.png (6-digit)
                candidate = frames_dir / f"{frame_id:06d}.{ext}"
                if candidate.exists():
                    rgb_path = str(candidate.relative_to(self.episode_dir))
                    break
                # Try frame_NNNN.png format
                candidate = frames_dir / f"frame_{frame_id:04d}.{ext}"
                if candidate.exists():
                    rgb_path = str(candidate.relative_to(self.episode_dir))
                    break

            # Check for depth frame
            depth_dir = self.episode_dir / data.get("depth", {}).get("directory", "depth/")
            depth_path = None
            if depth_dir.exists():
                for ext in ["png", "exr"]:
                    candidate = depth_dir / f"{frame_id:06d}.{ext}"
                    if candidate.exists():
                        depth_path = str(candidate.relative_to(self.episode_dir))
                        break
                    candidate = depth_dir / f"depth_{frame_id:04d}.{ext}"
                    if candidate.exists():
                        depth_path = str(candidate.relative_to(self.episode_dir))
                        break

            frame = TraceFrame(
                frame_id=frame_id,
                timestamp_ms=pose_entry.get("timestamp_ms", frame_id * 100),
                position=position,
                rotation=rotation,
                velocity=velocity,
                action_type=action_type,
                move_vector=move_vector,
                look_delta=look_delta,
                jump=jump,
                sprint=sprint,
                interact=interact,
                action_confidence=action_entry.get("confidence", 0.0),
                rgb_path=rgb_path,
                depth_path=depth_path,
                contacts=state_entry.get("contacts", []),
                penetrations=state_entry.get("penetrations", []),
                raw={
                    "pose": pose_entry,
                    "action": action_entry,
                    "state": state_entry,
                },
            )
            frames.append(frame)

        resolution = camera_data.get("resolution", [640, 480])

        return EpisodeTrace(
            episode_id=data.get("episode_id", ""),
            schema_version=data.get("schema_version", "1.0.0"),
            world_hash=data.get("world_hash", ""),
            seed=int(data.get("seed", 42)),
            duration_s=outcome_data.get("duration_ms", 0) / 1000.0,
            outcome=outcome_data.get("status", "unknown"),
            success_rate=outcome_data.get("success_rate", 0.0),
            goal_type=goal_data.get("type", ""),
            goal_description=goal_data.get("description", ""),
            goal_timeout_s=goal_data.get("timeout_seconds", 0.0),
            metrics=metrics,
            frames=frames,
            frame_count=len(frames) if frames else frame_count,
            trace_path=self.trace_file,
            output_dir=self.episode_dir,
            camera_fov=camera_data.get("fov_degrees", 75.0),
            camera_resolution=tuple(resolution),
            format="fab_playtest",
        )


def load_trace(path: Path | str) -> EpisodeTrace:
    """Convenience function to load a trace."""
    return TraceLoader(Path(path)).load()
