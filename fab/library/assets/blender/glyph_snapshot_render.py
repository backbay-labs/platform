"""
Glyph snapshot renderer (deterministic).

Renders a small set of frames per state from `glyph.blend`, writes PNG snapshots,
and computes simple perceptual hashes (dHash + aHash) directly from the render
buffer to avoid external image dependencies.

Run (local):
  blender --factory-startup --background fab/library/assets/blender/glyph.blend \
    --python fab/library/assets/blender/glyph_snapshot_render.py -- \
    --spec fab/library/assets/blender/glyph_snapshots/spec.json \
    --out-dir /tmp/glyph-snapshots
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

import bpy

try:
    from mathutils import Vector
except Exception:  # pragma: no cover
    Vector = None  # type: ignore


_GLYPH_SNAPSHOT_BASE_POSE: dict[str, dict[str, tuple[float, float, float]]] | None = None


def _parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--spec", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--blend-file", default=None)
    return parser.parse_args(argv)


def _after_double_dash(argv: list[str]) -> list[str]:
    if "--" not in argv:
        return []
    idx = argv.index("--")
    return argv[idx + 1 :]


def _ensure_camera(scene: bpy.types.Scene) -> bpy.types.Object:
    cam = bpy.data.objects.get("GlyphSnapshotCam")
    if cam is None:
        cam_data = bpy.data.cameras.new("GlyphSnapshotCam")
        cam = bpy.data.objects.new("GlyphSnapshotCam", cam_data)
        scene.collection.objects.link(cam)

    cam.location = (0.0, -4.0, 1.35)
    if Vector is not None:
        direction = Vector((0.0, 0.0, 0.0)) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 50
    scene.camera = cam
    return cam


def _ensure_lights(scene: bpy.types.Scene) -> None:
    for name in ["GlyphKey", "GlyphFill", "GlyphRim"]:
        obj = bpy.data.objects.get(name)
        if obj is None:
            data = bpy.data.lights.new(name=name, type="AREA")
            obj = bpy.data.objects.new(name, data)
            scene.collection.objects.link(obj)

    key = bpy.data.objects["GlyphKey"]
    fill = bpy.data.objects["GlyphFill"]
    rim = bpy.data.objects["GlyphRim"]

    key.location = (2.6, -2.8, 3.2)
    fill.location = (-2.8, -3.2, 1.8)
    rim.location = (0.0, 3.0, 2.6)

    key.rotation_euler = (0.9, 0.0, 0.8)
    fill.rotation_euler = (0.6, 0.0, -0.9)
    rim.rotation_euler = (1.2, 0.0, 3.14)

    for obj, power, size in [
        (key, 550.0, 2.5),
        (fill, 180.0, 3.5),
        (rim, 220.0, 2.0),
    ]:
        obj.data.energy = power
        obj.data.size = size


def _ensure_world_black(scene: bpy.types.Scene) -> None:
    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("GlyphWorld")
        scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()

    out = nodes.new(type="ShaderNodeOutputWorld")
    bg = nodes.new(type="ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bg.inputs["Strength"].default_value = 1.0
    links.new(bg.outputs["Background"], out.inputs["Surface"])


def _configure_cycles(scene: bpy.types.Scene, resolution: list[int], samples: int, seed: int) -> None:
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = int(samples)
    scene.cycles.seed = int(seed)
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    # Cycles motion blur toggle moved around across Blender versions.
    # Use the engine-agnostic Render setting for compatibility.
    scene.render.use_motion_blur = False

    scene.render.resolution_x = int(resolution[0])
    scene.render.resolution_y = int(resolution[1])
    scene.render.resolution_percentage = 100
    scene.render.threads = 1
    scene.render.film_transparent = False

    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 15

    # Keep color management stable.
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0


def _set_state_influences(state: str) -> None:
    prefix = f"Glyph_{state.capitalize()}_"
    # Some objects (eyes/brow/root axes, etc.) are not keyed in every state.
    # NLA muting does not reliably restore “rest” values, so reset from the
    # captured base pose before enabling the state's tracks.
    global _GLYPH_SNAPSHOT_BASE_POSE
    if isinstance(_GLYPH_SNAPSHOT_BASE_POSE, dict):
        for obj_name, pose in _GLYPH_SNAPSHOT_BASE_POSE.items():
            obj = bpy.data.objects.get(obj_name)
            if obj is None:
                continue
            try:
                obj.location = pose.get("location", obj.location)
                obj.rotation_euler = pose.get("rotation_euler", obj.rotation_euler)
                obj.scale = pose.get("scale", obj.scale)
            except Exception:
                # Best-effort: ignore incompatible object types/properties.
                pass

    for obj in bpy.context.scene.objects:
        ad = getattr(obj, "animation_data", None)
        if ad is None:
            continue
        for track in getattr(ad, "nla_tracks", []):
            # NLA strips using REPLACE blend mode do not reliably respect strip
            # influence as an on/off toggle. Mute non-matching tracks instead so
            # only the selected state's strips evaluate.
            track.mute = not track.name.startswith(prefix)
            for strip in track.strips:
                strip.influence = 1.0


def _sample_gray(img: bpy.types.Image, x: int, y: int) -> float:
    w, h = img.size
    x = max(0, min(w - 1, x))
    y = max(0, min(h - 1, y))
    idx = (y * w + x) * 4
    pixels = img.pixels
    r = float(pixels[idx])
    g = float(pixels[idx + 1])
    b = float(pixels[idx + 2])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _dhash_64(img: bpy.types.Image) -> str:
    w, h = img.size
    bits: list[int] = []
    for y in range(8):
        yy = int(round(y * (h - 1) / 7))
        row = []
        for x in range(9):
            xx = int(round(x * (w - 1) / 8))
            row.append(_sample_gray(img, xx, yy))
        for x in range(8):
            bits.append(1 if row[x] > row[x + 1] else 0)

    value = 0
    for bit in bits:
        value = (value << 1) | bit
    return f"{value:016x}"


def _ahash_64(img: bpy.types.Image) -> str:
    w, h = img.size
    values: list[float] = []
    for y in range(8):
        yy = int(round(y * (h - 1) / 7))
        for x in range(8):
            xx = int(round(x * (w - 1) / 7))
            values.append(_sample_gray(img, xx, yy))

    avg = sum(values) / max(1, len(values))
    value = 0
    for v in values:
        value = (value << 1) | (1 if v > avg else 0)
    return f"{value:016x}"


def _render_one(out_path: Path) -> None:
    bpy.context.scene.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)


def _load_render_png(path: Path) -> bpy.types.Image:
    # In some Blender builds/configs, the in-memory "Render Result" buffer may not
    # expose pixel data (size/pixels can be 0) even though the file was written.
    # Load the written PNG to reliably access pixels for hashing.
    return bpy.data.images.load(filepath=str(path), check_existing=False)


def render_snapshots(*, spec_path: str | Path, out_dir: str | Path, blend_file: str | Path | None = None) -> dict[str, Any]:
    """Render snapshots and return the hash payload (also written to disk)."""
    spec_path = Path(spec_path)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    if blend_file:
        bpy.ops.wm.open_mainfile(filepath=str(blend_file))

    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    resolution = list(spec.get("resolution") or [512, 512])
    samples = int(spec.get("samples") or 64)
    seed = int(spec.get("seed") or 42)
    states: dict[str, list[int]] = dict(spec.get("states") or {})

    scene = bpy.context.scene
    # Capture base pose for all glyph objects (used to reset between states).
    global _GLYPH_SNAPSHOT_BASE_POSE
    _GLYPH_SNAPSHOT_BASE_POSE = {
        obj.name: {
            "location": (float(obj.location[0]), float(obj.location[1]), float(obj.location[2])),
            "rotation_euler": (
                float(obj.rotation_euler[0]),
                float(obj.rotation_euler[1]),
                float(obj.rotation_euler[2]),
            ),
            "scale": (float(obj.scale[0]), float(obj.scale[1]), float(obj.scale[2])),
        }
        for obj in scene.objects
        if obj.name.startswith("ol_glyph_")
    }
    _ensure_world_black(scene)
    _ensure_camera(scene)
    _ensure_lights(scene)
    _configure_cycles(scene, resolution=resolution, samples=samples, seed=seed)

    renders_dir = out_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)

    results: dict[str, Any] = {
        "schema_version": "glyph.snapshot.hashes.v1",
        "blender_version": bpy.app.version_string,
        "blend_file": bpy.data.filepath,
        "engine": scene.render.engine,
        "resolution": resolution,
        "samples": samples,
        "seed": seed,
        "snapshots": {},
    }

    for state, frames in states.items():
        _set_state_influences(state)
        for frame in frames:
            scene.frame_set(int(frame))
            bpy.context.view_layer.update()

            snap_id = f"{state}_f{int(frame):03d}"
            out_path = renders_dir / f"{snap_id}.png"
            _render_one(out_path)

            img = _load_render_png(out_path)
            try:
                dhash = _dhash_64(img)
                ahash = _ahash_64(img)
            finally:
                bpy.data.images.remove(img)

            results["snapshots"][snap_id] = {
                "state": state,
                "frame": int(frame),
                "path": str(out_path),
                "dhash": dhash,
                "ahash": ahash,
            }

    hashes_path = out_dir / "hashes.json"
    hashes_path.write_text(json.dumps(results, indent=2, sort_keys=True), encoding="utf-8")
    print(f"Wrote {hashes_path}")
    return results


def main() -> None:
    args = _parse_args(_after_double_dash(sys.argv))
    render_snapshots(spec_path=args.spec, out_dir=args.out_dir, blend_file=args.blend_file)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Glyph snapshot render failed: {exc}", file=sys.stderr)
        raise
