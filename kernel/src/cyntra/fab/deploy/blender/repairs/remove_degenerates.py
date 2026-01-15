"""Remove degenerate faces repair stub (copies mesh)."""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any


def execute(mesh_path: str, output_dir: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    src = Path(mesh_path)
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    if not src.exists():
        return {"success": False, "outputs": [], "metadata": {}, "errors": [f"Missing mesh: {src}"]}

    dst = out_dir / src.name
    shutil.copy2(src, dst)
    return {
        "success": True,
        "outputs": [str(dst)],
        "metadata": {"repair": "remove_degenerates", "params": params or {}},
        "errors": [],
    }
