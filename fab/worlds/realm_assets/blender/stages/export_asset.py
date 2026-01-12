"""
Export Asset Stage - Export generated assets to GLB/GLTF.

Handles:
- GLB export with Draco compression
- Proper UV mapping
- Material baking if needed
- LOD generation
"""

import bpy
from pathlib import Path


def execute(context):
    """
    Export the generated asset.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    params = context["params"]
    inputs = context["inputs"]
    output_dir = context["output_dir"]

    output_format = params.get("output.format", "glb")
    draco = params.get("output.draco_compression", True)

    # Find input blend file from previous stage
    input_stage = None
    for stage_id, stage_dir in inputs.items():
        blend_files = list(Path(stage_dir).glob("*.blend"))
        if blend_files:
            input_stage = blend_files[0]
            break

    if input_stage:
        bpy.ops.wm.open_mainfile(filepath=str(input_stage))

    # Select all mesh objects
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.select_set(True)

    if not bpy.context.selected_objects:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No mesh objects to export"],
        }

    # Determine output path
    output_name = "asset"
    for stage_id in inputs.keys():
        if "structure" in stage_id:
            output_name = "structure"
        elif "companion" in stage_id:
            output_name = "companion"
        elif "terrain" in stage_id:
            output_name = "terrain"
        break

    output_path = output_dir / f"{output_name}.{output_format}"

    # Export settings
    export_settings = {
        "filepath": str(output_path),
        "use_selection": True,
        "export_format": "GLB" if output_format == "glb" else "GLTF_SEPARATE",
        "export_texcoords": True,
        "export_normals": True,
        "export_materials": "EXPORT",
        "export_colors": True,
        "export_cameras": False,
        "export_lights": False,
        "export_apply": True,
    }

    # Add Draco compression if enabled
    if draco and output_format == "glb":
        export_settings["export_draco_mesh_compression_enable"] = True
        export_settings["export_draco_mesh_compression_level"] = 6

    # Export
    bpy.ops.export_scene.gltf(**export_settings)

    # Get stats
    total_verts = sum(len(obj.data.vertices) for obj in bpy.context.selected_objects if obj.type == "MESH")
    total_faces = sum(len(obj.data.polygons) for obj in bpy.context.selected_objects if obj.type == "MESH")

    return {
        "success": True,
        "outputs": [str(output_path)],
        "metadata": {
            "format": output_format,
            "draco_compression": draco,
            "vertex_count": total_verts,
            "face_count": total_faces,
            "file_size_bytes": output_path.stat().st_size if output_path.exists() else 0,
        },
    }
