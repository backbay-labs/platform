#!/usr/bin/env python3
"""
Organize optimized realm assets into library structure.
"""

import shutil
from pathlib import Path

# Asset categorization
ASSET_CATEGORIES = {
    "structures": [
        "wizard_tower",
        "cottage",
        "shrine",
        "archway",
        "portal_frame",
        "fountain",
        "fence_segment",
    ],
    "terrain": [
        "bridge",
        "rock_formation",
        "ground_tile",
        "cliff_edge",
        "stepping_stones",
        "waterfall_rock",
    ],
    "nature": [
        "ancient_tree",
        "mushroom_cluster",
        "flower_cluster",
        "bush_magical",
        "vine_growth",
        "lily_pads",
    ],
    "decorations": [
        "crystal",
        "stone_obelisk",
        "magic_orb",
        "lantern",
        "statue",
    ],
    "furniture": [
        "bookshelf",
        "bench",
    ],
    "interactive": [
        "treasure_chest",
        "cauldron",
        "signpost",
    ],
}

SOURCE_DIR = Path(__file__).parent.parent.parent.parent / "kernel/playtest_output/optimized"
DEST_DIR = Path(__file__).parent


def main():
    print("Organizing realm assets into library structure...")
    print(f"Source: {SOURCE_DIR}")
    print(f"Destination: {DEST_DIR}")
    print()

    copied = 0
    missing = []

    for category, assets in ASSET_CATEGORIES.items():
        category_dir = DEST_DIR / category
        category_dir.mkdir(exist_ok=True)

        for asset_name in assets:
            src = SOURCE_DIR / f"{asset_name}.glb"
            dst = category_dir / f"{asset_name}.glb"

            if src.exists():
                shutil.copy2(src, dst)
                print(f"  [{category}] {asset_name}.glb")
                copied += 1
            else:
                missing.append(asset_name)
                print(f"  [{category}] {asset_name}.glb - MISSING")

    print()
    print(f"Copied: {copied} assets")
    if missing:
        print(f"Missing: {len(missing)} assets - {', '.join(missing)}")

    # Create manifest
    manifest = {
        "version": "1.0.0",
        "categories": ASSET_CATEGORIES,
        "total_assets": copied,
    }

    import json

    manifest_path = DEST_DIR / "manifest.json"
    with open(manifest_path, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nManifest saved: {manifest_path}")


if __name__ == "__main__":
    main()
