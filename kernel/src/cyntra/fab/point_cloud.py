"""
Point Cloud to Mesh Conversion - Convert PLY point clouds to triangle meshes.

Supports two backends:
- Open3D: Python-based, Poisson surface reconstruction
- Blender: Blender CLI-based, ball pivoting algorithm

Used in the Gen3R pipeline to convert video-derived point clouds to GLB meshes.

Usage:
    from cyntra.fab.point_cloud import PointCloudConverter

    # Using Open3D (default)
    converter = PointCloudConverter()
    result = await converter.to_mesh("pcds.ply", "output.glb")

    # Using Blender
    converter = PointCloudConverter(backend="blender")
    result = await converter.to_mesh("pcds.ply", "output.glb")

References:
    - Open3D Poisson: http://www.open3d.org/docs/release/tutorial/geometry/surface_reconstruction.html
    - Blender API: https://docs.blender.org/api/current/
"""

from __future__ import annotations

import asyncio
import base64
import io
import subprocess
import tempfile
import time
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger(__name__)


# =============================================================================
# TYPES
# =============================================================================


class MeshBackend(Enum):
    """Point cloud to mesh backend."""

    OPEN3D = "open3d"  # Poisson surface reconstruction
    BLENDER = "blender"  # Ball pivoting / remesh


@dataclass
class MeshResult:
    """Result of point cloud to mesh conversion."""

    success: bool
    mesh_path: Path | None = None
    mesh_data: bytes | None = None
    vertex_count: int = 0
    face_count: int = 0
    conversion_time_ms: int = 0
    backend: MeshBackend | None = None
    error: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def save(self, path: Path | str) -> None:
        """Save the mesh to a file."""
        if self.mesh_data is not None:
            Path(path).write_bytes(self.mesh_data)
        elif self.mesh_path is not None:
            import shutil

            shutil.copy(self.mesh_path, path)


@dataclass
class PointCloudInfo:
    """Information about a point cloud."""

    path: Path
    point_count: int = 0
    has_normals: bool = False
    has_colors: bool = False
    bounds: tuple[tuple[float, float, float], tuple[float, float, float]] | None = None


# =============================================================================
# BLENDER SCRIPT
# =============================================================================

BLENDER_PLY_TO_MESH_SCRIPT = '''
"""Blender script for PLY to mesh conversion."""
import sys
import bpy
import bmesh
import math

# Get args after --
argv = sys.argv
argv = argv[argv.index("--") + 1:]
ply_path = argv[0]
output_path = argv[1]
voxel_size = float(argv[2]) if len(argv) > 2 else 0.01

# Clear scene
bpy.ops.wm.read_factory_settings(use_empty=True)

# Import PLY
bpy.ops.wm.ply_import(filepath=ply_path)
obj = bpy.context.active_object

if obj is None:
    print("ERROR: No object imported")
    sys.exit(1)

print(f"Imported {len(obj.data.vertices)} vertices")

# Create mesh using voxel remesh
obj.data.remesh_voxel_size = voxel_size
bpy.ops.object.voxel_remesh()

print(f"Remeshed to {len(obj.data.vertices)} vertices, {len(obj.data.polygons)} faces")

# Clean up mesh
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=voxel_size * 0.5)
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')

# Apply vertex colors if present
if obj.data.vertex_colors:
    # Create material with vertex colors
    mat = bpy.data.materials.new(name="VertexColors")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        vcol = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = obj.data.vertex_colors[0].name
        mat.node_tree.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.append(mat)

# Export
if output_path.endswith('.glb') or output_path.endswith('.gltf'):
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format='GLB' if output_path.endswith('.glb') else 'GLTF_SEPARATE',
        use_selection=True,
    )
elif output_path.endswith('.obj'):
    bpy.ops.wm.obj_export(filepath=output_path, export_selected_objects=True)
else:
    bpy.ops.wm.ply_export(filepath=output_path, export_selected_objects=True)

print(f"Exported to {output_path}")
'''


# =============================================================================
# OPEN3D BACKEND
# =============================================================================


async def convert_with_open3d(
    ply_path: Path,
    output_path: Path,
    depth: int = 9,
    scale: float = 1.1,
    linear_fit: bool = False,
    density_threshold: float = 0.01,
) -> MeshResult:
    """
    Convert point cloud to mesh using Open3D Poisson reconstruction.

    Args:
        ply_path: Path to input PLY file
        output_path: Path for output mesh
        depth: Octree depth for reconstruction (6-12, higher = more detail)
        scale: Scale factor for reconstruction volume
        linear_fit: Use linear interpolation for gradient field
        density_threshold: Percentile for low-density vertex removal (0-1)

    Returns:
        MeshResult with the converted mesh
    """
    start_time = time.time()

    try:
        import open3d as o3d

        # Load point cloud
        logger.info("Loading point cloud", path=str(ply_path))
        pcd = o3d.io.read_point_cloud(str(ply_path))

        if len(pcd.points) == 0:
            return MeshResult(
                success=False,
                backend=MeshBackend.OPEN3D,
                error="Point cloud is empty",
            )

        point_count = len(pcd.points)
        logger.info("Loaded point cloud", points=point_count)

        # Estimate normals if not present
        if not pcd.has_normals():
            logger.info("Estimating normals")
            pcd.estimate_normals(
                search_param=o3d.geometry.KDTreeSearchParamHybrid(
                    radius=0.1, max_nn=30
                )
            )
            pcd.orient_normals_consistent_tangent_plane(k=15)

        # Poisson surface reconstruction
        logger.info("Running Poisson reconstruction", depth=depth)
        mesh, densities = o3d.geometry.TriangleMesh.create_from_point_cloud_poisson(
            pcd,
            depth=depth,
            scale=scale,
            linear_fit=linear_fit,
        )

        # Remove low-density vertices (noise/outliers)
        if density_threshold > 0:
            import numpy as np

            densities = np.asarray(densities)
            threshold = np.quantile(densities, density_threshold)
            vertices_to_remove = densities < threshold
            mesh.remove_vertices_by_mask(vertices_to_remove)

        # Clean up mesh
        mesh.remove_degenerate_triangles()
        mesh.remove_duplicated_triangles()
        mesh.remove_duplicated_vertices()
        mesh.remove_non_manifold_edges()

        vertex_count = len(mesh.vertices)
        face_count = len(mesh.triangles)

        logger.info(
            "Mesh created",
            vertices=vertex_count,
            faces=face_count,
        )

        # Transfer vertex colors if available
        if pcd.has_colors() and len(mesh.vertices) > 0:
            try:
                # Create KD tree for nearest neighbor color transfer
                pcd_tree = o3d.geometry.KDTreeFlann(pcd)
                mesh_colors = []

                for vertex in mesh.vertices:
                    _, idx, _ = pcd_tree.search_knn_vector_3d(vertex, 1)
                    mesh_colors.append(pcd.colors[idx[0]])

                mesh.vertex_colors = o3d.utility.Vector3dVector(mesh_colors)
            except Exception as e:
                logger.warning("Failed to transfer colors", error=str(e))

        # Save mesh
        output_path.parent.mkdir(parents=True, exist_ok=True)
        o3d.io.write_triangle_mesh(str(output_path), mesh)

        return MeshResult(
            success=True,
            mesh_path=output_path,
            mesh_data=output_path.read_bytes(),
            vertex_count=vertex_count,
            face_count=face_count,
            conversion_time_ms=int((time.time() - start_time) * 1000),
            backend=MeshBackend.OPEN3D,
            metadata={
                "input_points": point_count,
                "depth": depth,
                "density_threshold": density_threshold,
            },
        )

    except ImportError:
        return MeshResult(
            success=False,
            backend=MeshBackend.OPEN3D,
            error="Open3D not installed. Run: pip install open3d",
            conversion_time_ms=int((time.time() - start_time) * 1000),
        )
    except Exception as e:
        logger.error("Open3D conversion failed", error=str(e))
        return MeshResult(
            success=False,
            backend=MeshBackend.OPEN3D,
            error=str(e),
            conversion_time_ms=int((time.time() - start_time) * 1000),
        )


# =============================================================================
# BLENDER BACKEND
# =============================================================================


async def convert_with_blender(
    ply_path: Path,
    output_path: Path,
    voxel_size: float = 0.01,
    blender_path: str = "blender",
) -> MeshResult:
    """
    Convert point cloud to mesh using Blender voxel remesh.

    Args:
        ply_path: Path to input PLY file
        output_path: Path for output mesh
        voxel_size: Voxel size for remeshing (smaller = more detail)
        blender_path: Path to Blender executable

    Returns:
        MeshResult with the converted mesh
    """
    start_time = time.time()

    try:
        # Create temp script file
        with tempfile.NamedTemporaryFile(
            mode="w", suffix=".py", delete=False
        ) as script_file:
            script_file.write(BLENDER_PLY_TO_MESH_SCRIPT)
            script_path = script_file.name

        # Run Blender
        output_path.parent.mkdir(parents=True, exist_ok=True)

        cmd = [
            blender_path,
            "--background",
            "--factory-startup",
            "--python",
            script_path,
            "--",
            str(ply_path),
            str(output_path),
            str(voxel_size),
        ]

        logger.info("Running Blender", cmd=" ".join(cmd))

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=300)

        # Clean up script
        Path(script_path).unlink(missing_ok=True)

        if proc.returncode != 0:
            error_msg = stderr.decode()[-1000:] if stderr else "Unknown error"
            return MeshResult(
                success=False,
                backend=MeshBackend.BLENDER,
                error=f"Blender failed: {error_msg}",
                conversion_time_ms=int((time.time() - start_time) * 1000),
            )

        if not output_path.exists():
            return MeshResult(
                success=False,
                backend=MeshBackend.BLENDER,
                error="Output file not created",
                conversion_time_ms=int((time.time() - start_time) * 1000),
            )

        # Parse output for stats
        output_text = stdout.decode()
        vertex_count = 0
        face_count = 0

        for line in output_text.split("\n"):
            if "Remeshed to" in line:
                import re

                match = re.search(r"(\d+) vertices, (\d+) faces", line)
                if match:
                    vertex_count = int(match.group(1))
                    face_count = int(match.group(2))

        return MeshResult(
            success=True,
            mesh_path=output_path,
            mesh_data=output_path.read_bytes(),
            vertex_count=vertex_count,
            face_count=face_count,
            conversion_time_ms=int((time.time() - start_time) * 1000),
            backend=MeshBackend.BLENDER,
            metadata={
                "voxel_size": voxel_size,
            },
        )

    except asyncio.TimeoutError:
        return MeshResult(
            success=False,
            backend=MeshBackend.BLENDER,
            error="Blender timed out (300s)",
            conversion_time_ms=int((time.time() - start_time) * 1000),
        )
    except FileNotFoundError:
        return MeshResult(
            success=False,
            backend=MeshBackend.BLENDER,
            error=f"Blender not found at '{blender_path}'",
            conversion_time_ms=int((time.time() - start_time) * 1000),
        )
    except Exception as e:
        logger.error("Blender conversion failed", error=str(e))
        return MeshResult(
            success=False,
            backend=MeshBackend.BLENDER,
            error=str(e),
            conversion_time_ms=int((time.time() - start_time) * 1000),
        )


# =============================================================================
# CONVERTER CLASS
# =============================================================================


class PointCloudConverter:
    """
    Convert point clouds to triangle meshes.

    Supports multiple backends and automatic fallback.

    Usage:
        converter = PointCloudConverter()

        # Simple conversion
        result = await converter.to_mesh("input.ply", "output.glb")

        # With options
        result = await converter.to_mesh(
            "input.ply",
            "output.glb",
            backend="open3d",
            depth=10,  # Higher detail
        )
    """

    def __init__(
        self,
        backend: str | MeshBackend = "open3d",
        blender_path: str = "blender",
    ):
        """
        Initialize converter.

        Args:
            backend: Default backend to use ("open3d" or "blender")
            blender_path: Path to Blender executable
        """
        if isinstance(backend, str):
            backend = MeshBackend(backend)

        self.default_backend = backend
        self.blender_path = blender_path

    async def to_mesh(
        self,
        ply_path: Path | str,
        output_path: Path | str,
        backend: str | MeshBackend | None = None,
        **kwargs: Any,
    ) -> MeshResult:
        """
        Convert point cloud to mesh.

        Args:
            ply_path: Path to input PLY file
            output_path: Path for output mesh (.glb, .obj, .ply)
            backend: Backend to use (defaults to self.default_backend)
            **kwargs: Backend-specific options

        Returns:
            MeshResult with the converted mesh
        """
        ply_path = Path(ply_path)
        output_path = Path(output_path)

        if not ply_path.exists():
            return MeshResult(
                success=False,
                error=f"Input file not found: {ply_path}",
            )

        if backend is None:
            backend = self.default_backend
        elif isinstance(backend, str):
            backend = MeshBackend(backend)

        if backend == MeshBackend.OPEN3D:
            return await convert_with_open3d(ply_path, output_path, **kwargs)
        elif backend == MeshBackend.BLENDER:
            return await convert_with_blender(
                ply_path,
                output_path,
                blender_path=self.blender_path,
                **kwargs,
            )
        else:
            return MeshResult(
                success=False,
                error=f"Unknown backend: {backend}",
            )

    async def get_info(self, ply_path: Path | str) -> PointCloudInfo:
        """
        Get information about a point cloud.

        Args:
            ply_path: Path to PLY file

        Returns:
            PointCloudInfo with point cloud details
        """
        ply_path = Path(ply_path)

        try:
            import open3d as o3d

            pcd = o3d.io.read_point_cloud(str(ply_path))
            points = len(pcd.points)
            bounds = pcd.get_min_bound(), pcd.get_max_bound()

            return PointCloudInfo(
                path=ply_path,
                point_count=points,
                has_normals=pcd.has_normals(),
                has_colors=pcd.has_colors(),
                bounds=(tuple(bounds[0]), tuple(bounds[1])),
            )

        except ImportError:
            # Fall back to reading header
            return self._parse_ply_header(ply_path)

    def _parse_ply_header(self, ply_path: Path) -> PointCloudInfo:
        """Parse PLY header for basic info."""
        point_count = 0
        has_normals = False
        has_colors = False

        with open(ply_path, "rb") as f:
            while True:
                line = f.readline().decode("utf-8", errors="ignore").strip()

                if line.startswith("element vertex"):
                    point_count = int(line.split()[-1])
                elif line.startswith("property") and "nx" in line:
                    has_normals = True
                elif line.startswith("property") and ("red" in line or "r " in line):
                    has_colors = True
                elif line == "end_header":
                    break

        return PointCloudInfo(
            path=ply_path,
            point_count=point_count,
            has_normals=has_normals,
            has_colors=has_colors,
        )


# =============================================================================
# CONVENIENCE FUNCTIONS
# =============================================================================


async def ply_to_mesh(
    ply_path: Path | str,
    output_path: Path | str,
    backend: str = "open3d",
    **kwargs: Any,
) -> MeshResult:
    """
    Convert a PLY point cloud to a triangle mesh.

    Args:
        ply_path: Path to input PLY file
        output_path: Path for output mesh
        backend: Conversion backend ("open3d" or "blender")
        **kwargs: Backend-specific options

    Returns:
        MeshResult with the converted mesh
    """
    converter = PointCloudConverter(backend=backend)
    return await converter.to_mesh(ply_path, output_path, **kwargs)


async def ply_to_glb(
    ply_path: Path | str,
    output_dir: Path | str | None = None,
    depth: int = 9,
) -> Path | None:
    """
    Convert a PLY point cloud to GLB format.

    Args:
        ply_path: Path to input PLY file
        output_dir: Directory for output (defaults to same as input)
        depth: Reconstruction depth (6-12)

    Returns:
        Path to output GLB file, or None if failed
    """
    ply_path = Path(ply_path)

    if output_dir is None:
        output_dir = ply_path.parent
    else:
        output_dir = Path(output_dir)

    output_path = output_dir / f"{ply_path.stem}.glb"

    result = await ply_to_mesh(ply_path, output_path, depth=depth)

    if result.success:
        return output_path
    else:
        logger.error("PLY to GLB conversion failed", error=result.error)
        return None
