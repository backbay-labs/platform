"""
Baia Hero Video Scene Setup
Creates a Mediterranean coastal terrace scene for the cluster hero video.

Aesthetic: Ancient Roman coastal villa at golden hour.
- Classical columns with Corinthian-style capitals
- Marble terrace overlooking azure Mediterranean waters
- Warm golden sunlight with soft shadows
- Water caustic reflections dancing on stone
- Luxurious serenity of antiquity's most exclusive retreat
"""

import bpy
import math
from mathutils import Vector, Euler
from pathlib import Path
from typing import Any, Dict, Mapping


# ============================================================================
# SCENE CONSTANTS
# ============================================================================

# Golden hour sun color (warm amber-gold)
SUN_COLOR = (1.0, 0.85, 0.6)
SUN_INTENSITY = 8.0

# Accent warm gold for rim lights
ACCENT_GOLD = (1.0, 0.78, 0.4)
ACCENT_INTENSITY = 2.5

# Sky ambient (soft blue-violet horizon blend)
SKY_COLOR_ZENITH = (0.15, 0.25, 0.5)
SKY_COLOR_HORIZON = (0.9, 0.75, 0.6)

# Marble colors
MARBLE_BASE = (0.95, 0.92, 0.88)
MARBLE_VEIN = (0.7, 0.68, 0.65)

# Water colors
WATER_DEEP = (0.05, 0.25, 0.4)
WATER_SURFACE = (0.2, 0.5, 0.6)

# Scene scale (meters)
COLUMN_HEIGHT = 4.5
COLUMN_RADIUS = 0.35
COLUMN_SPACING = 3.0
TERRACE_WIDTH = 18.0
TERRACE_DEPTH = 12.0


# ============================================================================
# UTILITY FUNCTIONS
# ============================================================================

def set_seed(seed=42):
    """Set random seed for deterministic generation."""
    import random
    random.seed(seed)


def create_material(name, base_color, roughness=0.5, metallic=0.0):
    """Create a basic PBR material."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    nodes.clear()

    # Create shader nodes
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (400, 0)

    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (0, 0)
    bsdf.inputs['Base Color'].default_value = (*base_color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic

    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

    return mat


# ============================================================================
# SCENE SETUP
# ============================================================================

def clear_scene():
    """Remove all objects from scene."""
    # Deselect all
    bpy.ops.object.select_all(action='DESELECT')

    # Select and delete all objects
    for obj in bpy.data.objects:
        obj.select_set(True)
    bpy.ops.object.delete()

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


# ============================================================================
# MATERIALS
# ============================================================================

def create_marble_material():
    """Create a procedural marble material with veins."""
    mat = bpy.data.materials.new(name="Marble_Mediterranean")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    nodes.clear()

    # Output
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (800, 0)

    # Principled BSDF
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (500, 0)
    bsdf.inputs['Roughness'].default_value = 0.15
    bsdf.inputs['Specular IOR Level'].default_value = 0.5

    # Color mix for veins
    mix = nodes.new('ShaderNodeMixRGB')
    mix.location = (200, 100)
    mix.inputs['Color1'].default_value = (*MARBLE_BASE, 1.0)
    mix.inputs['Color2'].default_value = (*MARBLE_VEIN, 1.0)

    # Noise for vein pattern
    noise = nodes.new('ShaderNodeTexNoise')
    noise.location = (-200, 100)
    noise.inputs['Scale'].default_value = 3.0
    noise.inputs['Detail'].default_value = 8.0
    noise.inputs['Distortion'].default_value = 2.5

    # Coordinate mapping
    coord = nodes.new('ShaderNodeTexCoord')
    coord.location = (-500, 100)

    mapping = nodes.new('ShaderNodeMapping')
    mapping.location = (-350, 100)
    mapping.inputs['Scale'].default_value = (1.5, 0.5, 1.0)

    # Color ramp to sharpen veins
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (0, 100)
    ramp.color_ramp.elements[0].position = 0.4
    ramp.color_ramp.elements[1].position = 0.6

    # Link nodes
    links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'], noise.inputs['Vector'])
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], mix.inputs['Fac'])
    links.new(mix.outputs['Color'], bsdf.inputs['Base Color'])
    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

    return mat


def create_water_material():
    """Create a water material with caustic-like effects."""
    mat = bpy.data.materials.new(name="Water_Mediterranean")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    nodes.clear()

    # Output
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (1000, 0)

    # Glass-like water shader
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (600, 0)
    bsdf.inputs['Base Color'].default_value = (*WATER_SURFACE, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.05
    bsdf.inputs['IOR'].default_value = 1.33
    bsdf.inputs['Transmission Weight'].default_value = 0.8
    bsdf.inputs['Specular IOR Level'].default_value = 0.5

    # Animated wave displacement (using frame for animation)
    coord = nodes.new('ShaderNodeTexCoord')
    coord.location = (-400, 0)

    mapping = nodes.new('ShaderNodeMapping')
    mapping.location = (-200, 0)
    mapping.inputs['Scale'].default_value = (0.3, 0.3, 0.3)

    # Multiple noise layers for wave complexity
    noise1 = nodes.new('ShaderNodeTexNoise')
    noise1.location = (0, 100)
    noise1.inputs['Scale'].default_value = 2.0
    noise1.inputs['Detail'].default_value = 4.0

    noise2 = nodes.new('ShaderNodeTexNoise')
    noise2.location = (0, -100)
    noise2.inputs['Scale'].default_value = 8.0
    noise2.inputs['Detail'].default_value = 6.0

    # Mix waves
    mix = nodes.new('ShaderNodeMixRGB')
    mix.location = (200, 0)
    mix.blend_type = 'ADD'
    mix.inputs['Fac'].default_value = 0.3

    # Normal map for wave surface
    bump = nodes.new('ShaderNodeBump')
    bump.location = (400, -100)
    bump.inputs['Strength'].default_value = 0.15

    # Links
    links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'], noise1.inputs['Vector'])
    links.new(mapping.outputs['Vector'], noise2.inputs['Vector'])
    links.new(noise1.outputs['Fac'], mix.inputs['Color1'])
    links.new(noise2.outputs['Fac'], mix.inputs['Color2'])
    links.new(mix.outputs['Color'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

    return mat


def create_gold_accent_material():
    """Create a warm gold accent material for decorative elements."""
    mat = bpy.data.materials.new(name="Gold_Accent")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    nodes.clear()

    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (400, 0)

    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (0, 0)
    bsdf.inputs['Base Color'].default_value = (0.83, 0.69, 0.22, 1.0)
    bsdf.inputs['Metallic'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 0.25

    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

    return mat


def create_terracotta_material():
    """Create a warm terracotta material for pots and accents."""
    mat = bpy.data.materials.new(name="Terracotta")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    nodes.clear()

    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (400, 0)

    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (0, 0)
    bsdf.inputs['Base Color'].default_value = (0.72, 0.45, 0.32, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.8

    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

    return mat


# ============================================================================
# GEOMETRY CREATION
# ============================================================================

def create_column_capital(radius, height):
    """Create a simplified Corinthian-style column capital."""
    # Main capital body (flared cylinder)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32,
        radius=radius * 1.5,
        depth=height * 0.15,
        location=(0, 0, 0)
    )
    capital_top = bpy.context.active_object
    capital_top.name = "Capital_Top"

    # Taper the capital
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')

    # Select bottom vertices and scale them down
    mesh = capital_top.data
    for vert in mesh.vertices:
        if vert.co.z < 0:
            vert.co.x *= 0.7
            vert.co.y *= 0.7

    # Add abacus (square top plate)
    bpy.ops.mesh.primitive_cube_add(
        size=radius * 2.8,
        location=(0, 0, height * 0.1)
    )
    abacus = bpy.context.active_object
    abacus.name = "Abacus"
    abacus.scale.z = 0.1
    bpy.ops.object.transform_apply(scale=True)

    # Join capital parts
    capital_top.select_set(True)
    bpy.context.view_layer.objects.active = abacus
    bpy.ops.object.join()

    return abacus


def create_column(location, height=COLUMN_HEIGHT, radius=COLUMN_RADIUS):
    """Create a classical column with base, shaft, and capital."""
    col_objects = []

    # Column base (torus + cylinder)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32,
        radius=radius * 1.4,
        depth=height * 0.05,
        location=(location[0], location[1], height * 0.025)
    )
    base = bpy.context.active_object
    base.name = f"Column_Base_{location[0]:.1f}_{location[1]:.1f}"
    col_objects.append(base)

    # Torus decoration on base
    bpy.ops.mesh.primitive_torus_add(
        major_radius=radius * 1.2,
        minor_radius=radius * 0.15,
        location=(location[0], location[1], height * 0.06)
    )
    torus = bpy.context.active_object
    torus.name = f"Column_Torus_{location[0]:.1f}_{location[1]:.1f}"
    col_objects.append(torus)

    # Main shaft with slight entasis (swelling)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32,
        radius=radius,
        depth=height * 0.8,
        location=(location[0], location[1], height * 0.45)
    )
    shaft = bpy.context.active_object
    shaft.name = f"Column_Shaft_{location[0]:.1f}_{location[1]:.1f}"

    # Add fluting (vertical grooves) via displacement modifier would be ideal
    # For now, keep it simple
    col_objects.append(shaft)

    # Capital at top
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32,
        radius=radius * 1.3,
        depth=height * 0.12,
        location=(location[0], location[1], height * 0.91)
    )
    capital = bpy.context.active_object
    capital.name = f"Column_Capital_{location[0]:.1f}_{location[1]:.1f}"

    # Taper capital bottom
    mesh = capital.data
    for vert in mesh.vertices:
        if vert.co.z < 0:
            factor = 0.75
            vert.co.x *= factor
            vert.co.y *= factor

    col_objects.append(capital)

    # Abacus (top plate)
    bpy.ops.mesh.primitive_cube_add(
        size=radius * 2.6,
        location=(location[0], location[1], height * 0.98)
    )
    abacus = bpy.context.active_object
    abacus.name = f"Column_Abacus_{location[0]:.1f}_{location[1]:.1f}"
    abacus.scale.z = 0.08
    bpy.ops.object.transform_apply(scale=True)
    col_objects.append(abacus)

    return col_objects


def create_columns():
    """Create classical marble columns arranged on the terrace."""
    marble_mat = create_marble_material()
    all_columns = []

    # Front row of columns (facing the sea)
    front_y = TERRACE_DEPTH * 0.4
    for i in range(5):
        x = (i - 2) * COLUMN_SPACING
        col_parts = create_column((x, front_y, 0))
        all_columns.extend(col_parts)

    # Side columns (framing the view)
    side_x_left = -TERRACE_WIDTH * 0.35
    side_x_right = TERRACE_WIDTH * 0.35
    for j in range(3):
        y = front_y - (j + 1) * COLUMN_SPACING * 0.8
        # Left side
        col_parts = create_column((side_x_left, y, 0))
        all_columns.extend(col_parts)
        # Right side
        col_parts = create_column((side_x_right, y, 0))
        all_columns.extend(col_parts)

    # Apply marble material to all columns
    for obj in all_columns:
        obj.data.materials.append(marble_mat)

    # Create architrave (horizontal beam) connecting front columns
    bpy.ops.mesh.primitive_cube_add(
        size=1,
        location=(0, front_y, COLUMN_HEIGHT + 0.3)
    )
    architrave = bpy.context.active_object
    architrave.name = "Architrave"
    architrave.scale = (COLUMN_SPACING * 4.5, COLUMN_RADIUS * 1.5, 0.4)
    bpy.ops.object.transform_apply(scale=True)
    architrave.data.materials.append(marble_mat)

    return all_columns


def create_terrace():
    """Create the terrace floor and railings."""
    marble_mat = create_marble_material()
    gold_mat = create_gold_accent_material()

    # Main terrace floor
    bpy.ops.mesh.primitive_plane_add(
        size=1,
        location=(0, 0, 0)
    )
    floor = bpy.context.active_object
    floor.name = "Terrace_Floor"
    floor.scale = (TERRACE_WIDTH * 0.6, TERRACE_DEPTH * 0.6, 1)
    bpy.ops.object.transform_apply(scale=True)
    floor.data.materials.append(marble_mat)

    # Add floor pattern with slight extrusion for tiles
    # Subdivide for detail
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.subdivide(number_cuts=8)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Terrace edge/lip
    bpy.ops.mesh.primitive_cube_add(
        size=1,
        location=(0, TERRACE_DEPTH * 0.35, 0.15)
    )
    edge = bpy.context.active_object
    edge.name = "Terrace_Edge"
    edge.scale = (TERRACE_WIDTH * 0.6, 0.3, 0.3)
    bpy.ops.object.transform_apply(scale=True)
    edge.data.materials.append(marble_mat)

    # Balustrade (decorative railing)
    baluster_spacing = 0.8
    num_balusters = int(TERRACE_WIDTH * 0.8 / baluster_spacing)

    for i in range(num_balusters):
        x = (i - num_balusters / 2) * baluster_spacing + baluster_spacing / 2

        # Baluster post
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16,
            radius=0.08,
            depth=0.9,
            location=(x, TERRACE_DEPTH * 0.38, 0.75)
        )
        baluster = bpy.context.active_object
        baluster.name = f"Baluster_{i}"
        baluster.data.materials.append(marble_mat)

        # Decorative sphere on top
        bpy.ops.mesh.primitive_uv_sphere_add(
            radius=0.1,
            location=(x, TERRACE_DEPTH * 0.38, 1.25)
        )
        sphere = bpy.context.active_object
        sphere.name = f"Baluster_Sphere_{i}"
        sphere.data.materials.append(gold_mat)

    # Top rail
    bpy.ops.mesh.primitive_cube_add(
        size=1,
        location=(0, TERRACE_DEPTH * 0.38, 1.35)
    )
    rail = bpy.context.active_object
    rail.name = "Balustrade_Rail"
    rail.scale = (TERRACE_WIDTH * 0.55, 0.15, 0.08)
    bpy.ops.object.transform_apply(scale=True)
    rail.data.materials.append(marble_mat)

    # Steps leading down (toward water)
    for step_i in range(4):
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(0, TERRACE_DEPTH * 0.45 + step_i * 0.5, -step_i * 0.15)
        )
        step = bpy.context.active_object
        step.name = f"Step_{step_i}"
        step.scale = (3.0, 0.5, 0.15)
        bpy.ops.object.transform_apply(scale=True)
        step.data.materials.append(marble_mat)


def create_water_plane():
    """Add distant water with caustic-like material."""
    water_mat = create_water_material()

    # Large water plane at lower elevation
    bpy.ops.mesh.primitive_plane_add(
        size=200,
        location=(0, TERRACE_DEPTH * 2, -3)
    )
    water = bpy.context.active_object
    water.name = "Water_Sea"
    water.data.materials.append(water_mat)

    # Add wave modifier for surface animation
    wave_mod = water.modifiers.new(name="Waves", type='WAVE')
    wave_mod.use_normal = True
    wave_mod.height = 0.3
    wave_mod.width = 2.0
    wave_mod.speed = 0.3
    wave_mod.narrowness = 1.5

    # Second wave at different angle
    wave_mod2 = water.modifiers.new(name="Waves2", type='WAVE')
    wave_mod2.use_normal = True
    wave_mod2.height = 0.15
    wave_mod2.width = 3.0
    wave_mod2.speed = 0.2
    wave_mod2.start_position_x = 5.0
    wave_mod2.start_position_y = 3.0

    # Horizon backdrop (distant mountains/coast)
    bpy.ops.mesh.primitive_plane_add(
        size=300,
        location=(0, 150, 10),
        rotation=(math.radians(80), 0, 0)
    )
    horizon = bpy.context.active_object
    horizon.name = "Horizon_Backdrop"

    # Simple gradient material for horizon
    horizon_mat = bpy.data.materials.new(name="Horizon_Gradient")
    horizon_mat.use_nodes = True
    nodes = horizon_mat.node_tree.nodes
    links = horizon_mat.node_tree.links
    nodes.clear()

    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (600, 0)

    emission = nodes.new('ShaderNodeEmission')
    emission.location = (300, 0)
    emission.inputs['Strength'].default_value = 0.5

    gradient = nodes.new('ShaderNodeTexGradient')
    gradient.location = (-100, 0)

    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (100, 0)
    ramp.color_ramp.elements[0].color = (*SKY_COLOR_HORIZON, 1.0)
    ramp.color_ramp.elements[1].color = (*SKY_COLOR_ZENITH, 1.0)
    ramp.color_ramp.elements[0].position = 0.3

    coord = nodes.new('ShaderNodeTexCoord')
    coord.location = (-300, 0)

    links.new(coord.outputs['UV'], gradient.inputs['Vector'])
    links.new(gradient.outputs['Color'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], emission.inputs['Color'])
    links.new(emission.outputs['Emission'], output.inputs['Surface'])

    horizon.data.materials.append(horizon_mat)


def create_decorative_elements():
    """Add terracotta pots, urns, and foliage hints."""
    terracotta_mat = create_terracotta_material()
    gold_mat = create_gold_accent_material()

    # Large decorative urns at terrace corners
    urn_positions = [
        (-TERRACE_WIDTH * 0.25, -TERRACE_DEPTH * 0.2),
        (TERRACE_WIDTH * 0.25, -TERRACE_DEPTH * 0.2),
    ]

    for idx, (x, y) in enumerate(urn_positions):
        # Urn body (tapered cylinder)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=0.4,
            depth=0.8,
            location=(x, y, 0.4)
        )
        urn = bpy.context.active_object
        urn.name = f"Urn_{idx}"

        # Taper bottom
        mesh = urn.data
        for vert in mesh.vertices:
            if vert.co.z < 0:
                factor = 0.6
                vert.co.x *= factor
                vert.co.y *= factor

        urn.data.materials.append(terracotta_mat)

        # Urn rim
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.42,
            minor_radius=0.08,
            location=(x, y, 0.85)
        )
        rim = bpy.context.active_object
        rim.name = f"Urn_Rim_{idx}"
        rim.data.materials.append(gold_mat)

    # Brazier/fire bowl for warm accent
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24,
        radius=0.5,
        depth=0.3,
        location=(TERRACE_WIDTH * 0.15, -TERRACE_DEPTH * 0.35, 0.6)
    )
    brazier = bpy.context.active_object
    brazier.name = "Brazier"

    # Hollow out the top
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24,
        radius=0.4,
        depth=0.25,
        location=(TERRACE_WIDTH * 0.15, -TERRACE_DEPTH * 0.35, 0.7)
    )
    hollow = bpy.context.active_object

    # Boolean difference
    bool_mod = brazier.modifiers.new(name="Hollow", type='BOOLEAN')
    bool_mod.operation = 'DIFFERENCE'
    bool_mod.object = hollow
    bpy.context.view_layer.objects.active = brazier
    bpy.ops.object.modifier_apply(modifier="Hollow")

    # Delete hollow object
    bpy.data.objects.remove(hollow, do_unlink=True)

    brazier.data.materials.append(create_material("Bronze", (0.45, 0.35, 0.2), 0.4, 0.8))

    # Brazier tripod legs
    for angle in [0, 120, 240]:
        rad = math.radians(angle)
        leg_x = TERRACE_WIDTH * 0.15 + math.cos(rad) * 0.4
        leg_y = -TERRACE_DEPTH * 0.35 + math.sin(rad) * 0.4

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8,
            radius=0.05,
            depth=0.6,
            location=(leg_x, leg_y, 0.3)
        )
        leg = bpy.context.active_object
        leg.name = f"Brazier_Leg_{angle}"
        leg.rotation_euler = (math.radians(15) * math.cos(rad), math.radians(15) * math.sin(rad), 0)
        leg.data.materials.append(brazier.data.materials[0])


# ============================================================================
# LIGHTING
# ============================================================================

def setup_lighting():
    """Configure golden hour Mediterranean lighting."""
    # Main sun light (golden hour angle)
    bpy.ops.object.light_add(
        type='SUN',
        location=(10, -20, 15)
    )
    sun = bpy.context.active_object
    sun.name = "Sun_GoldenHour"
    sun.data.energy = SUN_INTENSITY
    sun.data.color = SUN_COLOR
    sun.data.angle = math.radians(2.0)  # Soft sun edges

    # Point sun toward scene
    sun.rotation_euler = (math.radians(35), math.radians(15), math.radians(-25))

    # Warm rim/accent light from the side
    bpy.ops.object.light_add(
        type='AREA',
        location=(-12, 5, 6)
    )
    rim = bpy.context.active_object
    rim.name = "Rim_Light"
    rim.data.energy = 200
    rim.data.color = ACCENT_GOLD
    rim.data.size = 5.0
    rim.rotation_euler = (math.radians(60), 0, math.radians(-70))

    # Cool fill from water reflection direction
    bpy.ops.object.light_add(
        type='AREA',
        location=(0, 20, 2)
    )
    water_bounce = bpy.context.active_object
    water_bounce.name = "Water_Bounce"
    water_bounce.data.energy = 80
    water_bounce.data.color = (0.6, 0.8, 1.0)  # Cool water reflection
    water_bounce.data.size = 15.0
    water_bounce.rotation_euler = (math.radians(-30), 0, 0)

    # Caustic simulation light (animated position for dancing caustics)
    bpy.ops.object.light_add(
        type='SPOT',
        location=(2, 8, 4)
    )
    caustic = bpy.context.active_object
    caustic.name = "Caustic_Light"
    caustic.data.energy = 300
    caustic.data.color = (0.9, 0.95, 1.0)
    caustic.data.spot_size = math.radians(60)
    caustic.data.spot_blend = 0.5
    caustic.rotation_euler = (math.radians(-60), 0, math.radians(10))

    # Add noise texture to caustic light for pattern
    caustic.data.use_nodes = True
    nodes = caustic.data.node_tree.nodes
    links = caustic.data.node_tree.links

    # Configure world for sky
    world = bpy.context.scene.world
    if not world:
        world = bpy.data.worlds.new("World")
        bpy.context.scene.world = world

    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()

    output = nodes.new('ShaderNodeOutputWorld')
    output.location = (600, 0)

    background = nodes.new('ShaderNodeBackground')
    background.location = (300, 0)
    background.inputs['Strength'].default_value = 1.0

    # Sky gradient
    sky_tex = nodes.new('ShaderNodeTexSky')
    sky_tex.location = (0, 0)
    # Blender's Sky Texture enum changed across versions.
    # - Older: PREETHAM / HOSEK_WILKIE / NISHITA
    # - Newer: SINGLE_SCATTERING / MULTIPLE_SCATTERING (physical sky)
    try:
        sky_tex.sky_type = 'NISHITA'
    except Exception:
        for candidate in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'HOSEK_WILKIE', 'PREETHAM'):
            try:
                sky_tex.sky_type = candidate
                break
            except Exception:
                continue

    for attr, val in (
        ("sun_elevation", math.radians(15)),  # Golden hour
        ("sun_rotation", math.radians(-25)),
        ("altitude", 0),
        ("air_density", 1.0),
        ("dust_density", 2.0),  # Warm dusty atmosphere
        ("ozone_density", 1.0),
    ):
        try:
            setattr(sky_tex, attr, val)
        except Exception:
            pass

    links.new(sky_tex.outputs['Color'], background.inputs['Color'])
    links.new(background.outputs['Background'], output.inputs['Surface'])


# ============================================================================
# CAMERA
# ============================================================================

def setup_camera():
    """Position camera for terrace vista shot."""
    # Main camera
    bpy.ops.object.camera_add(
        location=(-2, -TERRACE_DEPTH * 0.4, 1.7)
    )
    camera = bpy.context.active_object
    camera.name = "Camera_Main"

    # Point camera through columns toward sea
    camera.rotation_euler = (
        math.radians(85),   # Slight downward tilt
        math.radians(0),    # No roll
        math.radians(-5)    # Slight pan toward columns
    )

    # Camera settings
    camera.data.lens = 35  # Moderate wide angle
    camera.data.clip_start = 0.1
    camera.data.clip_end = 500
    camera.data.dof.use_dof = True
    camera.data.dof.focus_distance = 8.0
    camera.data.dof.aperture_fstop = 2.8

    # Set as active camera
    bpy.context.scene.camera = camera

    # Optional: camera drift animation (Blender action APIs changed in 4.x+).
    # Our render stage drives camera motion independently, so this is best-effort.
    try:
        camera.animation_data_create()
        action = bpy.data.actions.new(name="Camera_Drift")
        camera.animation_data.action = action

        if hasattr(action, "fcurves"):
            for axis in ["location"]:
                for channel_idx in range(3):
                    fcurve = action.fcurves.new(data_path=axis, index=channel_idx)

                    if channel_idx == 0:  # X axis - subtle left-right
                        fcurve.keyframe_points.insert(1, -2.0)
                        fcurve.keyframe_points.insert(720, -1.5)
                    elif channel_idx == 1:  # Y axis - very slight forward
                        fcurve.keyframe_points.insert(1, -TERRACE_DEPTH * 0.4)
                        fcurve.keyframe_points.insert(720, -TERRACE_DEPTH * 0.38)
                    else:  # Z axis - subtle rise
                        fcurve.keyframe_points.insert(1, 1.7)
                        fcurve.keyframe_points.insert(720, 1.75)

                    for kf in fcurve.keyframe_points:
                        kf.interpolation = 'BEZIER'
                        kf.handle_left_type = 'AUTO_CLAMPED'
                        kf.handle_right_type = 'AUTO_CLAMPED'
    except Exception:
        pass


# ============================================================================
# RENDER SETTINGS
# ============================================================================

def configure_render_settings():
    """Set up Cycles for deterministic rendering."""
    scene = bpy.context.scene

    # Use Cycles renderer
    scene.render.engine = 'CYCLES'

    # CPU rendering for determinism
    bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'NONE'
    scene.cycles.device = 'CPU'

    # Deterministic settings
    scene.cycles.seed = 42
    scene.cycles.use_animated_seed = False

    # Quality settings
    scene.cycles.samples = 256
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'

    # Path tracing settings for caustics
    scene.cycles.caustics_reflective = True
    scene.cycles.caustics_refractive = True
    scene.cycles.max_bounces = 12
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 8
    scene.cycles.volume_bounces = 2
    scene.cycles.transparent_max_bounces = 8

    # Resolution
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100

    # Frame range
    scene.frame_start = 1
    scene.frame_end = 720
    scene.frame_current = 1
    scene.render.fps = 24

    # Output settings
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '16'

    # Color management for warm golden look
    scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'Medium High Contrast'
    scene.view_settings.exposure = 0.3
    scene.view_settings.gamma = 1.0

    # Film settings
    scene.render.film_transparent = False
    scene.cycles.film_exposure = 1.0


# ============================================================================
# MAIN
# ============================================================================

def main():
    """Main entry point for scene setup."""
    print("=" * 60)
    print("Baia Hero Video Scene Setup")
    print("Mediterranean Coastal Terrace - Golden Hour")
    print("=" * 60)

    stage_dir = Path(__file__).resolve().parent.parent / "scene"
    result = execute(
        run_dir=stage_dir.parent,
        stage_dir=stage_dir,
        inputs={},
        params={},
        manifest={"determinism": {"seed": 42}},
    )
    if not result.get("success"):
        raise SystemExit("\n".join(result.get("errors") or ["Scene setup failed"]))
    print(f"Scene saved to: {result.get('outputs', [''])[0]}")

    print("=" * 60)
    print("Baia scene setup complete!")
    print("Scene: Mediterranean coastal terrace at golden hour")
    print("Camera: Terrace view through classical columns")
    print("Frames: 1-720 (30 seconds at 24fps)")
    print("Render: Cycles CPU, 256 samples, deterministic seed 42")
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
    seed = int((manifest.get("determinism") or {}).get("seed", 42))
    set_seed(seed)

    print("[1/8] Clearing scene...")
    clear_scene()

    print("[2/8] Creating marble columns...")
    create_columns()

    print("[3/8] Creating terrace floor and balustrade...")
    create_terrace()

    print("[4/8] Creating water plane and horizon...")
    create_water_plane()

    print("[5/8] Adding decorative elements...")
    create_decorative_elements()

    print("[6/8] Setting up golden hour lighting...")
    setup_lighting()

    print("[7/8] Positioning camera...")
    setup_camera()

    print("[8/8] Configuring render settings...")
    configure_render_settings()

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "baia_scene.blend"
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
