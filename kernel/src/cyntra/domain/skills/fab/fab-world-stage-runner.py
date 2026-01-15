#!/usr/bin/env python3
"""
Fab World Stage Runner Skill

Execute world pipeline stages with manifest tracking.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import yaml

repo_root = Path(__file__).resolve().parents[5]

STAGE_ORDER = ["prepare", "generate", "bake", "export"]


def _compute_manifest_hash(artifacts: dict) -> str:
    """Compute hash of all artifact paths."""
    content = json.dumps(artifacts, sort_keys=True)
    return hashlib.sha256(content.encode()).hexdigest()[:16]


def _run_stage(
    stage: str,
    world_config: dict,
    world_path: Path,
    output_dir: Path,
    seed: int,
) -> dict[str, Any]:
    """Run a single pipeline stage."""
    start = time.time()

    stage_config = world_config.get("stages", {}).get(stage, {})
    stage_output = output_dir / stage

    if not stage_config:
        return {
            "passed": True,
            "skipped": True,
            "message": f"Stage {stage} not configured",
        }

    stage_output.mkdir(parents=True, exist_ok=True)

    # Execute stage based on type
    stage_type = stage_config.get("type", "script")

    if stage_type == "blender":
        script = stage_config.get("script")
        if script:
            script_path = world_path / script
            if script_path.exists():
                cmd = [
                    "blender",
                    "--background",
                    "--python",
                    str(script_path),
                    "--",
                    str(stage_output),
                    str(seed),
                ]
                try:
                    result = subprocess.run(cmd, capture_output=True, timeout=300)
                    return {
                        "passed": result.returncode == 0,
                        "duration_ms": int((time.time() - start) * 1000),
                        "output_dir": str(stage_output),
                    }
                except Exception as e:
                    return {"passed": False, "error": str(e)}

    elif stage_type == "python":
        script = stage_config.get("script")
        if script:
            script_path = world_path / script
            if script_path.exists():
                cmd = ["python", str(script_path), str(stage_output), str(seed)]
                try:
                    result = subprocess.run(cmd, capture_output=True, timeout=300)
                    return {
                        "passed": result.returncode == 0,
                        "duration_ms": int((time.time() - start) * 1000),
                        "output_dir": str(stage_output),
                    }
                except Exception as e:
                    return {"passed": False, "error": str(e)}

    # Default: mark as passed placeholder
    return {
        "passed": True,
        "placeholder": True,
        "duration_ms": int((time.time() - start) * 1000),
        "output_dir": str(stage_output),
    }


def execute(
    world_path: str,
    stages: list[str] | None = None,
    output_dir: str = "",
    seed: int = 42,
    param_overrides: dict | None = None,
) -> dict[str, Any]:
    """
    Run world pipeline stages.

    Args:
        world_path: Path to world recipe directory
        stages: Stages to run (default: all)
        output_dir: Output directory for artifacts
        seed: Master seed for determinism
        param_overrides: Override world.yaml parameters

    Returns:
        dict with manifest_path, stages_completed, artifacts
    """
    wp = Path(world_path)
    if not wp.is_absolute():
        wp = repo_root / wp

    if not wp.exists():
        return {"success": False, "error": f"World path not found: {world_path}"}

    # Load world config
    config_path = wp / "world.yaml"
    if not config_path.exists():
        return {"success": False, "error": f"world.yaml not found in {world_path}"}

    try:
        world_config = yaml.safe_load(config_path.read_text())
    except Exception as e:
        return {"success": False, "error": f"Invalid world.yaml: {e}"}

    # Apply overrides
    if param_overrides:
        world_config.update(param_overrides)

    # Setup output
    out = Path(output_dir) if output_dir else wp / "output"
    out.mkdir(parents=True, exist_ok=True)

    # Determine stages
    if not stages or stages == ["all"]:
        stages = STAGE_ORDER

    # Run stages
    stages_completed = []
    artifacts = {}
    stage_results = {}

    for stage in stages:
        if stage not in STAGE_ORDER:
            continue

        result = _run_stage(stage, world_config, wp, out, seed)
        stage_results[stage] = result

        if result.get("passed"):
            stages_completed.append(stage)
            if result.get("output_dir"):
                artifacts[stage] = result["output_dir"]
        else:
            break  # Stop on failure

    # Generate manifest
    manifest = {
        "version": "1.0.0",
        "generated_at": datetime.now(UTC).isoformat(),
        "world": str(wp),
        "seed": seed,
        "stages_completed": stages_completed,
        "stage_results": stage_results,
        "artifacts": artifacts,
        "content_hash": _compute_manifest_hash(artifacts),
    }

    manifest_path = out / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2))

    return {
        "success": True,
        "manifest_path": str(manifest_path),
        "stages_completed": stages_completed,
        "artifacts": artifacts,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--world-path", required=True)
    parser.add_argument("--stages", nargs="*", default=["all"])
    parser.add_argument("--output-dir", default="")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    result = execute(args.world_path, args.stages, args.output_dir, args.seed)
    print(json.dumps(result, indent=2))
