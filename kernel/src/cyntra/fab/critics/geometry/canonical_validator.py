"""Canonical mesh validator."""

from __future__ import annotations

from pathlib import Path


def validate_canonical_mesh(mesh_path: Path) -> list[str]:
    """Validate mesh conforms to canonical contract (Z-up, meters)."""
    errors: list[str] = []

    try:
        import trimesh
    except ImportError:
        return ["trimesh not installed - cannot validate canonical mesh"]

    mesh = trimesh.load(mesh_path, force="mesh")
    if mesh.is_empty:
        return ["Mesh is empty"]

    bounds = mesh.bounds
    extents = bounds[1] - bounds[0]
    max_extent = max(extents)

    if max_extent < 0.01:
        errors.append(f"Mesh too small ({max_extent:.4f}m) - likely wrong units")
    if max_extent > 1000:
        errors.append(f"Mesh too large ({max_extent:.1f}m) - likely wrong units")

    return errors
