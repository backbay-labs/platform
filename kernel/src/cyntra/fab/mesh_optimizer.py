"""Mesh optimizer - re-exports from canonical location."""

from cyntra.fab.domain.meshes.optimizer import (
    MeshOptimizeConfig,
    OptimizeResult,
    find_blender,
    optimize_mesh_sync,
)

# Alias for backward compatibility
optimize_mesh = optimize_mesh_sync

__all__ = [
    "MeshOptimizeConfig",
    "OptimizeResult",
    "find_blender",
    "optimize_mesh",
    "optimize_mesh_sync",
]
