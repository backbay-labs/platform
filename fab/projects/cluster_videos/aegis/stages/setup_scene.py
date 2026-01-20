"""
Aegis Hero Video Scene Setup

Protective "energy shield" scene:
- Blue forcefield dome with subtle hex pattern
- Soft bloom-friendly lighting
- Light volumetric haze

Implements the standard Fab World stage contract.
"""

from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Any, Dict, Mapping

import bpy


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
    scene.view_settings.exposure = 0.1


def _make_shield_material(name: str) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)

    mix = nodes.new("ShaderNodeMixShader")
    mix.location = (200, 0)

    glass = nodes.new("ShaderNodeBsdfGlass")
    glass.location = (0, 80)
    glass.inputs["IOR"].default_value = 1.1
    glass.inputs["Roughness"].default_value = 0.05

    emission = nodes.new("ShaderNodeEmission")
    emission.location = (0, -80)
    emission.inputs["Color"].default_value = (0.29, 0.48, 0.97, 1.0)
    emission.inputs["Strength"].default_value = 1.2

    fresnel = nodes.new("ShaderNodeFresnel")
    fresnel.location = (-200, 0)
    fresnel.inputs["IOR"].default_value = 1.2

    # Hex pattern: Voronoi -> ColorRamp -> bump + emission mask
    texcoord = nodes.new("ShaderNodeTexCoord")
    texcoord.location = (-800, 0)

    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-600, 0)
    mapping.inputs["Scale"].default_value = (8.0, 8.0, 8.0)

    voronoi = nodes.new("ShaderNodeTexVoronoi")
    voronoi.location = (-400, 0)
    voronoi.feature = "F1"
    voronoi.distance = "EUCLIDEAN"

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-200, -200)
    ramp.color_ramp.elements[0].position = 0.45
    ramp.color_ramp.elements[1].position = 0.55

    bump = nodes.new("ShaderNodeBump")
    bump.location = (0, -220)
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.01

    # Links
    links.new(fresnel.outputs["Fac"], mix.inputs["Fac"])
    links.new(glass.outputs["BSDF"], mix.inputs[1])
    links.new(emission.outputs["Emission"], mix.inputs[2])
    links.new(mix.outputs["Shader"], out.inputs["Surface"])

    links.new(texcoord.outputs["Object"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], voronoi.inputs["Vector"])
    links.new(voronoi.outputs["Distance"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], glass.inputs["Normal"])

    return mat


def _make_haze_material(name: str) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    vol = nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = (0.29, 0.48, 0.97, 1.0)
    vol.inputs["Density"].default_value = 0.01
    vol.inputs["Anisotropy"].default_value = 0.2
    links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return mat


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

    # World background (deep blue-black)
    world = bpy.data.worlds.new("World_Aegis")
    world.use_nodes = True
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.01, 0.01, 0.02, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    # Shield dome
    bpy.ops.mesh.primitive_uv_sphere_add(radius=6.5, location=(0, 0, 3.8))
    dome = bpy.context.active_object
    dome.name = "ShieldDome"
    dome.scale.z = 0.85
    bpy.ops.object.transform_apply(scale=True)
    dome.data.materials.append(_make_shield_material("Aegis_Shield"))

    # Inner core / protected point
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.7, location=(0, 0, 1.5))
    core = bpy.context.active_object
    core.name = "Core"
    core_mat = bpy.data.materials.new("Aegis_Core")
    core_mat.use_nodes = True
    bsdf = core_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.18, 0.22, 0.3, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.4
        bsdf.inputs["Metallic"].default_value = 0.2
        bsdf.inputs["Emission Color"].default_value = (0.29, 0.48, 0.97, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 2.0
    core.data.materials.append(core_mat)

    # Haze volume
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 3.5))
    haze = bpy.context.active_object
    haze.name = "Haze"
    haze.scale = (10, 10, 6)
    bpy.ops.object.transform_apply(scale=True)
    haze.data.materials.append(_make_haze_material("Aegis_Haze"))

    # Lights
    bpy.ops.object.light_add(type="AREA", location=(7, -7, 9))
    key = bpy.context.active_object
    key.data.energy = 200
    key.data.size = 5

    bpy.ops.object.light_add(type="AREA", location=(-6, 6, 5))
    fill = bpy.context.active_object
    fill.data.energy = 80
    fill.data.size = 6

    bpy.ops.object.light_add(type="POINT", location=(0, 0, 8))
    rim = bpy.context.active_object
    rim.data.energy = 300
    rim.data.color = (0.29, 0.48, 0.97)

    _configure_render(
        resolution=(1920, 1080),
        fps=24,
        samples=int((params.get("scene") or {}).get("samples", 192) or 192),
        seed=seed,
    )

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "aegis_scene.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_blend))

    metadata = {
        "seed": seed,
        "objects": len(bpy.data.objects),
        "materials": len(bpy.data.materials),
        "lights": sum(1 for obj in bpy.data.objects if obj.type == "LIGHT"),
    }

    return {"success": True, "outputs": [str(output_blend)], "metadata": metadata, "errors": []}

