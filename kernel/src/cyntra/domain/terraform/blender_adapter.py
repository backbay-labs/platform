"""
Blender Adapter for Terraform Pipeline.

Enables interactive terrain editing in Blender with ops log recording.
Can be used in batch mode for CI or interactively for authoring.

Usage (from Blender):
    import sys
    sys.path.insert(0, '/path/to/kernel/src')
    from cyntra.domain.terraform.blender_adapter import TerraformBlenderAdapter

    adapter = TerraformBlenderAdapter('/path/to/world')
    adapter.setup_scene()
    adapter.import_heightmap()

    # Interactive brush painting creates ops entries
    adapter.start_recording()
    # ... paint with brushes ...
    adapter.stop_recording()
    adapter.save_ops()
"""

from __future__ import annotations

import json
import math
import struct
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

# Blender imports - only available when running inside Blender
try:
    import bpy
    import bmesh
    from mathutils import Vector, Matrix
    BLENDER_AVAILABLE = True
except ImportError:
    BLENDER_AVAILABLE = False
    bpy = None
    bmesh = None
    Vector = None
    Matrix = None


@dataclass
class BrushStroke:
    """A recorded brush stroke."""
    brush_id: str
    positions: list[tuple[float, float]]  # List of (x, y) world positions
    pressures: list[float]  # Pressure at each position
    timestamp_start: float = 0.0
    timestamp_end: float = 0.0

    def to_ops(self, seed_offset: int = 0) -> list[dict]:
        """Convert stroke to terrain ops."""
        ops = []
        for i, (pos, pressure) in enumerate(zip(self.positions, self.pressures)):
            ops.append({
                "op": "brush",
                "brush_id": self.brush_id,
                "x": pos[0],
                "y": pos[1],
                "pressure": pressure,
                "seed": seed_offset + i,
            })
        return ops


@dataclass
class TerraformSession:
    """Recording session for brush strokes."""
    world_id: str
    strokes: list[BrushStroke] = field(default_factory=list)
    recording: bool = False
    current_stroke: BrushStroke | None = None


class TerraformBlenderAdapter:
    """Blender adapter for Terraform terrain editing."""

    def __init__(self, world_path: str | Path):
        if not BLENDER_AVAILABLE:
            raise RuntimeError("TerraformBlenderAdapter must be run from within Blender")

        self.world_path = Path(world_path)
        self.config = self._load_world_config()
        self.session = TerraformSession(world_id=self.config.get("world_id", "unknown"))

        self._terrain_obj: Any = None
        self._brush_collection: Any = None
        self._loaded_brushpacks: dict[str, Any] = {}

    def _load_world_config(self) -> dict:
        """Load world configuration."""
        import yaml

        config_path = self.world_path / "world.yaml"
        if not config_path.exists():
            raise FileNotFoundError(f"World config not found: {config_path}")

        with open(config_path) as f:
            return yaml.safe_load(f)

    def setup_scene(self) -> None:
        """Setup Blender scene for terrain editing."""
        # Create new scene or clear existing
        scene = bpy.context.scene

        # Set up units (meters)
        scene.unit_settings.system = 'METRIC'
        scene.unit_settings.length_unit = 'METERS'

        # Create collections
        if "Terraform" not in bpy.data.collections:
            terraform_col = bpy.data.collections.new("Terraform")
            scene.collection.children.link(terraform_col)
        else:
            terraform_col = bpy.data.collections["Terraform"]

        # Create sub-collections
        for col_name in ["Terrain", "Brushes", "Scatter", "City"]:
            if col_name not in bpy.data.collections:
                sub_col = bpy.data.collections.new(col_name)
                terraform_col.children.link(sub_col)

        self._brush_collection = bpy.data.collections["Brushes"]

        # Set viewport settings
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.type = 'MATERIAL'
                space.overlay.show_floor = True
                space.overlay.show_axis_x = True
                space.overlay.show_axis_y = True

        print(f"Scene setup complete for world: {self.session.world_id}")

    def import_heightmap(self, source: str | None = None) -> None:
        """Import heightmap and create terrain mesh."""
        terrain_config = self.config.get("terrain", {})
        extent = terrain_config.get("extent_m", [1024, 1024])
        height_config = terrain_config.get("height", {})

        # Determine source
        if source is None:
            base_source = terrain_config.get("base_source", {})
            source_type = base_source.get("type", "flat")
        else:
            source_type = "file"

        # Create terrain mesh
        if source_type == "flat":
            self._create_flat_terrain(extent, height_config.get("base_m", 0))
        elif source_type == "noise":
            self._create_noise_terrain(extent, terrain_config.get("base_source", {}))
        elif source_type == "file":
            self._import_heightmap_file(source, extent, height_config)
        else:
            print(f"Unknown source type: {source_type}")
            self._create_flat_terrain(extent, 0)

        print(f"Terrain imported: {extent[0]}m x {extent[1]}m")

    def _create_flat_terrain(self, extent: list[float], base_height: float) -> None:
        """Create a flat terrain plane."""
        # Create subdivided plane
        bpy.ops.mesh.primitive_plane_add(
            size=1,
            location=(extent[0] / 2, extent[1] / 2, base_height)
        )

        terrain = bpy.context.active_object
        terrain.name = "Terrain"
        terrain.scale = (extent[0], extent[1], 1)

        # Apply scale
        bpy.ops.object.transform_apply(scale=True)

        # Subdivide for detail
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.subdivide(number_cuts=64)
        bpy.ops.object.mode_set(mode='OBJECT')

        # Move to terrain collection
        self._move_to_collection(terrain, "Terrain")

        self._terrain_obj = terrain

    def _create_noise_terrain(self, extent: list[float], noise_config: dict) -> None:
        """Create terrain with procedural noise."""
        import numpy as np

        # First create flat terrain
        self._create_flat_terrain(extent, noise_config.get("base_m", 0))

        terrain = self._terrain_obj
        mesh = terrain.data

        # Apply noise using displace modifier
        noise_tex = bpy.data.textures.new("TerrainNoise", type='CLOUDS')
        noise_tex.noise_scale = noise_config.get("noise_scale", 0.01) * extent[0]
        noise_tex.noise_depth = noise_config.get("noise_octaves", 4)

        displace = terrain.modifiers.new("Displace", 'DISPLACE')
        displace.texture = noise_tex
        displace.strength = noise_config.get("noise_amplitude_m", 30)
        displace.direction = 'Z'

        # Apply modifier
        bpy.ops.object.modifier_apply(modifier="Displace")

        print(f"Noise terrain created with amplitude: {noise_config.get('noise_amplitude_m', 30)}m")

    def _import_heightmap_file(self, filepath: str, extent: list[float], height_config: dict) -> None:
        """Import terrain from heightmap file."""
        from PIL import Image
        import numpy as np

        filepath = Path(filepath)

        if filepath.suffix.lower() == '.r16':
            # Raw 16-bit heightmap
            with open(filepath, 'rb') as f:
                data = np.frombuffer(f.read(), dtype=np.uint16)
            size = int(math.sqrt(len(data)))
            heightmap = data.reshape((size, size)).astype(np.float32) / 65535.0
        elif filepath.suffix.lower() in ['.png', '.tif', '.tiff']:
            img = Image.open(filepath)
            heightmap = np.array(img).astype(np.float32)
            if heightmap.max() > 1:
                heightmap = heightmap / 65535.0 if heightmap.max() > 255 else heightmap / 255.0
        else:
            raise ValueError(f"Unsupported heightmap format: {filepath.suffix}")

        height_range = height_config.get("max_m", 500) - height_config.get("min_m", -50)
        height_offset = height_config.get("min_m", -50)

        # Create mesh from heightmap
        self._create_terrain_from_heightmap(heightmap, extent, height_range, height_offset)

    def _create_terrain_from_heightmap(
        self,
        heightmap,
        extent: list[float],
        height_range: float,
        height_offset: float
    ) -> None:
        """Create terrain mesh from heightmap array."""
        import numpy as np

        h, w = heightmap.shape

        # Downsample if too large
        max_verts = 256
        if w > max_verts or h > max_verts:
            step_x = max(1, w // max_verts)
            step_y = max(1, h // max_verts)
            heightmap = heightmap[::step_y, ::step_x]
            h, w = heightmap.shape

        # Create mesh
        mesh = bpy.data.meshes.new("TerrainMesh")
        terrain = bpy.data.objects.new("Terrain", mesh)

        # Create vertices
        verts = []
        for y in range(h):
            for x in range(w):
                px = (x / (w - 1)) * extent[0]
                py = (y / (h - 1)) * extent[1]
                pz = heightmap[y, x] * height_range + height_offset
                verts.append((px, py, pz))

        # Create faces (quads)
        faces = []
        for y in range(h - 1):
            for x in range(w - 1):
                v0 = y * w + x
                v1 = v0 + 1
                v2 = v0 + w + 1
                v3 = v0 + w
                faces.append((v0, v1, v2, v3))

        mesh.from_pydata(verts, [], faces)
        mesh.update()

        # Link to scene
        bpy.context.collection.objects.link(terrain)
        self._move_to_collection(terrain, "Terrain")

        self._terrain_obj = terrain

    def _move_to_collection(self, obj, collection_name: str) -> None:
        """Move object to specified collection."""
        target_col = bpy.data.collections.get(collection_name)
        if target_col is None:
            return

        # Remove from all current collections
        for col in obj.users_collection:
            col.objects.unlink(obj)

        # Add to target
        target_col.objects.link(obj)

    def load_brushpack(self, brushpack_path: str | Path) -> str:
        """Load a brushpack for use."""
        from .config import BrushConfig
        from .brush import load_brushpack

        brushpack_path = Path(brushpack_path)

        pack = load_brushpack(brushpack_path)
        brush_id = pack.config.brush_id

        self._loaded_brushpacks[brush_id] = pack

        print(f"Loaded brushpack: {brush_id} ({pack.config.display_name})")
        return brush_id

    def set_active_brush(self, brush_id: str) -> None:
        """Set the active brush for painting."""
        if brush_id not in self._loaded_brushpacks:
            raise ValueError(f"Brush not loaded: {brush_id}")

        # Store active brush in scene properties
        bpy.context.scene["terraform_active_brush"] = brush_id
        print(f"Active brush: {brush_id}")

    def start_recording(self) -> None:
        """Start recording brush strokes."""
        self.session.recording = True
        print("Recording started")

    def stop_recording(self) -> None:
        """Stop recording brush strokes."""
        self.session.recording = False
        print(f"Recording stopped. {len(self.session.strokes)} strokes recorded.")

    def record_stroke(self, brush_id: str, positions: list[tuple[float, float]], pressures: list[float]) -> None:
        """Record a brush stroke."""
        import time

        stroke = BrushStroke(
            brush_id=brush_id,
            positions=positions,
            pressures=pressures,
            timestamp_start=time.time(),
            timestamp_end=time.time(),
        )

        self.session.strokes.append(stroke)

    def apply_brush_at(self, x: float, y: float, pressure: float = 1.0) -> None:
        """Apply currently active brush at world position."""
        if self._terrain_obj is None:
            print("No terrain loaded")
            return

        brush_id = bpy.context.scene.get("terraform_active_brush")
        if brush_id is None or brush_id not in self._loaded_brushpacks:
            print("No active brush set")
            return

        pack = self._loaded_brushpacks[brush_id]

        # Get terrain mesh
        mesh = self._terrain_obj.data

        # Calculate brush footprint
        stamp_size = pack.config.stamp.size_m
        height_range = pack.config.stamp.height_range_m

        # Find affected vertices
        affected = []
        for i, vert in enumerate(mesh.vertices):
            vx, vy, vz = vert.co
            dx = vx - x
            dy = vy - y
            dist = math.sqrt(dx*dx + dy*dy)

            if dist < stamp_size[0] / 2:
                # Calculate brush falloff
                falloff = 1.0 - (dist / (stamp_size[0] / 2))
                affected.append((i, falloff))

        # Apply height modification
        if pack.stamp_data is not None:
            stamp = pack.get_stamp_at_scale((64, 64))

            for vert_idx, falloff in affected:
                vert = mesh.vertices[vert_idx]
                vx, vy, vz = vert.co

                # Sample stamp at vertex position
                sx = int(((vx - x) / stamp_size[0] + 0.5) * 63)
                sy = int(((vy - y) / stamp_size[1] + 0.5) * 63)
                sx = max(0, min(63, sx))
                sy = max(0, min(63, sy))

                stamp_value = stamp[sy, sx]
                height_mod = stamp_value * (height_range[1] - height_range[0]) + height_range[0]

                # Apply with pressure and falloff
                vert.co.z += height_mod * pressure * falloff * pack.config.stamp.blend_strength

        mesh.update()

        # Record if recording
        if self.session.recording:
            if self.session.current_stroke is None or self.session.current_stroke.brush_id != brush_id:
                # Start new stroke
                if self.session.current_stroke is not None:
                    self.session.strokes.append(self.session.current_stroke)
                self.session.current_stroke = BrushStroke(brush_id=brush_id, positions=[], pressures=[])

            self.session.current_stroke.positions.append((x, y))
            self.session.current_stroke.pressures.append(pressure)

    def finish_stroke(self) -> None:
        """Finish current stroke and add to session."""
        if self.session.current_stroke is not None and self.session.current_stroke.positions:
            self.session.strokes.append(self.session.current_stroke)
            self.session.current_stroke = None

    def save_ops(self, output_path: str | Path | None = None) -> Path:
        """Save recorded strokes as ops log."""
        if output_path is None:
            output_path = self.world_path / "terrain_ops.jsonl"
        else:
            output_path = Path(output_path)

        # Convert strokes to ops
        ops = []
        seed_offset = 0
        for stroke in self.session.strokes:
            stroke_ops = stroke.to_ops(seed_offset)
            ops.extend(stroke_ops)
            seed_offset += len(stroke_ops)

        # Write ops
        with open(output_path, 'w') as f:
            for op in ops:
                f.write(json.dumps(op) + '\n')

        print(f"Saved {len(ops)} ops to {output_path}")
        return output_path

    def export_heightmap(self, output_path: str | Path, format: str = "r16") -> Path:
        """Export terrain as heightmap."""
        import numpy as np

        if self._terrain_obj is None:
            raise RuntimeError("No terrain loaded")

        output_path = Path(output_path)
        mesh = self._terrain_obj.data

        # Get terrain bounds
        terrain_config = self.config.get("terrain", {})
        extent = terrain_config.get("extent_m", [1024, 1024])
        height_config = terrain_config.get("height", {})
        height_min = height_config.get("min_m", -50)
        height_max = height_config.get("max_m", 500)
        height_range = height_max - height_min

        # Determine resolution
        resolution = terrain_config.get("resolution", [1024, 1024])

        # Sample heights
        heightmap = np.zeros((resolution[1], resolution[0]), dtype=np.float32)

        # Build KD tree for vertex lookup
        from mathutils import kdtree
        kd = kdtree.KDTree(len(mesh.vertices))
        for i, v in enumerate(mesh.vertices):
            kd.insert(v.co, i)
        kd.balance()

        for y in range(resolution[1]):
            for x in range(resolution[0]):
                wx = (x / (resolution[0] - 1)) * extent[0]
                wy = (y / (resolution[1] - 1)) * extent[1]

                # Find nearest vertex
                co, idx, dist = kd.find((wx, wy, 0))
                if idx is not None:
                    height = mesh.vertices[idx].co.z
                    normalized = (height - height_min) / height_range
                    heightmap[y, x] = max(0, min(1, normalized))

        # Save in requested format
        if format == "r16":
            data = (heightmap * 65535).astype(np.uint16)
            with open(output_path, 'wb') as f:
                f.write(data.tobytes())
        elif format == "png":
            from PIL import Image
            data = (heightmap * 65535).astype(np.uint16)
            img = Image.fromarray(data, mode='I;16')
            img.save(output_path)
        else:
            raise ValueError(f"Unsupported format: {format}")

        print(f"Exported heightmap: {output_path}")
        return output_path

    def import_gis(self, shapefile_path: str | Path, layer_type: str = "roads") -> int:
        """Import GIS data (shapefile, GeoJSON) as city elements."""
        import json as json_lib

        shapefile_path = Path(shapefile_path)

        if shapefile_path.suffix.lower() == '.geojson':
            with open(shapefile_path) as f:
                geojson = json_lib.load(f)

            features = geojson.get("features", [])
        else:
            # Would need pyshp for .shp files
            raise ValueError("Only GeoJSON supported currently. Install pyshp for .shp support.")

        count = 0
        for feature in features:
            geom = feature.get("geometry", {})
            props = feature.get("properties", {})
            geom_type = geom.get("type", "")

            if layer_type == "roads" and geom_type == "LineString":
                coords = geom.get("coordinates", [])
                self._create_road_curve(coords, props)
                count += 1
            elif layer_type == "buildings" and geom_type == "Polygon":
                coords = geom.get("coordinates", [[]])[0]  # Outer ring
                self._create_building_footprint(coords, props)
                count += 1

        print(f"Imported {count} {layer_type} features")
        return count

    def _create_road_curve(self, coords: list, properties: dict) -> None:
        """Create a road curve from coordinates."""
        # Create curve
        curve = bpy.data.curves.new("Road", type='CURVE')
        curve.dimensions = '3D'

        spline = curve.splines.new('POLY')
        spline.points.add(len(coords) - 1)

        for i, coord in enumerate(coords):
            x, y = coord[0], coord[1]
            z = coord[2] if len(coord) > 2 else 0
            spline.points[i].co = (x, y, z, 1)

        obj = bpy.data.objects.new("Road", curve)
        bpy.context.collection.objects.link(obj)
        self._move_to_collection(obj, "City")

    def _create_building_footprint(self, coords: list, properties: dict) -> None:
        """Create a building footprint mesh."""
        # Create mesh from polygon
        verts = [(c[0], c[1], 0) for c in coords[:-1]]  # Exclude closing point

        mesh = bpy.data.meshes.new("Building")
        obj = bpy.data.objects.new("Building", mesh)

        # Create face
        faces = [tuple(range(len(verts)))]
        mesh.from_pydata(verts, [], faces)
        mesh.update()

        # Add solidify for height
        height = properties.get("height", 10)
        solidify = obj.modifiers.new("Height", 'SOLIDIFY')
        solidify.thickness = height
        solidify.offset = 1  # Extrude upward

        bpy.context.collection.objects.link(obj)
        self._move_to_collection(obj, "City")


def register_blender_operators():
    """Register Blender operators for Terraform UI."""
    if not BLENDER_AVAILABLE:
        return

    class TERRAFORM_OT_apply_brush(bpy.types.Operator):
        """Apply terraform brush at cursor"""
        bl_idname = "terraform.apply_brush"
        bl_label = "Apply Terraform Brush"
        bl_options = {'REGISTER', 'UNDO'}

        def modal(self, context, event):
            if event.type == 'MOUSEMOVE':
                # Get 3D position from mouse
                region = context.region
                rv3d = context.region_data
                coord = event.mouse_region_x, event.mouse_region_y

                # Cast ray to find terrain intersection
                view_vector = bpy.context.space_data.region_3d.view_rotation @ Vector((0, 0, -1))
                ray_origin = bpy.context.space_data.region_3d.view_location

                # Simplified - would need proper ray casting
                adapter = context.scene.get("terraform_adapter")
                if adapter and event.value == 'PRESS':
                    adapter.apply_brush_at(coord[0], coord[1], event.pressure)

            elif event.type in {'RIGHTMOUSE', 'ESC'}:
                return {'CANCELLED'}
            elif event.type == 'LEFTMOUSE' and event.value == 'RELEASE':
                adapter = context.scene.get("terraform_adapter")
                if adapter:
                    adapter.finish_stroke()
                return {'FINISHED'}

            return {'RUNNING_MODAL'}

        def invoke(self, context, event):
            context.window_manager.modal_handler_add(self)
            return {'RUNNING_MODAL'}

    bpy.utils.register_class(TERRAFORM_OT_apply_brush)


# Module-level convenience functions for scripting
_active_adapter: TerraformBlenderAdapter | None = None


def get_adapter() -> TerraformBlenderAdapter | None:
    """Get the active adapter instance."""
    return _active_adapter


def init(world_path: str | Path) -> TerraformBlenderAdapter:
    """Initialize terraform adapter for a world."""
    global _active_adapter
    _active_adapter = TerraformBlenderAdapter(world_path)
    _active_adapter.setup_scene()
    return _active_adapter
