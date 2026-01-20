"""
Opus Hero Video Scene Setup
Creates an artisan workshop scene for the cluster hero video.

Aesthetic: Master craftsman's atelier where great works are made.
- Focused pools of warm task lighting
- Copper/bronze material tones
- Wood, metal, and leather textures
- Intimate, focused atmosphere
- Sense of creation and craft in progress

The scene represents the focused, methodical nature of Opus -
deep concentration, masterful execution, quality over speed.
"""

import bpy
import math
from mathutils import Vector, Matrix
from pathlib import Path
from typing import Any, Dict, List, Mapping, Tuple


# =============================================================================
# CONSTANTS
# =============================================================================

# Workshop dimensions
WORKSHOP_WIDTH = 8.0  # X dimension
WORKSHOP_DEPTH = 10.0  # Y dimension
WORKSHOP_HEIGHT = 4.0  # Z dimension

# Workbench dimensions
BENCH_LENGTH = 2.4
BENCH_WIDTH = 0.9
BENCH_HEIGHT = 0.85

# Color palettes - warm copper/bronze workshop aesthetic
COPPER_WARM = (0.85, 0.55, 0.35)
COPPER_DARK = (0.55, 0.35, 0.25)
BRONZE_POLISHED = (0.65, 0.50, 0.30)
BRONZE_AGED = (0.45, 0.38, 0.28)
BRASS_BRIGHT = (0.90, 0.75, 0.40)

WOOD_DARK_OAK = (0.20, 0.14, 0.08)
WOOD_WALNUT = (0.28, 0.18, 0.10)
WOOD_LIGHT = (0.50, 0.38, 0.25)

LEATHER_BROWN = (0.32, 0.22, 0.14)
LEATHER_DARK = (0.18, 0.12, 0.08)

STONE_WARM = (0.35, 0.32, 0.28)
STONE_FLOOR = (0.28, 0.25, 0.22)

# Lighting colors
TASK_LIGHT_WARM = (1.0, 0.75, 0.50)  # Warm focused light
AMBIENT_WARM = (0.95, 0.85, 0.70)  # Soft amber
CANDLE_ORANGE = (1.0, 0.65, 0.35)


# =============================================================================
# HELPER FUNCTIONS
# =============================================================================


def clear_scene():
    """Remove all objects from scene."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    # Clear orphan data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)
    for block in bpy.data.lights:
        if block.users == 0:
            bpy.data.lights.remove(block)
    for block in bpy.data.cameras:
        if block.users == 0:
            bpy.data.cameras.remove(block)

    # Remove all collections except Scene Collection
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)

    print("Scene cleared")


def get_or_create_collection(name: str, parent=None):
    """Get or create a collection."""
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        if parent:
            parent.children.link(col)
        else:
            bpy.context.scene.collection.children.link(col)
    return col


def create_material(
    name: str,
    base_color: Tuple[float, float, float],
    roughness: float = 0.5,
    metallic: float = 0.0,
    **kwargs
) -> bpy.types.Material:
    """Create a Principled BSDF material."""
    mat = bpy.data.materials.get(name)
    if mat:
        return mat

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    bsdf = nodes.get("Principled BSDF")
    if not bsdf:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")

    output = nodes.get("Material Output")
    if not output:
        output = nodes.new("ShaderNodeOutputMaterial")

    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    if "subsurface" in kwargs:
        bsdf.inputs["Subsurface Weight"].default_value = kwargs["subsurface"]

    if "clearcoat" in kwargs:
        bsdf.inputs["Coat Weight"].default_value = kwargs["clearcoat"]
        bsdf.inputs["Coat Roughness"].default_value = kwargs.get("clearcoat_roughness", 0.1)

    if "emission" in kwargs and kwargs["emission"] > 0:
        emission_color = kwargs.get("emission_color", base_color)
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = kwargs["emission"]

    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])

    return mat


def add_procedural_wood_grain(mat: bpy.types.Material, scale: float = 50.0):
    """Add procedural wood grain texture to material."""
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    bsdf = nodes.get("Principled BSDF")
    if not bsdf:
        return

    # Wave texture for grain
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-600, 0)
    wave.inputs["Scale"].default_value = scale
    wave.inputs["Distortion"].default_value = 3.0
    wave.inputs["Detail"].default_value = 5.0
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"

    # Noise for variation
    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = (-600, -200)
    noise.inputs["Scale"].default_value = 15.0
    noise.inputs["Detail"].default_value = 4.0

    # Mix
    mix = nodes.new("ShaderNodeMixRGB")
    mix.location = (-400, 0)
    mix.blend_type = "OVERLAY"
    mix.inputs["Fac"].default_value = 0.3

    # Color ramp for subtle variation
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-200, 0)
    ramp.color_ramp.elements[0].color = (0.85, 0.85, 0.85, 1.0)
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    # Mix with base color
    mix_color = nodes.new("ShaderNodeMixRGB")
    mix_color.location = (-100, 100)
    mix_color.blend_type = "MULTIPLY"
    mix_color.inputs["Fac"].default_value = 0.2

    links.new(wave.outputs["Fac"], mix.inputs[1])
    links.new(noise.outputs["Fac"], mix.inputs[2])
    links.new(mix.outputs["Color"], ramp.inputs["Fac"])

    # Get current base color and apply variation
    base_color = bsdf.inputs["Base Color"].default_value
    mix_color.inputs[1].default_value = base_color
    links.new(ramp.outputs["Color"], mix_color.inputs[2])
    links.new(mix_color.outputs["Color"], bsdf.inputs["Base Color"])

    # Bump
    bump = nodes.new("ShaderNodeBump")
    bump.location = (-100, -100)
    bump.inputs["Strength"].default_value = 0.1
    bump.inputs["Distance"].default_value = 0.005

    links.new(wave.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def add_procedural_metal_texture(mat: bpy.types.Material, scratches: float = 0.3):
    """Add procedural metal scratches/wear to material."""
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    bsdf = nodes.get("Principled BSDF")
    if not bsdf:
        return

    # Anisotropic scratches using wave
    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-400, -200)
    wave.inputs["Scale"].default_value = 200.0
    wave.inputs["Distortion"].default_value = 5.0
    wave.wave_type = "BANDS"

    # Noise for wear patterns
    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = (-400, -400)
    noise.inputs["Scale"].default_value = 30.0
    noise.inputs["Detail"].default_value = 8.0

    # Combine for roughness variation
    mix = nodes.new("ShaderNodeMixRGB")
    mix.location = (-200, -300)
    mix.blend_type = "ADD"
    mix.inputs["Fac"].default_value = scratches

    links.new(wave.outputs["Fac"], mix.inputs[1])
    links.new(noise.outputs["Fac"], mix.inputs[2])

    # Modulate roughness
    base_roughness = bsdf.inputs["Roughness"].default_value
    math_node = nodes.new("ShaderNodeMath")
    math_node.location = (-100, -300)
    math_node.operation = "MULTIPLY_ADD"
    math_node.inputs[1].default_value = 0.15
    math_node.inputs[2].default_value = base_roughness

    links.new(mix.outputs["Color"], math_node.inputs[0])
    links.new(math_node.outputs["Value"], bsdf.inputs["Roughness"])


# =============================================================================
# GEOMETRY CREATION
# =============================================================================


def create_workbench(collection) -> bpy.types.Object:
    """Create the central workbench."""
    # Main bench top
    bpy.ops.mesh.primitive_cube_add(size=1)
    bench_top = bpy.context.active_object
    bench_top.name = "opus_bench_top"
    bench_top.scale = (BENCH_LENGTH / 2, BENCH_WIDTH / 2, 0.05)
    bench_top.location = (0, 0, BENCH_HEIGHT)

    # Apply transforms
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Legs
    leg_positions = [
        (BENCH_LENGTH / 2 - 0.1, BENCH_WIDTH / 2 - 0.1),
        (BENCH_LENGTH / 2 - 0.1, -BENCH_WIDTH / 2 + 0.1),
        (-BENCH_LENGTH / 2 + 0.1, BENCH_WIDTH / 2 - 0.1),
        (-BENCH_LENGTH / 2 + 0.1, -BENCH_WIDTH / 2 + 0.1),
    ]

    legs = []
    for i, (lx, ly) in enumerate(leg_positions):
        bpy.ops.mesh.primitive_cube_add(size=1)
        leg = bpy.context.active_object
        leg.name = f"opus_bench_leg_{i}"
        leg.scale = (0.05, 0.05, BENCH_HEIGHT / 2 - 0.05)
        leg.location = (lx, ly, (BENCH_HEIGHT - 0.1) / 2)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        legs.append(leg)

    # Lower shelf
    bpy.ops.mesh.primitive_cube_add(size=1)
    shelf = bpy.context.active_object
    shelf.name = "opus_bench_shelf"
    shelf.scale = (BENCH_LENGTH / 2 - 0.15, BENCH_WIDTH / 2 - 0.15, 0.02)
    shelf.location = (0, 0, 0.25)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Join all parts
    bpy.ops.object.select_all(action="DESELECT")
    bench_top.select_set(True)
    for leg in legs:
        leg.select_set(True)
    shelf.select_set(True)
    bpy.context.view_layer.objects.active = bench_top
    bpy.ops.object.join()

    bench = bpy.context.active_object
    bench.name = "opus_workbench"

    # Apply wood material
    mat = create_material(
        "opus_mat_workbench",
        WOOD_DARK_OAK,
        roughness=0.45,
        metallic=0.0,
        clearcoat=0.25,
    )
    add_procedural_wood_grain(mat, scale=80.0)
    bench.data.materials.append(mat)

    # Move to collection
    for col in bench.users_collection:
        col.objects.unlink(bench)
    collection.objects.link(bench)

    print("Created workbench")
    return bench


def create_tool_rack(collection, position: Tuple[float, float, float]) -> bpy.types.Object:
    """Create a wall-mounted tool rack."""
    # Backboard
    bpy.ops.mesh.primitive_cube_add(size=1)
    board = bpy.context.active_object
    board.name = "opus_tool_rack_board"
    board.scale = (0.6, 0.02, 0.8)
    board.location = position

    # Pegs for tools
    pegs = []
    peg_positions = [
        (-0.2, 0.03, 0.2),
        (0.0, 0.03, 0.2),
        (0.2, 0.03, 0.2),
        (-0.15, 0.03, -0.1),
        (0.15, 0.03, -0.1),
    ]

    for i, (px, py, pz) in enumerate(peg_positions):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.015, depth=0.08)
        peg = bpy.context.active_object
        peg.name = f"opus_peg_{i}"
        peg.location = (position[0] + px, position[1] + py, position[2] + pz)
        peg.rotation_euler = (math.radians(90), 0, 0)
        pegs.append(peg)

    # Join
    bpy.ops.object.select_all(action="DESELECT")
    board.select_set(True)
    for peg in pegs:
        peg.select_set(True)
    bpy.context.view_layer.objects.active = board
    bpy.ops.object.join()

    rack = bpy.context.active_object
    rack.name = "opus_tool_rack"

    mat = create_material("opus_mat_rack", WOOD_WALNUT, roughness=0.55)
    rack.data.materials.append(mat)

    for col in rack.users_collection:
        col.objects.unlink(rack)
    collection.objects.link(rack)

    return rack


def create_tools(collection) -> List[bpy.types.Object]:
    """Add workshop tools and materials on the workbench."""
    tools = []

    # Hammer
    bpy.ops.mesh.primitive_cube_add(size=1)
    hammer_head = bpy.context.active_object
    hammer_head.name = "opus_hammer_head"
    hammer_head.scale = (0.04, 0.08, 0.035)
    hammer_head.location = (0.3, 0.1, BENCH_HEIGHT + 0.07)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.012, depth=0.25)
    hammer_handle = bpy.context.active_object
    hammer_handle.location = (0.3, 0.1, BENCH_HEIGHT + 0.07 - 0.15)
    hammer_handle.rotation_euler = (0, 0, 0)

    bpy.ops.object.select_all(action="DESELECT")
    hammer_head.select_set(True)
    bpy.context.view_layer.objects.active = hammer_head
    hammer_handle.select_set(True)
    bpy.ops.object.join()
    hammer = bpy.context.active_object
    hammer.name = "opus_hammer"

    mat_metal = create_material("opus_mat_tool_metal", BRONZE_AGED, roughness=0.35, metallic=0.9)
    add_procedural_metal_texture(mat_metal, scratches=0.4)
    mat_handle = create_material("opus_mat_tool_handle", WOOD_LIGHT, roughness=0.5)

    hammer.data.materials.append(mat_metal)
    tools.append(hammer)

    # Chisel set
    chisel_positions = [(0.5, -0.15), (0.55, -0.12), (0.6, -0.15)]
    for i, (cx, cy) in enumerate(chisel_positions):
        bpy.ops.mesh.primitive_cube_add(size=1)
        chisel = bpy.context.active_object
        chisel.name = f"opus_chisel_{i}"
        chisel.scale = (0.01, 0.08, 0.008)
        chisel.location = (cx, cy, BENCH_HEIGHT + 0.06)
        chisel.rotation_euler = (0, 0, math.radians(15 * (i - 1)))
        chisel.data.materials.append(mat_metal)
        tools.append(chisel)

    # Small copper bowl with scraps
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.08, segments=24, ring_count=12)
    bowl = bpy.context.active_object
    bowl.name = "opus_bowl"
    bowl.scale = (1, 1, 0.5)
    bowl.location = (-0.4, 0.2, BENCH_HEIGHT + 0.04)

    mat_copper = create_material("opus_mat_copper", COPPER_WARM, roughness=0.25, metallic=0.95)
    add_procedural_metal_texture(mat_copper, scratches=0.2)
    bowl.data.materials.append(mat_copper)
    tools.append(bowl)

    # Leather work apron (draped over bench edge)
    bpy.ops.mesh.primitive_plane_add(size=0.6)
    apron = bpy.context.active_object
    apron.name = "opus_apron"
    apron.location = (-BENCH_LENGTH / 2 + 0.1, 0, BENCH_HEIGHT - 0.1)
    apron.rotation_euler = (math.radians(85), math.radians(10), 0)

    mat_leather = create_material(
        "opus_mat_leather", LEATHER_BROWN, roughness=0.65, subsurface=0.02
    )
    apron.data.materials.append(mat_leather)

    # Add cloth simulation subdivision for apron
    subdiv = apron.modifiers.new(name="Subdiv", type="SUBSURF")
    subdiv.levels = 2
    subdiv.render_levels = 2

    tools.append(apron)

    # Work in progress piece - small bronze figurine base
    bpy.ops.mesh.primitive_cylinder_add(radius=0.06, depth=0.08)
    wip = bpy.context.active_object
    wip.name = "opus_work_in_progress"
    wip.location = (0, 0, BENCH_HEIGHT + 0.09)

    mat_bronze = create_material("opus_mat_bronze", BRONZE_POLISHED, roughness=0.3, metallic=0.92)
    wip.data.materials.append(mat_bronze)
    tools.append(wip)

    # Small files/rasps
    for i in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1)
        file = bpy.context.active_object
        file.name = f"opus_file_{i}"
        file.scale = (0.008, 0.12, 0.003)
        file.location = (-0.6, -0.1 + i * 0.08, BENCH_HEIGHT + 0.055)
        file.rotation_euler = (0, 0, math.radians(-5))
        file.data.materials.append(mat_metal)
        tools.append(file)

    # Move all to collection
    for tool in tools:
        for col in tool.users_collection:
            col.objects.unlink(tool)
        collection.objects.link(tool)

    print(f"Created {len(tools)} tools")
    return tools


def create_stool(collection, position: Tuple[float, float, float]) -> bpy.types.Object:
    """Create a craftsman's stool."""
    # Seat
    bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.04)
    seat = bpy.context.active_object
    seat.name = "opus_stool_seat"
    seat.location = (position[0], position[1], position[2] + 0.55)

    # Legs
    legs = []
    for i in range(4):
        angle = math.radians(45 + i * 90)
        lx = position[0] + 0.12 * math.cos(angle)
        ly = position[1] + 0.12 * math.sin(angle)

        bpy.ops.mesh.primitive_cylinder_add(radius=0.02, depth=0.55)
        leg = bpy.context.active_object
        leg.name = f"opus_stool_leg_{i}"
        leg.location = (lx, ly, position[2] + 0.275)
        leg.rotation_euler = (math.radians(5) * math.cos(angle), math.radians(5) * math.sin(angle), 0)
        legs.append(leg)

    # Stretchers
    for i in range(4):
        angle = math.radians(45 + i * 90)
        next_angle = math.radians(45 + (i + 1) * 90)
        sx = position[0] + 0.08 * math.cos((angle + next_angle) / 2)
        sy = position[1] + 0.08 * math.sin((angle + next_angle) / 2)

        bpy.ops.mesh.primitive_cylinder_add(radius=0.01, depth=0.15)
        stretcher = bpy.context.active_object
        stretcher.name = f"opus_stool_stretcher_{i}"
        stretcher.location = (sx, sy, position[2] + 0.15)
        stretcher.rotation_euler = (math.radians(90), 0, angle + math.radians(45))
        legs.append(stretcher)

    # Join
    bpy.ops.object.select_all(action="DESELECT")
    seat.select_set(True)
    for leg in legs:
        leg.select_set(True)
    bpy.context.view_layer.objects.active = seat
    bpy.ops.object.join()

    stool = bpy.context.active_object
    stool.name = "opus_stool"

    mat = create_material("opus_mat_stool", WOOD_WALNUT, roughness=0.5, clearcoat=0.15)
    add_procedural_wood_grain(mat, scale=60.0)
    stool.data.materials.append(mat)

    for col in stool.users_collection:
        col.objects.unlink(stool)
    collection.objects.link(stool)

    return stool


def create_floor(collection) -> bpy.types.Object:
    """Create worn stone workshop floor."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    floor = bpy.context.active_object
    floor.name = "opus_floor"
    floor.scale = (WORKSHOP_WIDTH, WORKSHOP_DEPTH, 1)
    floor.location = (0, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    mat = create_material("opus_mat_floor", STONE_FLOOR, roughness=0.8)

    # Add floor wear texture
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    bsdf = nodes.get("Principled BSDF")
    if bsdf:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.location = (-400, -200)
        noise.inputs["Scale"].default_value = 8.0
        noise.inputs["Detail"].default_value = 6.0

        bump = nodes.new("ShaderNodeBump")
        bump.location = (-200, -200)
        bump.inputs["Strength"].default_value = 0.15
        bump.inputs["Distance"].default_value = 0.02

        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    floor.data.materials.append(mat)

    for col in floor.users_collection:
        col.objects.unlink(floor)
    collection.objects.link(floor)

    return floor


def create_walls(collection) -> List[bpy.types.Object]:
    """Create workshop walls with warm plaster texture."""
    walls = []

    mat = create_material("opus_mat_wall", STONE_WARM, roughness=0.85)

    # Back wall
    bpy.ops.mesh.primitive_plane_add(size=1)
    back = bpy.context.active_object
    back.name = "opus_wall_back"
    back.scale = (WORKSHOP_WIDTH, 1, WORKSHOP_HEIGHT)
    back.location = (0, WORKSHOP_DEPTH / 2, WORKSHOP_HEIGHT / 2)
    back.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    back.data.materials.append(mat)
    walls.append(back)

    # Side walls
    for side, sign in [("left", -1), ("right", 1)]:
        bpy.ops.mesh.primitive_plane_add(size=1)
        wall = bpy.context.active_object
        wall.name = f"opus_wall_{side}"
        wall.scale = (WORKSHOP_DEPTH, 1, WORKSHOP_HEIGHT)
        wall.location = (sign * WORKSHOP_WIDTH / 2, 0, WORKSHOP_HEIGHT / 2)
        wall.rotation_euler = (math.radians(90), 0, math.radians(90))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        wall.data.materials.append(mat)
        walls.append(wall)

    for wall in walls:
        for col in wall.users_collection:
            col.objects.unlink(wall)
        collection.objects.link(wall)

    return walls


def create_secondary_table(collection) -> bpy.types.Object:
    """Create a secondary smaller table with materials."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    table = bpy.context.active_object
    table.name = "opus_side_table"
    table.scale = (0.5, 0.4, 0.35)
    table.location = (-2.5, 1.5, 0.35)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    mat = create_material("opus_mat_side_table", WOOD_WALNUT, roughness=0.5)
    add_procedural_wood_grain(mat)
    table.data.materials.append(mat)

    for col in table.users_collection:
        col.objects.unlink(table)
    collection.objects.link(table)

    return table


def create_material_storage(collection) -> List[bpy.types.Object]:
    """Create storage bins with raw materials."""
    items = []

    # Wooden crate
    bpy.ops.mesh.primitive_cube_add(size=1)
    crate = bpy.context.active_object
    crate.name = "opus_crate"
    crate.scale = (0.35, 0.25, 0.2)
    crate.location = (2.0, 3.0, 0.2)

    mat_crate = create_material("opus_mat_crate", WOOD_LIGHT, roughness=0.7)
    crate.data.materials.append(mat_crate)
    items.append(crate)

    # Metal bucket
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.25)
    bucket = bpy.context.active_object
    bucket.name = "opus_bucket"
    bucket.location = (2.5, 2.5, 0.125)

    mat_bucket = create_material("opus_mat_bucket", COPPER_DARK, roughness=0.4, metallic=0.85)
    bucket.data.materials.append(mat_bucket)
    items.append(bucket)

    # Raw metal ingots
    for i in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1)
        ingot = bpy.context.active_object
        ingot.name = f"opus_ingot_{i}"
        ingot.scale = (0.08, 0.04, 0.025)
        ingot.location = (2.0 + i * 0.12, 3.0, 0.42)
        ingot.rotation_euler = (0, 0, math.radians(5 * (i - 1)))

        mat_ingot = create_material(
            f"opus_mat_ingot_{i}",
            BRONZE_POLISHED if i % 2 == 0 else COPPER_WARM,
            roughness=0.2,
            metallic=0.95
        )
        ingot.data.materials.append(mat_ingot)
        items.append(ingot)

    for item in items:
        for col in item.users_collection:
            col.objects.unlink(item)
        collection.objects.link(item)

    return items


# =============================================================================
# LIGHTING
# =============================================================================


def setup_lighting(collection) -> List[bpy.types.Object]:
    """Configure focused task lighting with warm pools of illumination."""
    lights = []

    # Primary task light - hanging lamp over workbench
    # Creates the main pool of focused light
    task_data = bpy.data.lights.new(name="opus_task_light", type="AREA")
    task_data.energy = 400
    task_data.color = TASK_LIGHT_WARM
    task_data.shape = "DISK"
    task_data.size = 0.4
    task_data.use_shadow = True

    task_light = bpy.data.objects.new(name="opus_lamp_main", object_data=task_data)
    task_light.location = (0, 0, WORKSHOP_HEIGHT - 0.5)
    task_light.rotation_euler = (0, 0, 0)  # Pointing down
    collection.objects.link(task_light)
    lights.append(task_light)

    # Secondary task light - over side table
    task2_data = bpy.data.lights.new(name="opus_task_light_2", type="AREA")
    task2_data.energy = 200
    task2_data.color = TASK_LIGHT_WARM
    task2_data.shape = "DISK"
    task2_data.size = 0.25
    task2_data.use_shadow = True

    task2_light = bpy.data.objects.new(name="opus_lamp_side", object_data=task2_data)
    task2_light.location = (-2.5, 1.5, 2.8)
    collection.objects.link(task2_light)
    lights.append(task2_light)

    # Warm accent spots - creating pools on floor/walls
    accent_positions = [
        ((2.0, 2.5, 2.5), (math.radians(45), 0, math.radians(-30))),  # Storage area
        ((-3.0, 0.5, 2.5), (math.radians(35), 0, math.radians(90))),  # Left wall
        ((0, 4.0, 3.0), (math.radians(50), 0, math.radians(180))),  # Back wall
    ]

    for i, (pos, rot) in enumerate(accent_positions):
        spot_data = bpy.data.lights.new(name=f"opus_spot_{i}", type="SPOT")
        spot_data.energy = 150
        spot_data.color = CANDLE_ORANGE
        spot_data.spot_size = math.radians(40)
        spot_data.spot_blend = 0.4
        spot_data.use_shadow = True
        spot_data.shadow_soft_size = 0.3

        spot = bpy.data.objects.new(name=f"opus_accent_{i}", object_data=spot_data)
        spot.location = pos
        spot.rotation_euler = rot
        collection.objects.link(spot)
        lights.append(spot)

    # Small practical lights - candle/lamp emitters
    # These are small point lights simulating candles/lamps visible in scene
    practical_positions = [
        (-0.8, 0.3, BENCH_HEIGHT + 0.3),  # On workbench edge
        (-2.5, 1.5, 0.9),  # Side table
        (2.5, 3.5, 0.5),  # Near storage
    ]

    for i, pos in enumerate(practical_positions):
        point_data = bpy.data.lights.new(name=f"opus_candle_{i}", type="POINT")
        point_data.energy = 25
        point_data.color = CANDLE_ORANGE
        point_data.use_shadow = True
        point_data.shadow_soft_size = 0.05

        point = bpy.data.objects.new(name=f"opus_practical_{i}", object_data=point_data)
        point.location = pos
        collection.objects.link(point)
        lights.append(point)

    # Soft ambient fill - very subtle to maintain darkness outside pools
    fill_data = bpy.data.lights.new(name="opus_fill", type="AREA")
    fill_data.energy = 30
    fill_data.color = AMBIENT_WARM
    fill_data.shape = "RECTANGLE"
    fill_data.size = 6.0
    fill_data.size_y = 8.0
    fill_data.use_shadow = False

    fill_light = bpy.data.objects.new(name="opus_ambient", object_data=fill_data)
    fill_light.location = (0, 0, WORKSHOP_HEIGHT - 0.2)
    collection.objects.link(fill_light)
    lights.append(fill_light)

    print(f"Created {len(lights)} lights")
    return lights


def setup_world():
    """Set up world environment for workshop interior."""
    world = bpy.context.scene.world
    if not world:
        world = bpy.data.worlds.new("OpusWorkshopWorld")
        bpy.context.scene.world = world

    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links

    nodes.clear()

    output = nodes.new("ShaderNodeOutputWorld")
    output.location = (300, 0)

    background = nodes.new("ShaderNodeBackground")
    background.location = (0, 0)

    # Very dark warm ambient (interior darkness with warm tint)
    background.inputs["Color"].default_value = (0.015, 0.012, 0.010, 1.0)
    background.inputs["Strength"].default_value = 0.15

    links.new(background.outputs["Background"], output.inputs["Surface"])

    print("World environment configured")


# =============================================================================
# CAMERA
# =============================================================================


def setup_camera(collection) -> bpy.types.Object:
    """Position camera at intimate workshop level."""
    cam_data = bpy.data.cameras.new(name="opus_camera")
    cam_data.lens = 35  # Wider lens for intimate feel
    cam_data.sensor_width = 36.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0

    # DOF for cinematic feel
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = 2.8
    cam_data.dof.focus_distance = 2.5

    camera = bpy.data.objects.new(name="opus_camera", object_data=cam_data)

    # Position at workbench height, looking across the space
    # Intimate angle - as if seated at the workbench
    camera.location = (-1.8, -2.5, 1.4)

    # Look toward the workbench center with slight upward tilt
    camera.rotation_euler = (math.radians(75), 0, math.radians(-20))

    collection.objects.link(camera)

    # Set as active camera
    bpy.context.scene.camera = camera

    print("Camera configured")
    return camera


# =============================================================================
# RENDER SETTINGS
# =============================================================================


def configure_render_settings():
    """Set up Cycles for deterministic rendering."""
    scene = bpy.context.scene

    # Use Cycles
    scene.render.engine = "CYCLES"
    cycles = scene.cycles

    # Determinism settings
    cycles.device = "CPU"  # CPU for reproducibility
    cycles.seed = 42  # Fixed seed
    cycles.use_animated_seed = False

    # Quality settings
    cycles.samples = 128
    cycles.use_denoising = True
    cycles.denoiser = "OPENIMAGEDENOISE"

    # Prevent adaptive sampling variation
    cycles.use_adaptive_sampling = False

    # Path tracing settings
    cycles.max_bounces = 8
    cycles.diffuse_bounces = 4
    cycles.glossy_bounces = 4
    cycles.transmission_bounces = 8
    cycles.volume_bounces = 2
    cycles.transparent_max_bounces = 8

    # Light paths
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False

    # Film settings
    scene.render.film_transparent = False

    # Output settings
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100

    # Frame rate
    scene.render.fps = 24

    # Color management for warm workshop feel
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium High Contrast"
    scene.view_settings.exposure = 0.2
    scene.view_settings.gamma = 1.0

    # Single thread for determinism
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 1

    print("Render settings configured for Cycles determinism")


# =============================================================================
# MAIN
# =============================================================================


def main():
    """Main entry point for scene setup."""
    print("\n" + "=" * 60)
    print("OPUS WORKSHOP SCENE SETUP")
    print("=" * 60 + "\n")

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

    output_path = (result.get("outputs") or [""])[0]

    print("\n" + "=" * 60)
    print("OPUS SCENE SETUP COMPLETE")
    print("=" * 60)
    print(f"\nScene saved to: {output_path}")
    print("\nScene summary:")
    print(f"  - Collections: {len(bpy.data.collections)}")
    print(f"  - Objects: {len(bpy.data.objects)}")
    print(f"  - Materials: {len(bpy.data.materials)}")
    print(f"  - Lights: {sum(1 for obj in bpy.data.objects if obj.type == 'LIGHT')}")
    print("\nAesthetic: Master craftsman's workshop")
    print("  - Warm copper/bronze tones")
    print("  - Focused task lighting pools")
    print("  - Intimate atmosphere of creation")
    print("=" * 60 + "\n")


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

    # Clear existing scene
    clear_scene()

    # Create collections
    col_env = get_or_create_collection("Opus_Environment")
    col_props = get_or_create_collection("Opus_Props")
    col_lights = get_or_create_collection("Opus_Lighting")
    col_camera = get_or_create_collection("Opus_Camera")

    # Build environment
    print("\nBuilding environment...")
    create_floor(col_env)
    create_walls(col_env)

    # Build main workbench and props
    print("\nBuilding workbench and furniture...")
    create_workbench(col_props)
    create_stool(col_props, position=(0, -1.2, 0))
    create_secondary_table(col_props)
    create_tool_rack(col_props, position=(0, 4.8, 1.8))
    create_material_storage(col_props)

    # Add tools
    print("\nAdding tools and materials...")
    create_tools(col_props)

    # Setup world
    print("\nConfiguring world...")
    setup_world()

    # Setup lighting
    print("\nSetting up lighting...")
    setup_lighting(col_lights)

    # Setup camera
    print("\nConfiguring camera...")
    setup_camera(col_camera)

    # Configure render
    print("\nConfiguring render settings...")
    configure_render_settings()

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "opus_scene.blend"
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
