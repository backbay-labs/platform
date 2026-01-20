"""
Alpha Hero Video Scene Setup
Creates a stark monolithic void scene for the cluster hero video.

Run with: blender --background --python setup_scene.py
Or from Blender: exec(open("setup_scene.py").read())
"""

from pathlib import Path
from typing import Any, Dict, Mapping

import bpy
import math
import random

# Fixed seed for determinism
SEED = 42


def clear_scene():
    """Remove all objects from scene."""
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    # Clear orphan data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)
    for block in bpy.data.textures:
        if block.users == 0:
            bpy.data.textures.remove(block)
    for block in bpy.data.images:
        if block.users == 0:
            bpy.data.images.remove(block)
    for block in bpy.data.cameras:
        if block.users == 0:
            bpy.data.cameras.remove(block)
    for block in bpy.data.lights:
        if block.users == 0:
            bpy.data.lights.remove(block)


def create_void_material():
    """Create matte dark material for monolithic forms."""
    mat = bpy.data.materials.new(name="Monolith_Dark")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    nodes.clear()

    # Create principled BSDF
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (300, 0)

    principled = nodes.new('ShaderNodeBsdfPrincipled')
    principled.location = (0, 0)

    # Dark matte obsidian - nearly black with subtle warmth
    principled.inputs['Base Color'].default_value = (0.012, 0.010, 0.015, 1.0)
    principled.inputs['Roughness'].default_value = 0.85
    principled.inputs['Metallic'].default_value = 0.0
    principled.inputs['Specular IOR Level'].default_value = 0.3

    links.new(principled.outputs['BSDF'], output.inputs['Surface'])

    return mat


def create_edge_highlight_material():
    """Create material with subtle edge emission for form definition."""
    mat = bpy.data.materials.new(name="Monolith_Edge")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    nodes.clear()

    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (600, 0)

    mix_shader = nodes.new('ShaderNodeMixShader')
    mix_shader.location = (400, 0)

    # Base dark material
    principled = nodes.new('ShaderNodeBsdfPrincipled')
    principled.location = (0, 100)
    principled.inputs['Base Color'].default_value = (0.008, 0.008, 0.012, 1.0)
    principled.inputs['Roughness'].default_value = 0.9

    # Subtle emission for edges
    emission = nodes.new('ShaderNodeEmission')
    emission.location = (0, -100)
    emission.inputs['Color'].default_value = (0.15, 0.12, 0.18, 1.0)
    emission.inputs['Strength'].default_value = 0.3

    # Fresnel for edge detection
    fresnel = nodes.new('ShaderNodeFresnel')
    fresnel.location = (200, 200)
    fresnel.inputs['IOR'].default_value = 1.45

    # Layer weight for more control
    layer_weight = nodes.new('ShaderNodeLayerWeight')
    layer_weight.location = (0, 200)
    layer_weight.inputs['Blend'].default_value = 0.3

    # Math node to sharpen the edge
    math_pow = nodes.new('ShaderNodeMath')
    math_pow.location = (200, 0)
    math_pow.operation = 'POWER'
    math_pow.inputs[1].default_value = 3.0

    links.new(layer_weight.outputs['Facing'], math_pow.inputs[0])
    links.new(math_pow.outputs['Value'], mix_shader.inputs['Fac'])
    links.new(principled.outputs['BSDF'], mix_shader.inputs[1])
    links.new(emission.outputs['Emission'], mix_shader.inputs[2])
    links.new(mix_shader.outputs['Shader'], output.inputs['Surface'])

    return mat


def create_monoliths():
    """Create geometric monolithic forms emerging from darkness."""
    random.seed(SEED)

    dark_mat = create_void_material()
    edge_mat = create_edge_highlight_material()

    monoliths = []

    # Central dominant obelisk - the origin point
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 8))
    obelisk = bpy.context.active_object
    obelisk.name = "Obelisk_Prime"
    obelisk.scale = (3, 3, 20)
    obelisk.data.materials.append(edge_mat)
    monoliths.append(obelisk)

    # Secondary monoliths - emerging from the void
    monolith_configs = [
        # (location, scale, rotation_z)
        ((-12, -8, 4), (4, 4, 12), 0.15),
        ((15, -5, 3), (3.5, 3.5, 10), -0.1),
        ((-8, 12, 2), (5, 5, 8), 0.25),
        ((10, 15, 1.5), (4, 4, 6), -0.2),
        ((-18, 5, 2.5), (3, 3, 9), 0.1),
        ((20, 8, 1), (2.5, 2.5, 5), 0.05),
    ]

    for i, (loc, scale, rot) in enumerate(monolith_configs):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        obj = bpy.context.active_object
        obj.name = f"Monolith_{i:02d}"
        obj.scale = scale
        obj.rotation_euler.z = rot
        obj.data.materials.append(dark_mat)
        monoliths.append(obj)

    # Distant background monoliths - barely visible silhouettes
    far_configs = [
        ((-40, -30, 5), (8, 8, 25)),
        ((50, -40, 4), (10, 10, 20)),
        ((-55, 35, 3), (7, 7, 18)),
        ((45, 50, 2), (6, 6, 15)),
        ((-30, -60, 6), (9, 9, 22)),
        ((60, 20, 3.5), (5, 5, 16)),
    ]

    for i, (loc, scale) in enumerate(far_configs):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        obj = bpy.context.active_object
        obj.name = f"Monolith_Far_{i:02d}"
        obj.scale = scale
        obj.rotation_euler.z = random.uniform(-0.3, 0.3)
        obj.data.materials.append(dark_mat)
        monoliths.append(obj)

    # Ground slab - infinite seeming floor
    bpy.ops.mesh.primitive_plane_add(size=500, location=(0, 0, -2))
    ground = bpy.context.active_object
    ground.name = "Ground_Void"
    ground.data.materials.append(dark_mat)
    monoliths.append(ground)

    # Floating geometric fragments
    fragment_positions = [
        (5, -3, 15), (-4, 6, 12), (8, 8, 18), (-6, -5, 20),
        (3, 10, 14), (-10, 2, 16), (12, -8, 22), (-8, -12, 11),
    ]

    for i, pos in enumerate(fragment_positions):
        bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
        frag = bpy.context.active_object
        frag.name = f"Fragment_{i:02d}"
        scale = random.uniform(0.3, 0.8)
        frag.scale = (scale, scale, scale * random.uniform(1.5, 3))
        frag.rotation_euler = (
            random.uniform(-0.5, 0.5),
            random.uniform(-0.5, 0.5),
            random.uniform(-math.pi, math.pi)
        )
        frag.data.materials.append(dark_mat)
        monoliths.append(frag)

    return monoliths


def setup_lighting():
    """Configure dramatic minimal lighting."""
    # Primary light - harsh directional from upper right
    bpy.ops.object.light_add(type='SUN', location=(20, -15, 40))
    sun = bpy.context.active_object
    sun.name = "Sun_Primary"
    sun.data.energy = 3.5
    sun.data.color = (1.0, 0.95, 0.9)
    sun.data.angle = math.radians(0.5)  # Sharp shadows
    sun.rotation_euler = (math.radians(35), math.radians(15), math.radians(-30))

    # Secondary fill - very subtle, cooler tone
    bpy.ops.object.light_add(type='SUN', location=(-30, 20, 30))
    fill = bpy.context.active_object
    fill.name = "Sun_Fill"
    fill.data.energy = 0.15
    fill.data.color = (0.7, 0.75, 1.0)
    fill.data.angle = math.radians(5)  # Softer edges
    fill.rotation_euler = (math.radians(50), math.radians(-20), math.radians(45))

    # Rim light - subtle edge definition from behind
    bpy.ops.object.light_add(type='AREA', location=(0, 30, 20))
    rim = bpy.context.active_object
    rim.name = "Area_Rim"
    rim.data.energy = 50
    rim.data.color = (0.6, 0.5, 0.7)
    rim.data.size = 15
    rim.rotation_euler = (math.radians(60), 0, math.radians(180))


def setup_volumetrics():
    """Add atmospheric fog for depth and mystery."""
    # Create volume cube encompassing the scene
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 15))
    volume_cube = bpy.context.active_object
    volume_cube.name = "Atmosphere_Volume"
    volume_cube.scale = (150, 150, 80)

    # Create volumetric material
    vol_mat = bpy.data.materials.new(name="Atmosphere")
    vol_mat.use_nodes = True
    nodes = vol_mat.node_tree.nodes
    links = vol_mat.node_tree.links

    nodes.clear()

    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (400, 0)

    # Principled Volume for realistic scattering
    volume = nodes.new('ShaderNodeVolumePrincipled')
    volume.location = (0, 0)
    volume.inputs['Color'].default_value = (0.02, 0.02, 0.025, 1.0)
    volume.inputs['Density'].default_value = 0.008
    volume.inputs['Anisotropy'].default_value = 0.3  # Forward scattering

    # Add gradient for ground fog effect
    tex_coord = nodes.new('ShaderNodeTexCoord')
    tex_coord.location = (-400, 0)

    mapping = nodes.new('ShaderNodeMapping')
    mapping.location = (-200, 0)

    gradient = nodes.new('ShaderNodeTexGradient')
    gradient.location = (0, -200)
    gradient.gradient_type = 'LINEAR'

    # Separate Z for height-based density
    separate = nodes.new('ShaderNodeSeparateXYZ')
    separate.location = (-200, -100)

    # Math for density falloff
    math_mult = nodes.new('ShaderNodeMath')
    math_mult.location = (0, -100)
    math_mult.operation = 'MULTIPLY'
    math_mult.inputs[1].default_value = 0.015

    color_ramp = nodes.new('ShaderNodeValToRGB')
    color_ramp.location = (200, -100)
    color_ramp.color_ramp.elements[0].position = 0.0
    color_ramp.color_ramp.elements[0].color = (0.015, 0.015, 0.015, 1)
    color_ramp.color_ramp.elements[1].position = 0.4
    color_ramp.color_ramp.elements[1].color = (0, 0, 0, 1)

    links.new(tex_coord.outputs['Generated'], separate.inputs['Vector'])
    links.new(separate.outputs['Z'], color_ramp.inputs['Fac'])
    links.new(color_ramp.outputs['Color'], volume.inputs['Color'])
    links.new(volume.outputs['Volume'], output.inputs['Volume'])

    volume_cube.data.materials.append(vol_mat)

    # Make volume cube not render as surface
    volume_cube.visible_camera = True
    volume_cube.visible_diffuse = False
    volume_cube.visible_glossy = False
    volume_cube.visible_transmission = False
    volume_cube.visible_volume_scatter = True
    volume_cube.visible_shadow = False


def setup_camera():
    """Position camera for dramatic reveal."""
    bpy.ops.object.camera_add(location=(25, -35, 12))
    camera = bpy.context.active_object
    camera.name = "Camera_Hero"

    # Point camera at the central obelisk area
    camera.rotation_euler = (math.radians(75), 0, math.radians(35))

    # Camera settings
    camera.data.lens = 35  # Wider for scale
    camera.data.clip_start = 0.1
    camera.data.clip_end = 500

    # Depth of field for cinematic feel
    camera.data.dof.use_dof = True
    camera.data.dof.focus_distance = 45
    camera.data.dof.aperture_fstop = 2.8

    # Set as active camera
    bpy.context.scene.camera = camera

    # Create camera target for tracking (optional)
    bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 8))
    target = bpy.context.active_object
    target.name = "Camera_Target"

    # Add track to constraint
    track = camera.constraints.new(type='TRACK_TO')
    track.target = target
    track.track_axis = 'TRACK_NEGATIVE_Z'
    track.up_axis = 'UP_Y'

    return camera


def setup_world():
    """Configure world background - deep void black."""
    world = bpy.context.scene.world
    if world is None:
        world = bpy.data.worlds.new("World")
        bpy.context.scene.world = world

    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links

    nodes.clear()

    output = nodes.new('ShaderNodeOutputWorld')
    output.location = (300, 0)

    background = nodes.new('ShaderNodeBackground')
    background.location = (0, 0)
    # Near-black background with subtle cold tint
    background.inputs['Color'].default_value = (0.002, 0.002, 0.003, 1.0)
    background.inputs['Strength'].default_value = 1.0

    links.new(background.outputs['Background'], output.inputs['Surface'])


def configure_render_settings():
    """Set up Cycles for deterministic rendering."""
    scene = bpy.context.scene

    # Render engine
    scene.render.engine = 'CYCLES'

    # Cycles settings for determinism
    cycles = scene.cycles
    cycles.device = 'CPU'  # CPU for determinism
    cycles.samples = 256
    cycles.use_adaptive_sampling = False  # Disable for determinism
    cycles.seed = SEED
    cycles.use_animated_seed = False

    # Denoising
    cycles.use_denoising = True
    cycles.denoiser = 'OPENIMAGEDENOISE'

    # Light paths
    cycles.max_bounces = 8
    cycles.diffuse_bounces = 4
    cycles.glossy_bounces = 4
    cycles.transmission_bounces = 8
    cycles.volume_bounces = 2
    cycles.transparent_max_bounces = 8

    # Caustics off for cleaner look
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False

    # Film settings
    scene.render.film_transparent = False
    cycles.film_exposure = 1.0

    # Resolution
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100

    # Frame rate
    scene.render.fps = 24

    # Output format
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '16'

    # Color management for cinematic look
    scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'High Contrast'
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    # Simplify off
    scene.render.use_simplify = False

    # Performance
    scene.render.use_persistent_data = True
    cycles.tile_size = 256


def main():
    """Main entry point for scene setup."""
    print("=" * 60)
    print("Alpha Hero Video Scene Setup")
    print("=" * 60)

    # Minimal standalone default output (kept for convenience)
    stage_dir = Path(__file__).resolve().parent.parent / "scene"
    result = execute(
        run_dir=stage_dir.parent,
        stage_dir=stage_dir,
        inputs={},
        params={},
        manifest={"determinism": {"seed": SEED}},
    )
    if not result.get("success"):
        raise SystemExit("\n".join(result.get("errors") or ["Scene setup failed"]))
    print(f"Scene saved to: {result.get('outputs', [''])[0]}")

    print("=" * 60)
    print("Alpha scene setup complete")
    print("=" * 60)


if __name__ == "__main__":
    main()


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Fab stage contract entrypoint."""
    global SEED

    seed = int((manifest.get("determinism") or {}).get("seed", SEED))
    SEED = seed
    random.seed(seed)

    print("Clearing scene...")
    clear_scene()

    print("Setting up world background...")
    setup_world()

    print("Creating monolithic forms...")
    monoliths = create_monoliths()
    print(f"  Created {len(monoliths)} objects")

    print("Setting up lighting...")
    setup_lighting()

    print("Adding atmospheric volumetrics...")
    setup_volumetrics()

    print("Positioning camera...")
    setup_camera()

    print("Configuring render settings...")
    configure_render_settings()

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "alpha_scene.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_blend))

    metadata = {
        "seed": seed,
        "objects": len(bpy.data.objects),
        "materials": len(bpy.data.materials),
        "lights": sum(1 for obj in bpy.data.objects if obj.type == "LIGHT"),
        "resolution": [bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y],
        "fps": bpy.context.scene.render.fps,
    }

    return {
        "success": True,
        "outputs": [str(output_blend)],
        "metadata": metadata,
        "errors": [],
    }
