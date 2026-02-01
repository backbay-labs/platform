from __future__ import annotations

import json
import os
import zipfile
from dataclasses import dataclass
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from typing import Any, Iterable, Iterator

import numpy as np

from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics


DEFAULT_MANIFEST_NAME = "temporal_dataset_manifest.json"


def _iter_candidate_zips(dataset_root: Path) -> Iterator[Path]:
    for path in dataset_root.rglob("*.zip"):
        if path.name.startswith("."):
            continue
        yield path


def _read_json_from_zip(zip_path: Path, member: str) -> dict[str, Any]:
    with zipfile.ZipFile(zip_path, "r") as zf:
        with zf.open(member, "r") as handle:
            return json.loads(handle.read().decode("utf-8"))


def _find_manifest_member(zf: zipfile.ZipFile) -> str | None:
    if DEFAULT_MANIFEST_NAME in zf.namelist():
        return DEFAULT_MANIFEST_NAME

    for name in zf.namelist():
        if "/" in name:
            continue
        if not name.endswith(".json"):
            continue
        try:
            payload = json.loads(zf.read(name))
        except Exception:
            continue
        if payload.get("schema_version") == "cyntra.fab.temporal_dataset.v1":
            return name
    return None


def read_temporal_dataset_manifest(zip_path: Path) -> tuple[dict[str, Any], str]:
    zip_path = zip_path.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        member = _find_manifest_member(zf)
        if member is None:
            raise FileNotFoundError(f"Temporal dataset manifest not found in zip: {zip_path}")
        payload = json.loads(zf.read(member))
        return payload, member


def list_temporal_dataset_zips(dataset_root: Path) -> list[Path]:
    dataset_root = dataset_root.resolve()
    by_target: dict[Path, Path] = {}
    for candidate in _iter_candidate_zips(dataset_root):
        try:
            read_temporal_dataset_manifest(candidate)
        except Exception:
            continue

        try:
            target = candidate.resolve()
        except Exception:
            target = candidate

        existing = by_target.get(target)
        if existing is None:
            by_target[target] = candidate
            continue

        # Prefer a real file path over a symlink, and otherwise prefer shorter paths.
        existing_is_link = existing.is_symlink()
        candidate_is_link = candidate.is_symlink()
        if existing_is_link and not candidate_is_link:
            by_target[target] = candidate
            continue
        if existing_is_link == candidate_is_link:
            if len(candidate.parts) < len(existing.parts):
                by_target[target] = candidate
            elif len(candidate.parts) == len(existing.parts) and len(str(candidate)) < len(str(existing)):
                by_target[target] = candidate

    zips = sorted(by_target.values())
    return zips


def build_temporal_dataset_index(dataset_root: Path, *, output_path: Path | None = None) -> Path:
    """
    Build a JSONL index of temporal dataset zips under a root directory.

    Each line is a single dataset entry, including the dataset manifest metadata.
    """
    dataset_root = dataset_root.resolve()
    if output_path is None:
        output_path = dataset_root / "temporal_dataset_index.jsonl"
    output_path = output_path.resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    zip_paths = list_temporal_dataset_zips(dataset_root)
    created_at = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    with output_path.open("w", encoding="utf-8") as handle:
        for zip_path in zip_paths:
            manifest, manifest_member = read_temporal_dataset_manifest(zip_path)
            entry = {
                "schema_version": "cyntra.playtest.temporal_dataset_index_entry.v1",
                "created_at": created_at,
                "zip_path": str(zip_path),
                "manifest_member": manifest_member,
                "dataset_name": manifest.get("dataset_name"),
                "metadata": manifest.get("metadata") or {},
                "counts": manifest.get("counts") or {},
                "temporal_metadata": manifest.get("temporal_metadata") or {},
            }
            handle.write(json.dumps(entry) + "\n")

    return output_path


def _scene_frame_from_member(prefix: str, suffix: str, member: str) -> int | None:
    if not member.startswith(prefix) or not member.endswith(suffix):
        return None
    num = member[len(prefix) : -len(suffix)]
    if not num.isdigit():
        return None
    return int(num)


def _build_scene_frame_map(
    manifest: dict[str, Any],
    *,
    prefix: str,
    suffix: str,
) -> dict[int, str]:
    mapping: dict[int, str] = {}
    for entry in manifest.get("files") or []:
        if not isinstance(entry, dict):
            continue
        path = entry.get("path")
        if not isinstance(path, str):
            continue
        scene_frame = _scene_frame_from_member(prefix, suffix, path)
        if scene_frame is None:
            continue
        mapping[scene_frame] = path
    return mapping


def _build_scene_frame_map_flexible(
    manifest: dict[str, Any],
    *,
    dir_name: str,
    suffixes: list[str],
) -> dict[int, str]:
    """Build scene frame map trying multiple naming patterns.

    Tries patterns in order:
    1. {dir_name}/frame_{N:06d}.{suffix}
    2. {dir_name}/{N:06d}.{suffix}
    3. {dir_name}/{N}.{suffix}
    """
    mapping: dict[int, str] = {}

    for entry in manifest.get("files") or []:
        if not isinstance(entry, dict):
            continue
        path = entry.get("path")
        if not isinstance(path, str):
            continue

        # Must be in the right directory
        if not path.startswith(f"{dir_name}/"):
            continue

        filename = path[len(dir_name) + 1 :]  # Remove "frames/" or "depth/"

        # Check suffix
        matched_suffix = None
        for suffix in suffixes:
            if filename.endswith(suffix):
                matched_suffix = suffix
                break
        if matched_suffix is None:
            continue

        # Extract number from filename
        basename = filename[: -len(matched_suffix)]

        # Try "frame_000001" pattern
        if basename.startswith("frame_"):
            num_str = basename[6:]
        else:
            num_str = basename

        if num_str.isdigit():
            scene_frame = int(num_str)
            if scene_frame not in mapping:
                mapping[scene_frame] = path

    return mapping


def _read_jsonl_member(zf: zipfile.ZipFile, member: str) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    with zf.open(member, "r") as handle:
        for raw in handle:
            line = raw.decode("utf-8").strip()
            if not line:
                continue
            record = json.loads(line)
            if isinstance(record, dict):
                records.append(record)
    return records


def _index_by_int_key(records: Iterable[dict[str, Any]], key: str) -> dict[int, dict[str, Any]]:
    mapping: dict[int, dict[str, Any]] = {}
    for record in records:
        value = record.get(key)
        if isinstance(value, bool):
            continue
        if isinstance(value, (int, float)):
            mapping[int(value)] = record
    return mapping


@dataclass(frozen=True)
class TemporalZipEpisode:
    zip_path: Path
    manifest: dict[str, Any]
    poses: list[dict[str, Any]]
    actions_by_timestep: dict[int, dict[str, Any]]
    states_by_timestep: dict[int, dict[str, Any]]
    frames_by_scene_frame: dict[int, str]
    depth_by_scene_frame: dict[int, str]
    intrinsics: CameraIntrinsics

    @classmethod
    def load(cls, zip_path: Path) -> TemporalZipEpisode:
        zip_path = zip_path.resolve()
        manifest, _ = read_temporal_dataset_manifest(zip_path)

        temporal_meta = manifest.get("temporal_metadata") or {}
        poses_member = temporal_meta.get("poses_path") or "metadata/poses.jsonl"
        actions_member = temporal_meta.get("actions_path") or "metadata/actions.jsonl"
        states_member = temporal_meta.get("states_path") or "metadata/states.jsonl"

        with zipfile.ZipFile(zip_path, "r") as zf:
            poses = _read_jsonl_member(zf, poses_member)
            try:
                actions = _read_jsonl_member(zf, actions_member)
            except KeyError:
                actions = []
            try:
                states = _read_jsonl_member(zf, states_member)
            except KeyError:
                states = []

        actions_by_timestep = _index_by_int_key(actions, "timestep")
        states_by_timestep = _index_by_int_key(states, "timestep")

        intrinsics_payload = temporal_meta.get("intrinsics") or {}
        intrinsics = CameraIntrinsics(
            fx=float(intrinsics_payload.get("fx", 160.0)),
            fy=float(intrinsics_payload.get("fy", 160.0)),
            cx=float(intrinsics_payload.get("cx", 112.0)),
            cy=float(intrinsics_payload.get("cy", 112.0)),
            width=int(intrinsics_payload.get("width", 224)),
            height=int(intrinsics_payload.get("height", 224)),
        )

        # Build frame maps with flexible naming support
        # Supports: frames/frame_000001.png, frames/000001.png, depth/*.exr, depth/*.png
        frames_map = _build_scene_frame_map_flexible(
            manifest, dir_name="frames", suffixes=[".png", ".jpg", ".jpeg"]
        )
        depth_map = _build_scene_frame_map_flexible(
            manifest, dir_name="depth", suffixes=[".exr", ".png"]
        )

        return cls(
            zip_path=zip_path,
            manifest=manifest,
            poses=poses,
            actions_by_timestep=actions_by_timestep,
            states_by_timestep=states_by_timestep,
            frames_by_scene_frame=frames_map,
            depth_by_scene_frame=depth_map,
            intrinsics=intrinsics,
        )

    @property
    def frame_count(self) -> int:
        return len(self.poses)

    @property
    def name(self) -> str:
        """Dataset name from manifest."""
        return self.manifest.get("dataset_name", "")

    @property
    def has_poses(self) -> bool:
        """Check if poses are available."""
        return len(self.poses) > 0

    @property
    def has_actions(self) -> bool:
        """Check if actions are available."""
        return len(self.actions_by_timestep) > 0

    @property
    def has_states(self) -> bool:
        """Check if states are available."""
        return len(self.states_by_timestep) > 0

    @property
    def has_frames(self) -> bool:
        """Check if RGB frames are available."""
        return len(self.frames_by_scene_frame) > 0

    @property
    def has_depth(self) -> bool:
        """Check if depth frames are available."""
        return len(self.depth_by_scene_frame) > 0

    @property
    def pose_count(self) -> int:
        """Number of poses."""
        return len(self.poses)

    @property
    def action_count(self) -> int:
        """Number of actions."""
        return len(self.actions_by_timestep)

    @property
    def state_count(self) -> int:
        """Number of states."""
        return len(self.states_by_timestep)

    @property
    def rgb_frame_count(self) -> int:
        """Number of RGB frames."""
        return len(self.frames_by_scene_frame)

    @property
    def depth_frame_count(self) -> int:
        """Number of depth frames."""
        return len(self.depth_by_scene_frame)

    def missing_frames(self) -> list[int]:
        """Return list of missing frame indices in RGB frames.

        Checks for gaps in the scene_frame sequence.
        """
        if not self.frames_by_scene_frame:
            return []

        indices = sorted(self.frames_by_scene_frame.keys())
        if len(indices) <= 1:
            return []

        expected = set(range(min(indices), max(indices) + 1))
        actual = set(indices)
        return sorted(expected - actual)

    def missing_depth_frames(self) -> list[int]:
        """Return list of scene_frames that have RGB but no depth."""
        if not self.frames_by_scene_frame:
            return []

        rgb_frames = set(self.frames_by_scene_frame.keys())
        depth_frames = set(self.depth_by_scene_frame.keys())
        return sorted(rgb_frames - depth_frames)

    def validate_alignment(self) -> list[str]:
        """Validate alignment between poses, actions, and states.

        Returns list of error/warning messages.
        """
        errors: list[str] = []

        # Get frame indices from poses
        pose_frames = {p.get("frame") for p in self.poses if "frame" in p}
        action_timesteps = set(self.actions_by_timestep.keys())
        state_timesteps = set(self.states_by_timestep.keys())

        # Check for missing actions
        if self.has_actions:
            missing_actions = pose_frames - action_timesteps
            if missing_actions:
                sample = sorted(missing_actions)[:5]
                errors.append(f"Missing actions for {len(missing_actions)} frames: {sample}...")

        # Check for missing states
        if self.has_states:
            missing_states = pose_frames - state_timesteps
            if missing_states:
                sample = sorted(missing_states)[:5]
                errors.append(f"Missing states for {len(missing_states)} frames: {sample}...")

        # Check for orphan actions (no matching pose)
        if self.has_actions:
            orphan_actions = action_timesteps - pose_frames
            if orphan_actions:
                sample = sorted(orphan_actions)[:5]
                errors.append(f"Orphan actions at {len(orphan_actions)} timesteps: {sample}...")

        # Check RGB frame coverage
        if self.poses:
            scene_frames_needed = {p.get("scene_frame") for p in self.poses if "scene_frame" in p}
            scene_frames_available = set(self.frames_by_scene_frame.keys())
            missing_rgb = scene_frames_needed - scene_frames_available
            if missing_rgb:
                sample = sorted(missing_rgb)[:5]
                errors.append(f"Missing RGB for {len(missing_rgb)} scene_frames: {sample}...")

        return errors

    def validate_poses(self) -> list[str]:
        """Validate pose data integrity.

        Checks for NaN/Inf values and quaternion normalization.
        """
        errors: list[str] = []

        for i, pose in enumerate(self.poses):
            camera_pose = pose.get("camera_pose")
            if camera_pose is None:
                errors.append(f"Pose {i}: missing camera_pose")
                continue

            if len(camera_pose) != 7:
                errors.append(f"Pose {i}: camera_pose has {len(camera_pose)} elements, expected 7")
                continue

            # Check for NaN/Inf
            arr = np.array(camera_pose, dtype=np.float32)
            if not np.isfinite(arr).all():
                errors.append(f"Pose {i}: camera_pose contains NaN or Inf")
                continue

            # Check quaternion normalization
            quat = arr[3:7]
            norm = np.linalg.norm(quat)
            if not np.isclose(norm, 1.0, atol=1e-2):
                errors.append(f"Pose {i}: quaternion not normalized (norm={norm:.4f})")

        return errors

    def get_transition(self, timestep: int) -> dict[str, Any] | None:
        """Get single transition by timestep.

        Returns None if transition is not available (missing pose or next pose).
        """
        # Find pose at timestep
        pose_idx = None
        for i, pose in enumerate(self.poses):
            if pose.get("frame") == timestep:
                pose_idx = i
                break

        if pose_idx is None or pose_idx + 1 >= len(self.poses):
            return None

        pose_t = self.poses[pose_idx]
        pose_tp1 = self.poses[pose_idx + 1]

        scene_frame = pose_t.get("scene_frame")
        if scene_frame is None:
            return None

        # Try to load RGB (required)
        # Handle 1-indexed scene_frame vs 0-indexed file naming
        rgb = None
        for offset in [0, -1]:
            try:
                rgb = self.load_rgb(scene_frame=scene_frame + offset)
                scene_frame = scene_frame + offset  # Update for depth lookup
                break
            except KeyError:
                continue

        if rgb is None:
            return None

        # Try to load depth (optional)
        depth = None
        if self.has_depth:
            try:
                depth = self.load_depth(scene_frame=scene_frame)
            except KeyError:
                pass

        return {
            "timestep": timestep,
            "rgb": rgb,
            "depth": depth,
            "pose_t": np.array(pose_t.get("camera_pose"), dtype=np.float32),
            "pose_tp1": np.array(pose_tp1.get("camera_pose"), dtype=np.float32),
            "action": self.actions_by_timestep.get(timestep),
            "state": self.states_by_timestep.get(timestep),
            "intrinsics": self.intrinsics,
        }

    def iter_transitions(self) -> Iterator[dict[str, Any]]:
        """Iterate over all valid transitions.

        Yields transitions for consecutive poses where RGB is available.
        """
        for i in range(len(self.poses) - 1):
            pose_t = self.poses[i]
            timestep = pose_t.get("frame")
            if timestep is None:
                continue

            transition = self.get_transition(timestep)
            if transition is not None:
                yield transition

    def _resolve_member(self, scene_frame: int, *, kind: str) -> str:
        if kind == "rgb":
            member = self.frames_by_scene_frame.get(scene_frame)
            if member:
                return member
            raise KeyError(f"Missing RGB frame for scene_frame={scene_frame} in {self.zip_path}")
        if kind == "depth":
            member = self.depth_by_scene_frame.get(scene_frame)
            if member:
                return member
            raise KeyError(f"Missing depth frame for scene_frame={scene_frame} in {self.zip_path}")
        raise ValueError(f"Unknown member kind: {kind}")

    def load_rgb(self, *, scene_frame: int) -> np.ndarray:
        member = self._resolve_member(scene_frame, kind="rgb")
        with zipfile.ZipFile(self.zip_path, "r") as zf:
            data = zf.read(member)
        import imageio.v3 as iio

        rgb = iio.imread(data)
        if rgb.ndim == 3 and rgb.shape[-1] == 4:
            rgb = rgb[:, :, :3]
        if rgb.ndim == 2:
            rgb = np.repeat(rgb[:, :, None], 3, axis=-1)
        return rgb.astype(np.uint8)

    def load_depth(self, *, scene_frame: int) -> np.ndarray:
        member = self._resolve_member(scene_frame, kind="depth")
        with zipfile.ZipFile(self.zip_path, "r") as zf:
            data = zf.read(member)

        os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
        import imageio.v3 as iio

        depth = iio.imread(BytesIO(data))
        if depth.ndim == 3:
            depth = depth[:, :, 0]
        return depth.astype(np.float32)


@dataclass
class TemporalZipTransitionDataset:
    """
    Transition dataset backed by temporal_dataset.zip artifacts.

    Each sample corresponds to a single (t -> t+1) transition with `action_t`.
    Only transitions with valid RGB frames are included.
    """

    episodes: list[TemporalZipEpisode]
    load_depth: bool = True
    _valid_indices: list[tuple[int, int]] | None = None  # (episode_idx, frame_idx)

    def __post_init__(self):
        """Precompute valid transition indices."""
        if self._valid_indices is None:
            indices = []
            for ep_idx, episode in enumerate(self.episodes):
                for frame_idx in range(len(episode.poses) - 1):
                    pose_t = episode.poses[frame_idx]
                    scene_frame = pose_t.get("scene_frame")
                    if scene_frame is None:
                        continue
                    # Check if RGB exists (with offset handling)
                    has_rgb = (
                        scene_frame in episode.frames_by_scene_frame or
                        (scene_frame - 1) in episode.frames_by_scene_frame
                    )
                    if has_rgb:
                        indices.append((ep_idx, frame_idx))
            object.__setattr__(self, "_valid_indices", indices)

    @classmethod
    def from_dataset_root(
        cls,
        dataset_root: Path,
        *,
        load_depth: bool = True,
    ) -> TemporalZipTransitionDataset:
        zips = list_temporal_dataset_zips(dataset_root)
        episodes = [TemporalZipEpisode.load(z) for z in zips]
        return cls(episodes=episodes, load_depth=load_depth)

    def __len__(self) -> int:
        return len(self._valid_indices) if self._valid_indices else 0

    def __getitem__(self, idx: int) -> dict[str, Any]:
        if idx < 0 or self._valid_indices is None or idx >= len(self._valid_indices):
            raise IndexError(idx)

        ep_idx, frame_idx = self._valid_indices[idx]
        episode = self.episodes[ep_idx]

        pose_t = episode.poses[frame_idx]
        pose_tp1 = episode.poses[frame_idx + 1]

        scene_frame = int(pose_t.get("scene_frame"))

        # Handle 1-indexed scene_frame vs 0-indexed file naming
        rgb_t = None
        for sf_offset in [0, -1]:
            try:
                rgb_t = episode.load_rgb(scene_frame=scene_frame + sf_offset)
                scene_frame = scene_frame + sf_offset  # Update for depth lookup
                break
            except KeyError:
                continue

        if rgb_t is None:
            raise KeyError(f"No RGB frame for scene_frame={pose_t.get('scene_frame')} in {episode.zip_path}")

        depth_t = None
        if self.load_depth:
            try:
                depth_t = episode.load_depth(scene_frame=scene_frame)
            except KeyError:
                pass  # Depth is optional

        timestep = int(pose_t.get("frame"))
        action_t = episode.actions_by_timestep.get(timestep)
        state_t = episode.states_by_timestep.get(timestep)

        return {
            "zip_path": str(episode.zip_path),
            "dataset_name": episode.manifest.get("dataset_name"),
            "metadata": episode.manifest.get("metadata") or {},
            "intrinsics": episode.intrinsics,
            "timestep": timestep,
            "rgb_t": rgb_t,
            "depth_t": depth_t,
            "pose_t": np.array(pose_t.get("camera_pose"), dtype=np.float32),
            "pose_tp1": np.array(pose_tp1.get("camera_pose"), dtype=np.float32),
            "action_t": action_t,
            "state_t": state_t,
        }


def package_playtest_episode(
    episode_dir: Path,
    *,
    output_dir: Path | None = None,
) -> Path:
    """Package a playtest episode directory into a temporal dataset zip.

    Converts the episode directory structure:
        episode_dir/
            episode.json
            poses.jsonl
            actions.jsonl
            states.jsonl
            frames/000000.png, ...
            depth/000000.png, ...

    Into a temporal dataset zip with manifest.

    Args:
        episode_dir: Path to episode directory
        output_dir: Output directory for zip (default: same as episode_dir)

    Returns:
        Path to created zip file
    """
    episode_dir = episode_dir.resolve()
    if not episode_dir.is_dir():
        raise ValueError(f"Not a directory: {episode_dir}")

    if output_dir is None:
        output_dir = episode_dir.parent
    output_dir = output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    episode_json_path = episode_dir / "episode.json"
    poses_path = episode_dir / "poses.jsonl"
    actions_path = episode_dir / "actions.jsonl"
    states_path = episode_dir / "states.jsonl"
    frames_dir = episode_dir / "frames"
    depth_dir = episode_dir / "depth"

    if not poses_path.exists():
        raise ValueError(f"poses.jsonl not found in {episode_dir}")

    # Load episode metadata if available
    episode_meta = {}
    if episode_json_path.exists():
        episode_meta = json.loads(episode_json_path.read_text(encoding="utf-8"))

    # Count files
    def count_files(d: Path, extensions: tuple[str, ...]) -> int:
        if not d.exists():
            return 0
        return sum(1 for f in d.iterdir() if f.is_file() and f.suffix.lower() in extensions)

    def count_lines(p: Path) -> int:
        if not p.exists():
            return 0
        count = 0
        with p.open("r", encoding="utf-8") as f:
            for _ in f:
                count += 1
        return count

    frames_count = count_files(frames_dir, (".png", ".jpg", ".jpeg"))
    depth_count = count_files(depth_dir, (".png", ".exr"))
    poses_count = count_lines(poses_path)
    actions_count = count_lines(actions_path)
    states_count = count_lines(states_path)

    # Build file entries list
    entries: list[dict[str, Any]] = []
    files_to_add: list[tuple[Path, str]] = []

    # Add data files at root level
    for data_file in [poses_path, actions_path, states_path]:
        if data_file.exists():
            rel_path = data_file.name
            entries.append({
                "path": rel_path,
                "size_bytes": data_file.stat().st_size,
            })
            files_to_add.append((data_file, rel_path))

    # Add frames
    if frames_dir.exists():
        for f in sorted(frames_dir.iterdir()):
            if f.is_file() and f.suffix.lower() in (".png", ".jpg", ".jpeg"):
                rel_path = f"frames/{f.name}"
                entries.append({
                    "path": rel_path,
                    "size_bytes": f.stat().st_size,
                })
                files_to_add.append((f, rel_path))

    # Add depth
    if depth_dir.exists():
        for f in sorted(depth_dir.iterdir()):
            if f.is_file() and f.suffix.lower() in (".png", ".exr"):
                rel_path = f"depth/{f.name}"
                entries.append({
                    "path": rel_path,
                    "size_bytes": f.stat().st_size,
                })
                files_to_add.append((f, rel_path))

    # Create manifest
    dataset_name = episode_meta.get("episode_id", episode_dir.name)
    manifest = {
        "schema_version": "cyntra.fab.temporal_dataset.v1",
        "created_at": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "dataset_name": dataset_name,
        "metadata": {
            "source": "playtest_episode",
            "world_id": episode_meta.get("world_id"),
            "scene_name": episode_meta.get("scene_name"),
        },
        "counts": {
            "frames": frames_count,
            "depth_frames": depth_count,
            "poses_frames": poses_count,
            "action_steps": actions_count,
            "state_steps": states_count,
            "files": len(entries),
        },
        "temporal_metadata": {
            "poses_path": "poses.jsonl",
            "actions_path": "actions.jsonl" if actions_path.exists() else None,
            "states_path": "states.jsonl" if states_path.exists() else None,
            "alignment": {
                "type": "frame_index",
                "frame_field": "frame",
                "action_field": "timestep",
                "state_field": "timestep",
            },
        },
        "files": entries,
    }

    # Create zip
    zip_path = output_dir / f"{dataset_name}.zip"
    manifest_name = DEFAULT_MANIFEST_NAME

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for src_path, arc_name in files_to_add:
            zf.write(src_path, arc_name)

        # Write manifest into zip
        manifest_json = json.dumps(manifest, indent=2)
        zf.writestr(manifest_name, manifest_json)

    return zip_path


def package_all_episodes(
    episodes_dir: Path,
    *,
    output_dir: Path | None = None,
    skip_existing: bool = True,
) -> list[Path]:
    """Package all playtest episode directories into temporal dataset zips.

    Args:
        episodes_dir: Directory containing episode subdirectories
        output_dir: Output directory for zips (default: same as episodes_dir)
        skip_existing: Skip episodes that already have a zip file

    Returns:
        List of created zip file paths
    """
    episodes_dir = episodes_dir.resolve()
    if output_dir is None:
        output_dir = episodes_dir
    output_dir = output_dir.resolve()

    zips: list[Path] = []
    for entry in sorted(episodes_dir.iterdir()):
        if not entry.is_dir():
            continue
        if not (entry / "poses.jsonl").exists():
            continue

        # Check if already packaged
        episode_name = entry.name
        zip_path = output_dir / f"{episode_name}.zip"
        if skip_existing and zip_path.exists():
            zips.append(zip_path)
            continue

        try:
            result = package_playtest_episode(entry, output_dir=output_dir)
            zips.append(result)
        except Exception as e:
            print(f"Warning: Failed to package {entry.name}: {e}")
            continue

    return zips
