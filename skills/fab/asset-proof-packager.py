#!/usr/bin/env python3
"""
Asset Proof Packager Skill

Bundle asset evaluation artifacts into an asset-proof.json compatible payload.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def execute(
    asset_path: str,
    verdict_path: str,
    renders_dir: str,
    output_path: str,
) -> dict[str, Any]:
    try:
        import jsonschema
    except Exception:  # pragma: no cover
        jsonschema = None

    asset = Path(asset_path)
    verdict = Path(verdict_path)
    renders = Path(renders_dir)
    out = Path(output_path)

    if not asset.exists():
        return {"success": False, "error": f"Asset not found: {asset}"}
    if not verdict.exists():
        return {"success": False, "error": f"Verdict not found: {verdict}"}
    if not renders.exists():
        return {"success": False, "error": f"Renders dir not found: {renders}"}

    try:
        verdict_payload = json.loads(verdict.read_text(encoding="utf-8"))
    except Exception as e:
        return {"success": False, "error": f"Failed to parse verdict JSON: {e}"}

    render_files = [p for p in sorted(renders.rglob("*")) if p.is_file()]
    total_bytes = sum(p.stat().st_size for p in [asset, verdict] + render_files)

    manifest_sha256 = _sha256_file(asset)
    run_id = str(verdict_payload.get("run_id") or verdict_payload.get("workcell_id") or "unknown")

    proof = {
        "schema_version": "cyntra.fab.asset_proof.v1",
        "run_id": run_id,
        "asset_id": asset.stem,
        "category": "unknown",
        "files": {
            "blend_path": str(asset),
            "glb_path": str(asset),
            "textures_dir": str(renders),
            "manifest_sha256": manifest_sha256,
        },
        "metadata": {
            "blender_version": "unknown",
            "exporter": {"format": "glb", "settings_hash": "unknown"},
            "geometry_stats": {"triangle_count": 0, "vertex_count": 0, "bounds_m": {"x": 0.0, "y": 0.0, "z": 0.0}},
            "material_stats": {"material_count": 0, "uses_textures": bool(render_files), "texture_count": 0},
        },
        "source": {
            "verdict_path": str(verdict),
            "renders_dir": str(renders),
            "render_files": [str(p) for p in render_files],
        },
    }

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(proof, indent=2), encoding="utf-8")

    valid = False
    if jsonschema is not None:
        schema_path = repo_root / "kernel" / "schemas" / "fab" / "asset-proof.schema.json"
        try:
            schema = json.loads(schema_path.read_text(encoding="utf-8"))
            jsonschema.validate(instance=proof, schema=schema)
            valid = True
        except Exception:
            valid = False

    return {
        "success": True,
        "proof_path": str(out),
        "valid": valid,
        "bundle_size_mb": total_bytes / (1024 * 1024),
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Package asset proof bundle")
    parser.add_argument("--asset", required=True)
    parser.add_argument("--verdict", required=True)
    parser.add_argument("--renders", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    result = execute(
        asset_path=args.asset,
        verdict_path=args.verdict,
        renders_dir=args.renders,
        output_path=args.out,
    )
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") and result.get("valid") else 1)


if __name__ == "__main__":
    main()

