#!/usr/bin/env python3
"""
Asset Proof Packager Skill

Bundle render outputs + critic reports + verdict into asset-proof.json schema.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _file_hash(path: Path) -> str:
    """Compute SHA256 hash of a file."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def execute(
    asset_path: str,
    verdict_path: str,
    renders_dir: str,
    output_path: str,
) -> dict[str, Any]:
    """
    Package asset evaluation into proof JSON.

    Args:
        asset_path: Path to evaluated asset
        verdict_path: Path to gate verdict JSON
        renders_dir: Directory containing renders
        output_path: Path for asset-proof.json

    Returns:
        dict with proof_path, valid, bundle_size_mb
    """
    asset = Path(asset_path)
    verdict = Path(verdict_path)
    renders = Path(renders_dir)
    output = Path(output_path)

    if not asset.exists():
        return {"success": False, "error": f"Asset not found: {asset_path}"}

    # Load verdict
    verdict_data = {}
    if verdict.exists():
        try:
            verdict_data = json.loads(verdict.read_text())
        except Exception as e:
            return {"success": False, "error": f"Invalid verdict JSON: {e}"}

    # Collect renders
    render_files = {}
    bundle_size = 0

    if renders.exists():
        for img in renders.glob("*.png"):
            render_files[img.stem] = {
                "path": str(img),
                "hash": _file_hash(img),
                "size_bytes": img.stat().st_size,
            }
            bundle_size += img.stat().st_size

    # Build proof
    proof = {
        "version": "1.0.0",
        "generated_at": datetime.now(UTC).isoformat(),
        "asset": {
            "path": str(asset),
            "hash": _file_hash(asset) if asset.exists() else None,
            "size_bytes": asset.stat().st_size if asset.exists() else 0,
        },
        "verdict": verdict_data,
        "renders": render_files,
        "bundle_size_bytes": bundle_size + asset.stat().st_size,
    }

    bundle_size_mb = proof["bundle_size_bytes"] / (1024 * 1024)

    # Validate against schema (basic validation)
    valid = all(
        [
            proof.get("asset", {}).get("hash"),
            "verdict" in proof,
        ]
    )

    # Write proof
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(proof, indent=2))

    return {
        "success": True,
        "proof_path": str(output),
        "valid": valid,
        "bundle_size_mb": round(bundle_size_mb, 2),
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--asset-path", required=True)
    parser.add_argument("--verdict-path", required=True)
    parser.add_argument("--renders-dir", required=True)
    parser.add_argument("--output-path", required=True)
    args = parser.parse_args()
    result = execute(args.asset_path, args.verdict_path, args.renders_dir, args.output_path)
    print(json.dumps(result, indent=2))
