"""
Fab Render Harness - Blender Script
This script is executed inside Blender to perform headless rendering.
"""

import argparse
import json
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

_KERNEL_SRC = Path(__file__).resolve().parents[3]
if str(_KERNEL_SRC) not in sys.path:
    sys.path.insert(0, str(_KERNEL_SRC))

try:
    from cyntra.fab.trajectory_space import convert_pose as convert_pose_space
except Exception:  # pragma: no cover - Blender embedded runtime
    convert_pose_space = None

if convert_pose_space is None:
    try:
        import importlib.util

        traj_path = Path(__file__).resolve().parents[1] / "trajectory_space.py"
        spec = importlib.util.spec_from_file_location("cyntra_fab_trajectory_space", traj_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)  # type: ignore[union-attr]
        convert_pose_space = getattr(module, "convert_pose", None)
    except Exception:
        convert_pose_space = None


def setup_render_settings(config: dict) -> None:
    """Configure render settings from config."""
    scene = bpy.context.scene
    render = config.get("render", {})
    temporal = config.get("temporal", {})

    # Engine
    scene.render.engine = "CYCLES" if render.get("engine") == "CYCLES" else "BLENDER_EEVEE"

    # Device
    if scene.render.engine == "CYCLES":
        bpy.context.preferences.addons["cycles"].preferences.compute_device_type = "NONE"
        scene.cycles.device = "CPU"

    # Resolution
    res = render.get("resolution", [768, 512])
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100

    # Samples
    if scene.render.engine == "CYCLES":
        scene.cycles.samples = render.get("samples", 128)
        scene.cycles.seed = render.get("seed", 1337)
        scene.cycles.use_denoising = render.get("denoise", False)
        scene.cycles.use_animated_seed = False

    # Threads
    threads = render.get("threads")
    if threads:
        scene.render.threads_mode = "FIXED"
        scene.render.threads = int(threads)

    # Output format
    scene.render.image_settings.file_format = render.get("output_format", "PNG")
    scene.render.image_settings.color_depth = str(render.get("color_depth", 16))
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.use_file_extension = True

    # Film
    scene.render.film_transparent = False

    # Exposure (applied via color management)
    exposure = render.get("exposure", 0.0)
    if hasattr(scene, "view_settings"):
        scene.view_settings.exposure = exposure

    # Temporal fps
    if temporal.get("enabled"):
        scene.render.fps = int(temporal.get("fps", 24))


def get_output_extension(config: dict) -> str:
    """Return file extension for rendered images."""
    output_format = config.get("render", {}).get("output_format", "PNG")
    output_ext = output_format.lower()
    if output_ext == "jpeg":
        output_ext = "jpg"
    return output_ext


def load_lookdev_scene(config: dict) -> None:
    """Load a lookdev scene if provided."""
    lookdev_scene = config.get("lookdev_scene")
    if lookdev_scene and Path(lookdev_scene).exists():
        bpy.ops.wm.open_mainfile(filepath=lookdev_scene)


def import_asset(asset_path: str) -> list:
    """Import GLB/GLTF asset and return imported objects."""
    # Clear existing mesh objects
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            obj.select_set(True)
    bpy.ops.object.delete()

    existing_names = set(bpy.data.objects.keys())

    # Import GLB
    bpy.ops.import_scene.gltf(filepath=asset_path)

    # Collect all newly created objects (selection is not always reliable).
    return [obj for obj in bpy.data.objects if obj.name not in existing_names]


def normalize_asset(objects: list) -> None:
    """Normalize asset origin and position for consistent lookdev renders."""
    if not objects:
        return

    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))

    for obj in objects:
        if obj.type != "MESH":
            continue
        for v in obj.data.vertices:
            world_co = obj.matrix_world @ v.co
            min_v.x = min(min_v.x, world_co.x)
            min_v.y = min(min_v.y, world_co.y)
            min_v.z = min(min_v.z, world_co.z)
            max_v.x = max(max_v.x, world_co.x)
            max_v.y = max(max_v.y, world_co.y)
            max_v.z = max(max_v.z, world_co.z)

    if not all(map(lambda x: x != float("inf"), (min_v.x, min_v.y, min_v.z))):
        return

    center_xy = Vector(((min_v.x + max_v.x) * 0.5, (min_v.y + max_v.y) * 0.5, 0.0))
    offset = Vector((center_xy.x, center_xy.y, min_v.z))

    # Translate only root imported objects (preserves any glTF hierarchy transforms).
    roots = [obj for obj in objects if obj.parent is None] or list(objects)
    for obj in roots:
        obj.location -= offset


def compute_asset_bounds(objects: list) -> tuple[Vector, Vector]:
    """Return world-space (min, max) bounds for mesh objects."""
    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))

    for obj in objects:
        if obj.type != "MESH":
            continue
        for v in obj.data.vertices:
            world_co = obj.matrix_world @ v.co
            min_v.x = min(min_v.x, world_co.x)
            min_v.y = min(min_v.y, world_co.y)
            min_v.z = min(min_v.z, world_co.z)
            max_v.x = max(max_v.x, world_co.x)
            max_v.y = max(max_v.y, world_co.y)
            max_v.z = max(max_v.z, world_co.z)

    if not all(map(lambda x: x != float("inf"), (min_v.x, min_v.y, min_v.z))):
        return Vector((0.0, 0.0, 0.0)), Vector((0.0, 0.0, 0.0))

    return min_v, max_v


def get_camera(config: dict) -> bpy.types.Object:
    """Get or create camera."""
    camera_name = config.get("temporal", {}).get("camera_name")
    if camera_name:
        cam = bpy.data.objects.get(camera_name)
        if cam:
            bpy.context.scene.camera = cam
            return cam

    cam = bpy.data.objects.get("Camera") or bpy.context.scene.camera
    if not cam:
        bpy.ops.object.camera_add()
        cam = bpy.context.object
    bpy.context.scene.camera = cam
    return cam


def set_camera_look_at(cam: bpy.types.Object, target: Vector) -> None:
    """Aim camera at target location."""
    direction = target - cam.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam.rotation_euler = rot_quat.to_euler()


def setup_camera_turntable(
    cam: bpy.types.Object,
    angle_rad: float,
    distance: float,
    elevation_deg: float,
    target: Vector,
) -> None:
    """Position camera on a turntable orbit."""
    elev_rad = math.radians(elevation_deg)
    cam.location.x = target.x + (math.sin(angle_rad) * math.cos(elev_rad) * distance)
    cam.location.y = target.y + (-math.cos(angle_rad) * math.cos(elev_rad) * distance)
    cam.location.z = target.z + (math.sin(elev_rad) * distance)
    set_camera_look_at(cam, target)


def setup_lighting(config: dict | None = None) -> None:
    """Setup lighting from config or defaults."""
    # Clear existing lights
    for obj in list(bpy.data.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj)

    lighting = config.get("lighting", {}) if config else {}
    preset_data = lighting.get("preset_data") or {}

    # Use preset data if available, otherwise use inline config or defaults
    if preset_data:
        key_cfg = preset_data.get("key_light", {})
        fill_cfg = preset_data.get("fill_light", {})
        rim_cfg = preset_data.get("rim_light", {})
    else:
        key_cfg = {}
        fill_cfg = {}
        rim_cfg = {}

    # Key light
    key_loc = key_cfg.get("location", [3, -3, 5])
    bpy.ops.object.light_add(type="AREA", location=tuple(key_loc))
    key = bpy.context.object
    key.name = "Key_Light"
    key.data.energy = lighting.get("key_energy") or key_cfg.get("energy", 500)
    key.data.size = key_cfg.get("size", 2)
    key_color = key_cfg.get("color", [1.0, 1.0, 1.0])
    key.data.color = tuple(key_color[:3])

    # Fill light
    fill_loc = fill_cfg.get("location", [-3, -2, 3])
    bpy.ops.object.light_add(type="AREA", location=tuple(fill_loc))
    fill = bpy.context.object
    fill.name = "Fill_Light"
    fill.data.energy = lighting.get("fill_energy") or fill_cfg.get("energy", 200)
    fill.data.size = fill_cfg.get("size", 3)
    fill_color = fill_cfg.get("color", [1.0, 1.0, 1.0])
    fill.data.color = tuple(fill_color[:3])

    # Rim light
    rim_loc = rim_cfg.get("location", [0, 4, 4])
    bpy.ops.object.light_add(type="AREA", location=tuple(rim_loc))
    rim = bpy.context.object
    rim.name = "Rim_Light"
    rim.data.energy = lighting.get("rim_energy") or rim_cfg.get("energy", 300)
    rim.data.size = rim_cfg.get("size", 2)
    rim_color = rim_cfg.get("color", [1.0, 1.0, 1.0])
    rim.data.color = tuple(rim_color[:3])

    # Add accent lights from preset
    for i, accent in enumerate(preset_data.get("accent_lights", [])):
        accent_loc = accent.get("location", [0, 0, 3])
        bpy.ops.object.light_add(type="AREA", location=tuple(accent_loc))
        accent_light = bpy.context.object
        accent_light.name = f"Accent_Light_{i}"
        accent_light.data.energy = accent.get("energy", 100)
        accent_light.data.size = accent.get("size", 1)
        accent_color = accent.get("color", [1.0, 1.0, 1.0])
        accent_light.data.color = tuple(accent_color[:3])

    # Setup HDRI environment if specified
    hdri_name = lighting.get("hdri") or preset_data.get("hdri")
    if hdri_name:
        setup_hdri_environment(
            hdri_name,
            strength=lighting.get("hdri_strength", preset_data.get("hdri_strength", 0.5)),
            rotation=lighting.get("hdri_rotation_deg", preset_data.get("hdri_rotation_deg", 0.0)),
        )


def setup_hdri_environment(hdri_name: str, strength: float = 0.5, rotation: float = 0.0) -> None:
    """Setup HDRI environment lighting."""
    hdri_paths = [
        os.path.join(
            os.path.dirname(__file__),
            "..",
            "..",
            "..",
            "..",
            "..",
            "fab",
            "lookdev",
            "hdris",
            f"{hdri_name}.hdr",
        ),
        os.path.join(
            os.path.dirname(__file__),
            "..",
            "..",
            "..",
            "..",
            "..",
            "fab",
            "lookdev",
            "hdris",
            f"{hdri_name}.exr",
        ),
        f"/tmp/hdris/{hdri_name}.hdr",
    ]

    hdri_path = None
    for path in hdri_paths:
        if os.path.exists(path):
            hdri_path = path
            break

    if not hdri_path:
        print(f"HDRI not found: {hdri_name}")
        return

    # Setup world nodes
    world = bpy.context.scene.world
    if not world:
        world = bpy.data.worlds.new("World")
        bpy.context.scene.world = world

    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links

    nodes.clear()

    # Create nodes
    env_tex = nodes.new("ShaderNodeTexEnvironment")
    env_tex.image = bpy.data.images.load(hdri_path)

    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value[2] = math.radians(rotation)

    tex_coord = nodes.new("ShaderNodeTexCoord")

    background = nodes.new("ShaderNodeBackground")
    background.inputs["Strength"].default_value = strength

    output = nodes.new("ShaderNodeOutputWorld")

    # Link nodes
    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], env_tex.inputs["Vector"])
    links.new(env_tex.outputs["Color"], background.inputs["Color"])
    links.new(background.outputs["Background"], output.inputs["Surface"])

    print(f"HDRI loaded: {hdri_name} (strength={strength}, rotation={rotation})")


def setup_ground() -> None:
    """Setup ground plane with shadow catcher."""
    # Slightly below Z=0 to avoid z-fighting with assets that sit on the ground.
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, -0.01))
    ground = bpy.context.object
    ground.name = "Ground"

    mat = bpy.data.materials.new(name="Ground_Material")
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    if mat.node_tree:
        nodes = mat.node_tree.nodes
        principled = nodes.get("Principled BSDF")
        if principled:
            principled.inputs["Base Color"].default_value = (0.5, 0.5, 0.5, 1)
            principled.inputs["Roughness"].default_value = 0.8

    ground.data.materials.append(mat)

    if bpy.context.scene.render.engine == "CYCLES":
        if hasattr(ground, "is_shadow_catcher"):
            ground.is_shadow_catcher = True


def create_clay_material() -> bpy.types.Material:
    """Create neutral clay material for geometry evaluation."""
    mat = bpy.data.materials.new(name="Clay_Material")
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True

    if mat.node_tree:
        nodes = mat.node_tree.nodes
        principled = nodes.get("Principled BSDF")
        if principled:
            principled.inputs["Base Color"].default_value = (0.6, 0.6, 0.6, 1)
            principled.inputs["Roughness"].default_value = 0.7
            principled.inputs["Metallic"].default_value = 0.0

    return mat


def apply_clay_material(objects: list, clay_mat: bpy.types.Material) -> None:
    """Apply clay material to all mesh objects."""
    for obj in objects:
        if obj.type == "MESH":
            obj.data.materials.clear()
            obj.data.materials.append(clay_mat)


def render_views(output_dir: str, mode: str, output_ext: str, target: Vector, radius: float) -> None:
    """Render multiple static views."""
    output_path = Path(output_dir) / mode
    output_path.mkdir(exist_ok=True)

    distance = max(5.0, radius * 2.5)

    fixed_views = [
        ("front_3q", 45, 15),
        ("rear_3q", 225, 15),
        ("side_left", 90, 5),
        ("front", 0, 10),
        ("top", 0, 75),
    ]

    for name, azimuth, elevation in fixed_views:
        angle_rad = math.radians(azimuth)
        elev_rad = math.radians(elevation)

        cam = bpy.data.objects.get("Camera") or bpy.context.scene.camera
        if cam:
            # Ensure the asset isn't clipped out when we're framing large scenes.
            if hasattr(cam.data, "clip_end"):
                cam.data.clip_end = max(float(cam.data.clip_end), 1000.0, distance * 4.0)
            if hasattr(cam.data, "clip_start"):
                cam.data.clip_start = min(float(cam.data.clip_start), 0.01)

            cam.location.x = target.x + (math.sin(angle_rad) * math.cos(elev_rad) * distance)
            cam.location.y = target.y + (-math.cos(angle_rad) * math.cos(elev_rad) * distance)
            cam.location.z = target.z + (math.sin(elev_rad) * distance)
            set_camera_look_at(cam, target)

        filepath = str(output_path / f"{mode}_{name}.{output_ext}")
        bpy.context.scene.render.filepath = filepath
        bpy.ops.render.render(write_still=True)
        print(f"Rendered: {filepath}")

    for i in range(12):
        angle_rad = (i / 12.0) * 2 * math.pi
        cam = bpy.data.objects.get("Camera") or bpy.context.scene.camera
        if cam:
            if hasattr(cam.data, "clip_end"):
                cam.data.clip_end = max(float(cam.data.clip_end), 1000.0, distance * 4.0)
            if hasattr(cam.data, "clip_start"):
                cam.data.clip_start = min(float(cam.data.clip_start), 0.01)
            setup_camera_turntable(cam, angle_rad, distance=distance, elevation_deg=15.0, target=target)
        filepath = str(output_path / f"{mode}_turntable_f{i:02d}.{output_ext}")
        bpy.context.scene.render.filepath = filepath
        bpy.ops.render.render(write_still=True)
        print(f"Rendered: {filepath}")


def render_static_views(objects: list, output_dir: str, output_ext: str) -> None:
    """Render beauty and clay view sets."""
    original_materials = {}
    for obj in objects:
        if obj.type == "MESH":
            original_materials[obj.name] = list(obj.data.materials)

    min_v, max_v = compute_asset_bounds(objects)
    target = (min_v + max_v) * 0.5
    radius = max((max_v - min_v).length * 0.5, 1.0)

    print("\nRendering beauty views...")
    render_views(output_dir, "beauty", output_ext, target=target, radius=radius)

    print("\nRendering clay views...")
    clay_mat = create_clay_material()
    apply_clay_material(objects, clay_mat)
    render_views(output_dir, "clay", output_ext, target=target, radius=radius)

    for obj_name, mats in original_materials.items():
        obj = bpy.data.objects.get(obj_name)
        if obj:
            obj.data.materials.clear()
            for mat in mats:
                obj.data.materials.append(mat)


def setup_compositor_outputs(
    output_dir: Path,
    enable_depth: bool,
    enable_normal: bool,
) -> dict[str, bpy.types.Node]:
    """Configure compositor outputs for depth/normal."""
    if not (enable_depth or enable_normal):
        return {}

    scene = bpy.context.scene
    scene.use_nodes = True
    if hasattr(scene, "node_tree"):
        tree = scene.node_tree
    else:
        tree = scene.compositing_node_group
        if tree is None:
            tree = bpy.data.node_groups.new("Compositor", "CompositorNodeTree")
            scene.compositing_node_group = tree

    tree.nodes.clear()

    render_layers = tree.nodes.new("CompositorNodeRLayers")
    nodes: dict[str, bpy.types.Node] = {}

    view_layer = scene.view_layers[0]
    if enable_depth:
        view_layer.use_pass_z = True
        depth_node = tree.nodes.new("CompositorNodeOutputFile")
        depth_item = depth_node.file_output_items.new("FLOAT", "Depth")
        depth_item.format.file_format = "OPEN_EXR"
        depth_item.format.color_depth = "32"
        depth_item.format.color_mode = "RGB"
        tree.links.new(render_layers.outputs["Depth"], depth_node.inputs[depth_item.name])
        nodes["depth"] = depth_node

    if enable_normal:
        view_layer.use_pass_normal = True
        normal_node = tree.nodes.new("CompositorNodeOutputFile")
        normal_item = normal_node.file_output_items.new("VECTOR", "Normal")
        normal_item.format.file_format = "OPEN_EXR"
        normal_item.format.color_depth = "32"
        normal_item.format.color_mode = "RGB"
        tree.links.new(render_layers.outputs["Normal"], normal_node.inputs[normal_item.name])
        nodes["normal"] = normal_node

    return nodes


def _relative_to_temp(path: Path) -> str:
    temp_dir = Path(bpy.app.tempdir).resolve()
    target = path.resolve()
    try:
        return os.path.relpath(target, temp_dir)
    except ValueError:
        return str(target)


def update_compositor_paths(
    nodes: dict[str, bpy.types.Node],
    base_dir: Path,
    frame_label: str,
) -> None:
    """Update compositor output paths for the current frame."""
    for key, node in nodes.items():
        target = base_dir / key / f"frame_{frame_label}"
        node.file_name = _relative_to_temp(target)


def compute_camera_intrinsics(cam: bpy.types.Object, scene: bpy.types.Scene) -> dict:
    """Compute approximate camera intrinsics in PointWorld format."""
    cam_data = cam.data
    width = int(scene.render.resolution_x * scene.render.resolution_percentage / 100.0)
    height = int(scene.render.resolution_y * scene.render.resolution_percentage / 100.0)
    pixel_aspect_x = scene.render.pixel_aspect_x
    pixel_aspect_y = scene.render.pixel_aspect_y

    sensor_width = cam_data.sensor_width
    sensor_height = cam_data.sensor_height
    sensor_fit = cam_data.sensor_fit
    if sensor_fit == "VERTICAL":
        sensor_size = sensor_height
    else:
        sensor_size = sensor_width

    fx = cam_data.lens * width / sensor_size
    fy = cam_data.lens * height / sensor_size

    return {
        "schema_version": "cyntra.schema.pointworld_camera_intrinsics.v1",
        "width": width,
        "height": height,
        "fx": fx,
        "fy": fy,
        "cx": width / 2.0,
        "cy": height / 2.0,
        "sensor_width": sensor_width,
        "sensor_height": sensor_height,
        "sensor_fit": sensor_fit,
        "lens_mm": cam_data.lens,
        "fov_y_degrees": math.degrees(cam_data.angle_y),
        "fov_x_degrees": math.degrees(cam_data.angle_x),
        "pixel_aspect_x": pixel_aspect_x,
        "pixel_aspect_y": pixel_aspect_y,
    }


def _coerce_pointworld_intrinsics(value: dict) -> dict | None:
    if not isinstance(value, dict):
        return None

    if isinstance(value.get("camera"), dict):
        value = value["camera"]
    if isinstance(value.get("intrinsics"), dict):
        value = value["intrinsics"]

    required = ("fx", "fy", "cx", "cy", "width", "height")
    if not all(key in value for key in required):
        return None

    return {
        "fx": float(value["fx"]),
        "fy": float(value["fy"]),
        "cx": float(value["cx"]),
        "cy": float(value["cy"]),
        "width": int(value["width"]),
        "height": int(value["height"]),
    }


def apply_camera_intrinsics(cam: bpy.types.Object, scene: bpy.types.Scene, intrinsics: dict) -> dict:
    """Apply PointWorld camera intrinsics to a Blender camera."""
    intrinsics = _coerce_pointworld_intrinsics(intrinsics) or {}
    if not intrinsics:
        raise ValueError("Invalid intrinsics: expected fx/fy/cx/cy/width/height")

    render_w = int(scene.render.resolution_x * scene.render.resolution_percentage / 100.0)
    render_h = int(scene.render.resolution_y * scene.render.resolution_percentage / 100.0)
    if render_w <= 0 or render_h <= 0:
        raise ValueError(f"Invalid render resolution: {render_w}x{render_h}")

    src_w = int(intrinsics["width"])
    src_h = int(intrinsics["height"])
    if src_w <= 0 or src_h <= 0:
        raise ValueError(f"Invalid intrinsics resolution: {src_w}x{src_h}")

    scale_x = render_w / float(src_w)
    scale_y = render_h / float(src_h)
    fx = float(intrinsics["fx"]) * scale_x
    fy = float(intrinsics["fy"]) * scale_y
    cx = float(intrinsics["cx"]) * scale_x
    cy = float(intrinsics["cy"]) * scale_y

    cam_data = cam.data
    cam_data.type = "PERSP"
    cam_data.sensor_fit = "VERTICAL"

    sensor_height = float(cam_data.sensor_height)
    if sensor_height <= 0.0:
        raise ValueError(f"Invalid camera sensor height: {sensor_height}")

    cam_data.lens = fy * sensor_height / float(render_h)

    # Principal point offsets (cx/cy) relative to image center.
    cam_data.shift_x = (cx - (render_w / 2.0)) / float(render_w)
    cam_data.shift_y = (cy - (render_h / 2.0)) / float(render_h)

    return compute_camera_intrinsics(cam, scene)


def load_trajectory(path: str) -> list[dict]:
    """Load trajectory data for camera poses."""
    traj_path = Path(path)
    if not traj_path.exists():
        raise FileNotFoundError(f"Trajectory file not found: {traj_path}")

    frames: list[dict] = []
    if traj_path.suffix == ".jsonl":
        with open(traj_path, "r") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                frames.append(json.loads(line))
    else:
        with open(traj_path, "r") as f:
            data = json.load(f)
            if isinstance(data, list):
                frames = data
            elif isinstance(data, dict) and "frames" in data:
                frames = data["frames"]
            else:
                raise ValueError("Unsupported trajectory format")

    return frames


def apply_camera_pose(cam: bpy.types.Object, pose: list[float]) -> None:
    """Apply camera pose [x, y, z, qx, qy, qz, qw]."""
    cam.location = Vector(pose[:3])
    cam.rotation_mode = "QUATERNION"
    qx, qy, qz, qw = pose[3:7]
    cam.rotation_quaternion = (qw, qx, qy, qz)


def render_temporal_sequence(
    config: dict,
    cam: bpy.types.Object,
    output_dir: Path,
    output_ext: str,
) -> None:
    """Render temporal sequence and metadata."""
    temporal = config.get("temporal", {})
    if not temporal.get("enabled"):
        return

    frames_dir = output_dir / "frames"
    depth_dir = output_dir / "depth"
    normal_dir = output_dir / "normal"
    metadata_dir = output_dir / "metadata"
    frames_dir.mkdir(parents=True, exist_ok=True)
    depth_dir.mkdir(parents=True, exist_ok=True)
    normal_dir.mkdir(parents=True, exist_ok=True)
    metadata_dir.mkdir(parents=True, exist_ok=True)
    depth_enabled = temporal.get("depth", True)
    normal_enabled = temporal.get("normal", False)
    compositor_nodes = setup_compositor_outputs(output_dir, depth_enabled, normal_enabled)

    padding = int(temporal.get("frame_padding", 6))
    frame_start = int(temporal.get("frame_start", 1))
    frame_end = int(temporal.get("frame_end", 120))
    frame_step = int(temporal.get("frame_step", 1))
    fps = int(temporal.get("fps", 24))

    mode = temporal.get("mode", "turntable")
    trajectory = None
    if mode == "trajectory":
        trajectory_path = temporal.get("trajectory_path")
        if not trajectory_path:
            raise ValueError("temporal.mode=trajectory requires trajectory_path")
        trajectory = load_trajectory(trajectory_path)

    intrinsics_applied = False
    if temporal.get("apply_intrinsics", True):
        intrinsics_cfg = temporal.get("intrinsics")
        intrinsics_path = temporal.get("intrinsics_path")
        if intrinsics_cfg is None and intrinsics_path:
            with open(intrinsics_path, "r") as handle:
                intrinsics_cfg = json.load(handle)
        if intrinsics_cfg is not None:
            apply_camera_intrinsics(cam, bpy.context.scene, intrinsics_cfg)
            intrinsics_applied = True

    poses_path = Path(output_dir) / "metadata" / "poses.jsonl"
    poses_file = open(poses_path, "w") if temporal.get("write_poses", True) else None

    intrinsics: dict | None = None
    if temporal.get("write_intrinsics", True):
        intrinsics_path = Path(output_dir) / "metadata" / "intrinsics.json"
        intrinsics = compute_camera_intrinsics(cam, bpy.context.scene)
        with open(intrinsics_path, "w") as f:
            json.dump(intrinsics, f, indent=2)

    frame_numbers = list(range(frame_start, frame_end + 1, frame_step))
    if mode == "trajectory" and trajectory is not None:
        frame_numbers = frame_numbers[: len(trajectory)]

    turntable = temporal.get("turntable", {})
    azimuth_start = math.radians(turntable.get("azimuth_start_deg", 0.0))
    azimuth_end = math.radians(turntable.get("azimuth_end_deg", 360.0))
    distance = turntable.get("distance", 5.0)
    elevation = turntable.get("elevation_deg", 15.0)

    for idx, frame_number in enumerate(frame_numbers):
        bpy.context.scene.frame_set(frame_number)

        if mode == "turntable":
            if len(frame_numbers) > 1:
                t = idx / float(len(frame_numbers) - 1)
            else:
                t = 0.0
            angle = azimuth_start + (azimuth_end - azimuth_start) * t
            setup_camera_turntable(cam, angle, distance=distance, elevation_deg=elevation, target=Vector((0, 0, 0.5)))
        elif mode == "trajectory" and trajectory is not None:
            frame_data = trajectory[idx]
            pose = frame_data.get("camera_pose")
            source_timestamp_ms = frame_data.get("timestamp_ms")
            if pose is None:
                location = frame_data.get("location")
                rotation = frame_data.get("rotation_quat")
                if location and rotation:
                    pose = list(location) + list(rotation)
            if pose is None or len(pose) != 7:
                raise ValueError("Trajectory frame missing camera_pose")
            source_space = temporal.get("trajectory_space", "blender")
            if source_space != "blender":
                if convert_pose_space is None:
                    raise ValueError("Trajectory space conversion unavailable in render harness")
                pose = convert_pose_space(source_space, "blender", pose)
            apply_camera_pose(cam, pose)
        else:
            pass

        frame_label = f"{frame_number:0{padding}d}"
        bpy.context.scene.render.filepath = str(
            frames_dir / f"frame_{frame_label}.{output_ext}"
        )
        if compositor_nodes:
            update_compositor_paths(compositor_nodes, output_dir, frame_label)
        bpy.ops.render.render(write_still=True)

        if poses_file:
            cam_pose = cam.matrix_world.to_quaternion()
            cam_loc = cam.matrix_world.to_translation()
            pose = [cam_loc.x, cam_loc.y, cam_loc.z, cam_pose.x, cam_pose.y, cam_pose.z, cam_pose.w]
            if mode == "trajectory" and trajectory is not None:
                timestamp_ms = source_timestamp_ms
            else:
                timestamp_ms = None
            if not isinstance(timestamp_ms, (int, float)) or timestamp_ms < 0:
                timestamp_ms = float(1000.0 * idx / fps)
            poses_file.write(
                json.dumps(
                    {
                        "frame": idx,
                        "scene_frame": frame_number,
                        "timestamp_ms": timestamp_ms,
                        "camera_pose": pose,
                    }
                )
                + "\n"
            )

    if poses_file:
        poses_file.close()

    manifest_path = Path(output_dir) / "metadata" / "temporal_manifest.json"
    with open(manifest_path, "w") as f:
        json.dump(
            {
                "mode": mode,
                "fps": fps,
                "frame_start": frame_start,
                "frame_end": frame_end,
                "frame_step": frame_step,
                "frames_rendered": len(frame_numbers),
                "trajectory_space": temporal.get("trajectory_space", "blender") if mode == "trajectory" else None,
                "intrinsics_applied": intrinsics_applied,
                "intrinsics": intrinsics,
            },
            f,
            indent=2,
        )


def main() -> None:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True, help="Path to render config JSON")
    args = parser.parse_args(argv)

    with open(args.config, "r") as f:
        config = json.load(f)

    asset_path = config["asset_path"]
    output_dir = Path(config["output_dir"])

    print("Fab Render Harness")
    print(f"Asset: {asset_path}")
    print(f"Output: {output_dir}")

    load_lookdev_scene(config)
    setup_render_settings(config)
    setup_lighting(config)

    objects = import_asset(asset_path)
    normalize_asset(objects)
    setup_ground()

    cam = get_camera(config)

    output_ext = get_output_extension(config)

    if config.get("temporal", {}).get("enabled"):
        temporal_dir = output_dir / config.get("temporal", {}).get("output_subdir", "temporal")
        render_temporal_sequence(config, cam, temporal_dir, output_ext)

    if config.get("temporal", {}).get("render_static"):
        render_static_views(objects, str(output_dir), output_ext)

    if not config.get("temporal", {}).get("enabled"):
        render_static_views(objects, str(output_dir), output_ext)

    print("\nRender complete!")


if __name__ == "__main__":
    main()
