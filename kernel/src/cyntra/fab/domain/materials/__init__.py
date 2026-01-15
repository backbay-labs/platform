"""Materials domain module.

This module provides material generation, library management, batch processing,
and post-processing for the fab pipeline.
"""

from .batch import BatchConfig, MaterialDefinition, run_batch
from .generator import (
    MaterialConfig,
    MaterialResult,
    build_material_estimation_workflow,
    generate_materials,
    generate_materials_for_mesh,
)
from .library import (
    Material,
    MaterialLibrary,
    MaterialMetadata,
    PBRMaps,
    create_material_from_comfyui_output,
)
from .postprocess import (
    export_library_for_godot,
    process_comfyui_run,
)
from .procedural_batch import (
    BatchConfig as ProceduralBatchConfig,
    MaterialDefinition as ProceduralMaterialDefinition,
    find_blender,
    run_blender_generator,
)

__all__ = [
    # library.py
    "Material",
    "MaterialLibrary",
    "MaterialMetadata",
    "PBRMaps",
    "create_material_from_comfyui_output",
    # generator.py
    "MaterialConfig",
    "MaterialResult",
    "build_material_estimation_workflow",
    "generate_materials",
    "generate_materials_for_mesh",
    # batch.py
    "BatchConfig",
    "MaterialDefinition",
    "run_batch",
    # postprocess.py
    "export_library_for_godot",
    "process_comfyui_run",
    # procedural_batch.py
    "ProceduralBatchConfig",
    "ProceduralMaterialDefinition",
    "find_blender",
    "run_blender_generator",
]
