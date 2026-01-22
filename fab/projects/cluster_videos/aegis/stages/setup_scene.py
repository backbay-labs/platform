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
    # Higher roughness reduces harsh specular blobs in the hero render.
    glass.inputs["Roughness"].default_value = 0.22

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
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[1].position = 0.58
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    # Use the pattern to drive emission strength so the hex reads on camera.
    ramp_bw = nodes.new("ShaderNodeRGBToBW")
    ramp_bw.location = (0, -260)

    ramp_to_strength = nodes.new("ShaderNodeMath")
    ramp_to_strength.location = (200, -260)
    ramp_to_strength.operation = "MULTIPLY"
    ramp_to_strength.inputs[1].default_value = 2.0

    emission_base = nodes.new("ShaderNodeValue")
    emission_base.location = (-200, -380)
    emission_base.outputs[0].default_value = 0.6

    emission_strength = nodes.new("ShaderNodeMath")
    emission_strength.location = (420, -380)
    emission_strength.operation = "ADD"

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

    links.new(ramp.outputs["Color"], ramp_bw.inputs["Color"])
    links.new(ramp_bw.outputs["Val"], ramp_to_strength.inputs[0])
    links.new(emission_base.outputs[0], emission_strength.inputs[0])
    links.new(ramp_to_strength.outputs["Value"], emission_strength.inputs[1])
    links.new(emission_strength.outputs["Value"], emission.inputs["Strength"])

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
    # Keep haze subtle; too much density washes out the shield readability.
    vol.inputs["Density"].default_value = 0.004
    vol.inputs["Anisotropy"].default_value = 0.2
    links.new(vol.outputs["Volume"], out.inputs["Volume"])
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
    # Slightly larger dome so the camera isn't effectively inside the surface.
    dome.scale.x *= 1.12
    dome.scale.y *= 1.12
    dome.scale.z *= 1.12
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

    # Threat shards (outside the dome): gives contrast and "security" narrative.
    threat_mat = _make_emission("Aegis_Threat", (0.95, 0.22, 0.22), 3.5)
    threat_count = int((params.get("scene") or {}).get("threat_count", 28) or 28)
    for i in range(max(0, threat_count)):
        # Keep threats outside the dome but not so close they blow out the frame.
        x = random.uniform(-7.5, 7.5)
        y = random.uniform(-11.5, -7.5)
        z = random.uniform(1.0, 7.8)
        bpy.ops.mesh.primitive_ico_sphere_add(radius=random.uniform(0.05, 0.14), location=(x, y, z))
        shard = bpy.context.active_object
        shard.name = f"Threat_{i:02d}"
        shard.scale = (
            random.uniform(0.45, 1.25),
            random.uniform(0.45, 1.25),
            random.uniform(0.45, 1.9),
        )
        shard.rotation_euler = (
            random.random() * math.tau,
            random.random() * math.tau,
            random.random() * math.tau,
        )
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        shard.data.materials.append(threat_mat)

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

    # Camera + target (avoid default-camera edge cases)
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=core.location)
    target = bpy.context.active_object
    target.name = "Camera_Target"

    cam_data = bpy.data.cameras.new("HeroCamera")
    cam_obj = bpy.data.objects.new("HeroCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_obj.location = (0.0, -18.0, 5.2)
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0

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
