"""Realm generator - re-exports from canonical location."""

from cyntra.fab.domain.generators.realm import (
    AssetType,
    CompanionForm,
    GenerationBackend,
    RealmAssetGenerator,
    RealmAssetQueue,
    RealmAssetRequest,
    RealmAssetResult,
    StructureStyle,
    generate_companion_asset,
    generate_structure_asset,
    generate_terrain_asset,
)

__all__ = [
    "AssetType",
    "CompanionForm",
    "GenerationBackend",
    "RealmAssetGenerator",
    "RealmAssetQueue",
    "RealmAssetRequest",
    "RealmAssetResult",
    "StructureStyle",
    "generate_companion_asset",
    "generate_structure_asset",
    "generate_terrain_asset",
]
