#!/usr/bin/env python3
"""
Material Library Sampler Skill

Minimal implementation: copies the asset to output_path and records a deterministic
mapping placeholder. Full Blender material assignment is handled elsewhere.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    asset_path: str,
    output_path: str,
    material_tags: list[str] | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    src = Path(asset_path)
    dst = Path(output_path)

    if not src.exists():
        return {"success": False, "error": f"Asset not found: {src}"}

    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)

    return {
        "success": True,
        "asset_path": str(dst),
        "materials_used": [],
        "mapping": {},
        "seed": int(seed),
        "material_tags": material_tags or [],
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Apply materials (stub)")
    parser.add_argument("--asset", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--tag", action="append", dest="tags", default=None)
    args = parser.parse_args()

    result = execute(asset_path=args.asset, output_path=args.out, material_tags=args.tags, seed=args.seed)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

