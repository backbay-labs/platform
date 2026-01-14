"""
Generate Stage - Create Gothic architectural kit pieces.

This stage generates procedural Gothic architectural elements:
- Clustered piers with bases and capitals
- Ribbed vault segments
- Lancet windows with tracery
- Buttresses with proper profiles
- Arcade arches with moldings

Based on gothic_kit_generator.py from the original pipeline.
"""

from pathlib import Path
from typing import Any, Dict, Mapping
import sys


def _ensure_collection(bpy, name: str):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def _link_exclusive(obj, target_col):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    target_col.objects.link(obj)


def _import_glb_as_mesh(bpy, *, filepath: Path, name: str, target_col):
    if not filepath.exists():
        raise FileNotFoundError(str(filepath))

    before_names = {obj.name for obj in bpy.data.objects}
    bpy.ops.import_scene.gltf(filepath=str(filepath))
    imported = [obj for obj in bpy.data.objects if obj.name not in before_names]

    mesh_objs = [obj for obj in imported if obj.type == "MESH"]
    non_mesh = [obj for obj in imported if obj.type != "MESH"]

    # Remove non-mesh helpers.
    for obj in non_mesh:
        bpy.data.objects.remove(obj, do_unlink=True)

    if not mesh_objs:
        raise RuntimeError(f"No mesh objects imported from {filepath.name}")

    # Join into a single mesh if needed.
    if len(mesh_objs) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in mesh_objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objs[0]
        bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
    else:
        merged = mesh_objs[0]

    merged.name = name
    if merged.data:
        merged.data.name = f"{name}_mesh"

    bpy.ops.object.select_all(action="DESELECT")
    merged.select_set(True)
    bpy.context.view_layer.objects.active = merged
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    _link_exclusive(merged, target_col)
    return merged


def _create_box_mesh(
    bpy,
    *,
    name: str,
    size_xyz: tuple[float, float, float],
    base_at_z0: bool = True,
):
    import bmesh
    from mathutils import Vector

    sx, sy, sz = size_xyz
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
    if base_at_z0:
        bmesh.ops.translate(bm, vec=Vector((0.0, 0.0, sz * 0.5)), verts=bm.verts)

    mesh = bpy.data.meshes.new(f"{name}_mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    return obj


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the generate stage."""

    errors = []
    metadata = {}

    try:
        import bpy
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # ==========================================================================
    # 1. LOAD PREPARED SCENE
    # ==========================================================================

    prepare_dir = inputs.get("prepare")
    if not prepare_dir:
        errors.append("Missing 'prepare' stage input")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }

    prepared_blend = prepare_dir / "prepared.blend"
    if not prepared_blend.exists():
        errors.append(f"Prepared blend file not found: {prepared_blend}")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }

    # Open the prepared scene
    bpy.ops.wm.open_mainfile(filepath=str(prepared_blend))

    # ==========================================================================
    # 2. INJECT DETERMINISM
    # ==========================================================================

    seed = manifest.get("determinism", {}).get("seed", 42)
    import random

    random.seed(seed)

    if hasattr(bpy.context.scene, "cycles"):
        bpy.context.scene.cycles.seed = seed

    # ==========================================================================
    # 3. IMPORT AND RUN GOTHIC KIT GENERATOR
    # ==========================================================================

    # Add the world-local blender lib directory to path for imports
    lib_dir = Path(__file__).resolve().parents[1] / "lib"
    repo_root = Path(__file__).resolve().parents[5]

    if str(lib_dir) not in sys.path:
        sys.path.insert(0, str(lib_dir))

    try:
        # Import the gothic kit generator module
        import gothic_kit_generator as kit
        import importlib

        importlib.reload(kit)  # Ensure fresh import

        # Generate all kit pieces
        print("Generating Gothic architectural kit pieces...")
        kit.generate_all_pieces()

        metadata["kit_generator"] = "gothic_kit_generator.py"
        metadata["pieces_generated"] = True

        # ------------------------------------------------------------------
        # Add gameplay-ready kit assets (walls + furniture) into OL_Assets.
        # ------------------------------------------------------------------
        assets_col = bpy.data.collections.get("OL_Assets")
        if assets_col is None:
            assets_col = _ensure_collection(bpy, "OL_Assets")

        bay = float(params.get("layout", {}).get("bay_size_m") or 6.0)
        wall_thickness = 0.6
        lower_wall_h = 8.0  # matches CLERESTORY_BASE in sverchok_layout_v2
        upper_wall_h = 6.0  # matches VAULT_CREST(14) - CLERESTORY_BASE(8)

        wall = _create_box_mesh(
            bpy,
            name="GK_WallSegment",
            size_xyz=(bay, wall_thickness, lower_wall_h),
            base_at_z0=True,
        )
        _link_exclusive(wall, assets_col)

        clerestory = _create_box_mesh(
            bpy,
            name="GK_ClerestoryWallSegment",
            size_xyz=(bay, wall_thickness, upper_wall_h),
            base_at_z0=True,
        )
        _link_exclusive(clerestory, assets_col)

        # Import furniture meshes used by bake_gothic_v2 KIT_MAPPING.
        desk = _import_glb_as_mesh(
            bpy,
            filepath=repo_root
            / "fab/meshes/meshes/furniture/wooden_table/wooden_table.glb",
            name="ol_desk",
            target_col=assets_col,
        )
        chair = _import_glb_as_mesh(
            bpy,
            filepath=repo_root
            / "fab/meshes/meshes/furniture/wooden_chair/wooden_chair.glb",
            name="ol_chair",
            target_col=assets_col,
        )
        book_stack = _import_glb_as_mesh(
            bpy,
            filepath=repo_root / "fab/meshes/meshes/props/book_stack/book_stack.glb",
            name="ol_book_stack",
            target_col=assets_col,
        )
        lantern = _import_glb_as_mesh(
            bpy,
            filepath=repo_root / "fab/meshes/meshes/props/lantern/lantern.glb",
            name="ol_lantern",
            target_col=assets_col,
        )
        bookshelf = _import_glb_as_mesh(
            bpy,
            filepath=repo_root / "fab/outora-library/realm_assets/furniture/bookshelf.glb",
            name="ol_bookshelf",
            target_col=assets_col,
        )
        bench = _import_glb_as_mesh(
            bpy,
            filepath=repo_root / "fab/outora-library/realm_assets/furniture/bench.glb",
            name="ol_bench",
            target_col=assets_col,
        )

        # Kenney stairs asset (used as service stairs fallback).
        stairs_corner = _import_glb_as_mesh(
            bpy,
            filepath=repo_root
            / "fab/vault/godot/templates/fab_game_template/project/addons/cogito/Assets/Models/Kenney/Furniture/GLTF format/stairsCorner.glb",
            name="GIK_CornerStair1",
            target_col=assets_col,
        )

        # A simple chandelier proxy (scaled lantern).
        chandelier = lantern.copy()
        chandelier.data = lantern.data.copy()
        chandelier.name = "ol_chandelier"
        if chandelier.data:
            chandelier.data.name = "ol_chandelier_mesh"
        chandelier.scale = (2.0, 2.0, 2.0)
        _link_exclusive(chandelier, assets_col)
        bpy.ops.object.select_all(action="DESELECT")
        chandelier.select_set(True)
        bpy.context.view_layer.objects.active = chandelier
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        # Create a study pod template as a single baked mesh (desk + chair + books + lamp + divider).
        import math

        def _duplicate(src):
            obj = src.copy()
            obj.data = src.data.copy()
            return obj

        parts = []
        desk_p = _duplicate(desk)
        desk_p.location = (0.0, 0.0, 0.0)
        desk_p.rotation_euler = (0.0, 0.0, 0.0)
        parts.append(desk_p)

        chair_p = _duplicate(chair)
        chair_p.location = (0.0, -1.1, 0.0)
        chair_p.rotation_euler = (0.0, 0.0, math.pi)
        parts.append(chair_p)

        books_p = _duplicate(book_stack)
        books_p.location = (0.35, 0.2, 0.9)
        parts.append(books_p)

        lamp_p = _duplicate(lantern)
        lamp_p.location = (-0.35, 0.2, 0.95)
        lamp_p.scale = (0.6, 0.6, 0.6)
        parts.append(lamp_p)

        divider = _create_box_mesh(
            bpy,
            name="StudyPod_Divider_TMP",
            size_xyz=(1.8, 0.08, 1.6),
            base_at_z0=True,
        )
        divider.location = (0.0, 1.2, 0.0)
        parts.append(divider)

        for obj in parts:
            assets_col.objects.link(obj)

        bpy.ops.object.select_all(action="DESELECT")
        for obj in parts:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = desk_p
        bpy.ops.object.join()
        pod = bpy.context.view_layer.objects.active
        pod.name = "StudyPod_Template"
        if pod.data:
            pod.data.name = "StudyPod_Template_mesh"
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        # Shelf wall / reading alcove sources.
        shelf_wall = _duplicate(bookshelf)
        shelf_wall.name = "ol_shelf_wall"
        shelf_wall.data.name = "ol_shelf_wall_mesh"
        shelf_wall.scale = (1.4, 1.4, 1.4)
        _link_exclusive(shelf_wall, assets_col)
        bpy.ops.object.select_all(action="DESELECT")
        shelf_wall.select_set(True)
        bpy.context.view_layer.objects.active = shelf_wall
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        alcove = _duplicate(bench)
        alcove.name = "ol_reading_alcove"
        alcove.data.name = "ol_reading_alcove_mesh"
        _link_exclusive(alcove, assets_col)
        bpy.ops.object.select_all(action="DESELECT")
        alcove.select_set(True)
        bpy.context.view_layer.objects.active = alcove
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        # Ensure stairs are in world scale (Kenney assets are usually small).
        stairs_corner.scale = (3.0, 3.0, 3.0)
        bpy.ops.object.select_all(action="DESELECT")
        stairs_corner.select_set(True)
        bpy.context.view_layer.objects.active = stairs_corner
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        metadata["extra_assets_imported"] = True

    except Exception as e:
        errors.append(f"Failed to generate kit pieces: {e}")
        import traceback

        errors.append(traceback.format_exc())

    # ==========================================================================
    # 4. COUNT GENERATED OBJECTS
    # ==========================================================================

    # Count objects in the OL_Assets collection (where kit pieces are stored)
    kit_collection = bpy.data.collections.get("OL_Assets")
    if kit_collection:
        piece_count = len(kit_collection.objects)
        metadata["kit_piece_count"] = piece_count
        print(f"Generated {piece_count} kit pieces")
    else:
        metadata["kit_piece_count"] = 0
        print("⚠ OL_Assets collection not found")

    # ==========================================================================
    # 5. SAVE GENERATED SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    output_blend = stage_dir / "kit_pieces.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(output_blend))

    outputs = [str(output_blend)]

    # ==========================================================================
    # RETURN
    # ==========================================================================

    success = len(errors) == 0

    result = {
        "success": success,
        "outputs": outputs,
        "metadata": metadata,
        "errors": errors,
    }

    if success:
        print(f"✓ Generate stage complete: {metadata.get('kit_piece_count', 0)} pieces")
    else:
        print(f"✗ Generate stage failed with {len(errors)} error(s)")

    return result
