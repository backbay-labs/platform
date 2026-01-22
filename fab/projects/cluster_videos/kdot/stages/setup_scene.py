"""
KDoT Hero Video Scene Setup

KDoT (Kernel Design of Thought) should evoke "machine divinity":
- A central kernel/obelisk (the core computation)
- Sacred geometry halos (the divine form)
- A lattice of nodes and conduits (the network / nervous system)
- Volumetric mist + godrays (cathedral atmosphere)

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
    scene.view_settings.look = "High Contrast"
    scene.view_settings.exposure = 0.35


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


def _make_metal(name: str, color: tuple[float, float, float], roughness: float, metallic: float) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = float(roughness)
        bsdf.inputs["Metallic"].default_value = float(metallic)
        bsdf.inputs["Specular IOR Level"].default_value = 0.4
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
    vol.inputs["Anisotropy"].default_value = 0.55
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

    # Palette
    teal = (0.0, 0.83, 0.66)
    teal_dim = (0.0, 0.32, 0.28)
    gold = (0.83, 0.69, 0.22)

    # World background: deep teal-black
    world = bpy.data.worlds.new("World_KDoT")
    world.use_nodes = True
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.005, 0.01, 0.012, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    # Materials
    mat_obsidian = _make_metal("KDoT_Obsidian", (0.01, 0.01, 0.015), roughness=0.78, metallic=0.1)
    mat_altar = _make_metal("KDoT_Altar", (0.012, 0.012, 0.018), roughness=0.9, metallic=0.05)
    mat_halo = _make_emission("KDoT_Halo", teal, 10.0)
    mat_halo_gold = _make_emission("KDoT_Halo_Gold", gold, 3.5)
    mat_core = _make_emission("KDoT_Core", teal, 22.0)
    mat_node = _make_emission("KDoT_Node", teal, 12.0)
    mat_edge = _make_emission("KDoT_Edge", teal_dim, 2.4)

    # Altar slab
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    altar = bpy.context.active_object
    altar.name = "Altar"
    altar.scale = (18, 18, 1)
    bpy.ops.object.transform_apply(scale=True)
    altar.data.materials.append(mat_altar)

    # Central kernel obelisk
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 4.6))
    obelisk = bpy.context.active_object
    obelisk.name = "Kernel_Obelisk"
    obelisk.scale = (1.35, 1.35, 9.0)
    bpy.ops.object.transform_apply(scale=True)
    obelisk.data.materials.append(mat_obsidian)

    # Kernel core (glowing heart)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.58, location=(0, 0, 4.2))
    core = bpy.context.active_object
    core.name = "Kernel_Core"
    core.data.materials.append(mat_core)

    # Sacred geometry halos
    bpy.ops.mesh.primitive_torus_add(major_radius=3.2, minor_radius=0.065, location=(0, 0, 9.4))
    halo_a = bpy.context.active_object
    halo_a.name = "Halo_A"
    halo_a.data.materials.append(mat_halo)

    bpy.ops.mesh.primitive_torus_add(major_radius=2.6, minor_radius=0.055, location=(0, 0, 9.1))
    halo_b = bpy.context.active_object
    halo_b.name = "Halo_B"
    halo_b.rotation_euler = (math.radians(90), 0, 0)
    halo_b.data.materials.append(mat_halo_gold)

    bpy.ops.mesh.primitive_torus_add(major_radius=2.6, minor_radius=0.055, location=(0, 0, 9.1))
    halo_c = bpy.context.active_object
    halo_c.name = "Halo_C"
    halo_c.rotation_euler = (0, math.radians(90), 0)
    halo_c.data.materials.append(mat_halo_gold)

    # Node constellation around the kernel (nervous system / mesh)
    node_positions: list[Vector] = []
    node_count = 24
    ring_radius = 7.2
    for i in range(node_count):
        t = (i / node_count) * math.tau
        x = math.cos(t) * ring_radius
        y = math.sin(t) * ring_radius
        z = 2.2 + 3.2 * (0.5 + 0.5 * math.sin(t * 2.0))
        # Slight deterministic jitter
        x += random.uniform(-0.35, 0.35)
        y += random.uniform(-0.35, 0.35)
        z += random.uniform(-0.25, 0.25)
        node_positions.append(Vector((x, y, z)))

    for i, p in enumerate(node_positions):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.18, location=(p.x, p.y, p.z))
        n = bpy.context.active_object
        n.name = f"Node_{i:02d}"
        n.data.materials.append(mat_node)

    # Conduits: ring + spokes to the core
    links = 0
    for i in range(node_count):
        a = node_positions[i]
        b = node_positions[(i + 1) % node_count]
        _connect(a, b, radius=0.03, material=mat_edge, name=f"Edge_Ring_{i:02d}")
        links += 1

    core_pos = Vector(core.location)
    spoke_indices = [i for i in range(node_count) if (i % 3) == 0]
    for i in spoke_indices:
        p = node_positions[i]
        _connect(p, core_pos, radius=0.022, material=mat_edge, name=f"Edge_Spoke_{i:02d}")
        links += 1

    # Cathedral mist volume (for light rays)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 4.8))
    vol = bpy.context.active_object
    vol.name = "MistVolume"
    vol.scale = (16, 16, 10)
    bpy.ops.object.transform_apply(scale=True)
    vol.data.materials.append(_make_mist_volume("KDoT_Mist", teal, 0.012))

    # Lighting: divine warm key + teal rim
    bpy.ops.object.light_add(type="SUN", location=(18, -12, 30))
    sun = bpy.context.active_object
    sun.name = "Sun_Key"
    sun.data.energy = 3.8
    sun.data.color = (1.0, 0.9, 0.72)
    sun.data.angle = math.radians(0.6)
    sun.rotation_euler = (math.radians(55), math.radians(10), math.radians(-25))

    bpy.ops.object.light_add(type="AREA", location=(-10, 12, 12))
    rim = bpy.context.active_object
    rim.name = "Area_Rim"
    rim.data.energy = 260
    rim.data.color = teal
    rim.data.size = 7.5
    rim.rotation_euler = (math.radians(70), 0, math.radians(135))

    bpy.ops.object.light_add(type="POINT", location=(0, 0, 4.2))
    glow = bpy.context.active_object
    glow.name = "Core_Light"
    glow.data.energy = 160
    glow.data.color = teal
    glow.data.shadow_soft_size = 0.6

    # Camera target + camera
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 4.6))
    target = bpy.context.active_object
    target.name = "Camera_Target"

    cam_data = bpy.data.cameras.new("HeroCamera")
    cam_obj = bpy.data.objects.new("HeroCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_obj.location = (0.0, -15.0, 6.0)
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0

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

    return {"success": True, "outputs": [str(output_blend)], "metadata": metadata, "errors": []}

