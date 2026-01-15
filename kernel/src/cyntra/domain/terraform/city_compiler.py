"""
City compiler - generates GLB meshes from city operations.

Produces:
- buildings_blockout.glb - Extruded building footprints
- roads.glb - Road surface meshes
- lots.json - Lot metadata for runtime
"""

import json
import math
import struct
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from .city_ops import CityOpsLog, LotOp, RoadOp, SpawnOp


@dataclass
class CityCompileResult:
    """Result of city compilation."""
    success: bool
    buildings_vertices: int = 0
    buildings_triangles: int = 0
    roads_vertices: int = 0
    roads_triangles: int = 0
    lot_count: int = 0
    road_count: int = 0
    spawn_count: int = 0
    errors: list[str] = field(default_factory=list)


class CityCompiler:
    """Compiles city operations into GLB meshes."""

    def __init__(self, heightmap: np.ndarray | None = None, meters_per_pixel: float = 1.0):
        """
        Initialize city compiler.

        Args:
            heightmap: Optional heightmap for ground-conforming geometry
            meters_per_pixel: Scale factor for heightmap sampling
        """
        self.heightmap = heightmap
        self.meters_per_pixel = meters_per_pixel

    def compile(
        self,
        ops_log: CityOpsLog,
        output_dir: Path,
        world_config: Any = None,
    ) -> CityCompileResult:
        """
        Compile city operations to output files.

        Args:
            ops_log: City operations log
            output_dir: Directory for output files
            world_config: Optional world configuration

        Returns:
            CityCompileResult with statistics
        """
        output_dir.mkdir(parents=True, exist_ok=True)
        errors: list[str] = []

        lots = ops_log.get_lots()
        roads = ops_log.get_roads()
        spawns = ops_log.get_spawns()

        # Generate buildings GLB
        buildings_path = output_dir / "buildings_blockout.glb"
        b_verts, b_tris = self._generate_buildings_glb(lots, buildings_path)

        # Generate roads GLB
        roads_path = output_dir / "roads.glb"
        r_verts, r_tris = self._generate_roads_glb(roads, roads_path)

        # Generate lots.json
        lots_path = output_dir / "lots.json"
        self._generate_lots_json(lots, spawns, lots_path)

        # Generate spawns marker file
        spawns_path = output_dir / "spawns.json"
        self._generate_spawns_json(spawns, spawns_path)

        return CityCompileResult(
            success=len(errors) == 0,
            buildings_vertices=b_verts,
            buildings_triangles=b_tris,
            roads_vertices=r_verts,
            roads_triangles=r_tris,
            lot_count=len(lots),
            road_count=len(roads),
            spawn_count=len(spawns),
            errors=errors,
        )

    def _get_ground_height(self, x: float, y: float) -> float:
        """Sample ground height from heightmap."""
        if self.heightmap is None:
            return 0.0

        # Convert world coords to pixel coords
        px = int(x / self.meters_per_pixel)
        py = int(y / self.meters_per_pixel)

        # Clamp to bounds
        h, w = self.heightmap.shape
        px = max(0, min(px, w - 1))
        py = max(0, min(py, h - 1))

        return float(self.heightmap[py, px])

    def _generate_buildings_glb(
        self,
        lots: list[LotOp],
        output_path: Path,
    ) -> tuple[int, int]:
        """Generate GLB file with building blockout meshes."""
        if not lots:
            # Write empty GLB
            self._write_empty_glb(output_path)
            return 0, 0

        all_vertices: list[tuple[float, float, float]] = []
        all_normals: list[tuple[float, float, float]] = []
        all_indices: list[int] = []
        vertex_offset = 0

        for lot in lots:
            if len(lot.polygon) < 3:
                continue

            # Get ground height at centroid
            cx = sum(p[0] for p in lot.polygon) / len(lot.polygon)
            cy = sum(p[1] for p in lot.polygon) / len(lot.polygon)
            ground_z = self._get_ground_height(cx, cy)

            # Generate extruded building mesh
            verts, normals, indices = self._extrude_polygon(
                lot.polygon,
                ground_z,
                lot.height_m,
            )

            # Add to combined mesh
            for i in indices:
                all_indices.append(i + vertex_offset)
            all_vertices.extend(verts)
            all_normals.extend(normals)
            vertex_offset += len(verts)

        # Write GLB
        self._write_glb(
            output_path,
            all_vertices,
            all_normals,
            all_indices,
            "Buildings",
        )

        return len(all_vertices), len(all_indices) // 3

    def _extrude_polygon(
        self,
        polygon: list[tuple[float, float]],
        base_z: float,
        height: float,
    ) -> tuple[list[tuple[float, float, float]], list[tuple[float, float, float]], list[int]]:
        """
        Extrude a 2D polygon to create a 3D building.

        Returns vertices, normals, and indices.
        """
        n = len(polygon)
        vertices: list[tuple[float, float, float]] = []
        normals: list[tuple[float, float, float]] = []
        indices: list[int] = []

        # Bottom face vertices
        for x, y in polygon:
            vertices.append((x, base_z, y))  # Convert to X, Y(up), Z
            normals.append((0.0, -1.0, 0.0))

        # Top face vertices
        for x, y in polygon:
            vertices.append((x, base_z + height, y))
            normals.append((0.0, 1.0, 0.0))

        # Bottom face triangles (fan from first vertex)
        for i in range(1, n - 1):
            indices.extend([0, i + 1, i])  # Reversed for correct winding

        # Top face triangles
        top_offset = n
        for i in range(1, n - 1):
            indices.extend([top_offset, top_offset + i, top_offset + i + 1])

        # Side faces
        side_offset = len(vertices)
        for i in range(n):
            i_next = (i + 1) % n

            # Calculate normal for this wall
            x1, y1 = polygon[i]
            x2, y2 = polygon[i_next]
            dx = x2 - x1
            dy = y2 - y1
            length = math.sqrt(dx * dx + dy * dy)
            if length > 0:
                nx = dy / length  # Perpendicular in XZ plane
                nz = -dx / length
            else:
                nx, nz = 1.0, 0.0

            # Four vertices for this wall quad
            v_idx = len(vertices)
            vertices.append((x1, base_z, y1))
            vertices.append((x2, base_z, y2))
            vertices.append((x2, base_z + height, y2))
            vertices.append((x1, base_z + height, y1))

            for _ in range(4):
                normals.append((nx, 0.0, nz))

            # Two triangles for quad
            indices.extend([v_idx, v_idx + 1, v_idx + 2])
            indices.extend([v_idx, v_idx + 2, v_idx + 3])

        return vertices, normals, indices

    def _generate_roads_glb(
        self,
        roads: list[RoadOp],
        output_path: Path,
    ) -> tuple[int, int]:
        """Generate GLB file with road surface meshes."""
        if not roads:
            self._write_empty_glb(output_path)
            return 0, 0

        all_vertices: list[tuple[float, float, float]] = []
        all_normals: list[tuple[float, float, float]] = []
        all_indices: list[int] = []
        vertex_offset = 0

        for road in roads:
            if len(road.points) < 2:
                continue

            # Generate road mesh
            verts, normals, indices = self._generate_road_mesh(
                road.points,
                road.width_m,
                road.sidewalk,
                road.sidewalk_width_m,
            )

            for i in indices:
                all_indices.append(i + vertex_offset)
            all_vertices.extend(verts)
            all_normals.extend(normals)
            vertex_offset += len(verts)

        self._write_glb(
            output_path,
            all_vertices,
            all_normals,
            all_indices,
            "Roads",
        )

        return len(all_vertices), len(all_indices) // 3

    def _generate_road_mesh(
        self,
        points: list[tuple[float, float]],
        width: float,
        sidewalk: bool,
        sidewalk_width: float,
    ) -> tuple[list[tuple[float, float, float]], list[tuple[float, float, float]], list[int]]:
        """Generate road surface mesh from centerline points."""
        vertices: list[tuple[float, float, float]] = []
        normals: list[tuple[float, float, float]] = []
        indices: list[int] = []

        half_width = width / 2
        road_height = 0.05  # Slight elevation above ground

        for i in range(len(points) - 1):
            x1, y1 = points[i]
            x2, y2 = points[i + 1]

            # Direction and perpendicular
            dx = x2 - x1
            dy = y2 - y1
            length = math.sqrt(dx * dx + dy * dy)
            if length < 0.001:
                continue

            # Perpendicular (in XZ plane)
            px = -dy / length
            py = dx / length

            # Get ground heights
            z1 = self._get_ground_height(x1, y1) + road_height
            z2 = self._get_ground_height(x2, y2) + road_height

            # Road quad vertices
            v_idx = len(vertices)
            vertices.append((x1 - px * half_width, z1, y1 - py * half_width))
            vertices.append((x1 + px * half_width, z1, y1 + py * half_width))
            vertices.append((x2 + px * half_width, z2, y2 + py * half_width))
            vertices.append((x2 - px * half_width, z2, y2 - py * half_width))

            for _ in range(4):
                normals.append((0.0, 1.0, 0.0))

            indices.extend([v_idx, v_idx + 1, v_idx + 2])
            indices.extend([v_idx, v_idx + 2, v_idx + 3])

            # Sidewalks
            if sidewalk:
                sw_height = road_height + 0.15  # Curb height

                # Left sidewalk
                v_idx = len(vertices)
                sw_outer = half_width + sidewalk_width
                vertices.append((x1 - px * half_width, z1 + 0.15, y1 - py * half_width))
                vertices.append((x1 - px * sw_outer, z1 + 0.15, y1 - py * sw_outer))
                vertices.append((x2 - px * sw_outer, z2 + 0.15, y2 - py * sw_outer))
                vertices.append((x2 - px * half_width, z2 + 0.15, y2 - py * half_width))
                for _ in range(4):
                    normals.append((0.0, 1.0, 0.0))
                indices.extend([v_idx, v_idx + 1, v_idx + 2])
                indices.extend([v_idx, v_idx + 2, v_idx + 3])

                # Right sidewalk
                v_idx = len(vertices)
                vertices.append((x1 + px * half_width, z1 + 0.15, y1 + py * half_width))
                vertices.append((x1 + px * sw_outer, z1 + 0.15, y1 + py * sw_outer))
                vertices.append((x2 + px * sw_outer, z2 + 0.15, y2 + py * sw_outer))
                vertices.append((x2 + px * half_width, z2 + 0.15, y2 + py * half_width))
                for _ in range(4):
                    normals.append((0.0, 1.0, 0.0))
                indices.extend([v_idx, v_idx + 2, v_idx + 1])
                indices.extend([v_idx, v_idx + 3, v_idx + 2])

        return vertices, normals, indices

    def _generate_lots_json(
        self,
        lots: list[LotOp],
        spawns: list[SpawnOp],
        output_path: Path,
    ) -> None:
        """Generate lots.json with metadata."""
        lots_data = []
        for lot in lots:
            lots_data.append({
                "lot_id": lot.lot_id,
                "polygon": [list(p) for p in lot.polygon],
                "zoning": lot.zoning,
                "height_m": lot.height_m,
                "floors": lot.floors,
                "facade_style": lot.facade_style,
                "centroid": [
                    sum(p[0] for p in lot.polygon) / len(lot.polygon),
                    sum(p[1] for p in lot.polygon) / len(lot.polygon),
                ],
                "area_m2": self._polygon_area(lot.polygon),
                "metadata": lot.metadata,
            })

        output = {
            "schema_version": "1.0",
            "lot_count": len(lots),
            "lots": lots_data,
            "zoning_summary": self._summarize_zoning(lots),
        }

        with open(output_path, "w") as f:
            json.dump(output, f, indent=2)

    def _generate_spawns_json(
        self,
        spawns: list[SpawnOp],
        output_path: Path,
    ) -> None:
        """Generate spawns.json with spawn point data."""
        spawns_data = []
        for spawn in spawns:
            spawns_data.append({
                "spawn_id": spawn.spawn_id,
                "position": list(spawn.pos),
                "spawn_type": spawn.spawn_type,
                "rotation_deg": spawn.rotation_deg,
                "metadata": spawn.metadata,
            })

        output = {
            "schema_version": "1.0",
            "spawn_count": len(spawns),
            "spawns": spawns_data,
            "player_spawns": [s for s in spawns_data if s["spawn_type"] == "player"],
        }

        with open(output_path, "w") as f:
            json.dump(output, f, indent=2)

    def _polygon_area(self, polygon: list[tuple[float, float]]) -> float:
        """Calculate polygon area using shoelace formula."""
        n = len(polygon)
        if n < 3:
            return 0.0

        area = 0.0
        for i in range(n):
            j = (i + 1) % n
            area += polygon[i][0] * polygon[j][1]
            area -= polygon[j][0] * polygon[i][1]

        return abs(area) / 2.0

    def _summarize_zoning(self, lots: list[LotOp]) -> dict[str, Any]:
        """Summarize zoning statistics."""
        zoning_counts: dict[str, int] = {}
        zoning_area: dict[str, float] = {}

        for lot in lots:
            zoning = lot.zoning
            area = self._polygon_area(lot.polygon)

            zoning_counts[zoning] = zoning_counts.get(zoning, 0) + 1
            zoning_area[zoning] = zoning_area.get(zoning, 0.0) + area

        return {
            "counts": zoning_counts,
            "area_m2": zoning_area,
        }

    def _write_glb(
        self,
        path: Path,
        vertices: list[tuple[float, float, float]],
        normals: list[tuple[float, float, float]],
        indices: list[int],
        mesh_name: str,
    ) -> None:
        """Write a GLB (binary glTF) file."""
        if not vertices:
            self._write_empty_glb(path)
            return

        # Convert to numpy arrays
        positions = np.array(vertices, dtype=np.float32)
        norms = np.array(normals, dtype=np.float32)
        idx = np.array(indices, dtype=np.uint32)

        # Calculate bounds
        pos_min = positions.min(axis=0).tolist()
        pos_max = positions.max(axis=0).tolist()

        # Create binary buffer
        pos_bytes = positions.tobytes()
        norm_bytes = norms.tobytes()
        idx_bytes = idx.tobytes()

        # Pad to 4-byte alignment
        def pad4(data: bytes) -> bytes:
            padding = (4 - len(data) % 4) % 4
            return data + b'\x00' * padding

        pos_bytes = pad4(pos_bytes)
        norm_bytes = pad4(norm_bytes)
        idx_bytes = pad4(idx_bytes)

        buffer_data = pos_bytes + norm_bytes + idx_bytes
        buffer_length = len(buffer_data)

        # Buffer views
        pos_view = {"buffer": 0, "byteOffset": 0, "byteLength": len(pos_bytes)}
        norm_view = {"buffer": 0, "byteOffset": len(pos_bytes), "byteLength": len(norm_bytes)}
        idx_view = {"buffer": 0, "byteOffset": len(pos_bytes) + len(norm_bytes), "byteLength": len(idx_bytes)}

        # Accessors
        accessors = [
            {
                "bufferView": 0,
                "componentType": 5126,  # FLOAT
                "count": len(vertices),
                "type": "VEC3",
                "min": pos_min,
                "max": pos_max,
            },
            {
                "bufferView": 1,
                "componentType": 5126,
                "count": len(normals),
                "type": "VEC3",
            },
            {
                "bufferView": 2,
                "componentType": 5125,  # UNSIGNED_INT
                "count": len(indices),
                "type": "SCALAR",
            },
        ]

        # Build glTF JSON
        gltf = {
            "asset": {"version": "2.0", "generator": "cyntra-terraform"},
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0, "name": mesh_name}],
            "meshes": [{
                "name": mesh_name,
                "primitives": [{
                    "attributes": {"POSITION": 0, "NORMAL": 1},
                    "indices": 2,
                    "mode": 4,  # TRIANGLES
                }],
            }],
            "accessors": accessors,
            "bufferViews": [pos_view, norm_view, idx_view],
            "buffers": [{"byteLength": buffer_length}],
        }

        # Encode JSON
        json_str = json.dumps(gltf, separators=(',', ':'))
        json_bytes = json_str.encode('utf-8')

        # Pad JSON to 4-byte alignment
        json_padding = (4 - len(json_bytes) % 4) % 4
        json_bytes += b' ' * json_padding

        # Build GLB
        # Header: magic + version + length
        # Chunk 0: JSON
        # Chunk 1: BIN

        total_length = 12 + 8 + len(json_bytes) + 8 + len(buffer_data)

        with open(path, 'wb') as f:
            # GLB header
            f.write(b'glTF')  # magic
            f.write(struct.pack('<I', 2))  # version
            f.write(struct.pack('<I', total_length))  # total length

            # JSON chunk
            f.write(struct.pack('<I', len(json_bytes)))  # chunk length
            f.write(b'JSON')  # chunk type
            f.write(json_bytes)

            # BIN chunk
            f.write(struct.pack('<I', len(buffer_data)))
            f.write(b'BIN\x00')
            f.write(buffer_data)

    def _write_empty_glb(self, path: Path) -> None:
        """Write an empty GLB file."""
        gltf = {
            "asset": {"version": "2.0", "generator": "cyntra-terraform"},
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "meshes": [],
        }

        json_str = json.dumps(gltf, separators=(',', ':'))
        json_bytes = json_str.encode('utf-8')
        json_padding = (4 - len(json_bytes) % 4) % 4
        json_bytes += b' ' * json_padding

        total_length = 12 + 8 + len(json_bytes)

        with open(path, 'wb') as f:
            f.write(b'glTF')
            f.write(struct.pack('<I', 2))
            f.write(struct.pack('<I', total_length))
            f.write(struct.pack('<I', len(json_bytes)))
            f.write(b'JSON')
            f.write(json_bytes)
