"""LOD generator - re-exports from canonical location."""

from cyntra.fab.domain.meshes.lod import (
    LOD_PRESETS,
    LODConfig,
    LODLevel,
    LODResult,
    generate_godot_lod_scene,
    generate_lods,
)

__all__ = [
    "LOD_PRESETS",
    "LODConfig",
    "LODLevel",
    "LODResult",
    "generate_godot_lod_scene",
    "generate_lods",
]
