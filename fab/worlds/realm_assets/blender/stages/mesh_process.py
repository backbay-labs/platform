"""
Mesh Process Stage - Post-process AI-generated meshes in Blender.

Performs:
1. Mesh cleanup (remove internal faces, fix normals, merge vertices)
2. Decimation to target poly count
3. UV unwrapping and optimization
4. Style-based material application
5. Final optimization for game export

This takes raw AI-generated meshes and makes them game-ready.
"""

import bpy
import bmesh
import math
import json
from pathlib import Path


# Target poly counts by asset type
POLY_BUDGETS = {
    "structure": 5000,
    "companion": 3000,
    "terrain": 2000,
    "default": 5000,
}

# Style-based material colors
STYLE_COLORS = {
    "dark": {
        "base": (0.1, 0.1, 0.15, 1.0),
        "emission": (0.3, 0.1, 0.4, 1.0),
        "emission_strength": 0.5,
    },
    "light": {
        "base": (0.9, 0.9, 0.95, 1.0),
        "emission": (1.0, 0.95, 0.8, 1.0),
        "emission_strength": 1.0,
    },
    "mystical": {
        "base": (0.3, 0.25, 0.5, 1.0),
        "emission": (0.5, 0.3, 0.8, 1.0),
        "emission_strength": 0.8,
    },
    "technical": {
        "base": (0.4, 0.4, 0.45, 1.0),
        "emission": (0.2, 0.8, 0.9, 1.0),
        "emission_strength": 0.6,
    },
    "organic": {
        "base": (0.3, 0.5, 0.3, 1.0),
        "emission": (0.4, 0.7, 0.3, 1.0),
        "emission_strength": 0.3,
    },
    "abstract": {
        "base": (0.5, 0.2, 0.6, 1.0),
        "emission": (0.8, 0.3, 0.9, 1.0),
        "emission_strength": 1.2,
    },
}


def execute(context: dict) -> dict:
    """
    Post-process AI-generated mesh.

    Args:
        context: Stage execution context with params, inputs, output_dir

    Returns:
        Stage result dict with success status, outputs, metadata
    """
    params = context["params"]
    inputs = context["inputs"]
    output_dir = Path(context["output_dir"])

    # Extract parameters
    asset_type = params.get("asset.type", "structure")
    target_polys = params.get("process.target_polys")
    style = params.get("process.style", params.get("structure.style", "mystical"))
    color_hue = params.get("process.color_hue", params.get("structure.color_hue", 45))

    # Use asset-type default if no target specified
    if target_polys is None:
        target_polys = POLY_BUDGETS.get(asset_type, POLY_BUDGETS["default"])

    # Find raw mesh from inputs
    mesh_path = None
    for stage_id, stage_dir in inputs.items():
        if "mesh" in stage_id:
            stage_path = Path(stage_dir)
            for ext in ["*.glb", "*.gltf", "*.obj"]:
                files = list(stage_path.glob(ext))
                if files:
                    mesh_path = files[0]
                    break
            if mesh_path:
                break

    if mesh_path is None:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No mesh found in inputs"],
        }

    # Clear Blender scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    # Import mesh
    try:
        if mesh_path.suffix.lower() in [".glb", ".gltf"]:
            bpy.ops.import_scene.gltf(filepath=str(mesh_path))
        elif mesh_path.suffix.lower() == ".obj":
            bpy.ops.wm.obj_import(filepath=str(mesh_path))
        else:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Unsupported mesh format: {mesh_path.suffix}"],
            }
    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Failed to import mesh: {str(e)}"],
        }

    # Find mesh objects
    mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]

    if not mesh_objects:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No mesh objects found after import"],
        }

    # Join all meshes into one
    if len(mesh_objects) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in mesh_objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objects[0]
        bpy.ops.object.join()

    # Get the main mesh object
    main_mesh = bpy.context.active_object
    if main_mesh is None:
        main_mesh = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"][0]
        bpy.context.view_layer.objects.active = main_mesh

    main_mesh.name = f"processed_{asset_type}"

    # Store original stats
    original_verts = len(main_mesh.data.vertices)
    original_faces = len(main_mesh.data.polygons)

    # Step 1: Mesh cleanup
    cleanup_mesh(main_mesh)

    # Step 2: Decimation
    current_faces = len(main_mesh.data.polygons)
    if current_faces > target_polys:
        decimate_mesh(main_mesh, target_polys)

    # Step 3: UV unwrapping
    unwrap_uvs(main_mesh)

    # Step 4: Apply style-based material
    apply_style_material(main_mesh, style, color_hue)

    # Step 5: Center and normalize scale
    center_and_scale(main_mesh)

    # Get final stats
    final_verts = len(main_mesh.data.vertices)
    final_faces = len(main_mesh.data.polygons)

    # Save processed blend file
    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "processed.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    # Save metadata
    metadata = {
        "asset_type": asset_type,
        "style": style,
        "color_hue": color_hue,
        "original_vertices": original_verts,
        "original_faces": original_faces,
        "final_vertices": final_verts,
        "final_faces": final_faces,
        "target_polys": target_polys,
        "reduction_ratio": original_faces / max(final_faces, 1),
    }

    metadata_path = output_dir / "process_metadata.json"
    metadata_path.write_text(json.dumps(metadata, indent=2))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": metadata,
    }


def cleanup_mesh(obj: bpy.types.Object) -> None:
    """Clean up mesh geometry."""
    # Enter edit mode
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")

    # Select all
    bpy.ops.mesh.select_all(action="SELECT")

    # Remove doubles (merge by distance)
    bpy.ops.mesh.remove_doubles(threshold=0.0001)

    # Fix normals
    bpy.ops.mesh.normals_make_consistent(inside=False)

    # Delete loose vertices and edges
    bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False)

    # Fill holes (small ones only)
    try:
        bpy.ops.mesh.select_all(action="DESELECT")
        bpy.ops.mesh.select_non_manifold(extend=False, use_wire=False, use_boundary=True)
        bpy.ops.mesh.fill_holes(sides=4)
    except Exception:
        pass  # May fail if no holes

    # Recalculate normals
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)

    bpy.ops.object.mode_set(mode="OBJECT")


def decimate_mesh(obj: bpy.types.Object, target_polys: int) -> None:
    """Decimate mesh to target poly count."""
    current_faces = len(obj.data.polygons)

    if current_faces <= target_polys:
        return

    # Calculate ratio
    ratio = target_polys / current_faces

    # Add decimate modifier
    mod = obj.modifiers.new(name="Decimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True

    # Apply modifier
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Decimate")


def unwrap_uvs(obj: bpy.types.Object) -> None:
    """Unwrap UVs using smart UV project."""
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")

    # Smart UV project
    bpy.ops.uv.smart_project(
        angle_limit=66.0,
        island_margin=0.02,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )

    # Pack islands
    bpy.ops.uv.pack_islands(margin=0.01)

    bpy.ops.object.mode_set(mode="OBJECT")


def apply_style_material(obj: bpy.types.Object, style: str, color_hue: float) -> None:
    """Apply style-based material to mesh."""
    # Get style colors or defaults
    style_data = STYLE_COLORS.get(style, STYLE_COLORS["mystical"])

    # Create material
    mat = bpy.data.materials.new(name=f"realm_{style}")
    mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    for node in nodes:
        nodes.remove(node)

    # Create nodes
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (400, 0)

    principled = nodes.new("ShaderNodeBsdfPrincipled")
    principled.location = (0, 0)

    # Apply hue shift to base color
    base_color = list(style_data["base"])
    emission_color = list(style_data["emission"])

    # Shift hue
    hue_shift = color_hue / 360.0
    base_color = shift_color_hue(base_color[:3], hue_shift) + [1.0]
    emission_color = shift_color_hue(emission_color[:3], hue_shift) + [1.0]

    principled.inputs["Base Color"].default_value = base_color
    principled.inputs["Emission Color"].default_value = emission_color
    principled.inputs["Emission Strength"].default_value = style_data["emission_strength"]
    principled.inputs["Roughness"].default_value = 0.5
    principled.inputs["Metallic"].default_value = 0.1

    links.new(principled.outputs["BSDF"], output.inputs["Surface"])

    # Clear existing materials and apply
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def shift_color_hue(rgb: list[float], hue_shift: float) -> list[float]:
    """Shift the hue of an RGB color."""
    # Convert RGB to HSV
    r, g, b = rgb
    max_c = max(r, g, b)
    min_c = min(r, g, b)
    diff = max_c - min_c

    if diff == 0:
        h = 0
    elif max_c == r:
        h = (60 * ((g - b) / diff) + 360) % 360
    elif max_c == g:
        h = (60 * ((b - r) / diff) + 120) % 360
    else:
        h = (60 * ((r - g) / diff) + 240) % 360

    s = 0 if max_c == 0 else diff / max_c
    v = max_c

    # Shift hue
    h = (h / 360 + hue_shift) % 1.0

    # Convert back to RGB
    i = int(h * 6)
    f = h * 6 - i
    p = v * (1 - s)
    q = v * (1 - f * s)
    t = v * (1 - (1 - f) * s)

    i = i % 6
    if i == 0:
        return [v, t, p]
    if i == 1:
        return [q, v, p]
    if i == 2:
        return [p, v, t]
    if i == 3:
        return [p, q, v]
    if i == 4:
        return [t, p, v]
    return [v, p, q]


def center_and_scale(obj: bpy.types.Object) -> None:
    """Center object at origin and normalize scale."""
    # Set origin to center of mass
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CENTER_OF_MASS", center="MEDIAN")

    # Move to origin
    obj.location = (0, 0, 0)

    # Calculate bounding box size
    bbox = [obj.matrix_world @ bpy.utils.Vector(corner) for corner in obj.bound_box]
    dims = [
        max(v[0] for v in bbox) - min(v[0] for v in bbox),
        max(v[1] for v in bbox) - min(v[1] for v in bbox),
        max(v[2] for v in bbox) - min(v[2] for v in bbox),
    ]
    max_dim = max(dims)

    # Scale to fit in unit cube (if too large)
    if max_dim > 2.0:
        scale_factor = 2.0 / max_dim
        obj.scale = (scale_factor, scale_factor, scale_factor)
        bpy.ops.object.transform_apply(scale=True)

    # Lift so bottom is at Z=0
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    bbox = obj.bound_box
    min_z = min(v[2] for v in bbox)
    obj.location.z = -min_z * obj.scale.z
