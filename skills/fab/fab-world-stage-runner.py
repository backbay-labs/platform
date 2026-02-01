#!/usr/bin/env python3
"""
Fab World Stage Runner Skill

Wrapper around `cyntra.fab.world_runner.WorldRunner`.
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


def execute(
    world_path: str,
    stages: list[str] | None = None,
    output_dir: str = ".cyntra/fab/world_runs",
    seed: int = 42,
    param_overrides: dict[str, Any] | None = None,
) -> dict[str, Any]:
    try:
        from cyntra.fab.world_config import load_world_config
        from cyntra.fab.world_runner import WorldRunner
    except Exception as e:  # pragma: no cover
        return {"success": False, "error": f"Fab world runner unavailable: {e}"}

    world = Path(world_path)
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        cfg = load_world_config(world)
    except Exception as e:
        return {"success": False, "error": f"Failed to load world config: {e}"}

    stages = list(stages or ["all"])
    until_stage = None if "all" in stages else stages[-1]

    runner = WorldRunner(
        world_config=cfg,
        run_dir=out_dir,
        seed=int(seed),
        param_overrides=param_overrides or {},
        until_stage=until_stage,
        prune_intermediates=False,
    )

    ok = bool(runner.run())

    artifacts = {k: str(v) for k, v in getattr(runner, "completed_stages", {}).items()}
    manifest_path = str(getattr(runner, "manifest", {}).manifest_path) if getattr(runner, "manifest", None) else None
    if manifest_path is None and (out_dir / "manifest.json").exists():
        manifest_path = str(out_dir / "manifest.json")

    return {
        "success": ok,
        "manifest_path": manifest_path,
        "stages_completed": sorted(list(artifacts.keys())),
        "artifacts": artifacts,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Run fab world stages")
    parser.add_argument("--world", dest="world_path", required=True)
    parser.add_argument("--out", dest="output_dir", required=True)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--stage", action="append", dest="stages", default=None)
    args = parser.parse_args()

    result = execute(
        world_path=args.world_path,
        stages=args.stages or ["all"],
        output_dir=args.output_dir,
        seed=args.seed,
        param_overrides=None,
    )
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

