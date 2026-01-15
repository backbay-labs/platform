"""Generators domain module.

This module provides concept, moodboard, realm, and reference generation
for the fab pipeline.
"""

from .concept import (
    Backend,
    ConceptGenerator,
    ConceptResult,
    OpenAIConceptGenerator,
    SDXLConceptGenerator,
)
from .moodboard import (
    GeneratedImage,
    GenerationMode,
    GenerationRequest,
    GenerationResult,
    MoodboardGenerationBatch,
    MoodboardGenerationPipeline,
    MoodboardGenerator,
)
from .moodboard_types import (
    CLIPEmbedder,
    Moodboard,
    MoodboardImage,
    MoodboardManager,
    Zone,
    create_moodboard_for_theme,
)
from .realm import (
    AssetType,
    CompanionForm,
    GenerationBackend,
    RealmAssetGenerator,
    RealmAssetQueue,
    RealmAssetRequest,
    RealmAssetResult,
    StructureStyle,
)
from .reference import (
    ComfyUIWorkflow,
    GenerationConfig,
    GenerationResult as ReferenceGenerationResult,
    build_ip_adapter_workflow,
)

__all__ = [
    # concept.py
    "Backend",
    "ConceptGenerator",
    "ConceptResult",
    "OpenAIConceptGenerator",
    "SDXLConceptGenerator",
    # moodboard.py
    "GeneratedImage",
    "GenerationMode",
    "GenerationRequest",
    "GenerationResult",
    "MoodboardGenerationBatch",
    "MoodboardGenerationPipeline",
    "MoodboardGenerator",
    # moodboard_types.py
    "CLIPEmbedder",
    "Moodboard",
    "MoodboardImage",
    "MoodboardManager",
    "Zone",
    "create_moodboard_for_theme",
    # realm.py
    "AssetType",
    "CompanionForm",
    "GenerationBackend",
    "RealmAssetGenerator",
    "RealmAssetQueue",
    "RealmAssetRequest",
    "RealmAssetResult",
    "StructureStyle",
    # reference.py
    "ComfyUIWorkflow",
    "GenerationConfig",
    "ReferenceGenerationResult",
    "build_ip_adapter_workflow",
]
