"""
Render Cluster Hero Video (Blender stage)

Inputs:
- `inputs["scene_blend"]`: .blend path produced by `scene_setup`

Outputs (written into `stage_dir`):
- `beauty.mp4` (final-resolution hero loop)
- `depth.mp4` (grayscale depth guide, LTX2-friendly resolution)
"""

from __future__ import annotations

import json
import math
import os
import subprocess
from pathlib import Path
from typing import Any, Dict, Mapping

import bpy
from mathutils import Vector


def _find_camera(scene: bpy.types.Scene) -> bpy.types.Object:
    if scene.camera is not None:
        return scene.camera
    cam_data = bpy.data.cameras.new("HeroCamera")
    cam_obj = bpy.data.objects.new("HeroCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_obj.location = (0.0, -8.0, 4.0)
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0
    return cam_obj


def _aim_camera(camera: bpy.types.Object, target: Vector) -> None:
    direction = target - camera.location
    if direction.length < 1e-6:
        return
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _scene_bounds_center() -> Vector:
    min_v = Vector((1e30, 1e30, 1e30))
    max_v = Vector((-1e30, -1e30, -1e30))
    found = False

    for obj in bpy.data.objects:
        if obj.type not in {"MESH", "CURVE", "SURFACE", "META", "FONT"}:
            continue
        if getattr(obj, "hide_render", False):
            continue
        bound_box = getattr(obj, "bound_box", None)
        if not bound_box:
            continue

        for corner in bound_box:
            v = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, v.x)
            min_v.y = min(min_v.y, v.y)
            min_v.z = min(min_v.z, v.z)
            max_v.x = max(max_v.x, v.x)
            max_v.y = max(max_v.y, v.y)
            max_v.z = max(max_v.z, v.z)
        found = True

    if not found:
        return Vector((0.0, 0.0, 0.0))
    return (min_v + max_v) * 0.5


def _load_drift_keyframes(path: Path) -> list[dict[str, Any]]:
    keyframes: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        data = json.loads(line)
        if not isinstance(data, dict):
            continue
        if "frame" not in data or "position" not in data or "look_at" not in data:
            continue
        keyframes.append(data)
    keyframes.sort(key=lambda k: int(k.get("frame", 0)))
    return keyframes


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _lerp_vec(a: Vector, b: Vector, t: float) -> Vector:
    return a.lerp(b, t)


def _interp_keyframes(keyframes: list[dict[str, Any]], frame: float) -> tuple[Vector, Vector, float]:
    if not keyframes:
        return Vector((0, 0, 0)), Vector((0, 0, 0)), 0.0

    if frame <= float(keyframes[0]["frame"]):
        k = keyframes[0]
        return Vector(k["position"]), Vector(k["look_at"]), float(k.get("fov", 0.0))

    if frame >= float(keyframes[-1]["frame"]):
        k = keyframes[-1]
        return Vector(k["position"]), Vector(k["look_at"]), float(k.get("fov", 0.0))

    for i in range(len(keyframes) - 1):
        k0 = keyframes[i]
        k1 = keyframes[i + 1]
        f0 = float(k0["frame"])
        f1 = float(k1["frame"])
        if f0 <= frame <= f1:
            t = 0.0 if f1 == f0 else (frame - f0) / (f1 - f0)
            p0 = Vector(k0["position"])
            p1 = Vector(k1["position"])
            l0 = Vector(k0["look_at"])
            l1 = Vector(k1["look_at"])
            fov0 = float(k0.get("fov", 0.0))
            fov1 = float(k1.get("fov", 0.0))
            return _lerp_vec(p0, p1, t), _lerp_vec(l0, l1, t), _lerp(fov0, fov1, t)

    k = keyframes[-1]
    return Vector(k["position"]), Vector(k["look_at"]), float(k.get("fov", 0.0))


def _build_depth_override_material(*, depth_min: float, depth_max: float) -> bpy.types.Material:
    mat = bpy.data.materials.get("FabDepthOverride")
    if mat is None:
        mat = bpy.data.materials.new("FabDepthOverride")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)

    emission = nodes.new("ShaderNodeEmission")
    emission.location = (220, 0)
    emission.inputs["Strength"].default_value = 1.0

    cam = nodes.new("ShaderNodeCameraData")
    cam.location = (-420, 0)

    map_range = nodes.new("ShaderNodeMapRange")
    map_range.location = (-140, 0)
    map_range.inputs["From Min"].default_value = float(depth_min)
    map_range.inputs["From Max"].default_value = float(depth_max)
    map_range.inputs["To Min"].default_value = 1.0
    map_range.inputs["To Max"].default_value = 0.0
    map_range.clamp = True

    links.new(cam.outputs["View Distance"], map_range.inputs["Value"])
    links.new(map_range.outputs["Result"], emission.inputs["Color"])
    links.new(emission.outputs["Emission"], out.inputs["Surface"])

    return mat


def _encode_video_from_frames(
    *,
    frames_dir: Path,
    pattern: str,
    output_path: Path,
    fps: int,
    scale: tuple[int, int] | None = None,
) -> str | None:
    ffmpeg_path = os.environ.get("FFMPEG_BIN") or "ffmpeg"

    cmd = [
        ffmpeg_path,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-framerate",
        str(int(fps)),
        "-start_number",
        "1",
        "-i",
        str(frames_dir / pattern),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-movflags",
        "+faststart",
    ]
    if scale is not None:
        cmd += ["-vf", f"scale={int(scale[0])}:{int(scale[1])}"]
    else:
        cmd += ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2"]
    cmd.append(str(output_path))

    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        return f"FFMPEG_FAILED: {result.stderr.strip()}"
    return None


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Any],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    errors: list[str] = []
    metadata: dict[str, Any] = {}

    scene_blend = inputs.get("scene_blend")
    if not isinstance(scene_blend, Path):
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Missing input: scene_blend"],
        }
    if not scene_blend.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {"scene_blend": str(scene_blend)},
            "errors": ["scene_blend does not exist"],
        }

    hero = params.get("hero") or {}
    if not isinstance(hero, dict):
        hero = {}

    duration_seconds = int(hero.get("duration_seconds", 30))
    fps = int(hero.get("fps", 24))
    render_frames = hero.get("render_frames")
    if render_frames is not None:
        try:
            frames = max(2, int(render_frames))
        except Exception:
            frames = max(2, int(duration_seconds * fps))
    else:
        frames = max(2, int(duration_seconds * fps))

    res = hero.get("resolution") or [1920, 1080]
    if not (isinstance(res, (list, tuple)) and len(res) == 2):
        res = [1920, 1080]
    resolution = (int(res[0]), int(res[1]))

    depth_res = hero.get("depth_resolution") or [1024, 576]
    if not (isinstance(depth_res, (list, tuple)) and len(depth_res) == 2):
        depth_res = [1024, 576]
    depth_resolution = (int(depth_res[0]), int(depth_res[1]))

    seed = int((manifest.get("determinism") or {}).get("cycles_seed", (manifest.get("determinism") or {}).get("seed", 42)))

    stage_dir.mkdir(parents=True, exist_ok=True)
    frames_dir = stage_dir / "frames"
    depth_dir = stage_dir / "depth"
    frames_dir.mkdir(parents=True, exist_ok=True)
    depth_dir.mkdir(parents=True, exist_ok=True)

    # Load the scene
    bpy.ops.wm.open_mainfile(filepath=str(scene_blend))
    scene = bpy.context.scene

    # Optional color-management overrides (useful for quick iteration without re-authoring scenes)
    view_exposure = hero.get("view_exposure", hero.get("exposure"))
    if view_exposure is not None:
        try:
            scene.view_settings.exposure = float(view_exposure)
        except Exception:
            pass
    view_look = hero.get("view_look")
    if isinstance(view_look, str) and view_look.strip():
        try:
            scene.view_settings.look = str(view_look)
        except Exception:
            pass

    # Render settings
    scene.render.engine = "CYCLES" if str(hero.get("engine", "CYCLES")).upper() == "CYCLES" else "BLENDER_EEVEE"
    if scene.render.engine == "CYCLES":
        scene.cycles.device = "CPU"
        prefs = bpy.context.preferences
        if "cycles" in prefs.addons:
            prefs.addons["cycles"].preferences.compute_device_type = "NONE"
        scene.cycles.samples = int(hero.get("samples", 128))
        scene.cycles.seed = int(seed)
        scene.cycles.use_animated_seed = False
        scene.cycles.use_denoising = True

    scene.render.resolution_x = resolution[0]
    scene.render.resolution_y = resolution[1]
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.use_file_extension = True

    # Ensure depth pass is available
    view_layer = scene.view_layers[0]

    camera = _find_camera(scene)
    cam_data = camera.data

    baseline_pos = camera.location.copy()
    baseline_fov_deg = math.degrees(float(getattr(cam_data, "angle", math.radians(50.0))))

    target_obj = bpy.data.objects.get("Camera_Target")
    if target_obj is not None:
        baseline_target = target_obj.location.copy()
    else:
        baseline_target = _scene_bounds_center()

    # Drift curve (relative offsets)
    camera_path_value = hero.get("camera_path")
    keyframes: list[dict[str, Any]] = []
    max_kf_frame = float(frames - 1)
    try:
        if isinstance(camera_path_value, str) and camera_path_value.strip():
            cam_path = Path(camera_path_value)
            if not cam_path.is_absolute():
                world_dir = inputs.get("_world_dir")
                repo_root = inputs.get("_repo_root")
                if isinstance(world_dir, Path) and (world_dir / cam_path).exists():
                    cam_path = (world_dir / cam_path).resolve()
                elif isinstance(repo_root, Path) and (repo_root / cam_path).exists():
                    cam_path = (repo_root / cam_path).resolve()
            if cam_path.exists():
                keyframes = _load_drift_keyframes(cam_path)
                if keyframes:
                    max_kf_frame = float(keyframes[-1]["frame"])
                    p0, l0, f0 = _interp_keyframes(keyframes, float(keyframes[0]["frame"]))
                    base_kf_pos = p0
                    base_kf_look = l0
                    base_kf_fov = float(f0)
                else:
                    base_kf_pos = Vector((0, 0, 0))
                    base_kf_look = Vector((0, 0, 0))
                    base_kf_fov = 0.0
            else:
                base_kf_pos = Vector((0, 0, 0))
                base_kf_look = Vector((0, 0, 0))
                base_kf_fov = 0.0
        else:
            base_kf_pos = Vector((0, 0, 0))
            base_kf_look = Vector((0, 0, 0))
            base_kf_fov = 0.0
    except Exception:
        keyframes = []
        base_kf_pos = Vector((0, 0, 0))
        base_kf_look = Vector((0, 0, 0))
        base_kf_fov = 0.0

    drift_scale = float(hero.get("drift_scale", 1.0))

    # Depth mapping range (stable across frames)
    focus_distance = (baseline_target - baseline_pos).length
    depth_min = float(getattr(cam_data, "clip_start", 0.1) or 0.1)
    depth_max = float(hero.get("depth_max", max(20.0, focus_distance * 3.0)))
    depth_max = max(depth_max, depth_min + 0.01)
    depth_material = _build_depth_override_material(depth_min=depth_min, depth_max=depth_max)
    original_override = view_layer.material_override
    original_color_mode = scene.render.image_settings.color_mode
    original_samples = int(getattr(scene.cycles, "samples", 1)) if scene.render.engine == "CYCLES" else 1

    # Render loop
    for frame_idx in range(1, frames + 1):
        # Loop-friendly paramization: sample N frames at u=k/N (avoid duplicating u=1.0).
        u = (frame_idx - 1) / float(frames)
        kf_time = u * max_kf_frame

        if keyframes:
            pos_kf, look_kf, fov_kf = _interp_keyframes(keyframes, kf_time)
            delta_pos = (pos_kf - base_kf_pos) * drift_scale
            delta_look = (look_kf - base_kf_look) * drift_scale
            camera.location = baseline_pos + delta_pos
            target = baseline_target + delta_look
            _aim_camera(camera, target)

            if getattr(cam_data, "angle", None) is not None and fov_kf:
                try:
                    cam_data.sensor_fit = "HORIZONTAL"
                    delta_fov = (float(fov_kf) - float(base_kf_fov)) * drift_scale
                    cam_data.angle = math.radians(baseline_fov_deg + delta_fov)
                except Exception:
                    pass
        else:
            # Fallback: small circular drift around baseline
            theta = u * math.tau
            camera.location = baseline_pos + Vector((math.sin(theta) * 0.35, math.cos(theta) * 0.25, math.sin(theta * 2.0) * 0.12))
            _aim_camera(camera, baseline_target)

        # Sample scene time across the full camera-path range. This allows downstream
        # scene animations (keyframes, animated noise, etc.) to stay in sync even
        # if we render fewer frames than the final video (e.g. depth-guided modes).
        scene.frame_set(int(round(kf_time)) + 1)

        # Beauty
        view_layer.material_override = original_override
        scene.render.image_settings.color_mode = "RGBA"
        scene.render.filepath = str(frames_dir / f"beauty_{frame_idx:06d}")
        bpy.ops.render.render(write_still=True)

        # Depth (fast): material override + 1 sample
        view_layer.material_override = depth_material
        scene.render.image_settings.color_mode = "BW"
        if scene.render.engine == "CYCLES":
            scene.cycles.samples = 1
        scene.render.filepath = str(depth_dir / f"depth_{frame_idx:06d}")
        bpy.ops.render.render(write_still=True)

        # Restore per-frame knobs
        view_layer.material_override = original_override
        scene.render.image_settings.color_mode = original_color_mode
        if scene.render.engine == "CYCLES":
            scene.cycles.samples = original_samples

    beauty_video = stage_dir / "beauty.mp4"
    depth_video = stage_dir / "depth.mp4"

    err = _encode_video_from_frames(
        frames_dir=frames_dir,
        pattern="beauty_%06d.png",
        output_path=beauty_video,
        fps=fps,
        scale=None,
    )
    if err:
        errors.append(err)

    err = _encode_video_from_frames(
        frames_dir=depth_dir,
        pattern="depth_%06d.png",
        output_path=depth_video,
        fps=fps,
        scale=depth_resolution,
    )
    if err:
        errors.append(err)

    # Default to not keeping frame directories (huge). Preserve if requested.
    keep_frames = bool(hero.get("keep_frames", False))
    if not keep_frames:
        try:
            import shutil

            shutil.rmtree(frames_dir)
            shutil.rmtree(depth_dir)
        except Exception:
            pass

    success = not errors and beauty_video.exists() and depth_video.exists()
    metadata.update(
        {
            "frames": frames,
            "fps": fps,
            "duration_seconds": duration_seconds,
            "resolution": list(resolution),
            "depth_resolution": list(depth_resolution),
            "depth_min": depth_min,
            "depth_max": depth_max,
        }
    )

    outputs = [str(beauty_video), str(depth_video)] if success else []
    return {"success": success, "outputs": outputs, "metadata": metadata, "errors": errors}
