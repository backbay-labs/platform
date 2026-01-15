"""
Asset proof packaging helpers.

Builds asset-proof.json bundles from gate verdicts and render outputs.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


_RENDER_EXTENSIONS = {".png", ".jpg", ".jpeg", ".exr", ".webp", ".mp4"}


def _file_hash(path: Path) -> str:
    """Compute a short SHA256 hash of a file."""
    h = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def _collect_render_files(renders: Path) -> tuple[dict[str, dict[str, Any]], int]:
    """Collect render outputs under a directory."""
    render_files: dict[str, dict[str, Any]] = {}
    bundle_size = 0

    if not renders.exists():
        return render_files, bundle_size

    for file_path in sorted(renders.rglob("*")):
        if not file_path.is_file():
            continue
        if file_path.suffix.lower() not in _RENDER_EXTENSIONS:
            continue
        rel_path = file_path.relative_to(renders).as_posix()
        render_files[rel_path] = {
            "path": str(file_path),
            "hash": _file_hash(file_path),
            "size_bytes": file_path.stat().st_size,
        }
        bundle_size += file_path.stat().st_size

    return render_files, bundle_size


def package_asset_proof(
    asset_path: str,
    verdict_path: str,
    renders_dir: str,
    output_path: str,
) -> dict[str, Any]:
    """
    Package asset evaluation into asset-proof.json.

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

    verdict_data = {}
    if verdict.exists():
        try:
            verdict_data = json.loads(verdict.read_text())
        except Exception as exc:
            return {"success": False, "error": f"Invalid verdict JSON: {exc}"}

    render_files, render_size = _collect_render_files(renders)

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
        "bundle_size_bytes": render_size + (asset.stat().st_size if asset.exists() else 0),
    }

    bundle_size_mb = proof["bundle_size_bytes"] / (1024 * 1024)

    valid = all(
        [
            proof.get("asset", {}).get("hash"),
            "verdict" in proof,
        ]
    )

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(proof, indent=2))

    return {
        "success": True,
        "proof_path": str(output),
        "valid": valid,
        "bundle_size_mb": round(bundle_size_mb, 2),
    }
