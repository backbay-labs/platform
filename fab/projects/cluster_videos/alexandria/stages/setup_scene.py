"""
Alexandria Hero Video Scene Setup
Creates a grand library interior for the cluster hero video.

This scene recreates the legendary Library of Alexandria with:
- Towering double-height bookshelves
- Vaulted ceiling with ornate coffers
- Warm amber lighting from hanging lanterns
- Volumetric dust motes floating in light beams
- Rich wood, leather, and gold material palette

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, Mapping, Tuple
import math
import random


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the scene setup stage."""

    errors = []
    metadata = {}

    try:
        import bpy
        import bmesh
        from mathutils import Vector, noise
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # Re-seed RNG for determinism
    seed = manifest.get("determinism", {}).get("seed", 42)
    random.seed(seed)

    # Get scene parameters with defaults
    scene_params = params.get("scene", {})
    corridor_length = scene_params.get("corridor_length", 40.0)
    corridor_width = scene_params.get("corridor_width", 8.0)
    ceiling_height = scene_params.get("ceiling_height", 12.0)
    shelf_height = scene_params.get("shelf_height", 10.0)
    num_shelf_bays = scene_params.get("num_shelf_bays", 8)
    render_quality = scene_params.get("render_quality", "preview")  # preview or final

    # ==========================================================================
    # CLEAR SCENE
    # ==========================================================================

    bpy.ops.wm.read_factory_settings(use_empty=True)

    # Delete all objects
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    # Delete orphaned data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)

    print("Scene cleared")

    # ==========================================================================
    # CREATE MATERIALS
    # ==========================================================================

    def create_wood_material(name: str, base_color: Tuple[float, ...],
                             roughness: float = 0.7) -> "bpy.types.Material":
        """Create a rich wood material with subtle variation."""
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links

        bsdf = nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
            bsdf.inputs["Roughness"].default_value = roughness
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Specular IOR Level"].default_value = 0.5
        return mat

    def create_leather_material(name: str, base_color: Tuple[float, ...]) -> "bpy.types.Material":
        """Create a leather material with subtle sheen."""
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes

        bsdf = nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.6
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Specular IOR Level"].default_value = 0.3
            bsdf.inputs["Sheen Weight"].default_value = 0.3
        return mat

    def create_gold_material(name: str) -> "bpy.types.Material":
        """Create ornate gold accent material."""
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes

        bsdf = nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.83, 0.69, 0.22, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.35
            bsdf.inputs["Metallic"].default_value = 1.0
        return mat

    def create_stone_material(name: str, base_color: Tuple[float, ...]) -> "bpy.types.Material":
        """Create marble/stone floor material."""
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes

        bsdf = nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.4
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Specular IOR Level"].default_value = 0.6
        return mat

    def create_emission_material(name: str, color: Tuple[float, ...],
                                  strength: float) -> "bpy.types.Material":
        """Create glowing material for lanterns."""
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links

        for node in nodes:
            nodes.remove(node)

        output = nodes.new("ShaderNodeOutputMaterial")
        emission = nodes.new("ShaderNodeEmission")
        emission.inputs["Color"].default_value = (*color, 1.0)
        emission.inputs["Strength"].default_value = strength

        links.new(emission.outputs["Emission"], output.inputs["Surface"])
        output.location = (300, 0)
        emission.location = (0, 0)

        return mat

    # Create material palette
    mat_dark_wood = create_wood_material("Dark_Mahogany", (0.12, 0.06, 0.03), 0.65)
    mat_shelf_wood = create_wood_material("Walnut_Shelf", (0.15, 0.08, 0.04), 0.7)
    mat_book_leather_1 = create_leather_material("Leather_Burgundy", (0.25, 0.08, 0.06))
    mat_book_leather_2 = create_leather_material("Leather_Green", (0.05, 0.15, 0.08))
    mat_book_leather_3 = create_leather_material("Leather_Navy", (0.04, 0.06, 0.15))
    mat_book_leather_4 = create_leather_material("Leather_Brown", (0.18, 0.12, 0.06))
    mat_gold = create_gold_material("Gold_Ornate")
    mat_marble = create_stone_material("Marble_Floor", (0.85, 0.82, 0.78))
    mat_ceiling = create_stone_material("Ceiling_Plaster", (0.75, 0.72, 0.68))
    mat_lantern_glass = create_emission_material("Lantern_Glow", (1.0, 0.85, 0.5), 15.0)
    mat_lantern_frame = create_gold_material("Lantern_Frame")

    book_materials = [mat_book_leather_1, mat_book_leather_2, mat_book_leather_3, mat_book_leather_4]

    print("Materials created")

    # ==========================================================================
    # CREATE COLLECTIONS
    # ==========================================================================

    scene_collection = bpy.context.scene.collection

    coll_architecture = bpy.data.collections.new("Architecture")
    coll_bookshelves = bpy.data.collections.new("Bookshelves")
    coll_lighting = bpy.data.collections.new("Lighting")
    coll_details = bpy.data.collections.new("Details")

    scene_collection.children.link(coll_architecture)
    scene_collection.children.link(coll_bookshelves)
    scene_collection.children.link(coll_lighting)
    scene_collection.children.link(coll_details)

    # ==========================================================================
    # CREATE FLOOR
    # ==========================================================================

    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "Floor"
    floor.scale = (corridor_width / 2, corridor_length / 2, 1)
    bpy.ops.object.transform_apply(scale=True)
    floor.data.materials.append(mat_marble)

    # Move to architecture collection
    scene_collection.objects.unlink(floor)
    coll_architecture.objects.link(floor)

    # Shadow catcher plane (larger, for shadow catching)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -0.01))
    shadow_catcher = bpy.context.active_object
    shadow_catcher.name = "ShadowCatcher"
    shadow_catcher.scale = (corridor_width, corridor_length, 1)
    bpy.ops.object.transform_apply(scale=True)
    shadow_catcher.is_shadow_catcher = True

    scene_collection.objects.unlink(shadow_catcher)
    coll_architecture.objects.link(shadow_catcher)

    print("Floor created")

    # ==========================================================================
    # CREATE VAULTED CEILING
    # ==========================================================================

    def create_coffer(cx: float, cy: float, width: float, depth: float,
                      coffer_depth: float = 0.4) -> "bpy.types.Object":
        """Create a single ceiling coffer (recessed panel)."""
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, ceiling_height - coffer_depth/2))
        coffer = bpy.context.active_object
        coffer.name = f"Coffer_{cx:.1f}_{cy:.1f}"
        coffer.scale = (width/2 - 0.1, depth/2 - 0.1, coffer_depth/2)
        bpy.ops.object.transform_apply(scale=True)
        coffer.data.materials.append(mat_ceiling)
        return coffer

    # Ceiling base plane
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, ceiling_height))
    ceiling = bpy.context.active_object
    ceiling.name = "Ceiling"
    ceiling.scale = (corridor_width / 2, corridor_length / 2, 1)
    ceiling.rotation_euler.x = math.pi  # Flip normal down
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ceiling.data.materials.append(mat_ceiling)

    scene_collection.objects.unlink(ceiling)
    coll_architecture.objects.link(ceiling)

    # Create coffers grid
    coffer_width = corridor_width / 3
    coffer_depth_y = corridor_length / (num_shelf_bays * 2)

    for ix in range(3):
        cx = (ix - 1) * coffer_width
        for iy in range(num_shelf_bays * 2):
            cy = -corridor_length/2 + coffer_depth_y/2 + iy * coffer_depth_y
            coffer = create_coffer(cx, cy, coffer_width, coffer_depth_y, 0.3)
            scene_collection.objects.unlink(coffer)
            coll_architecture.objects.link(coffer)

    print("Vaulted ceiling with coffers created")

    # ==========================================================================
    # CREATE BOOKSHELVES
    # ==========================================================================

    def create_bookshelf(x: float, y: float, facing_dir: int,
                         shelf_idx: int) -> "bpy.types.Object":
        """
        Create a tall bookshelf unit with books.

        Args:
            x: X position
            y: Y position
            facing_dir: 1 for facing +X, -1 for facing -X
            shelf_idx: Index for naming
        """
        shelf_width = 3.0
        shelf_depth = 0.8
        num_shelves = 8
        shelf_spacing = shelf_height / num_shelves

        # Create shelf frame (back panel)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, shelf_height/2))
        frame = bpy.context.active_object
        frame.name = f"ShelfFrame_{shelf_idx}"
        frame.scale = (shelf_depth/2, shelf_width/2, shelf_height/2)
        bpy.ops.object.transform_apply(scale=True)
        frame.data.materials.append(mat_dark_wood)

        scene_collection.objects.unlink(frame)
        coll_bookshelves.objects.link(frame)

        # Create horizontal shelves
        for i in range(num_shelves + 1):
            shelf_z = i * shelf_spacing
            bpy.ops.mesh.primitive_cube_add(
                size=1,
                location=(x + facing_dir * shelf_depth/4, y, shelf_z + 0.03)
            )
            shelf = bpy.context.active_object
            shelf.name = f"Shelf_{shelf_idx}_{i}"
            shelf.scale = (shelf_depth/2, shelf_width/2, 0.03)
            bpy.ops.object.transform_apply(scale=True)
            shelf.data.materials.append(mat_shelf_wood)

            scene_collection.objects.unlink(shelf)
            coll_bookshelves.objects.link(shelf)

            # Add books on each shelf (except top)
            if i < num_shelves:
                create_books_on_shelf(
                    x + facing_dir * shelf_depth/4,
                    y,
                    shelf_z + 0.06,
                    shelf_width - 0.2,
                    shelf_spacing - 0.1,
                    shelf_idx * 100 + i
                )

        # Decorative trim at top
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(x + facing_dir * shelf_depth/2, y, shelf_height + 0.15)
        )
        crown = bpy.context.active_object
        crown.name = f"Crown_{shelf_idx}"
        crown.scale = (0.08, shelf_width/2 + 0.1, 0.15)
        bpy.ops.object.transform_apply(scale=True)
        crown.data.materials.append(mat_gold)

        scene_collection.objects.unlink(crown)
        coll_bookshelves.objects.link(crown)

        return frame

    def create_books_on_shelf(x: float, y: float, z: float, width: float,
                              max_height: float, seed_offset: int) -> None:
        """Fill a shelf section with varied books."""
        random.seed(seed + seed_offset)

        current_y = y - width/2 + 0.1
        end_y = y + width/2 - 0.1
        book_count = 0

        while current_y < end_y - 0.1:
            # Vary book width
            book_width = random.uniform(0.03, 0.08)
            if current_y + book_width > end_y:
                break

            # Vary book height
            book_height = random.uniform(max_height * 0.6, max_height * 0.95)

            # Vary book depth
            book_depth = random.uniform(0.15, 0.25)

            # Slight random tilt
            tilt = random.uniform(-0.05, 0.05)

            bpy.ops.mesh.primitive_cube_add(
                size=1,
                location=(x, current_y + book_width/2, z + book_height/2)
            )
            book = bpy.context.active_object
            book.name = f"Book_{seed_offset}_{book_count}"
            book.scale = (book_depth/2, book_width/2, book_height/2)
            book.rotation_euler.y = tilt
            bpy.ops.object.transform_apply(scale=True)

            # Random material
            book.data.materials.append(random.choice(book_materials))

            scene_collection.objects.unlink(book)
            coll_bookshelves.objects.link(book)

            current_y += book_width + random.uniform(0.005, 0.015)
            book_count += 1

    # Create bookshelves on both sides
    bay_spacing = corridor_length / num_shelf_bays

    for i in range(num_shelf_bays):
        bay_y = -corridor_length/2 + bay_spacing/2 + i * bay_spacing

        # Left side (facing right, +X)
        left_x = -corridor_width/2 + 0.4
        create_bookshelf(left_x, bay_y, 1, i * 2)

        # Right side (facing left, -X)
        right_x = corridor_width/2 - 0.4
        create_bookshelf(right_x, bay_y, -1, i * 2 + 1)

    print(f"Created {num_shelf_bays * 2} bookshelf units")

    # ==========================================================================
    # CREATE DECORATIVE COLUMNS
    # ==========================================================================

    def create_column(x: float, y: float, height: float,
                      col_idx: int) -> "bpy.types.Object":
        """Create an ornate column with base and capital."""
        column_radius = 0.25

        # Column shaft
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=column_radius,
            depth=height - 1.0,
            location=(x, y, height/2)
        )
        shaft = bpy.context.active_object
        shaft.name = f"Column_{col_idx}"
        shaft.data.materials.append(mat_marble)

        scene_collection.objects.unlink(shaft)
        coll_architecture.objects.link(shaft)

        # Column base
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=column_radius * 1.5,
            depth=0.4,
            location=(x, y, 0.2)
        )
        base = bpy.context.active_object
        base.name = f"ColumnBase_{col_idx}"
        base.data.materials.append(mat_marble)

        scene_collection.objects.unlink(base)
        coll_architecture.objects.link(base)

        # Column capital (simplified Corinthian)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=column_radius * 1.4,
            depth=0.5,
            location=(x, y, height - 0.25)
        )
        capital = bpy.context.active_object
        capital.name = f"ColumnCapital_{col_idx}"
        capital.data.materials.append(mat_gold)

        scene_collection.objects.unlink(capital)
        coll_architecture.objects.link(capital)

        return shaft

    # Place columns between shelf bays
    for i in range(num_shelf_bays + 1):
        col_y = -corridor_length/2 + i * bay_spacing

        # Left columns
        create_column(-corridor_width/2 + 1.5, col_y, ceiling_height, i * 2)

        # Right columns
        create_column(corridor_width/2 - 1.5, col_y, ceiling_height, i * 2 + 1)

    print("Decorative columns created")

    # ==========================================================================
    # CREATE LIGHTING (HANGING LANTERNS)
    # ==========================================================================

    def create_lantern(x: float, y: float, z: float,
                       lantern_idx: int) -> "bpy.types.Object":
        """Create a hanging brass lantern with warm glow."""
        # Lantern cage (octagonal frame)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8,
            radius=0.2,
            depth=0.4,
            location=(x, y, z)
        )
        cage = bpy.context.active_object
        cage.name = f"LanternCage_{lantern_idx}"
        cage.data.materials.append(mat_lantern_frame)

        scene_collection.objects.unlink(cage)
        coll_lighting.objects.link(cage)

        # Glowing interior
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=16,
            ring_count=8,
            radius=0.12,
            location=(x, y, z)
        )
        glow = bpy.context.active_object
        glow.name = f"LanternGlow_{lantern_idx}"
        glow.data.materials.append(mat_lantern_glass)

        scene_collection.objects.unlink(glow)
        coll_lighting.objects.link(glow)

        # Chain to ceiling
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8,
            radius=0.02,
            depth=ceiling_height - z - 0.2,
            location=(x, y, (ceiling_height + z) / 2)
        )
        chain = bpy.context.active_object
        chain.name = f"LanternChain_{lantern_idx}"
        chain.data.materials.append(mat_gold)

        scene_collection.objects.unlink(chain)
        coll_lighting.objects.link(chain)

        # Point light
        bpy.ops.object.light_add(
            type="POINT",
            location=(x, y, z)
        )
        light = bpy.context.active_object
        light.name = f"LanternLight_{lantern_idx}"
        light.data.color = (1.0, 0.85, 0.6)
        light.data.energy = 200
        light.data.shadow_soft_size = 0.3
        light.data.use_shadow = True

        scene_collection.objects.unlink(light)
        coll_lighting.objects.link(light)

        return cage

    # Center row of lanterns
    lantern_spacing = corridor_length / (num_shelf_bays / 2)
    lantern_height = ceiling_height - 3.0

    lantern_idx = 0
    for i in range(int(num_shelf_bays / 2) + 1):
        lantern_y = -corridor_length/2 + i * lantern_spacing
        create_lantern(0, lantern_y, lantern_height, lantern_idx)
        lantern_idx += 1

    # Side lanterns (dimmer, near walls)
    for i in range(num_shelf_bays):
        side_y = -corridor_length/2 + bay_spacing/2 + i * bay_spacing

        # Create smaller wall sconces
        for side_x in [-corridor_width/2 + 0.5, corridor_width/2 - 0.5]:
            bpy.ops.object.light_add(
                type="POINT",
                location=(side_x, side_y, shelf_height * 0.7)
            )
            sconce = bpy.context.active_object
            sconce.name = f"Sconce_{lantern_idx}"
            sconce.data.color = (1.0, 0.8, 0.5)
            sconce.data.energy = 50
            sconce.data.shadow_soft_size = 0.2

            scene_collection.objects.unlink(sconce)
            coll_lighting.objects.link(sconce)
            lantern_idx += 1

    print(f"Created {lantern_idx} light sources")

    # ==========================================================================
    # SETUP WORLD/ENVIRONMENT
    # ==========================================================================

    world = bpy.data.worlds.new("Alexandria_World")
    bpy.context.scene.world = world
    world.use_nodes = True

    nodes = world.node_tree.nodes
    links = world.node_tree.links

    # Clear default nodes
    for node in nodes:
        nodes.remove(node)

    # Create environment setup
    output = nodes.new("ShaderNodeOutputWorld")
    background = nodes.new("ShaderNodeBackground")

    # Warm ambient fill (simulating indirect light from lanterns)
    background.inputs["Color"].default_value = (0.02, 0.015, 0.01, 1.0)
    background.inputs["Strength"].default_value = 0.3

    links.new(background.outputs["Background"], output.inputs["Surface"])

    output.location = (300, 0)
    background.location = (0, 0)

    # Optional: Add HDRI if available
    # hdri_path = Path(__file__).parent.parent.parent.parent / "library/lookdev/hdris/interior_warm_v001.hdr"
    # if hdri_path.exists():
    #     env_tex = nodes.new("ShaderNodeTexEnvironment")
    #     env_tex.image = bpy.data.images.load(str(hdri_path))
    #     links.new(env_tex.outputs["Color"], background.inputs["Color"])

    print("Environment configured")

    # ==========================================================================
    # SETUP CAMERA
    # ==========================================================================

    camera_data = bpy.data.cameras.new("HeroCamera")
    camera_obj = bpy.data.objects.new("HeroCamera", camera_data)
    scene_collection.objects.link(camera_obj)

    # Position at eye level, start of corridor
    camera_obj.location = (0, -corridor_length/2 + 2, 1.7)
    camera_obj.rotation_euler = (math.radians(90), 0, 0)  # Look down corridor

    camera_data.lens = 28  # Slightly wide for epic feel
    camera_data.clip_start = 0.1
    camera_data.clip_end = 100
    camera_data.dof.use_dof = True
    camera_data.dof.focus_distance = 15.0
    camera_data.dof.aperture_fstop = 2.8

    bpy.context.scene.camera = camera_obj

    print("Camera positioned")

    # ==========================================================================
    # CONFIGURE RENDER SETTINGS
    # ==========================================================================

    scene = bpy.context.scene

    # Use Cycles for quality
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"  # CPU only for determinism
    scene.cycles.seed = seed  # Fixed seed

    # Quality settings based on mode
    if render_quality == "final":
        scene.cycles.samples = 512
        scene.cycles.use_denoising = True
        scene.render.resolution_x = 1920
        scene.render.resolution_y = 1080
    else:  # preview
        scene.cycles.samples = 128
        scene.cycles.use_denoising = True
        scene.render.resolution_x = 1280
        scene.render.resolution_y = 720

    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False

    # Color management
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium Contrast"

    # Enable volumetrics for dust/fog
    scene.cycles.volume_step_rate = 1.0
    scene.cycles.volume_max_steps = 1024

    # Frame rate for video
    scene.render.fps = 24

    print(f"Render settings configured ({render_quality} quality)")

    # ==========================================================================
    # ADD VOLUMETRIC DUST (OPTIONAL)
    # ==========================================================================

    # Create a volume cube for atmospheric dust
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, ceiling_height/2))
    volume_cube = bpy.context.active_object
    volume_cube.name = "Atmosphere_Volume"
    volume_cube.scale = (corridor_width/2, corridor_length/2, ceiling_height/2)
    bpy.ops.object.transform_apply(scale=True)

    # Volume material
    vol_mat = bpy.data.materials.new("Atmosphere_Volume_Mat")
    vol_mat.use_nodes = True
    vol_nodes = vol_mat.node_tree.nodes
    vol_links = vol_mat.node_tree.links

    # Clear and create volume scatter
    for node in vol_nodes:
        vol_nodes.remove(node)

    output = vol_nodes.new("ShaderNodeOutputMaterial")
    volume_scatter = vol_nodes.new("ShaderNodeVolumePrincipled")

    volume_scatter.inputs["Color"].default_value = (1.0, 0.95, 0.85, 1.0)
    volume_scatter.inputs["Density"].default_value = 0.005  # Very subtle
    volume_scatter.inputs["Anisotropy"].default_value = 0.3  # Forward scattering

    vol_links.new(volume_scatter.outputs["Volume"], output.inputs["Volume"])

    output.location = (300, 0)
    volume_scatter.location = (0, 0)

    volume_cube.data.materials.append(vol_mat)

    scene_collection.objects.unlink(volume_cube)
    coll_details.objects.link(volume_cube)

    print("Volumetric atmosphere added")

    # ==========================================================================
    # SAVE SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "alexandria_scene.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(output_blend))

    # Collect metadata
    total_objects = len(bpy.data.objects)
    total_meshes = len(bpy.data.meshes)
    total_materials = len(bpy.data.materials)
    total_lights = len([o for o in bpy.data.objects if o.type == 'LIGHT'])

    metadata = {
        "corridor_length": corridor_length,
        "corridor_width": corridor_width,
        "ceiling_height": ceiling_height,
        "num_shelf_bays": num_shelf_bays,
        "total_objects": total_objects,
        "total_meshes": total_meshes,
        "total_materials": total_materials,
        "total_lights": total_lights,
        "render_quality": render_quality,
        "cycles_samples": scene.cycles.samples,
        "resolution": f"{scene.render.resolution_x}x{scene.render.resolution_y}",
    }

    print(f"Alexandria scene setup complete")
    print(f"  Objects: {total_objects}")
    print(f"  Meshes: {total_meshes}")
    print(f"  Materials: {total_materials}")
    print(f"  Lights: {total_lights}")

    return {
        "success": True,
        "outputs": [str(output_blend)],
        "metadata": metadata,
        "errors": [],
    }


# ==========================================================================
# STANDALONE EXECUTION (for testing outside fab pipeline)
# ==========================================================================

if __name__ == "__main__":
    """Run standalone in Blender for testing."""
    from pathlib import Path
    import tempfile

    # Create temp output directory
    with tempfile.TemporaryDirectory() as tmpdir:
        result = execute(
            run_dir=Path(tmpdir),
            stage_dir=Path(tmpdir) / "scene",
            inputs={},
            params={
                "scene": {
                    "corridor_length": 40.0,
                    "corridor_width": 8.0,
                    "ceiling_height": 12.0,
                    "shelf_height": 10.0,
                    "num_shelf_bays": 8,
                    "render_quality": "preview",
                }
            },
            manifest={"determinism": {"seed": 42}},
        )

        print(f"\nResult: {result['success']}")
        print(f"Output: {result['outputs']}")
        if result['errors']:
            print(f"Errors: {result['errors']}")
