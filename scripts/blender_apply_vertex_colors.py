#!/usr/bin/env python3
import argparse
import sys

import bpy


def _parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Apply vertex colors to a material.")
    parser.add_argument("--object", dest="object_name", default=None)
    parser.add_argument("--attr", dest="attr_name", default=None)
    parser.add_argument("--material", dest="material_name", default="VertexColors")
    return parser.parse_args(argv)


def _get_target_object(object_name: str | None) -> bpy.types.Object:
    if object_name:
        obj = bpy.data.objects.get(object_name)
    else:
        obj = bpy.context.active_object or (
            bpy.context.selected_objects[0] if bpy.context.selected_objects else None
        )
    if obj is None:
        raise RuntimeError("No target object found. Select an object or pass --object.")
    if obj.type not in {"MESH", "POINTCLOUD"}:
        raise RuntimeError(f"Object '{obj.name}' is not a mesh or point cloud.")
    return obj


def _get_color_attribute(data: bpy.types.ID, attr_name: str | None) -> str:
    color_attrs = []
    if hasattr(data, "color_attributes") and data.color_attributes:
        color_attrs = list(data.color_attributes)
    elif hasattr(data, "attributes") and data.attributes:
        color_attrs = [
            attr
            for attr in data.attributes
            if getattr(attr, "data_type", "").upper() in {"BYTE_COLOR", "FLOAT_COLOR"}
        ]
    if not color_attrs:
        raise RuntimeError("No color attributes found on this object.")
    if attr_name:
        if all(attr.name != attr_name for attr in color_attrs):
            raise RuntimeError(f"Color attribute '{attr_name}' not found.")
        return attr_name
    active = None
    if hasattr(data, "color_attributes"):
        active = data.color_attributes.active
    if active is not None:
        return active.name
    return color_attrs[0].name


def _build_material(material_name: str, attr_name: str) -> bpy.types.Material:
    mat = bpy.data.materials.get(material_name)
    if mat is None:
        mat = bpy.data.materials.new(material_name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    output = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    if hasattr(bpy.types, "ShaderNodeVertexColor"):
        vcol = nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = attr_name
    else:
        vcol = nodes.new("ShaderNodeAttribute")
        vcol.attribute_name = attr_name

    links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    return mat


def apply_vertex_colors(
    object_name: str | None = None,
    attr_name: str | None = None,
    material_name: str = "VertexColors",
) -> tuple[str, str]:
    obj = _get_target_object(object_name)
    data = obj.data
    attr_name = _get_color_attribute(data, attr_name)
    mat = _build_material(material_name, attr_name)
    if not data.materials:
        data.materials.append(mat)
    else:
        data.materials[0] = mat
    return obj.name, attr_name


def main() -> None:
    args = _parse_args()
    obj_name, attr_name = apply_vertex_colors(
        object_name=args.object_name,
        attr_name=args.attr_name,
        material_name=args.material_name,
    )
    print(f"Applied '{attr_name}' colors on '{obj_name}'.")


if __name__ == "__main__":
    main()
