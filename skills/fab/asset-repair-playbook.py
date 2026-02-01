#!/usr/bin/env python3
"""
Asset Repair Playbook Skill

Given a fab gate verdict, generate an ordered list of actionable repair steps.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _load_json(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    return data if isinstance(data, dict) else None


def _suggest_for_failure(code: str) -> str:
    lc = code.lower()
    if "poly" in lc or "triangle" in lc:
        return "Reduce triangle count (decimate, simplify modifiers, remove hidden geometry)."
    if "texture" in lc or "uv" in lc:
        return "Fix UVs and textures (ensure correct packing, no missing maps, consistent resolution)."
    if "collision" in lc or "collider" in lc:
        return "Add/repair collision shapes and verify physics layers."
    if "scale" in lc or "units" in lc:
        return "Normalize scale/units (apply transforms, consistent meters)."
    if "material" in lc or "shader" in lc:
        return "Fix materials (PBR correctness, remove broken nodes, bake where needed)."
    return "Inspect critic report and adjust asset to address the failure."


def execute(
    verdict_path: str,
    asset_path: str,
    max_iterations: int = 3,
) -> dict[str, Any]:
    verdict_file = Path(verdict_path)
    asset_file = Path(asset_path)

    if not verdict_file.exists():
        return {"success": False, "error": f"Verdict not found: {verdict_file}"}
    if not asset_file.exists():
        return {"success": False, "error": f"Asset not found: {asset_file}"}

    verdict = _load_json(verdict_file) or {}
    failures = verdict.get("failures") if isinstance(verdict.get("failures"), dict) else {}
    hard = failures.get("hard") if isinstance(failures.get("hard"), list) else []
    soft = failures.get("soft") if isinstance(failures.get("soft"), list) else []

    priority_failures = [str(c) for c in hard if str(c).strip()] + [str(c) for c in soft if str(c).strip()]
    playbook: list[dict[str, Any]] = []

    for idx, code in enumerate(priority_failures[: max(1, int(max_iterations))], start=1):
        playbook.append(
            {
                "step": idx,
                "failure_code": code,
                "instruction": _suggest_for_failure(code),
                "asset_path": str(asset_file),
                "verdict_path": str(verdict_file),
            }
        )

    estimated_iterations = min(max(1, len(priority_failures)), max(1, int(max_iterations)))
    return {
        "success": True,
        "playbook": playbook,
        "priority_failures": priority_failures,
        "estimated_iterations": estimated_iterations,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Generate asset repair playbook")
    parser.add_argument("--verdict", required=True)
    parser.add_argument("--asset", required=True)
    parser.add_argument("--max-iterations", type=int, default=3)
    args = parser.parse_args()

    result = execute(
        verdict_path=args.verdict,
        asset_path=args.asset,
        max_iterations=args.max_iterations,
    )
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

