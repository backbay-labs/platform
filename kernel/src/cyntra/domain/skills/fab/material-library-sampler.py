#!/usr/bin/env python3
"""
Material Library Sampler Skill

Apply materials from library with deterministic selection.
"""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]

# Material library (in real implementation, loaded from disk)
MATERIAL_LIBRARY = {
    "pbr": [
        {"name": "wood_oak", "tags": ["pbr", "interior", "natural"]},
        {"name": "wood_walnut", "tags": ["pbr", "interior", "natural"]},
        {"name": "metal_steel", "tags": ["pbr", "industrial", "metal"]},
        {"name": "metal_copper", "tags": ["pbr", "industrial", "metal"]},
        {"name": "concrete_rough", "tags": ["pbr", "industrial", "exterior"]},
        {"name": "brick_red", "tags": ["pbr", "exterior", "architectural"]},
        {"name": "fabric_cotton", "tags": ["pbr", "interior", "soft"]},
        {"name": "leather_brown", "tags": ["pbr", "interior", "natural"]},
    ],
    "stylized": [
        {"name": "toon_flat", "tags": ["stylized", "cartoon"]},
        {"name": "cel_shaded", "tags": ["stylized", "anime"]},
    ],
}


def _filter_materials(tags: list[str] | None) -> list[dict]:
    """Filter materials by tags."""
    all_materials = []
    for category in MATERIAL_LIBRARY.values():
        all_materials.extend(category)

    if not tags:
        return all_materials

    return [m for m in all_materials if any(t in m["tags"] for t in tags)]


def execute(
    asset_path: str,
    material_tags: list[str] | None = None,
    seed: int = 42,
    output_path: str = "",
) -> dict[str, Any]:
    """
    Apply materials to asset from library.

    Args:
        asset_path: Path to asset (.blend or .glb)
        material_tags: Tags to filter materials
        seed: Random seed for selection
        output_path: Output path for asset with materials

    Returns:
        dict with asset_path, materials_used, mapping
    """
    asset = Path(asset_path)
    if not asset.is_absolute():
        asset = repo_root / asset

    if not asset.exists():
        return {"success": False, "error": f"Asset not found: {asset_path}"}

    output = Path(output_path) if output_path else asset.with_suffix(".materialized" + asset.suffix)

    # Initialize RNG with seed
    rng = random.Random(seed)

    # Get filtered materials
    available = _filter_materials(material_tags)
    if not available:
        return {"success": False, "error": "No materials match the specified tags"}

    # Simulate mesh detection (in real implementation, parse the asset)
    # For now, create placeholder mapping
    mesh_names = ["Body", "Frame", "Details", "Accent"]

    materials_used = []
    mapping = {}

    for mesh in mesh_names:
        material = rng.choice(available)
        materials_used.append(material["name"])
        mapping[mesh] = material["name"]

    # In real implementation, apply materials via Blender/glTF tools
    # For now, write mapping to JSON
    result_data = {
        "seed": seed,
        "tags_filter": material_tags,
        "mapping": mapping,
    }

    output.parent.mkdir(parents=True, exist_ok=True)
    mapping_path = output.with_suffix(".materials.json")
    mapping_path.write_text(json.dumps(result_data, indent=2))

    return {
        "success": True,
        "asset_path": str(output),
        "materials_used": list(set(materials_used)),
        "mapping": mapping,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--asset-path", required=True)
    parser.add_argument("--material-tags", nargs="*")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--output-path", default="")
    args = parser.parse_args()
    result = execute(args.asset_path, args.material_tags, args.seed, args.output_path)
    print(json.dumps(result, indent=2))
