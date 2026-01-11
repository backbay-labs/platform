#!/usr/bin/env python3
"""
Lookdev Render Harness Skill

Best-effort multi-view render harness that uses Blender in background mode.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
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
    asset_path: str,
    lookdev_scene: str,
    output_dir: str,
    seed: int = 42,
    views: list[str] | None = None,
) -> dict[str, Any]:
    blender = _find_blender_executable()
    if blender is None:
        return {"success": False, "error": "Blender executable not found"}

    asset = Path(asset_path)
    scene = Path(lookdev_scene)
    out_dir = Path(output_dir)

    if not asset.exists():
        return {"success": False, "error": f"Asset not found: {asset}"}
    if not scene.exists():
        return {"success": False, "error": f"Lookdev scene not found: {scene}"}

    out_dir.mkdir(parents=True, exist_ok=True)
    views = list(views or ["front", "three_quarter", "detail"])

    script_path = out_dir / "lookdev_render.py"
    manifest_path = out_dir / "render_manifest.json"

    script = "\n".join(
        [
            "import bpy",
            "import json",
            "import os",
            "import random",
            f"random.seed({int(seed)})",
            f"asset_path = r'''{str(asset)}'''",
            f"out_dir = r'''{str(out_dir)}'''",
            f"views = {json.dumps(views)}",
            "scene = bpy.context.scene",
            "",
            "# Best-effort asset import",
            "if asset_path.lower().endswith('.glb') or asset_path.lower().endswith('.gltf'):",
            "    try:",
            "        bpy.ops.import_scene.gltf(filepath=asset_path)",
            "    except Exception:",
            "        pass",
            "",
            "renders = {}",
            "for v in views:",
            "    cam = bpy.data.objects.get(v)",
            "    if cam is not None and cam.type == 'CAMERA':",
            "        scene.camera = cam",
            "    out_path = os.path.join(out_dir, f\"{v}.png\")",
            "    scene.render.filepath = out_path",
            "    bpy.ops.render.render(write_still=True)",
            "    renders[v] = out_path",
            "",
            "manifest = {",
            "  'schema_version': 'cyntra.fab.lookdev_manifest.v1',",
            "  'asset_path': asset_path,",
            "  'lookdev_scene': bpy.data.filepath,",
            "  'seed': int(%d)," % int(seed),
            "  'views': views,",
            "  'renders': renders,",
            "}",
            f\"with open(r'''{str(manifest_path)}''', 'w', encoding='utf-8') as f:\",
            "    json.dump(manifest, f, indent=2, sort_keys=True)",
        ]
    )
    script_path.write_text(script, encoding="utf-8")

    start = time.time()
    proc = subprocess.run(
        [blender, "--background", str(scene), "--python", str(script_path)],
        capture_output=True,
        text=True,
    )
    duration_ms = int((time.time() - start) * 1000)

    if proc.returncode != 0:
        return {
            "success": False,
            "error": "Blender render failed",
            "exit_code": proc.returncode,
            "stderr_tail": (proc.stderr or "")[-2000:],
            "duration_ms": duration_ms,
        }

    renders_map: dict[str, str] = {}
    if manifest_path.exists():
        try:
            payload = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(payload, dict) and isinstance(payload.get("renders"), dict):
                renders_map = {str(k): str(v) for k, v in payload["renders"].items()}
        except Exception:
            renders_map = {}

    return {
        "success": True,
        "renders": renders_map,
        "manifest_path": str(manifest_path),
        "duration_ms": duration_ms,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Run lookdev render harness")
    parser.add_argument("--asset", required=True)
    parser.add_argument("--scene", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--view", action="append", dest="views", default=None)
    args = parser.parse_args()

    result = execute(
        asset_path=args.asset,
        lookdev_scene=args.scene,
        output_dir=args.out,
        seed=args.seed,
        views=args.views,
    )
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

