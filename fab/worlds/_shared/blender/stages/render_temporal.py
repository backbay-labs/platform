"""
Render Temporal Stage - Generate PointWorld temporal render outputs.

Outputs:
- render/temporal/frames/*.png (RGB frames)
- render/temporal/depth/*.exr (depth)
- render/temporal/normal/*.exr (normal, optional)
- render/temporal/metadata/* (poses/intrinsics/manifest)
- render/temporal/video.mp4 (optional)

Lighting:
- Defaults to a simple three-point rig.
- Optionally pass `render_temporal.lighting.preset_data` (loaded from `fab/lookdev/presets/*.yaml`)
  to get consistent dataset lighting; `cyntra playtest render-temporal --lighting-preset <name>`
  and `WorldRunner` both support this.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import bpy


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


def _load_render_harness() -> Any:
    repo_root = _find_repo_root(Path(__file__).resolve())
    harness_path = repo_root / "kernel" / "src" / "cyntra" / "fab" / "blender_scripts" / "render_harness.py"
    if not harness_path.exists():
        raise FileNotFoundError(f"Render harness not found: {harness_path}")

    import importlib.util

    spec = importlib.util.spec_from_file_location("fab_render_harness", harness_path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # type: ignore[arg-type]
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    return module


def _load_temporal_packager() -> Any:
    repo_root = _find_repo_root(Path(__file__).resolve())
    packager_path = repo_root / "kernel" / "src" / "cyntra" / "fab" / "temporal_packager.py"
    if not packager_path.exists():
        raise FileNotFoundError(f"Temporal packager not found: {packager_path}")

    import importlib.util

    spec = importlib.util.spec_from_file_location("fab_temporal_packager", packager_path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # type: ignore[arg-type]
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    return module


def _deep_update(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    merged = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_update(merged[key], value)
        else:
            merged[key] = value
    return merged


def _resolve_trajectory_path(path_value: str | None, run_dir: Path) -> str | None:
    if not path_value:
        return None
    path = Path(path_value)
    if not path.is_absolute():
        path = (run_dir / path).resolve()
    return str(path)


def _encode_video_from_frames(frames_dir: Path, output_path: Path, fps: int) -> str | None:
    ffmpeg_path = os.environ.get("FFMPEG_BIN") or "ffmpeg"
    try:
        result = subprocess.run(
            [ffmpeg_path, "-version"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if result.returncode != 0:
            return "FFMPEG_NOT_FOUND"
    except Exception:
        return "FFMPEG_NOT_FOUND"

    frame_paths = sorted(frames_dir.glob("*.png"))
    if not frame_paths:
        return "TEMPORAL_FRAMES_MISSING"

    list_path = frames_dir / "frames.txt"
    with open(list_path, "w") as f:
        for frame_path in frame_paths:
            f.write(f"file '{frame_path.resolve()}'\n")

    cmd = [
        ffmpeg_path,
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_path),
        "-r",
        str(fps),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        str(output_path),
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        return "FFMPEG_FAILED"
    return None


def _find_world_glb(run_dir: Path, world_id: str | None) -> Path | None:
    world_dir = run_dir / "world"
    if world_id:
        candidate = world_dir / f"{world_id}.glb"
        if candidate.exists():
            return candidate
    glbs = sorted(world_dir.glob("*.glb"))
    return glbs[0] if glbs else None


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: dict[str, Path],
    params: dict[str, Any],
    manifest: dict[str, Any],
) -> dict[str, Any]:
    """Execute the temporal render stage."""
    errors: list[str] = []
    metadata: dict[str, Any] = {}
    outputs: list[str] = []

    world_id = manifest.get("world_id")
    asset_path = _find_world_glb(run_dir, world_id)
    if asset_path is None:
        return {
            "success": True,
            "outputs": [],
            "metadata": {"skipped": True, "reason": "GLB not found for temporal render stage"},
            "errors": [],
        }

    try:
        harness = _load_render_harness()
    except Exception as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Failed to load render harness: {exc}"],
        }

    determinism = manifest.get("determinism", {})
    seed = int(determinism.get("cycles_seed", determinism.get("seed", 42)))

    temporal_defaults = {
        "enabled": True,
        "mode": "trajectory",
        "fps": 24,
        "frame_start": 1,
        "frame_end": 240,
        "frame_step": 1,
        "frame_padding": 6,
        "output_subdir": "temporal",
        "camera_name": None,
        "trajectory_path": None,
        "trajectory_space": "blender",
        "render_static": False,
        "depth": True,
        "normal": True,
        "write_poses": True,
        "write_intrinsics": True,
        "apply_intrinsics": True,
        "intrinsics": None,
        "intrinsics_path": None,
        "turntable": {
            "distance": 5.0,
            "elevation_deg": 15.0,
            "azimuth_start_deg": 0.0,
            "azimuth_end_deg": 360.0,
        },
        "video": {
            "enabled": True,
            "format": "mp4",
        },
        "package": {
            "enabled": True,
            "zip_name": "temporal_dataset.zip",
            "manifest_name": "temporal_dataset_manifest.json",
            "dataset_name": None,
            "include_file_hashes": False,
            "include_video": False,
        },
    }

    temporal_config = _deep_update(temporal_defaults, params.get("render_temporal", {}))
    temporal_config["trajectory_path"] = _resolve_trajectory_path(
        temporal_config.get("trajectory_path"), run_dir
    )

    if temporal_config.get("mode") == "trajectory" and not temporal_config.get("trajectory_path"):
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["render_temporal.mode=trajectory requires render_temporal.trajectory_path"],
        }

    render_defaults = {
        "engine": "CYCLES",
        "device": "CPU",
        "resolution": [768, 512],
        "samples": 64,
        "seed": seed,
        "denoise": False,
        "threads": 1,
        "output_format": "PNG",
        "color_depth": 16,
        "exposure": 0.0,
    }
    render_overrides = temporal_config.pop("render", {})
    render_config = _deep_update(render_defaults, render_overrides)

    lighting_config = temporal_config.pop("lighting", {})

    output_dir = run_dir / "render"
    output_dir.mkdir(parents=True, exist_ok=True)

    config = {
        "asset_path": str(asset_path),
        "output_dir": str(output_dir),
        "lookdev_scene": None,
        "camera_rig": None,
        "render": render_config,
        "lighting": lighting_config,
        "temporal": temporal_config,
    }

    try:
        harness.setup_render_settings(config)
        harness.setup_lighting(config)
        harness.setup_ground()
        objects = harness.import_asset(str(asset_path))
        harness.normalize_asset(objects)
        cam = harness.get_camera(config)
        output_ext = harness.get_output_extension(config)
        temporal_dir = output_dir / temporal_config.get("output_subdir", "temporal")
        harness.render_temporal_sequence(config, cam, temporal_dir, output_ext)
    except Exception as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Temporal render failed: {exc}"],
        }

    temporal_dir = output_dir / temporal_config.get("output_subdir", "temporal")
    frames_dir = temporal_dir / "frames"
    depth_dir = temporal_dir / "depth"
    normal_dir = temporal_dir / "normal"
    metadata_dir = temporal_dir / "metadata"
    package_config = temporal_config.get("package", {})

    output_ext = output_ext.lower()
    outputs.extend(sorted(str(p) for p in frames_dir.glob(f"*.{output_ext}")))
    outputs.extend(sorted(str(p) for p in depth_dir.glob("*.exr")))
    outputs.extend(sorted(str(p) for p in normal_dir.glob("*.exr")))
    outputs.extend(sorted(str(p) for p in metadata_dir.glob("*")))

    if temporal_config.get("video", {}).get("enabled", True):
        if output_ext != "png":
            errors.append("VIDEO_UNSUPPORTED_FORMAT")
        else:
            video_path = temporal_dir / "video.mp4"
            err = _encode_video_from_frames(
                frames_dir=frames_dir,
                output_path=video_path,
                fps=int(temporal_config.get("fps", 24)),
            )
            if err:
                errors.append(err)
            elif video_path.exists():
                outputs.append(str(video_path))

    if package_config.get("enabled", True):
        try:
            packager = _load_temporal_packager()
            dataset_name = package_config.get("dataset_name") or world_id or "temporal_dataset"
            package_result = packager.package_temporal_dir(
                temporal_dir,
                output_dir=temporal_dir,
                zip_name=package_config.get("zip_name", "temporal_dataset.zip"),
                manifest_name=package_config.get(
                    "manifest_name", "temporal_dataset_manifest.json"
                ),
                dataset_name=dataset_name,
                include_file_hashes=bool(package_config.get("include_file_hashes", False)),
                include_video=bool(package_config.get("include_video", False)),
                extra_metadata={
                    "world_id": world_id,
                    "run_id": manifest.get("run_id"),
                },
            )
            outputs.append(str(package_result.zip_path))
            outputs.append(str(package_result.manifest_path))
            metadata["dataset_package"] = {
                "zip_path": str(package_result.zip_path),
                "manifest_path": str(package_result.manifest_path),
                "zip_sha256": package_result.zip_sha256,
                "file_count": package_result.file_count,
            }
            if getattr(package_result, "files_count", 0):
                metadata["dataset_package"]["files_count"] = package_result.files_count
        except Exception as exc:
            errors.append(f"TEMPORAL_PACKAGE_FAILED: {exc}")

    metadata["frames"] = len(list(frames_dir.glob(f"*.{output_ext}")))
    metadata["depth_frames"] = len(list(depth_dir.glob("*.exr")))
    metadata["normal_frames"] = len(list(normal_dir.glob("*.exr")))
    metadata["temporal_dir"] = str(temporal_dir)

    success = bool(metadata["frames"]) and not errors

    return {
        "success": success,
        "outputs": outputs,
        "metadata": metadata,
        "errors": errors,
    }
