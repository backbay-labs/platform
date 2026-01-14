"""
Export Stage - Export GLB files for Godot and web viewers.

This stage:
1. Exports the full library as a single GLB
2. Exports sectioned GLBs for streaming
3. Applies Draco compression
4. Validates export for Godot contract compliance

Based on export_fab_game_glb.py from the original pipeline.
"""

import json
import math
from pathlib import Path
from typing import Any, Dict, Mapping
import sys

WATER_SURFACE_PREFIXES = ("WATER_SURFACE_", "WATER_SURFACE")
WATER_VOLUME_PREFIXES = ("WATER_VOLUME_", "WATER_VOLUME")
WATER_HINTS = ("water", "stream", "river", "lake")


def _water_id_from_name(name: str, prefixes: tuple[str, ...]) -> str:
    lower = name.lower()
    for prefix in prefixes:
        if lower.startswith(prefix.lower()):
            trimmed = name[len(prefix):]
            return trimmed or name
    return name


def _is_water_surface(obj) -> bool:
    if obj.type != "MESH":
        return False
    name_lower = obj.name.lower()
    if any(name_lower.startswith(prefix.lower()) for prefix in WATER_SURFACE_PREFIXES):
        return True
    if any(hint in name_lower for hint in WATER_HINTS):
        return True
    for mat in getattr(obj.data, "materials", []):
        if mat and "water" in mat.name.lower():
            return True
    return False


def _is_water_volume(obj) -> bool:
    if obj.type != "MESH":
        return False
    name_lower = obj.name.lower()
    return any(name_lower.startswith(prefix.lower()) for prefix in WATER_VOLUME_PREFIXES)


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


def _object_center(obj) -> tuple[float, float, float]:
    min_x, min_y, min_z, max_x, max_y, max_z = _world_bounds(obj)
    return (
        (min_x + max_x) * 0.5,
        (min_y + max_y) * 0.5,
        (min_z + max_z) * 0.5,
    )


def _chunk_index(value: float, size: float) -> int:
    return int(math.floor(value / size))


def _chunk_id(ix: int, iy: int) -> str:
    return f"section_x{ix}_y{iy}"


def _tier_from_bounds(min_z: float, max_z: float) -> str:
    mid = (min_z + max_z) * 0.5
    if mid < 6.0:
        return "tier_1"
    if mid < 12.0:
        return "tier_2"
    return "tier_3"


def _export_water_assets(bpy, world_dir: Path, draco_compression: bool) -> tuple[list[str], dict[str, Any]]:
    outputs: list[str] = []
    metadata: dict[str, Any] = {}

    surfaces = [obj for obj in bpy.context.view_layer.objects if _is_water_surface(obj)]
    volumes = [obj for obj in bpy.context.view_layer.objects if _is_water_volume(obj)]

    surface_id_map = {
        _water_id_from_name(obj.name, WATER_SURFACE_PREFIXES).lower(): obj for obj in surfaces
    }

    water_glb = world_dir / "water_surfaces.glb"
    empty_obj = None
    bpy.ops.object.select_all(action="DESELECT")
    try:
        if surfaces:
            for obj in surfaces:
                obj.select_set(True)
        else:
            bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0.0, 0.0, 0.0))
            empty_obj = bpy.context.active_object
            empty_obj.name = "WATER_SURFACES_EMPTY"
            empty_obj.select_set(True)

        bpy.ops.export_scene.gltf(
            filepath=str(water_glb),
            export_format="GLB",
            use_selection=True,
            export_materials="EXPORT",
            export_lights=False,
            export_cameras=False,
            export_draco_mesh_compression_enable=draco_compression,
            export_draco_mesh_compression_level=6 if draco_compression else 0,
            export_apply=True,
        )
    finally:
        if empty_obj is not None:
            bpy.data.objects.remove(empty_obj, do_unlink=True)
    outputs.append(str(water_glb))

    bodies: list[dict[str, Any]] = []
    source = "volume_objects" if volumes else "surface_bounds"
    volume_sources = volumes if volumes else surfaces
    for obj in volume_sources:
        min_x, min_y, min_z, max_x, max_y, max_z = _world_bounds(obj)
        if not volumes:
            min_z -= 2.0
        water_id = _water_id_from_name(
            obj.name, WATER_VOLUME_PREFIXES if volumes else WATER_SURFACE_PREFIXES
        ).lower()
        entry: dict[str, Any] = {
            "id": water_id,
            "volume_type": "box",
            "bounds_m": [
                round(min_x, 4),
                round(min_y, 4),
                round(min_z, 4),
                round(max_x, 4),
                round(max_y, 4),
                round(max_z, 4),
            ],
        }
        surface_obj = surface_id_map.get(water_id)
        if surface_obj:
            entry["surface_mesh_ref"] = f"water_surfaces.glb#{surface_obj.name}"
        bodies.append(entry)

    water_json = world_dir / "water_volumes.json"
    payload = {"version": "1.0", "source": source if bodies else "none", "bodies": bodies}
    water_json.write_text(json.dumps(payload, indent=2))
    outputs.append(str(water_json))

    metadata["water_surface_count"] = len(surfaces)
    metadata["water_volume_count"] = len(bodies)
    metadata["water_volume_source"] = source if bodies else "none"

    return outputs, metadata


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the export stage."""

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

    # Load lighting scene (final scene state)
    lighting_dir = inputs.get("lighting")
    if not lighting_dir:
        errors.append("Missing 'lighting' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    lighting_blend = lighting_dir / "lighting_setup.blend"
    if not lighting_blend.exists():
        errors.append(f"Lighting blend file not found: {lighting_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(lighting_blend))

    def _ensure_auto_colliders() -> dict[str, Any]:
        """
        Create auto-generated collider meshes for key gameplay geometry.

        Godot does not generate collisions for arbitrary meshes by default; it looks for meshes
        with `COLLIDER_` prefixes (see marker contract). For reliable collision (and fewer gaps),
        these colliders are built from the *actual* mesh geometry (optionally simplified),
        rather than AABB cubes.
        """
        import bmesh
        from statistics import median

        meta: dict[str, Any] = {}

        bay_size_m = float(params.get("layout", {}).get("bay_size_m") or 6.0)
        if not math.isfinite(bay_size_m) or bay_size_m <= 0:
            bay_size_m = 6.0

        def _quantize(value: float, step: float) -> float:
            if step <= 0:
                return value
            return round(value / step) * step

        def _detect_floor_levels(floor_objs: list[Any]) -> list[float]:
            levels: set[float] = set()
            for obj in floor_objs:
                try:
                    min_z = float(_world_bounds(obj)[2])
                    max_z = float(_world_bounds(obj)[5])
                except Exception:
                    continue
                mid = (min_z + max_z) * 0.5
                if math.isfinite(mid):
                    levels.add(_quantize(mid, 0.25))
            if not levels:
                levels.add(0.0)
            return sorted(levels)

        # Target prefixes (match bake naming).
        include_groups = {
            "COLLIDER_FLOOR": (
                "proc_ground_floor",
                "proc_mezzanine_floor",
                "ground_floor_",
                "mezzanine_floor_",
                "floor_",
                "ol_floor",
                "ol_ground_floor",
                "ol_mezzanine_floor",
            ),
            "COLLIDER_STAIRS": (
                "grand_stairs_",
                "spiral_stairs_",
                "stairs_",
                "stair_",
                "gik_longstair",
                "proc_spiral_stairs",
            ),
            "COLLIDER_WALLS": (
                "main_piers_",
                "arcade_columns_",
                "buttresses_",
                "balustrades_",
                "exterior_walls_",
                "clerestory_walls_",
                "apse_walls_",
                "study_pod_positions_",
                "shelf_wall_positions_",
                "reading_alcove_positions_",
                "statue_positions_",
                "plinth_positions_",
            ),
        }

        def _mesh_bounds(obj) -> tuple[float, float, float]:
            min_x, min_y, min_z, max_x, max_y, max_z = _world_bounds(obj)
            return max_x - min_x, max_y - min_y, max_z - min_z

        def _is_tiny(obj) -> bool:
            sx, sy, sz = _mesh_bounds(obj)
            return sx < 0.05 and sy < 0.05 and sz < 0.05

        def _collect_candidates(prefixes: tuple[str, ...]) -> list[Any]:
            candidates: list[Any] = []
            for obj in bpy.context.view_layer.objects:
                if obj.type != "MESH":
                    continue
                name = obj.name
                if name.startswith(("COLLIDER_", "OL_COLLIDER_", "NAV_", "OL_NAV_")):
                    continue
                if _is_water_surface(obj) or _is_water_volume(obj):
                    continue
                lower = name.lower()
                if any(lower.startswith(p) for p in prefixes):
                    candidates.append(obj)
            return candidates

        candidates_by_group: dict[str, list[Any]] = {
            group: [] for group in include_groups
        }
        for group, prefixes in include_groups.items():
            candidates_by_group[group] = _collect_candidates(prefixes)

        # Fallback: stairs are sometimes named without the expected prefixes.
        if not candidates_by_group["COLLIDER_STAIRS"]:
            stair_fallback = [
                obj
                for obj in bpy.context.view_layer.objects
                if obj.type == "MESH"
                and "stair" in obj.name.lower()
                and not obj.name.startswith(("COLLIDER_", "OL_COLLIDER_", "NAV_", "OL_NAV_"))
            ]
            candidates_by_group["COLLIDER_STAIRS"] = stair_fallback

        meta["collider_candidate_count"] = sum(
            len(items) for items in candidates_by_group.values()
        )
        meta["collider_group_candidates"] = {
            group: len(items) for group, items in candidates_by_group.items()
        }
        if not any(candidates_by_group.values()):
            return meta

        coll_col = bpy.data.collections.get("OL_Colliders_Auto")
        if coll_col is None:
            coll_col = bpy.data.collections.new("OL_Colliders_Auto")
            bpy.context.scene.collection.children.link(coll_col)

        # Remove prior auto collider object if it exists.
        for existing_name in (
            "COLLIDER_AUTO_WORLD",
            "COLLIDER_BOUNDS",
            "COLLIDER_FLOOR_FILL",
            *candidates_by_group.keys(),
        ):
            existing = bpy.data.objects.get(existing_name)
            if existing is None:
                continue
            for col in list(existing.users_collection):
                col.objects.unlink(existing)
            bpy.data.objects.remove(existing, do_unlink=True)

        bpy.ops.object.mode_set(mode="OBJECT")

        def _grid_offsets_from_xy(points: list[tuple[float, float]]) -> tuple[float, float]:
            if not points:
                return 0.0, 0.0
            errors_x: list[float] = []
            errors_y: list[float] = []
            for cx, cy in points:
                if bay_size_m <= 0:
                    continue
                ix = round(cx / bay_size_m)
                iy = round(cy / bay_size_m)
                errors_x.append(cx - ix * bay_size_m)
                errors_y.append(cy - iy * bay_size_m)
            if not errors_x or not errors_y:
                return 0.0, 0.0
            return float(median(errors_x)), float(median(errors_y))

        def _grid_offsets(objs: list[Any]) -> tuple[float, float]:
            centers = [_object_center(obj) for obj in objs]
            return _grid_offsets_from_xy([(cx, cy) for cx, cy, _ in centers] if centers else [])

        def _spawn_floor_safety_colliders_from_floor_mesh(
            *,
            floor_collider_obj: Any,
            floor_levels: list[float],
            floor_level_tol: float,
            wall_height_m: float = 2.2,
            wall_thickness_m: float = 0.25,
            overlap_m: float = 0.15,
            fill_thickness_m: float = 0.25,
            fill_overlap_m: float = 0.1,
            fill_below_surface_m: float = 0.08,
        ) -> dict[str, Any] | None:
            """
            Add safety colliders derived from `COLLIDER_FLOOR`:

            - `COLLIDER_BOUNDS`: thin edge walls around occupied grid cells
            - `COLLIDER_FLOOR_FILL`: thin slabs that fill whole grid cells slightly below the
              existing floor surface, preventing "fall-through" when the floor mesh has holes
              inside a bay.

            We bin the generated `COLLIDER_FLOOR` faces into the world grid (bay_size_m) and
            create simple collision geometry that is stable for gameplay and automated playtests.
            """

            if floor_collider_obj is None or getattr(floor_collider_obj, "type", None) != "MESH":
                return None

            try:
                from mathutils import Matrix, Vector
            except Exception:
                return None

            mesh_src = getattr(floor_collider_obj, "data", None)
            if mesh_src is None:
                return None

            verts = getattr(mesh_src, "vertices", None)
            polys = getattr(mesh_src, "polygons", None)
            if verts is None or polys is None or len(polys) == 0:
                return None

            # Collect face centroids (world-space, since collider vertices are already baked).
            centroids: list[tuple[float, float, float, float]] = []
            for poly in polys:
                if poly.normal.z < 0.75:
                    continue
                vs = [verts[i].co for i in poly.vertices]
                if not vs:
                    continue
                cx = sum(v.x for v in vs) / len(vs)
                cy = sum(v.y for v in vs) / len(vs)
                cz = sum(v.z for v in vs) / len(vs)
                if floor_levels:
                    nearest = min(floor_levels, key=lambda level: abs(cz - level))
                    if abs(cz - nearest) > floor_level_tol:
                        continue
                else:
                    nearest = _quantize(cz, 0.25)
                centroids.append((cx, cy, cz, float(nearest)))

            if not centroids:
                return None

            offset_x, offset_y = _grid_offsets_from_xy([(x, y) for x, y, _, _ in centroids])

            def _cell_center(ix: int, iy: int) -> tuple[float, float]:
                return offset_x + ix * bay_size_m, offset_y + iy * bay_size_m

            x_samples_by_level: dict[float, list[float]] = {}
            y_samples_by_level: dict[float, list[float]] = {}
            z_samples_by_level: dict[float, list[float]] = {}
            for cx, cy, cz, level in centroids:
                x_samples_by_level.setdefault(level, []).append(float(cx))
                y_samples_by_level.setdefault(level, []).append(float(cy))
                z_samples_by_level.setdefault(level, []).append(float(cz))

            if not x_samples_by_level:
                return None

            safety: dict[str, Any] = {}

            # -----------------------------------------------------------------
            # Bounds (edge walls)
            # -----------------------------------------------------------------
            bounds_mesh = bpy.data.meshes.new("COLLIDER_BOUNDS_mesh")
            bounds_obj = bpy.data.objects.new("COLLIDER_BOUNDS", bounds_mesh)
            coll_col.objects.link(bounds_obj)

            bounds_bm = bmesh.new()
            seg_count = 0

            def _add_box(
                bm_ref: Any,
                *,
                center: tuple[float, float, float],
                size_xyz: tuple[float, float, float],
            ) -> None:
                res = bmesh.ops.create_cube(bm_ref, size=1.0)
                verts = res.get("verts", [])
                sx, sy, sz = size_xyz
                mat = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
                bmesh.ops.transform(bm_ref, verts=verts, matrix=mat)

            bounds_margin = float(overlap_m)
            for level, x_samples in x_samples_by_level.items():
                y_samples = y_samples_by_level.get(level) or []
                z_samples = z_samples_by_level.get(level) or []
                if not x_samples or not y_samples or not z_samples:
                    continue
                z_surface = float(median(z_samples))
                z_center = z_surface + wall_height_m * 0.5

                x_min = min(x_samples) - bounds_margin
                x_max = max(x_samples) + bounds_margin
                y_min = min(y_samples) - bounds_margin
                y_max = max(y_samples) + bounds_margin
                if x_max <= x_min or y_max <= y_min:
                    continue

                center_x = (x_min + x_max) * 0.5
                center_y = (y_min + y_max) * 0.5
                span_x = x_max - x_min
                span_y = y_max - y_min
                thickness = float(wall_thickness_m)
                height = float(wall_height_m)

                # Left / right walls
                _add_box(
                    bounds_bm,
                    center=(x_min - thickness * 0.5, center_y, z_center),
                    size_xyz=(thickness, span_y + thickness * 2.0, height),
                )
                _add_box(
                    bounds_bm,
                    center=(x_max + thickness * 0.5, center_y, z_center),
                    size_xyz=(thickness, span_y + thickness * 2.0, height),
                )
                # Bottom / top walls
                _add_box(
                    bounds_bm,
                    center=(center_x, y_min - thickness * 0.5, z_center),
                    size_xyz=(span_x + thickness * 2.0, thickness, height),
                )
                _add_box(
                    bounds_bm,
                    center=(center_x, y_max + thickness * 0.5, z_center),
                    size_xyz=(span_x + thickness * 2.0, thickness, height),
                )
                seg_count += 4

            if seg_count == 0:
                bpy.data.objects.remove(bounds_obj, do_unlink=True)
                bpy.data.meshes.remove(bounds_mesh, do_unlink=True)
                bounds_bm.free()
            else:
                if bounds_bm.verts:
                    bmesh.ops.remove_doubles(bounds_bm, verts=bounds_bm.verts, dist=0.001)

                bounds_bm.to_mesh(bounds_mesh)
                bounds_bm.free()

                try:
                    bounds_mesh.validate(clean_customdata=False)
                    bounds_mesh.update()
                except Exception:
                    pass

                bounds_obj.display_type = "WIRE"
                bounds_obj.hide_render = True

                safety["COLLIDER_BOUNDS"] = {
                    "segments": seg_count,
                    "collider_vertices": len(bounds_obj.data.vertices),
                    "collider_faces": len(bounds_obj.data.polygons),
                    "bay_size_m": bay_size_m,
                }

            # -----------------------------------------------------------------
            # Floor fill slabs
            # -----------------------------------------------------------------
            if fill_thickness_m > 0:
                fill_mesh = bpy.data.meshes.new("COLLIDER_FLOOR_FILL_mesh")
                fill_obj = bpy.data.objects.new("COLLIDER_FLOOR_FILL", fill_mesh)
                coll_col.objects.link(fill_obj)

                fill_bm = bmesh.new()
                slab_count = 0
                fill_margin = float(fill_overlap_m)
                for level, x_samples in x_samples_by_level.items():
                    y_samples = y_samples_by_level.get(level) or []
                    z_samples = z_samples_by_level.get(level) or []
                    if not x_samples or not y_samples or not z_samples:
                        continue

                    z_surface = float(median(z_samples))
                    top_z = z_surface - float(fill_below_surface_m)
                    z_center = top_z - float(fill_thickness_m) * 0.5

                    x_min = min(x_samples) - fill_margin
                    x_max = max(x_samples) + fill_margin
                    y_min = min(y_samples) - fill_margin
                    y_max = max(y_samples) + fill_margin
                    if x_max <= x_min or y_max <= y_min:
                        continue

                    center_x = (x_min + x_max) * 0.5
                    center_y = (y_min + y_max) * 0.5
                    span_x = x_max - x_min
                    span_y = y_max - y_min

                    _add_box(
                        fill_bm,
                        center=(center_x, center_y, z_center),
                        size_xyz=(span_x, span_y, float(fill_thickness_m)),
                    )
                    slab_count += 1

                if slab_count == 0:
                    bpy.data.objects.remove(fill_obj, do_unlink=True)
                    bpy.data.meshes.remove(fill_mesh, do_unlink=True)
                    fill_bm.free()
                else:
                    if fill_bm.verts:
                        bmesh.ops.remove_doubles(fill_bm, verts=fill_bm.verts, dist=0.001)

                    fill_bm.to_mesh(fill_mesh)
                    fill_bm.free()

                    try:
                        fill_mesh.validate(clean_customdata=False)
                        fill_mesh.update()
                    except Exception:
                        pass

                    fill_obj.display_type = "WIRE"
                    fill_obj.hide_render = True

                    safety["COLLIDER_FLOOR_FILL"] = {
                        "slabs": slab_count,
                        "collider_vertices": len(fill_obj.data.vertices),
                        "collider_faces": len(fill_obj.data.polygons),
                        "bay_size_m": bay_size_m,
                        "fill_below_surface_m": float(fill_below_surface_m),
                        "fill_thickness_m": float(fill_thickness_m),
                    }

            return safety or None

        def _combine_geometry(
            *,
            group_name: str,
            sources: list[Any],
            remove_doubles_dist: float = 0.01,
            decimate_ratio: float | None = None,
            face_filter: Any | None = None,
        ) -> dict[str, Any] | None:
            if not sources:
                return None

            mesh = bpy.data.meshes.new(f"{group_name}_mesh")
            collider_obj = bpy.data.objects.new(group_name, mesh)
            coll_col.objects.link(collider_obj)

            depsgraph = bpy.context.evaluated_depsgraph_get()
            bm = bmesh.new()

            skipped_tiny = 0
            merged_sources = 0
            for src in sources:
                if _is_tiny(src):
                    skipped_tiny += 1
                    continue

                src_eval = src.evaluated_get(depsgraph)
                mesh_eval = src_eval.to_mesh()
                if not mesh_eval:
                    continue

                bm_temp = bmesh.new()
                bm_temp.from_mesh(mesh_eval)

                # Bake world transform into vertices so collider_obj can stay identity.
                bmesh.ops.transform(bm_temp, matrix=src_eval.matrix_world, verts=bm_temp.verts)
                bm_temp.normal_update()

                vert_map: dict[Any, Any] = {}
                faces = bm_temp.faces if face_filter is None else [f for f in bm_temp.faces if face_filter(f)]
                for face in faces:
                    try:
                        bm.faces.new(
                            [
                                vert_map.setdefault(v, bm.verts.new(v.co))
                                for v in face.verts
                            ]
                        )
                    except ValueError:
                        # Duplicate / degenerate face.
                        pass

                bm_temp.free()
                src_eval.to_mesh_clear()
                merged_sources += 1

            if bm.verts and remove_doubles_dist > 0:
                bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=remove_doubles_dist)

            bm.to_mesh(mesh)
            bm.free()

            try:
                mesh.validate(clean_customdata=False)
                mesh.update()
            except Exception:
                pass

            collider_obj.display_type = "WIRE"
            collider_obj.hide_render = True

            if (
                decimate_ratio is not None
                and decimate_ratio > 0.0
                and decimate_ratio < 1.0
                and len(collider_obj.data.polygons) > 2000
            ):
                mod = collider_obj.modifiers.new(name="Decimate", type="DECIMATE")
                mod.ratio = float(decimate_ratio)
                mod.use_collapse_triangulate = True
                bpy.context.view_layer.objects.active = collider_obj
                bpy.ops.object.modifier_apply(modifier=mod.name)
                try:
                    collider_obj.data.validate(clean_customdata=False)
                    collider_obj.data.update()
                except Exception:
                    pass

            return {
                "source_count": len(sources),
                "sources_merged": merged_sources,
                "skipped_tiny": skipped_tiny,
                "collider_vertices": len(collider_obj.data.vertices),
                "collider_faces": len(collider_obj.data.polygons),
            }

        group_meta: dict[str, dict[str, Any]] = {}
        group_configs: dict[str, dict[str, Any]] = {
            # Floors are already low-poly; keep full fidelity.
            "COLLIDER_FLOOR": {"remove_doubles_dist": 0.01, "decimate_ratio": None},
            # Stairs can be higher poly; decimate a bit.
            "COLLIDER_STAIRS": {"remove_doubles_dist": 0.005, "decimate_ratio": 0.35},
            # Walls/columns can be heavy; decimate for physics performance.
            "COLLIDER_WALLS": {"remove_doubles_dist": 0.01, "decimate_ratio": 0.05},
        }

        floor_levels = _detect_floor_levels(candidates_by_group.get("COLLIDER_FLOOR", []))
        floor_level_tol = 0.35
        # Many structural meshes (e.g., exterior wall bases) are tessellated into small quads
        # that still form walkable surfaces. Keep a low threshold so we don't miss them and
        # accidentally leave collision holes.
        floor_face_min_area_m2 = 0.005

        def _is_walkable_floor_face(face) -> bool:
            # Include ground-level horizontal faces even when they belong to wall meshes
            # (e.g., exterior wall bases), to avoid holes where visible geometry has no collider.
            if face.normal.z < 0.75:
                return False
            try:
                if face.calc_area() < floor_face_min_area_m2:
                    return False
            except Exception:
                return False
            try:
                z = sum(v.co.z for v in face.verts) / max(len(face.verts), 1)
            except Exception:
                return False
            return any(abs(z - level) <= floor_level_tol for level in floor_levels)

        for group_name, candidates in candidates_by_group.items():
            cfg = group_configs.get(group_name, {})
            face_filter = None
            if group_name == "COLLIDER_FLOOR":
                # Floors frequently include walkable ledges baked into wall meshes.
                # Merge those horizontal surfaces into the floor collider so the player can't fall through.
                candidates = list({*candidates, *candidates_by_group.get("COLLIDER_WALLS", [])})
                face_filter = _is_walkable_floor_face
            info = _combine_geometry(
                group_name=group_name,
                sources=candidates,
                remove_doubles_dist=float(cfg.get("remove_doubles_dist", 0.01)),
                decimate_ratio=cfg.get("decimate_ratio"),
                face_filter=face_filter,
            )
            if info:
                group_meta[group_name] = info

        safety_colliders = _spawn_floor_safety_colliders_from_floor_mesh(
            floor_collider_obj=bpy.data.objects.get("COLLIDER_FLOOR"),
            floor_levels=floor_levels,
            floor_level_tol=floor_level_tol,
        )
        if safety_colliders:
            group_meta.update(safety_colliders)

        meta["collider_groups"] = group_meta
        return meta

    # Get export settings
    draco_compression = params.get("export", {}).get("draco_compression")
    if draco_compression is None:
        draco_compression = params.get("settings", {}).get("draco_compression", False)

    try:
        metadata.update(_ensure_auto_colliders())
        if metadata.get("collider_candidate_count"):
            group_meta = metadata.get("collider_groups", {})
            skipped_total = sum(
                int(entry.get("skipped_tiny", 0))
                for entry in group_meta.values()
                if isinstance(entry, dict)
            )
            group_summary = ", ".join(
                f"{name}={entry.get('collider_faces', 0)}f"
                for name, entry in group_meta.items()
                if isinstance(entry, dict)
            )
            print(
                "✓ Auto colliders:",
                f"candidates={metadata.get('collider_candidate_count')}",
                f"skipped_tiny={skipped_total}",
                f"groups=[{group_summary}]",
            )
    except Exception as exc:
        errors.append(f"Failed to generate auto colliders: {exc}")

    # Create output directories
    world_dir = run_dir / "world"
    sections_dir = world_dir / "sections"
    world_dir.mkdir(parents=True, exist_ok=True)
    sections_dir.mkdir(parents=True, exist_ok=True)

    outputs = []

    # ==========================================================================
    # 1. ADD GODOT CONTRACT MARKERS
    # ==========================================================================

    # Ensure SPAWN_PLAYER marker exists
    spawn_marker = bpy.data.objects.get("SPAWN_PLAYER")
    if not spawn_marker:
        # Create spawn marker at reasonable location (library entrance)
        bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 1.6))
        spawn_marker = bpy.context.active_object
        spawn_marker.name = "SPAWN_PLAYER"
        print("✓ Added SPAWN_PLAYER marker at origin")
    else:
        # If the marker is still at origin (default), shift it slightly into a more open bay
        # to avoid spawning inside dense structural geometry.
        try:
            x, y, z = spawn_marker.location
            if abs(x) < 0.25 and abs(y) < 0.25:
                spawn_marker.location = (5.0, 0.0, float(z))
                print("✓ Moved SPAWN_PLAYER marker to (5, 0, z) for safer spawn")
            else:
                print("✓ SPAWN_PLAYER marker already exists")
        except Exception:
            print("✓ SPAWN_PLAYER marker already exists")

    metadata["spawn_marker_added"] = True

    # ==========================================================================
    # 1b. ADD NPC SPAWN MARKERS
    # ==========================================================================

    npc_spawn_locations = [
        # (name, location, facing_direction_y)
        ("NPC_SPAWN_librarian", (5.0, 0.0, 0.0), 3.14),      # Near entrance
        ("NPC_SPAWN_scholar_01", (-12.0, 8.0, 0.0), 0.0),    # East reading alcove
        ("NPC_SPAWN_scholar_02", (-12.0, -8.0, 0.0), 0.0),   # West reading alcove
        ("NPC_SPAWN_student_01", (18.0, 6.0, 5.0), 1.57),    # Mezzanine study pod
        ("NPC_SPAWN_student_02", (18.0, -6.0, 5.0), -1.57),  # Mezzanine study pod
    ]

    npc_markers_added = 0
    for npc_name, location, rotation_z in npc_spawn_locations:
        if not bpy.data.objects.get(npc_name):
            bpy.ops.object.empty_add(type="PLAIN_AXES", location=location)
            npc_marker = bpy.context.active_object
            npc_marker.name = npc_name
            npc_marker.rotation_euler[2] = rotation_z
            npc_markers_added += 1

    if npc_markers_added > 0:
        print(f"✓ Added {npc_markers_added} NPC spawn markers")
    metadata["npc_spawn_markers"] = npc_markers_added

    # ==========================================================================
    # 1c. ADD WAYPOINT MARKERS FOR PATROL PATHS
    # ==========================================================================

    waypoint_locations = [
        # Librarian patrol path (around central hall)
        ("WAYPOINT_01", (5.0, 5.0, 0.0)),
        ("WAYPOINT_02", (5.0, -5.0, 0.0)),
        ("WAYPOINT_03", (-5.0, -5.0, 0.0)),
        ("WAYPOINT_04", (-5.0, 5.0, 0.0)),
    ]

    waypoints_added = 0
    for wp_name, location in waypoint_locations:
        if not bpy.data.objects.get(wp_name):
            bpy.ops.object.empty_add(type="SPHERE", location=location)
            wp_marker = bpy.context.active_object
            wp_marker.name = wp_name
            wp_marker.empty_display_size = 0.3
            waypoints_added += 1

    if waypoints_added > 0:
        print(f"✓ Added {waypoints_added} waypoint markers")
    metadata["waypoint_markers"] = waypoints_added

    # ==========================================================================
    # 2. EXPORT FULL LIBRARY GLB
    # ==========================================================================

    main_glb = world_dir / "outora_library.glb"

    print(f"Exporting full library to {main_glb.name}...")

    try:
        # Select all mesh objects and markers for export
        bpy.ops.object.select_all(action="DESELECT")

        # Marker prefixes to include (empties for spawns, meshes for nav/colliders)
        marker_prefixes = (
            "SPAWN_",
            "COLLIDER_", "OL_COLLIDER_",
            "TRIGGER_", "OL_TRIGGER_",
            "NAV_", "OL_NAV_",
            "NPC_SPAWN_", "OL_NPC_SPAWN_",
            "ITEM_SPAWN_", "OL_ITEM_SPAWN_",
            "AUDIO_ZONE_", "OL_AUDIO_ZONE_",
            "WAYPOINT_", "OL_WAYPOINT_",
            "INTERACT_", "OL_INTERACT_",
        )

        export_collections = ("OL_Gothic_Baked", "OL_Environment")
        export_meshes: set[Any] = set()
        for col_name in export_collections:
            col = bpy.data.collections.get(col_name)
            if col:
                export_meshes.update(o for o in col.all_objects if o.type == "MESH")

        for obj in bpy.context.view_layer.objects:
            # Include all mesh objects
            if obj.type == "MESH":
                # Export only the baked world + environment meshes, plus explicit marker meshes.
                # This avoids exporting template/source kit meshes (which commonly sit at origin and
                # caused "windows/panes on the floor" and z-fighting artifacts).
                is_marker_mesh = obj.name.startswith(
                    ("COLLIDER_", "OL_COLLIDER_", "NAV_", "OL_NAV_", "TRIGGER_", "OL_TRIGGER_")
                )

                if export_meshes:
                    if obj in export_meshes and not obj.name.startswith("proc_"):
                        obj.select_set(True)
                    elif is_marker_mesh:
                        obj.select_set(True)
                else:
                    # Fallback: legacy behavior (export everything) if collections are missing.
                    if not obj.name.startswith("proc_"):
                        obj.select_set(True)
            # Include marker empties
            elif obj.type == "EMPTY":
                if any(obj.name.startswith(prefix) for prefix in marker_prefixes):
                    obj.select_set(True)

        # Export GLB with optimizations
        bpy.ops.export_scene.gltf(
            filepath=str(main_glb),
            export_format="GLB",
            use_selection=True,
            export_materials="EXPORT",
            export_lights=False,  # Godot handles lighting
            export_cameras=False,
            export_draco_mesh_compression_enable=draco_compression,
            export_draco_mesh_compression_level=6 if draco_compression else 0,
            export_apply=True,  # Apply modifiers
        )

        outputs.append(str(main_glb))

        # Get file size
        file_size_mb = main_glb.stat().st_size / (1024 * 1024)
        metadata["main_glb_size_mb"] = round(file_size_mb, 2)

        print(f"  ✓ Exported: {main_glb.name} ({file_size_mb:.1f} MB)")

    except Exception as e:
        errors.append(f"Failed to export main GLB: {e}")
        import traceback
        errors.append(traceback.format_exc())

    # ==========================================================================
    # 3. EXPORT SECTIONED GLBs (for streaming)
    # ==========================================================================

    print("Exporting sectioned GLBs...")

    layout_params = params.get("layout", {})
    bay_size = float(layout_params.get("bay_size_m", 6.0))
    metadata["chunk_bay_size_m"] = bay_size
    chunk_objects: dict[tuple[int, int], list[Any]] = {}

    export_collections = ("OL_Gothic_Baked",)
    export_meshes: set[Any] = set()
    for col_name in export_collections:
        col = bpy.data.collections.get(col_name)
        if col:
            export_meshes.update(o for o in col.all_objects if o.type == "MESH")

    mesh_iter = export_meshes if export_meshes else bpy.context.view_layer.objects

    for obj in mesh_iter:
        if getattr(obj, "type", None) != "MESH":
            continue
        if obj.name.startswith("proc_") or obj.name.startswith("ENV_"):
            continue
        if _is_water_surface(obj) or _is_water_volume(obj):
            continue
        if obj.name.startswith(("COLLIDER_", "OL_COLLIDER_", "NAV_", "OL_NAV_")):
            continue
        center_x, center_y, _center_z = _object_center(obj)
        ix = _chunk_index(center_x, bay_size)
        iy = _chunk_index(center_y, bay_size)
        chunk_objects.setdefault((ix, iy), []).append(obj)

    chunk_keys = sorted(chunk_objects.keys())
    chunk_manifest = []
    chunk_key_set = set(chunk_keys)

    for ix, iy in chunk_keys:
        section_name = _chunk_id(ix, iy)
        chunk_objs = chunk_objects[(ix, iy)]

        bpy.ops.object.select_all(action="DESELECT")
        for obj in chunk_objs:
            obj.select_set(True)

        section_glb = sections_dir / f"{section_name}.glb"
        selected_count = len(chunk_objs)

        try:
            bpy.ops.export_scene.gltf(
                filepath=str(section_glb),
                export_format="GLB",
                use_selection=True,
                export_materials="EXPORT",
                export_lights=False,
                export_cameras=False,
                export_draco_mesh_compression_enable=draco_compression,
                export_draco_mesh_compression_level=6 if draco_compression else 0,
                export_apply=True,
            )

            outputs.append(str(section_glb))
            print(f"  ✓ Exported section: {section_name} ({selected_count} objects)")

        except Exception as e:
            print(f"  ⚠ Failed to export section {section_name}: {e}")
            continue

        min_x = min_y = min_z = float("inf")
        max_x = max_y = max_z = float("-inf")
        triangle_count = 0
        materials = set()

        for obj in chunk_objs:
            bounds = _world_bounds(obj)
            min_x = min(min_x, bounds[0])
            min_y = min(min_y, bounds[1])
            min_z = min(min_z, bounds[2])
            max_x = max(max_x, bounds[3])
            max_y = max(max_y, bounds[4])
            max_z = max(max_z, bounds[5])
            triangle_count += len(obj.data.polygons)
            for mat in obj.data.materials:
                if mat:
                    materials.add(mat.name)

        chunk_manifest.append(
            {
                "id": section_name,
                "file": section_glb.name,
                "grid": {"x": ix, "y": iy},
                "bounds_m": [
                    round(min_x, 4),
                    round(min_y, 4),
                    round(min_z, 4),
                    round(max_x, 4),
                    round(max_y, 4),
                    round(max_z, 4),
                ],
                "tier": _tier_from_bounds(min_z, max_z),
                "neighbors": [
                    _chunk_id(ix + dx, iy + dy)
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if (ix + dx, iy + dy) in chunk_key_set
                ],
                "stats": {
                    "mesh_objects": selected_count,
                    "triangles": triangle_count,
                    "materials": len(materials),
                },
            }
        )

    if chunk_manifest:
        manifest_path = sections_dir / "manifest.json"
        manifest_payload = {
            "version": "1.0",
            "bay_size_m": bay_size,
            "chunks": chunk_manifest,
        }
        manifest_path.write_text(json.dumps(manifest_payload, indent=2))
        outputs.append(str(manifest_path))
        metadata["section_manifest"] = str(manifest_path)
        metadata["section_count"] = len(chunk_manifest)

    # ==========================================================================
    # 4. EXPORT WATER SURFACES + VOLUMES (Tier 0)
    # ==========================================================================

    try:
        water_outputs, water_meta = _export_water_assets(bpy, world_dir, draco_compression)
        outputs.extend(water_outputs)
        metadata.update(water_meta)
    except Exception as e:
        errors.append(f"Failed to export water assets: {e}")

    # ==========================================================================
    # 5. EXPORT METADATA
    # ==========================================================================

    metadata["draco_compression"] = draco_compression
    metadata["total_exports"] = len(outputs)
    metadata.setdefault(
        "section_count",
        len([p for p in outputs if "/sections/" in str(p) and str(p).endswith(".glb")]),
    )

    # Count final stats
    mesh_objects = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    metadata["total_mesh_objects"] = len(mesh_objects)
    metadata["total_vertices"] = sum(len(obj.data.vertices) for obj in mesh_objects)
    metadata["total_materials"] = len(bpy.data.materials)

    success = len(errors) == 0

    if success:
        print(f"✓ Export stage complete: {len(outputs)} files exported")

    return {
        "success": success,
        "outputs": outputs,
        "metadata": metadata,
        "errors": errors,
    }
