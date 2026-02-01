"""Render helpers for Fab lookdev harness."""

from __future__ import annotations

import json
import shutil
import subprocess
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from cyntra.fab.infra.config.gate_config import LightingConfig, RenderConfig, TemporalRenderConfig


@dataclass
class RenderResult:
    success: bool
    output_dir: Path
    beauty_renders: list[str] = field(default_factory=list)
    clay_renders: list[str] = field(default_factory=list)
    passes: list[str] = field(default_factory=list)
    temporal_frames: list[str] = field(default_factory=list)
    temporal_depth_frames: list[str] = field(default_factory=list)
    temporal_normal_frames: list[str] = field(default_factory=list)
    temporal_video: str | None = None
    temporal_poses: str | None = None
    temporal_intrinsics: str | None = None
    temporal_metadata: str | None = None
    errors: list[str] = field(default_factory=list)
    blender_version: str | None = None
    duration_ms: int = 0


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


def load_lighting_preset(preset_name: str) -> dict[str, Any]:
    if not preset_name or not preset_name.strip():
        raise FileNotFoundError("Lighting preset name is empty")

    repo_root = _find_repo_root(Path(__file__).resolve())
    candidates = [
        repo_root / "fab" / "lookdev" / "presets" / f"{preset_name}.yaml",
        repo_root / "fab" / "library" / "lookdev" / "presets" / f"{preset_name}.yaml",
    ]

    for path in candidates:
        if path.exists():
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}

    raise FileNotFoundError(f"Lighting preset not found: {preset_name}")


def find_blender() -> Path | None:
    from cyntra.fab.domain.meshes.optimizer import find_blender as _find_blender

    return _find_blender()


def _render_config_dict(render: RenderConfig) -> dict[str, Any]:
    return {
        "engine": render.engine,
        "device": render.device,
        "resolution": list(render.resolution),
        "samples": render.samples,
        "seed": render.seed,
        "denoise": render.denoise,
        "threads": render.threads,
        "output_format": render.output_format,
        "color_depth": render.color_depth,
        "exposure": render.exposure,
    }


def _temporal_config_dict(temporal: TemporalRenderConfig) -> dict[str, Any]:
    return {
        "enabled": temporal.enabled,
        "mode": temporal.mode,
        "fps": temporal.fps,
        "frame_start": temporal.frame_start,
        "frame_end": temporal.frame_end,
        "frame_step": temporal.frame_step,
        "frame_padding": temporal.frame_padding,
        "output_subdir": temporal.output_subdir,
        "camera_name": temporal.camera_name,
        "trajectory_path": temporal.trajectory_path,
        "render_static": temporal.render_static,
        "turntable": {
            "distance": temporal.turntable_distance,
            "elevation_deg": temporal.turntable_elevation_deg,
            "azimuth_start_deg": temporal.turntable_azimuth_start_deg,
            "azimuth_end_deg": temporal.turntable_azimuth_end_deg,
        },
        "depth": temporal.depth,
        "normal": temporal.normal,
        "write_poses": temporal.write_poses,
        "write_intrinsics": temporal.write_intrinsics,
        "encode_video": temporal.encode_video,
        "video_format": temporal.video_format,
        "video_codec": temporal.video_codec,
        "video_crf": temporal.video_crf,
        "video_preset": temporal.video_preset,
        "video_fps": temporal.video_fps,
    }


def _lighting_config_dict(lighting: LightingConfig) -> dict[str, Any]:
    preset_data = None
    if lighting.preset:
        try:
            preset_data = load_lighting_preset(lighting.preset)
        except FileNotFoundError:
            preset_data = None

    payload: dict[str, Any] = {
        "preset": lighting.preset,
        "key_energy": lighting.key_energy,
        "fill_energy": lighting.fill_energy,
        "rim_energy": lighting.rim_energy,
        "hdri": lighting.hdri,
        "hdri_strength": lighting.hdri_strength,
        "hdri_rotation_deg": lighting.hdri_rotation_deg,
        "ambient_strength": lighting.ambient_strength,
    }
    if preset_data:
        payload["preset_data"] = preset_data
    return payload


def run_render_harness(
    *,
    asset_path: Path,
    config: Any,
    output_dir: Path,
    blender_path: Path | None = None,
) -> RenderResult:
    start = time.monotonic()
    output_dir.mkdir(parents=True, exist_ok=True)

    blender = blender_path or find_blender()
    if blender is None or not blender.exists():
        return RenderResult(
            success=False,
            output_dir=output_dir,
            errors=["BLENDER_NOT_FOUND"],
            duration_ms=int((time.monotonic() - start) * 1000),
        )

    render_config = getattr(config, "render", config)
    if not isinstance(render_config, RenderConfig):
        # Best-effort: create a default RenderConfig and overlay fields if present.
        render_config = RenderConfig()

    lighting = getattr(render_config, "lighting", LightingConfig())
    temporal = getattr(render_config, "temporal", TemporalRenderConfig())

    payload = {
        "asset_path": str(asset_path),
        "output_dir": str(output_dir),
        "render": _render_config_dict(render_config),
        "temporal": _temporal_config_dict(temporal),
        "lighting": _lighting_config_dict(lighting),
    }

    config_path = output_dir / "render_config.json"
    config_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    repo_root = _find_repo_root(Path(__file__).resolve())
    harness_path = repo_root / "kernel" / "src" / "cyntra" / "fab" / "blender_scripts" / "render_harness.py"
    if not harness_path.exists():
        return RenderResult(
            success=False,
            output_dir=output_dir,
            errors=[f"Render harness not found: {harness_path}"],
            duration_ms=int((time.monotonic() - start) * 1000),
        )

    cmd = [
        str(blender),
        "--background",
        "--factory-startup",
        "--python",
        str(harness_path),
        "--",
        "--config",
        str(config_path),
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)
    duration_ms = int((time.monotonic() - start) * 1000)

    if result.returncode != 0:
        errors = ["BLENDER_RENDER_FAILED"]
        if result.stderr:
            errors.append(result.stderr.strip())
        return RenderResult(
            success=False,
            output_dir=output_dir,
            errors=errors,
            duration_ms=duration_ms,
        )

    beauty_dir = output_dir / "beauty"
    clay_dir = output_dir / "clay"
    temporal_dir = output_dir / temporal.output_subdir

    beauty = sorted(str(p) for p in beauty_dir.glob("*")) if beauty_dir.exists() else []
    clay = sorted(str(p) for p in clay_dir.glob("*")) if clay_dir.exists() else []

    temporal_frames = (
        sorted(str(p) for p in (temporal_dir / "frames").glob("*"))
        if (temporal_dir / "frames").exists()
        else []
    )
    temporal_depth = (
        sorted(str(p) for p in (temporal_dir / "depth").glob("*"))
        if (temporal_dir / "depth").exists()
        else []
    )
    temporal_normal = (
        sorted(str(p) for p in (temporal_dir / "normal").glob("*"))
        if (temporal_dir / "normal").exists()
        else []
    )

    temporal_metadata_dir = temporal_dir / "metadata"
    poses_path = temporal_metadata_dir / "poses.jsonl"
    intrinsics_path = temporal_metadata_dir / "intrinsics.json"
    manifest_path = temporal_metadata_dir / "temporal_manifest.json"

    blender_version = None
    try:
        version_output = subprocess.run([str(blender), "--version"], capture_output=True, text=True)
        if version_output.stdout:
            blender_version = version_output.stdout.splitlines()[0].strip()
    except Exception:
        blender_version = None

    return RenderResult(
        success=True,
        output_dir=output_dir,
        beauty_renders=beauty,
        clay_renders=clay,
        passes=[],
        temporal_frames=temporal_frames,
        temporal_depth_frames=temporal_depth,
        temporal_normal_frames=temporal_normal,
        temporal_video=None,
        temporal_poses=str(poses_path) if poses_path.exists() else None,
        temporal_intrinsics=str(intrinsics_path) if intrinsics_path.exists() else None,
        temporal_metadata=str(manifest_path) if manifest_path.exists() else None,
        errors=[],
        blender_version=blender_version,
        duration_ms=duration_ms,
    )


__all__ = [
    "RenderResult",
    "find_blender",
    "load_lighting_preset",
    "run_render_harness",
]
