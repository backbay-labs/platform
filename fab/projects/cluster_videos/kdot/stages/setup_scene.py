"""
KDoT Hero Video Scene Setup

Abstract "network mesh" scene:
- Glowing teal nodes and connections
- Volumetric mist
- Minimal, high-contrast look for motion graphics hero loops

Implements the standard Fab World stage contract.
"""

from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Any, Dict, Mapping

import bpy
from mathutils import Vector


def _clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    for datablock in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.textures,
        bpy.data.lights,
        bpy.data.cameras,
    ):
        for block in list(datablock):
            if getattr(block, "users", 0) == 0:
                datablock.remove(block)


def _make_emission(name: str, color: tuple[float, float, float], strength: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*color, 1.0)
    emission.inputs["Strength"].default_value = strength
    links.new(emission.outputs["Emission"], out.inputs["Surface"])
    return mat


def _make_mist_volume(name: str, color: tuple[float, float, float], density: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    vol = nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = (*color, 1.0)
    vol.inputs["Density"].default_value = density
    vol.inputs["Anisotropy"].default_value = 0.3
    links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return mat


def _configure_render(resolution: tuple[int, int], fps: int, samples: int, seed: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = int(resolution[0])
    scene.render.resolution_y = int(resolution[1])
    scene.render.resolution_percentage = 100
    scene.render.fps = int(fps)

    scene.cycles.device = "CPU"
    prefs = bpy.context.preferences
    if "cycles" in prefs.addons:
        prefs.addons["cycles"].preferences.compute_device_type = "NONE"
    scene.cycles.samples = int(samples)
    scene.cycles.seed = int(seed)
    scene.cycles.use_animated_seed = False
    scene.cycles.use_denoising = True

    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "High Contrast"
    scene.view_settings.exposure = 0.0


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    errors: list[str] = []

    determinism = manifest.get("determinism") or {}
    seed = int(determinism.get("seed", 42))
    random.seed(seed)

    _clear_scene()

    scene = bpy.context.scene

    # World: dark teal-black
    world = bpy.data.worlds.new("World_KDoT")
    world.use_nodes = True
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.005, 0.01, 0.012, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    # Materials
    teal = (0.0, 0.83, 0.66)
    mat_node = _make_emission("KDoT_Node", teal, 14.0)
    mat_edge = _make_emission("KDoT_Edge", teal, 4.0)

    # Generate nodes in a loose volume
    node_positions: list[Vector] = []
    node_count = 42
    radius = 8.0
    for _ in range(node_count):
        theta = random.random() * math.tau
        phi = math.acos(2.0 * random.random() - 1.0)
        r = radius * (0.25 + 0.75 * random.random())
        p = Vector(
            (
                r * math.sin(phi) * math.cos(theta),
                r * math.sin(phi) * math.sin(theta),
                r * math.cos(phi) * 0.4,
            )
        )
        node_positions.append(p)

    nodes = []
    for i, p in enumerate(node_positions):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.18, location=(p.x, p.y, p.z))
        obj = bpy.context.active_object
        obj.name = f"Node_{i:02d}"
        obj.data.materials.append(mat_node)
        nodes.append(obj)

    # Connect nearby nodes with cylinders
    max_links = 120
    links = 0
    for i, a in enumerate(node_positions):
        for j in range(i + 1, len(node_positions)):
            b = node_positions[j]
            d = (b - a).length
            if d > 3.1:
                continue
            if random.random() > 0.35:
                continue
            mid = (a + b) * 0.5
            bpy.ops.mesh.primitive_cylinder_add(radius=0.03, depth=d, location=(mid.x, mid.y, mid.z))
            cyl = bpy.context.active_object
            cyl.name = f"Edge_{i:02d}_{j:02d}"
            cyl.data.materials.append(mat_edge)
            direction = b - a
            cyl.rotation_mode = "QUATERNION"
            cyl.rotation_quaternion = direction.to_track_quat("Z", "Y")
            links += 1
            if links >= max_links:
                break
        if links >= max_links:
            break

    # Add subtle mist volume
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    vol = bpy.context.active_object
    vol.name = "MistVolume"
    vol.scale = (14, 14, 7)
    bpy.ops.object.transform_apply(scale=True)
    vol_mat = _make_mist_volume("KDoT_Mist", (0.0, 0.83, 0.66), 0.015)
    vol.data.materials.append(vol_mat)

    # Add a soft key light to help depth
    bpy.ops.object.light_add(type="AREA", location=(8, -8, 10))
    key = bpy.context.active_object
    key.data.energy = 120
    key.data.size = 6

    _configure_render(
        resolution=(1920, 1080),
        fps=24,
        samples=int((params.get("scene") or {}).get("samples", 192) or 192),
        seed=seed,
    )

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "kdot_scene.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_blend))

    metadata = {
        "seed": seed,
        "node_count": node_count,
        "edge_count": links,
        "objects": len(bpy.data.objects),
        "materials": len(bpy.data.materials),
    }

    return {"success": True, "outputs": [str(output_blend)], "metadata": metadata, "errors": errors}

