"""
Bake Stage - Instance Gothic layout from Sverchok output.

This stage:
1. Runs the Sverchok layout generator (sverchok_layout_v2.py)
2. Instances kit pieces at layout positions
3. Applies transformations and hierarchy
4. Bakes the final layout

Based on bake_gothic_v2.py from the original pipeline.
"""

from pathlib import Path
from typing import Any, Dict, Mapping
import sys


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the bake stage."""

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
    # 1. LOAD GENERATED SCENE
    # ==========================================================================

    generate_dir = inputs.get("generate")
    if not generate_dir:
        errors.append("Missing 'generate' stage input")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }

    generated_blend = generate_dir / "kit_pieces.blend"
    if not generated_blend.exists():
        errors.append(f"Generated blend file not found: {generated_blend}")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }

    # Open the generated scene
    bpy.ops.wm.open_mainfile(filepath=str(generated_blend))

    # ==========================================================================
    # 2. INJECT DETERMINISM
    # ==========================================================================

    seed = manifest.get("determinism", {}).get("seed", 42)
    import random

    random.seed(seed)

    if hasattr(bpy.context.scene, "cycles"):
        bpy.context.scene.cycles.seed = seed

    # ==========================================================================
    # 3. GET PARAMETERS
    # ==========================================================================

    bake_mode = params.get("bake", {}).get("mode", "all")
    complexity = params.get("layout", {}).get("complexity", "medium")

    metadata["bake_mode"] = bake_mode
    metadata["complexity"] = complexity

    # ==========================================================================
    # 4. IMPORT AND RUN LAYOUT BAKING
    # ==========================================================================

    # Add the world-local blender lib directory to path
    lib_dir = Path(__file__).resolve().parents[1] / "lib"

    if str(lib_dir) not in sys.path:
        sys.path.insert(0, str(lib_dir))

    try:
        # Import the bake module
        import bake_gothic_v2 as bake
        import importlib

        importlib.reload(bake)

        def _is_asset_obj(obj: "bpy.types.Object") -> bool:
            try:
                return any(col.name == "OL_Assets" for col in obj.users_collection)
            except Exception:
                return False

        def _purge_non_asset_meshes(*, keep_object_names: set[str]) -> int:
            """
            Remove placeholder/template meshes so the baked scene doesn't contain
            overlapping geometry (common cause of floor z-fighting in Godot).
            """
            removed = 0
            for obj in list(bpy.data.objects):
                if obj.type != "MESH":
                    continue
                if obj.name in keep_object_names:
                    continue
                if _is_asset_obj(obj):
                    continue
                bpy.data.objects.remove(obj, do_unlink=True)
                removed += 1
            return removed

        keep_names: set[str] = set()
        try:
            mapping = getattr(bake, "KIT_MAPPING", {}) or {}
            if isinstance(mapping, dict):
                for cfg in mapping.values():
                    if not isinstance(cfg, dict):
                        continue
                    for key in ("source", "fallback"):
                        value = cfg.get(key)
                        if isinstance(value, str) and value:
                            keep_names.add(value)
        except Exception:
            keep_names = set()

        removed = _purge_non_asset_meshes(keep_object_names=keep_names)
        metadata["purged_template_meshes"] = removed
        if removed:
            print(f"Purged {removed} non-asset mesh objects before baking")

        # Run the baking process
        print(f"Baking Gothic layout (mode={bake_mode}, complexity={complexity})...")

        # The bake module expects to find the OL_Assets collection
        kit_collection = bpy.data.collections.get("OL_Assets")
        if not kit_collection:
            errors.append("OL_Assets collection not found - kit pieces missing")
            return {
                "success": False,
                "outputs": [],
                "metadata": metadata,
                "errors": errors,
            }

        # Run the main baking function
        bake.bake_all()

        metadata["bake_completed"] = True

        def _world_bounds(obj) -> tuple[float, float, float, float, float, float]:
            from mathutils import Vector

            coords = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
            min_x = min(v.x for v in coords)
            min_y = min(v.y for v in coords)
            min_z = min(v.z for v in coords)
            max_x = max(v.x for v in coords)
            max_y = max(v.y for v in coords)
            max_z = max(v.z for v in coords)
            return min_x, min_y, min_z, max_x, max_y, max_z

        def _collect_floor_objects() -> list["bpy.types.Object"]:
            floors: list["bpy.types.Object"] = []
            for obj in bpy.data.objects:
                if obj.type != "MESH":
                    continue
                name = obj.name.lower()
                if name.startswith("ground_floor_") or name.startswith("mezzanine_floor_"):
                    floors.append(obj)
            return floors

        def _snap_to_floor(
            *,
            targets: list["bpy.types.Object"],
            floors: list["bpy.types.Object"],
            max_distance_m: float = 50.0,
        ) -> tuple[int, int]:
            """
            Snap target objects down onto the nearest floor surface.

            Returns:
              (snapped_count, culled_count)
            """
            from mathutils import Vector
            from mathutils.bvhtree import BVHTree

            if not targets or not floors:
                return 0, 0

            depsgraph = bpy.context.evaluated_depsgraph_get()
            floor_bvhs: list[tuple["bpy.types.Object", BVHTree, "Matrix"]] = []
            for floor in floors:
                try:
                    bvh = BVHTree.FromObject(floor, depsgraph)
                except Exception:
                    continue
                if bvh is not None:
                    try:
                        inv = floor.matrix_world.inverted()
                    except Exception:
                        continue
                    floor_bvhs.append((floor, bvh, inv))

            snapped = 0
            culled = 0

            for obj in targets:
                if obj.type != "MESH":
                    continue

                origin = Vector(obj.matrix_world.translation)
                ray_origin = origin + Vector((0.0, 0.0, 10.0))
                ray_dir = Vector((0.0, 0.0, -1.0))

                best_loc = None
                best_dist = None
                for floor_obj, bvh, inv in floor_bvhs:
                    # BVHTree.FromObject builds the tree in the object's local space.
                    # Convert our world-space ray into the floor object's local space,
                    # then convert the hit back to world space for snapping.
                    local_origin = inv @ ray_origin
                    local_dir = (inv.to_3x3() @ ray_dir).normalized()

                    loc, _normal, _index, _dist = bvh.ray_cast(
                        local_origin, local_dir, max_distance_m + 10.0
                    )
                    if loc is None:
                        continue

                    hit_world = floor_obj.matrix_world @ loc
                    dist_world = (hit_world - ray_origin).length
                    if best_dist is None or dist_world < best_dist:
                        best_dist = dist_world
                        best_loc = hit_world

                if best_loc is None:
                    # If we can't find a supporting floor, remove the object to
                    # avoid floating props (looks broken in playtests).
                    bpy.data.objects.remove(obj, do_unlink=True)
                    culled += 1
                    continue

                _min_x, _min_y, min_z, _max_x, _max_y, _max_z = _world_bounds(obj)
                delta = float(best_loc.z) - float(min_z)
                if abs(delta) > 1e-4:
                    obj.location.z += delta + 0.01  # tiny lift to avoid z-fight
                    snapped += 1

            return snapped, culled

        floors = _collect_floor_objects()
        metadata["floor_objects"] = len(floors)

        # Snap known trouble categories: stairs + furniture clusters.
        target_prefixes = (
            "grand_stairs_",
            "spiral_stairs_",
            "study_pod_positions_",
            "shelf_wall_positions_",
            "reading_alcove_positions_",
        )
        targets = [
            obj
            for obj in list(bpy.data.objects)
            if obj.type == "MESH"
            and any(obj.name.lower().startswith(p) for p in target_prefixes)
        ]

        snapped, culled = _snap_to_floor(targets=targets, floors=floors)
        metadata["snapped_objects"] = snapped
        metadata["culled_floating_objects"] = culled
        if snapped or culled:
            print(f"Post-bake snap: snapped={snapped}, culled={culled}")

        def _ensure_collection(name: str) -> "bpy.types.Collection":
            col = bpy.data.collections.get(name)
            if col is None:
                col = bpy.data.collections.new(name)
                bpy.context.scene.collection.children.link(col)
            return col

        def _link_exclusive(obj: "bpy.types.Object", col: "bpy.types.Collection") -> None:
            for existing in list(obj.users_collection):
                existing.objects.unlink(obj)
            col.objects.link(obj)

        def _add_environment_shell(*, floor_objs: list["bpy.types.Object"]) -> dict[str, Any]:
            """
            Add lightweight environment geometry so the level doesn't render into a black void:
            - A large exterior ground plane
            - A ceiling slab above the highest interior geometry
            """
            import bmesh
            from mathutils import Vector

            if not floor_objs:
                return {}

            env_col = _ensure_collection("OL_Environment")

            # Compute bounds from floors (these are stable and cover the playable footprint).
            min_x = min_y = min_z = float("inf")
            max_x = max_y = max_z = float("-inf")
            for obj in floor_objs:
                bx0, by0, bz0, bx1, by1, bz1 = _world_bounds(obj)
                min_x = min(min_x, bx0)
                min_y = min(min_y, by0)
                min_z = min(min_z, bz0)
                max_x = max(max_x, bx1)
                max_y = max(max_y, by1)
                max_z = max(max_z, bz1)

            span_x = max_x - min_x
            span_y = max_y - min_y
            center_x = (min_x + max_x) * 0.5
            center_y = (min_y + max_y) * 0.5

            # Ground plane.
            ground_margin = 30.0
            ground_z = float(min_z) - 0.15
            ground_mesh = bpy.data.meshes.new("ENV_GROUND_mesh")
            ground_obj = bpy.data.objects.new("ENV_GROUND", ground_mesh)
            _link_exclusive(ground_obj, env_col)

            bm = bmesh.new()
            bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
            bmesh.ops.scale(
                bm,
                vec=Vector(((span_x + ground_margin * 2.0) * 0.5, (span_y + ground_margin * 2.0) * 0.5, 1.0)),
                verts=bm.verts,
            )
            bmesh.ops.translate(bm, vec=Vector((center_x, center_y, ground_z)), verts=bm.verts)
            bm.to_mesh(ground_mesh)
            bm.free()

            # Ceiling slab above the tallest baked geometry (prevents "void above" shots).
            scene_meshes = [obj for obj in bpy.data.objects if obj.type == "MESH" and not obj.name.startswith("ENV_")]
            tallest = max((_world_bounds(obj)[5] for obj in scene_meshes), default=max_z)
            ceiling_z = float(tallest) + 0.6
            ceiling_thickness = 0.3

            ceil_mesh = bpy.data.meshes.new("ENV_CEILING_mesh")
            ceil_obj = bpy.data.objects.new("ENV_CEILING", ceil_mesh)
            _link_exclusive(ceil_obj, env_col)

            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(
                bm,
                vec=Vector(((span_x + ground_margin * 2.0) * 0.5, (span_y + ground_margin * 2.0) * 0.5, ceiling_thickness * 0.5)),
                verts=bm.verts,
            )
            bmesh.ops.translate(
                bm,
                vec=Vector((center_x, center_y, ceiling_z + ceiling_thickness * 0.5)),
                verts=bm.verts,
            )
            bm.to_mesh(ceil_mesh)
            bm.free()

            ground_obj.display_type = "WIRE"
            ceil_obj.display_type = "WIRE"
            return {
                "env_ground_span_m": [round(span_x + ground_margin * 2.0, 3), round(span_y + ground_margin * 2.0, 3)],
                "env_ground_z": round(ground_z, 3),
                "env_ceiling_z": round(ceiling_z, 3),
            }

        env_meta = _add_environment_shell(floor_objs=floors)
        if env_meta:
            metadata.update(env_meta)

    except Exception as e:
        errors.append(f"Failed to bake layout: {e}")
        import traceback

        errors.append(traceback.format_exc())
        return {
            "success": False,
            "outputs": [],
            "metadata": metadata,
            "errors": errors,
        }

    # ==========================================================================
    # 5. COUNT BAKED OBJECTS
    # ==========================================================================

    # Count objects in the scene after baking
    total_objects = len(bpy.data.objects)
    metadata["total_objects"] = total_objects

    # Count mesh objects specifically
    mesh_objects = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    metadata["mesh_objects"] = len(mesh_objects)

    # Calculate total vertex count
    total_vertices = sum(len(obj.data.vertices) for obj in mesh_objects)
    metadata["total_vertices"] = total_vertices

    print(f"Baked scene: {total_objects} objects, {total_vertices:,} vertices")

    # ==========================================================================
    # 6. SAVE BAKED SCENE
    # ==========================================================================

    # Save to world directory (not stage directory) as this is a key milestone
    world_dir = run_dir / "world"
    world_dir.mkdir(parents=True, exist_ok=True)
    output_blend = world_dir / "outora_library_baked.blend"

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
        print(
            f"✓ Bake stage complete: {total_objects} objects, {total_vertices:,} vertices"
        )
    else:
        print(f"✗ Bake stage failed with {len(errors)} error(s)")

    return result
