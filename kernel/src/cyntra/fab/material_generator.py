"""Material generator - re-exports from canonical location."""

from cyntra.fab.domain.materials.generator import (
    MaterialConfig,
    MaterialResult,
    build_material_estimation_workflow,
    generate_materials,
    generate_materials_for_mesh,
)

__all__ = [
    "MaterialConfig",
    "MaterialResult",
    "build_material_estimation_workflow",
    "generate_materials",
    "generate_materials_for_mesh",
]
