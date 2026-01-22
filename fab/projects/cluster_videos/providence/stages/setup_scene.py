"""
Providence Hero Video Scene Setup

Concept: decentralized healthcare marketplace / exchange.
Visual language aligned with the existing cluster heroes:
- Minimal geometric architecture
- Marble + civic gold accents
- Floating "data panels" and connection conduits
- Soft volumetric light beams in a clean atrium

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
    scene.view_settings.look = "Medium High Contrast"
    scene.view_settings.exposure = 0.6


def _make_metal(name: str, color: tuple[float, float, float], roughness: float, metallic: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = float(roughness)
        bsdf.inputs["Metallic"].default_value = float(metallic)
        bsdf.inputs["Specular IOR Level"].default_value = 0.55
    return mat


def _make_emission(name: str, color: tuple[float, float, float], strength: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*color, 1.0)
    emission.inputs["Strength"].default_value = float(strength)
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
    vol.inputs["Density"].default_value = float(density)
    vol.inputs["Anisotropy"].default_value = 0.35
    links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return mat


def _connect(a: Vector, b: Vector, *, radius: float, material: bpy.types.Material, name: str) -> bpy.types.Object:
    mid = (a + b) * 0.5
    d = (b - a).length
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=d, location=(mid.x, mid.y, mid.z))
    cyl = bpy.context.active_object
    cyl.name = name
    cyl.data.materials.append(material)
    direction = b - a
    cyl.rotation_mode = "QUATERNION"
    cyl.rotation_quaternion = direction.to_track_quat("Z", "Y")
    return cyl


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    determinism = manifest.get("determinism") or {}
    seed = int(determinism.get("seed", 42))
    random.seed(seed)

    _clear_scene()
    scene = bpy.context.scene

    # Palette (Providence civic/navy + gold + parchment)
    navy = (0.04, 0.08, 0.14)
    gold = (0.79, 0.64, 0.15)
    parchment = (0.95, 0.93, 0.9)
    teal = (0.0, 0.83, 0.66)

    # World background: deep navy with a subtle lift
    world = bpy.data.worlds.new("World_Providence")
    world.use_nodes = True
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*navy, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    mat_marble = _make_metal("Providence_Marble", parchment, roughness=0.28, metallic=0.0)
    mat_gold = _make_metal("Providence_Gold", gold, roughness=0.22, metallic=1.0)
    mat_plinth = _make_metal("Providence_Plinth", (0.06, 0.09, 0.14), roughness=0.75, metallic=0.05)
    mat_panel = _make_emission("Providence_Panel", gold, 5.0)
    mat_link = _make_emission("Providence_Link", teal, 2.8)

    # Atrium floor
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "Floor"
    floor.scale = (18, 18, 1)
    bpy.ops.object.transform_apply(scale=True)
    floor.data.materials.append(mat_marble)

    # Perimeter columns (clean modern colonnade)
    cols = []
    col_r = 0.22
    col_h = 7.5
    col_ring = 10.0
    for i in range(10):
        t = (i / 10.0) * math.tau
        x = math.cos(t) * col_ring
        y = math.sin(t) * col_ring
        bpy.ops.mesh.primitive_cylinder_add(radius=col_r, depth=col_h, location=(x, y, col_h / 2))
        c = bpy.context.active_object
        c.name = f"Column_{i:02d}"
        c.data.materials.append(mat_marble)
        cols.append(c)

        # Gold cap
        bpy.ops.mesh.primitive_cylinder_add(radius=col_r * 1.15, depth=0.12, location=(x, y, col_h - 0.05))
        cap = bpy.context.active_object
        cap.name = f"ColumnCap_{i:02d}"
        cap.data.materials.append(mat_gold)

    # Central exchange dais
    bpy.ops.mesh.primitive_cylinder_add(radius=3.0, depth=0.5, location=(0, 0, 0.25))
    dais = bpy.context.active_object
    dais.name = "Dais"
    dais.data.materials.append(mat_plinth)

    bpy.ops.mesh.primitive_cylinder_add(radius=2.2, depth=0.08, location=(0, 0, 0.54))
    ring = bpy.context.active_object
    ring.name = "Gold_Ring"
    ring.data.materials.append(mat_gold)

    # Floating panels (market listings / provider nodes)
    panel_positions: list[Vector] = []
    panels = 12
    panel_r = 5.6
    for i in range(panels):
        t = (i / panels) * math.tau
        x = math.cos(t) * panel_r
        y = math.sin(t) * panel_r
        z = 2.2 + 0.6 * math.sin(t * 2.0)
        panel_positions.append(Vector((x, y, z)))

        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z))
        p = bpy.context.active_object
        p.name = f"Panel_{i:02d}"
        p.scale = (1.0, 0.55, 1.0)
        p.rotation_euler = (math.radians(90), 0, t + math.pi / 2)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        p.data.materials.append(mat_panel)

    # Conduits linking panels to the exchange core
    core_pos = Vector((0, 0, 2.1))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.28, location=(core_pos.x, core_pos.y, core_pos.z))
    core = bpy.context.active_object
    core.name = "Exchange_Core"
    core.data.materials.append(_make_emission("Providence_Core", teal, 14.0))

    links = 0
    for i, p in enumerate(panel_positions):
        if i % 2 == 0:
            _connect(p, core_pos, radius=0.025, material=mat_link, name=f"Link_{i:02d}")
            links += 1

    # Soft volumetric atmosphere for light rays
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 4.0))
    vol = bpy.context.active_object
    vol.name = "MistVolume"
    vol.scale = (16, 16, 9)
    bpy.ops.object.transform_apply(scale=True)
    vol.data.materials.append(_make_mist_volume("Providence_Mist", parchment, 0.008))

    # Lighting: bright civic skylight + warm gold accents
    bpy.ops.object.light_add(type="SUN", location=(25, -20, 40))
    sun = bpy.context.active_object
    sun.name = "Sun_Key"
    sun.data.energy = 4.2
    sun.data.color = (1.0, 0.93, 0.82)
    sun.data.angle = math.radians(0.7)
    sun.rotation_euler = (math.radians(55), math.radians(0), math.radians(-35))

    bpy.ops.object.light_add(type="AREA", location=(-10, 12, 10))
    fill = bpy.context.active_object
    fill.name = "Area_Fill"
    fill.data.energy = 140
    fill.data.color = (0.85, 0.9, 1.0)
    fill.data.size = 10
    fill.rotation_euler = (math.radians(70), 0, math.radians(135))

    bpy.ops.object.light_add(type="POINT", location=(0, 0, 2.1))
    glow = bpy.context.active_object
    glow.name = "Core_Light"
    glow.data.energy = 220
    glow.data.color = teal
    glow.data.shadow_soft_size = 0.7

    # Camera target + camera
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 2.1))
    target = bpy.context.active_object
    target.name = "Camera_Target"

    cam_data = bpy.data.cameras.new("HeroCamera")
    cam_obj = bpy.data.objects.new("HeroCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_obj.location = (0.0, -15.0, 5.2)
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0

    _configure_render(
        resolution=(1920, 1080),
        fps=24,
        samples=int((params.get("scene") or {}).get("samples", 192) or 192),
        seed=seed,
    )

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "providence_scene.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_blend))

    metadata = {
        "seed": seed,
        "panel_count": panels,
        "link_count": links,
        "objects": len(bpy.data.objects),
        "materials": len(bpy.data.materials),
    }

    return {"success": True, "outputs": [str(output_blend)], "metadata": metadata, "errors": []}

