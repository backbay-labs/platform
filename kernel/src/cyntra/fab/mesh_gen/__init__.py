"""Mesh generation stage for AI-powered 3D asset creation."""

from cyntra.fab.mesh_gen.backends.base import (
    BackendCapability,
    BackendRequirements,
    MeshGenBackend,
    MeshGenInput,
    MeshGenOutput,
)
from cyntra.fab.mesh_gen.executor import execute_mesh_gen_stage
from cyntra.fab.mesh_gen.registry import BackendRegistry, BackendSelection

__all__ = [
    "BackendCapability",
    "BackendRequirements",
    "BackendRegistry",
    "BackendSelection",
    "MeshGenBackend",
    "MeshGenInput",
    "MeshGenOutput",
    "execute_mesh_gen_stage",
]
