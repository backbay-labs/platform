"""Meshes domain module.

This module provides mesh library management, batch processing,
optimization, and LOD generation for the fab pipeline.
"""

from .batch import (
    MeshBatchConfig,
    MeshDefinition,
    MeshOptimizeSettings,
    build_hunyuan3d_workflow,
    build_image_gen_workflow,
    enhance_prompt_for_3d,
    parse_meshes,
)
from .library import (
    Mesh,
    MeshFiles,
    MeshLibrary,
    MeshMetadata,
    get_mesh_stats,
)
from .lod import (
    LOD_PRESETS,
    LODConfig,
    LODLevel,
    LODResult,
    generate_godot_lod_scene,
    generate_lods,
)
from .optimizer import (
    MeshOptimizeConfig,
    OptimizeResult,
    find_blender,
    optimize_mesh_sync,
)

__all__ = [
    # batch.py
    "MeshBatchConfig",
    "MeshDefinition",
    "MeshOptimizeSettings",
    "build_hunyuan3d_workflow",
    "build_image_gen_workflow",
    "enhance_prompt_for_3d",
    "parse_meshes",
    # library.py
    "Mesh",
    "MeshFiles",
    "MeshLibrary",
    "MeshMetadata",
    "get_mesh_stats",
    # lod.py
    "LOD_PRESETS",
    "LODConfig",
    "LODLevel",
    "LODResult",
    "generate_godot_lod_scene",
    "generate_lods",
    # optimizer.py
    "MeshOptimizeConfig",
    "OptimizeResult",
    "find_blender",
    "optimize_mesh_sync",
]
