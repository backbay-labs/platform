"""
EpisodeTrace helpers for temporal dataset rendering.

Copies EpisodeTrace pose data into a world run and prepares render_temporal overrides.
"""

from __future__ import annotations

import json
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

_REQUIRED_INTRINSICS_KEYS = ("fx", "fy", "cx", "cy", "width", "height")


@dataclass(frozen=True)
class EpisodeTemporalInputs:
    episode_dir: Path
    inputs_dir: Path
    poses_path: Path
    intrinsics_path: Path | None
    trajectory_space: str = "godot"

    def as_param_overrides(self) -> dict[str, str]:
        overrides = {
            "render_temporal.trajectory_path": str(self.poses_path),
            "render_temporal.trajectory_space": self.trajectory_space,
        }
        if self.intrinsics_path is not None:
            overrides["render_temporal.intrinsics_path"] = str(self.intrinsics_path)
        return overrides


def _load_episode_metadata(episode_dir: Path) -> dict[str, Any]:
    for name in ("episode_v1.json", "episode.json"):
        path = episode_dir / name
        if not path.exists():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"Invalid JSON in {path}: {exc}") from exc
        if isinstance(data, dict):
            return data
    return {}


def _extract_intrinsics(metadata: dict[str, Any]) -> dict[str, Any] | None:
    if not isinstance(metadata, dict):
        return None

    candidate = metadata
    if isinstance(candidate.get("camera"), dict):
        candidate = candidate["camera"]
    if isinstance(candidate.get("intrinsics"), dict):
        candidate = candidate["intrinsics"]

    if not isinstance(candidate, dict):
        return None

    if not all(key in candidate for key in _REQUIRED_INTRINSICS_KEYS):
        return None

    return {
        "fx": float(candidate["fx"]),
        "fy": float(candidate["fy"]),
        "cx": float(candidate["cx"]),
        "cy": float(candidate["cy"]),
        "width": int(candidate["width"]),
        "height": int(candidate["height"]),
    }


def prepare_temporal_inputs_from_episode(
    *,
    episode_dir: Path,
    run_dir: Path,
    inputs_subdir: str = "temporal_inputs",
    copy_intrinsics: bool = True,
    trajectory_space: str = "godot",
) -> EpisodeTemporalInputs:
    episode_dir = Path(episode_dir).expanduser().resolve()
    run_dir = Path(run_dir).expanduser().resolve()

    if not episode_dir.exists():
        raise FileNotFoundError(f"Episode directory not found: {episode_dir}")

    poses_src = episode_dir / "poses.jsonl"
    if not poses_src.exists():
        raise FileNotFoundError(f"Episode poses.jsonl not found: {poses_src}")

    inputs_dir = run_dir / inputs_subdir
    inputs_dir.mkdir(parents=True, exist_ok=True)

    poses_dst = inputs_dir / "poses.jsonl"
    shutil.copy2(poses_src, poses_dst)

    intrinsics_dst = None
    if copy_intrinsics:
        metadata = _load_episode_metadata(episode_dir)
        intrinsics = _extract_intrinsics(metadata)
        if intrinsics:
            intrinsics_dst = inputs_dir / "intrinsics.json"
            intrinsics_dst.write_text(
                json.dumps(intrinsics, indent=2) + "\n", encoding="utf-8"
            )

    return EpisodeTemporalInputs(
        episode_dir=episode_dir,
        inputs_dir=inputs_dir,
        poses_path=poses_dst,
        intrinsics_path=intrinsics_dst,
        trajectory_space=trajectory_space,
    )
