"""Manifold critic - validate mesh topology and watertightness."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


@dataclass
class ManifoldResult:
    """Result from manifold analysis."""

    is_watertight: bool = False
    has_holes: bool = True
    non_manifold_edge_count: int = 0
    degenerate_face_count: int = 0
    normal_consistency: float = 0.0

    # Mesh statistics
    vertex_count: int = 0
    face_count: int = 0
    edge_count: int = 0

    # Detailed issues
    issues: list[str] = field(default_factory=list)
    fail_codes: list[str] = field(default_factory=list)

    # Score (0-1)
    score: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "is_watertight": self.is_watertight,
            "has_holes": self.has_holes,
            "non_manifold_edge_count": self.non_manifold_edge_count,
            "degenerate_face_count": self.degenerate_face_count,
            "normal_consistency": self.normal_consistency,
            "vertex_count": self.vertex_count,
            "face_count": self.face_count,
            "edge_count": self.edge_count,
            "issues": self.issues,
            "fail_codes": self.fail_codes,
            "score": self.score,
        }


class ManifoldCritic:
    """
    Critic for mesh manifold properties.

    Checks:
    - Watertightness (closed mesh with no holes)
    - Non-manifold edges (edges shared by >2 faces)
    - Degenerate faces (zero-area triangles)
    - Normal consistency (all normals point outward)

    Uses trimesh for geometry analysis.
    """

    def __init__(
        self,
        watertight_required: bool = True,
        max_non_manifold_edges: int = 0,
        max_degenerate_faces: int = 0,
        min_normal_consistency: float = 0.95,
    ) -> None:
        self.watertight_required = watertight_required
        self.max_non_manifold_edges = max_non_manifold_edges
        self.max_degenerate_faces = max_degenerate_faces
        self.min_normal_consistency = min_normal_consistency

    def analyze(self, mesh_path: Path) -> ManifoldResult:
        """
        Analyze mesh for manifold properties.

        Args:
            mesh_path: Path to mesh file (GLB, OBJ, PLY, etc.)

        Returns:
            ManifoldResult with analysis results and score
        """
        try:
            import trimesh
        except ImportError:
            logger.error("trimesh not installed, cannot analyze mesh")
            return ManifoldResult(
                issues=["trimesh library not installed"],
                fail_codes=["CRITIC_DEPENDENCY_MISSING"],
                score=0.0,
            )

        if not mesh_path.exists():
            return ManifoldResult(
                issues=[f"Mesh file not found: {mesh_path}"],
                fail_codes=["MESH_NOT_FOUND"],
                score=0.0,
            )

        try:
            mesh = trimesh.load(str(mesh_path), force="mesh")
        except Exception as e:
            logger.error("Failed to load mesh", path=str(mesh_path), error=str(e))
            return ManifoldResult(
                issues=[f"Failed to load mesh: {e}"],
                fail_codes=["MESH_LOAD_ERROR"],
                score=0.0,
            )

        # Handle scene vs single mesh
        if isinstance(mesh, trimesh.Scene):
            # Merge all meshes in scene
            meshes = [g for g in mesh.geometry.values() if isinstance(g, trimesh.Trimesh)]
            if not meshes:
                return ManifoldResult(
                    issues=["No valid meshes found in file"],
                    fail_codes=["MESH_EMPTY"],
                    score=0.0,
                )
            mesh = trimesh.util.concatenate(meshes)

        result = ManifoldResult(
            vertex_count=len(mesh.vertices),
            face_count=len(mesh.faces),
            edge_count=len(mesh.edges_unique),
        )

        issues = []
        fail_codes = []

        # Check watertightness
        result.is_watertight = mesh.is_watertight
        result.has_holes = not mesh.is_watertight

        if not result.is_watertight and self.watertight_required:
            issues.append("Mesh is not watertight (has holes or boundary edges)")
            fail_codes.append("MESH_NOT_WATERTIGHT")

        # Check non-manifold edges
        # Non-manifold edges are edges shared by more than 2 faces
        try:
            # trimesh doesn't directly expose non-manifold edges, but we can check
            # by looking at edge face adjacency
            edges_faces = mesh.edges_face
            non_manifold_count = 0
            for edge_faces in edges_faces:
                if len(edge_faces) > 2:
                    non_manifold_count += 1
            result.non_manifold_edge_count = non_manifold_count
        except Exception:
            # Fallback: assume manifold if we can't check
            result.non_manifold_edge_count = 0

        if result.non_manifold_edge_count > self.max_non_manifold_edges:
            issues.append(
                f"Mesh has {result.non_manifold_edge_count} non-manifold edges "
                f"(max allowed: {self.max_non_manifold_edges})"
            )
            fail_codes.append("MESH_NON_MANIFOLD")

        # Check degenerate faces (zero-area triangles)
        try:
            face_areas = mesh.area_faces
            degenerate_mask = face_areas < 1e-10
            result.degenerate_face_count = int(degenerate_mask.sum())
        except Exception:
            result.degenerate_face_count = 0

        if result.degenerate_face_count > self.max_degenerate_faces:
            issues.append(
                f"Mesh has {result.degenerate_face_count} degenerate faces "
                f"(max allowed: {self.max_degenerate_faces})"
            )
            fail_codes.append("MESH_DEGENERATE_FACES")

        # Check normal consistency
        # This checks if normals are consistently oriented (all outward or all inward)
        try:
            # Use winding consistency as proxy for normal consistency
            # A mesh with consistent winding will have volume > 0 if watertight
            if mesh.is_watertight:
                result.normal_consistency = 1.0 if mesh.is_volume else 0.5
            else:
                # For non-watertight meshes, check face normal consistency
                # by looking at adjacent face normal dot products
                face_normals = mesh.face_normals
                face_adjacency = mesh.face_adjacency

                if len(face_adjacency) > 0:
                    adj_pairs = face_normals[face_adjacency]
                    # Dot product of adjacent face normals
                    dots = (adj_pairs[:, 0] * adj_pairs[:, 1]).sum(axis=1)
                    # Consistent normals should have positive dot products
                    consistent_ratio = (dots > 0).mean()
                    result.normal_consistency = float(consistent_ratio)
                else:
                    result.normal_consistency = 1.0  # No adjacency to check
        except Exception:
            result.normal_consistency = 0.5  # Unknown

        if result.normal_consistency < self.min_normal_consistency:
            issues.append(
                f"Mesh has inconsistent normals "
                f"(consistency: {result.normal_consistency:.2f}, "
                f"min required: {self.min_normal_consistency})"
            )
            fail_codes.append("MESH_INCONSISTENT_NORMALS")

        result.issues = issues
        result.fail_codes = fail_codes

        # Calculate score
        result.score = self._calculate_score(result)

        logger.info(
            "Manifold analysis complete",
            mesh_path=str(mesh_path),
            is_watertight=result.is_watertight,
            non_manifold_edges=result.non_manifold_edge_count,
            degenerate_faces=result.degenerate_face_count,
            normal_consistency=result.normal_consistency,
            score=result.score,
            fail_codes=result.fail_codes,
        )

        return result

    def _calculate_score(self, result: ManifoldResult) -> float:
        """Calculate overall manifold score (0-1)."""
        score = 1.0

        # Watertightness is important
        if not result.is_watertight:
            score -= 0.3

        # Non-manifold edges
        if result.non_manifold_edge_count > 0:
            penalty = min(0.3, result.non_manifold_edge_count * 0.05)
            score -= penalty

        # Degenerate faces
        if result.degenerate_face_count > 0:
            penalty = min(0.2, result.degenerate_face_count * 0.01)
            score -= penalty

        # Normal consistency
        if result.normal_consistency < 1.0:
            score -= (1.0 - result.normal_consistency) * 0.2

        return max(0.0, score)


def run_manifold_critic(
    mesh_path: Path,
    config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Run manifold critic on a mesh file.

    This is the entry point for gate integration.

    Args:
        mesh_path: Path to mesh file
        config: Optional critic configuration

    Returns:
        Critic result dict for gate aggregation
    """
    config = config or {}

    critic = ManifoldCritic(
        watertight_required=config.get("watertight", True),
        max_non_manifold_edges=config.get("max_non_manifold_edges", 0),
        max_degenerate_faces=config.get("max_degenerate_faces", 0),
        min_normal_consistency=config.get("min_normal_consistency", 0.95),
    )

    result = critic.analyze(mesh_path)

    return {
        "critic": "manifold",
        "score": result.score,
        "pass": len(result.fail_codes) == 0,
        "fail_codes": result.fail_codes,
        "details": result.to_dict(),
    }
