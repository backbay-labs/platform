"""
Corridor Kit Generation Stage - Create modular corridor pieces.
"""
def _coerce_context(context, *, run_dir, stage_dir, inputs, params, manifest):
    if context is not None:
        return context
    return {
        "run_dir": run_dir,
        "stage_dir": stage_dir,
        "inputs": inputs or {},
        "params": params or {},
        "manifest": manifest or {},
        "output_dir": stage_dir,
    }

import random
from colorsys import hsv_to_rgb

import bpy


def _clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def _material_from_hue(name: str, hue: float) -> bpy.types.Material:
    material = bpy.data.materials.new(name=name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        r, g, b = hsv_to_rgb((hue % 360) / 360.0, 0.4, 0.7)
        bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.2
        bsdf.inputs["Roughness"].default_value = 0.6
    return material


def _apply_material(obj: bpy.types.Object, material: bpy.types.Material) -> None:
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    style = params.get("corridor.style", "industrial")
    color_hue = params.get("corridor.color_hue", 210)
    scale = params.get("corridor.scale", 1.0)
    seed = params.get("corridor.seed", 42)

    random.seed(seed)
    _clear_scene()

    width = 2.0 * scale
    height = 3.0 * scale
    depth = 2.0 * scale
    wall_thickness = 0.15 * scale

    pieces = []

    # Wall segment
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    wall = bpy.context.active_object
    wall.scale = (width / 2, wall_thickness / 2, height / 2)
    wall.location = (0, 0, height / 2)
    wall.name = "corridor_wall"
    pieces.append(wall)

    # Door segment
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    door_frame = bpy.context.active_object
    door_frame.scale = (width / 2, wall_thickness / 2, height / 2)
    door_frame.location = (width * 1.5, 0, height / 2)
    door_frame.name = "corridor_door_frame"
    pieces.append(door_frame)

    bpy.ops.mesh.primitive_cube_add(size=1.0)
    door_panel = bpy.context.active_object
    door_panel.scale = (width * 0.35, wall_thickness / 2, height * 0.45)
    door_panel.location = (width * 1.5, 0, height * 0.45)
    door_panel.name = "corridor_door_panel"
    pieces.append(door_panel)

    # Corner segment
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    corner = bpy.context.active_object
    corner.scale = (wall_thickness / 2, depth / 2, height / 2)
    corner.location = (-width * 1.5, depth / 2, height / 2)
    corner.name = "corridor_corner"
    pieces.append(corner)

    # Floor tile
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    floor = bpy.context.active_object
    floor.scale = (width / 2, depth / 2, wall_thickness / 2)
    floor.location = (0, depth * 1.5, wall_thickness / 2)
    floor.name = "corridor_floor"
    pieces.append(floor)

    material = _material_from_hue("corridor_material", color_hue)
    for piece in pieces:
        _apply_material(piece, material)

    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "corridor.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    total_verts = sum(len(obj.data.vertices) for obj in pieces)
    total_faces = sum(len(obj.data.polygons) for obj in pieces)

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "style": style,
            "piece_count": len(pieces),
            "vertex_count": total_verts,
            "face_count": total_faces,
        },
    }
