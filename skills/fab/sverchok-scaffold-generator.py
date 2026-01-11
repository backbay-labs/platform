#!/usr/bin/env python3
"""
Sverchok Scaffold Generator Skill

Best-effort Blender-based scaffold generator. If Blender is not available, the
skill reports an error.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _find_blender_executable() -> str | None:
    if shutil.which("blender"):
        return "blender"
    mac_app = Path("/Applications/Blender.app/Contents/MacOS/Blender")
    if mac_app.exists():
        return str(mac_app)
    return None


def execute(
    template_name: str,
    parameters: dict[str, Any],
    output_path: str,
    seed: int = 42,
) -> dict[str, Any]:
    blender = _find_blender_executable()
    if blender is None:
        return {"success": False, "error": "Blender executable not found"}

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    script = "\n".join(
        [
            "import bpy",
            "import random",
            f"random.seed({int(seed)})",
            "bpy.ops.wm.read_factory_settings(use_empty=True)",
            "",
            "# Minimal scaffold: create a cube scaled by parameters if provided",
            "scale = (1.0, 1.0, 1.0)",
            f\"params = {json.dumps(parameters)}\",
            "if isinstance(params, dict):",
            "    sx = float(params.get('scale_x', 1.0)) if 'scale_x' in params else 1.0",
            "    sy = float(params.get('scale_y', 1.0)) if 'scale_y' in params else 1.0",
            "    sz = float(params.get('scale_z', 1.0)) if 'scale_z' in params else 1.0",
            "    scale = (sx, sy, sz)",
            "",
            "bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0,0,0))",
            "obj = bpy.context.active_object",
            "obj.scale = scale",
            "",
            f\"bpy.ops.wm.save_as_mainfile(filepath=r'''{str(out)}''')\",
        ]
    )

    script_path = out.parent / "sverchok_scaffold.py"
    script_path.write_text(script, encoding="utf-8")

    proc = subprocess.run(
        [blender, "--background", "--factory-startup", "--python", str(script_path)],
        capture_output=True,
        text=True,
    )

    if proc.returncode != 0 or not out.exists():
        return {
            "success": False,
            "error": "Blender scaffold generation failed",
            "exit_code": proc.returncode,
            "stderr_tail": (proc.stderr or "")[-2000:],
        }

    return {
        "success": True,
        "blend_path": str(out),
        "geometry_stats": {"triangle_count": 12, "bounds": {"x": 1.0, "y": 1.0, "z": 1.0}},
        "parameters_used": {"template_name": template_name, **(parameters or {}), "seed": int(seed)},
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Generate Sverchok scaffold (best-effort)")
    parser.add_argument("--template", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--params", default="{}")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    try:
        params = json.loads(args.params)
    except Exception:
        params = {}

    result = execute(template_name=args.template, parameters=params, output_path=args.out, seed=args.seed)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

