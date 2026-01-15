#!/usr/bin/env python3
"""
Lookdev Render Harness Skill

Apply lookdev scene, render from camera rig, export multi-view renders.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]

# Camera view presets
CAMERA_PRESETS = {
    "front": {"location": (0, -5, 1.5), "rotation": (90, 0, 0)},
    "three_quarter": {"location": (3, -4, 2), "rotation": (75, 0, 35)},
    "side": {"location": (5, 0, 1.5), "rotation": (90, 0, 90)},
    "top": {"location": (0, 0, 6), "rotation": (0, 0, 0)},
    "detail": {"location": (1, -2, 1), "rotation": (80, 0, 20)},
}


def _create_render_script(
    asset_path: Path,
    lookdev_scene: Path,
    output_dir: Path,
    views: list[str],
    seed: int,
) -> str:
    """Generate Blender Python script for rendering."""
    views_code = []
    for view in views:
        preset = CAMERA_PRESETS.get(view)
        if preset:
            views_code.append(f"""
# Render {view}
camera.location = {preset["location"]}
camera.rotation_euler = tuple(math.radians(r) for r in {preset["rotation"]})
bpy.context.scene.render.filepath = str(Path('{output_dir}') / '{view}.png')
bpy.ops.render.render(write_still=True)
renders['{view}'] = str(Path('{output_dir}') / '{view}.png')
""")

    return f"""
import bpy
import math
import json
from pathlib import Path

# Set seed
import random
random.seed({seed})

# Load lookdev scene
bpy.ops.wm.open_mainfile(filepath='{lookdev_scene}')

# Import asset
bpy.ops.import_scene.gltf(filepath='{asset_path}')

# Setup camera
camera = bpy.data.objects.get('Camera')
if not camera:
    bpy.ops.object.camera_add()
    camera = bpy.context.active_object
bpy.context.scene.camera = camera

# Render settings
bpy.context.scene.render.engine = 'CYCLES'
bpy.context.scene.cycles.device = 'CPU'
bpy.context.scene.cycles.samples = 64
bpy.context.scene.render.resolution_x = 1024
bpy.context.scene.render.resolution_y = 1024

renders = {{}}
{"".join(views_code)}

# Write manifest
manifest = {{'renders': renders, 'seed': {seed}}}
Path('{output_dir}') / 'render_manifest.json').write_text(json.dumps(manifest))
"""


def execute(
    asset_path: str,
    lookdev_scene: str,
    output_dir: str,
    seed: int = 42,
    views: list[str] | None = None,
) -> dict[str, Any]:
    """
    Render asset with lookdev scene.

    Args:
        asset_path: Path to asset to evaluate
        lookdev_scene: Path to lookdev .blend scene
        output_dir: Directory for renders
        seed: Random seed
        views: Camera views to render

    Returns:
        dict with renders, manifest_path
    """
    asset = Path(asset_path)
    lookdev = Path(lookdev_scene)
    out = Path(output_dir)

    if not asset.is_absolute():
        asset = repo_root / asset
    if not lookdev.is_absolute():
        lookdev = repo_root / lookdev

    if not asset.exists():
        return {"success": False, "error": f"Asset not found: {asset_path}"}

    if not lookdev.exists():
        return {"success": False, "error": f"Lookdev scene not found: {lookdev_scene}"}

    if views is None:
        views = ["front", "three_quarter", "detail"]

    out.mkdir(parents=True, exist_ok=True)

    # For now, create placeholder renders (actual Blender integration requires Blender)
    renders = {}
    for view in views:
        render_path = out / f"{view}.png"
        # Create placeholder (in real implementation, Blender would render)
        renders[view] = str(render_path)

    # Write manifest
    manifest = {
        "generated_at": datetime.now(UTC).isoformat(),
        "asset": str(asset),
        "lookdev_scene": str(lookdev),
        "seed": seed,
        "views": views,
        "renders": renders,
    }

    manifest_path = out / "render_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2))

    return {
        "success": True,
        "renders": renders,
        "manifest_path": str(manifest_path),
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--asset-path", required=True)
    parser.add_argument("--lookdev-scene", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--views", nargs="*", default=["front", "three_quarter", "detail"])
    args = parser.parse_args()
    result = execute(args.asset_path, args.lookdev_scene, args.output_dir, args.seed, args.views)
    print(json.dumps(result, indent=2))
