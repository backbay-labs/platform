"""Capture stage executor."""

from __future__ import annotations

import asyncio
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import structlog

from cyntra.fab.capture.backends.base import CaptureInput, CaptureMode
from cyntra.fab.capture.backends.static import StaticCaptureBackend

logger = structlog.get_logger()

# Available capture backends
_BACKENDS = {
    "static": StaticCaptureBackend,
}


def execute_capture_stage(
    stage: dict[str, Any],
    world_config: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
) -> dict[str, Any]:
    """
    Execute a capture stage.

    Stage config example:
    ```yaml
    - id: capture_concept
      type: capture
      backend: static
      mode: static
      inputs:
        seed_image: "inputs/concept_art.png"
      outputs:
        keyframes: "keyframes/"
        trajectory: "trajectory.json"
    ```

    Args:
        stage: Stage configuration
        world_config: World configuration
        run_dir: Root run directory
        stage_dir: This stage's output directory
        inputs: Map of {stage_id: stage_dir} for dependencies
        params: Resolved parameters

    Returns:
        Stage result dict with success, outputs, metadata, errors
    """
    stage_id = stage["id"]
    backend_id = stage.get("backend", "static")
    mode_str = stage.get("mode", "static")

    logger.info(
        "Executing capture stage",
        stage_id=stage_id,
        backend=backend_id,
        mode=mode_str,
    )

    # Create output directory
    stage_dir.mkdir(parents=True, exist_ok=True)

    # Parse capture mode
    try:
        mode = CaptureMode(mode_str)
    except ValueError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [f"Unknown capture mode: {mode_str}"],
        }

    # Get backend
    backend_class = _BACKENDS.get(backend_id)
    if backend_class is None:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [f"Unknown capture backend: {backend_id}"],
        }

    backend = backend_class()

    # Check mode support
    if not backend.supports_mode(mode):
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [f"Backend {backend_id} does not support mode {mode_str}"],
        }

    # Build capture inputs from stage config
    stage_inputs = stage.get("inputs", {})

    # Resolve input paths
    resolved_inputs: dict[str, Any] = {}
    for key, value in stage_inputs.items():
        if isinstance(value, str):
            # Check if it's a path from a dependency stage
            parts = value.split("/", 1)
            if len(parts) == 2 and parts[0] in inputs:
                dep_dir = inputs[parts[0]]
                resolved_inputs[key] = dep_dir / parts[1]
            else:
                # Assume relative to run_dir
                resolved_inputs[key] = run_dir / value
        elif isinstance(value, list):
            resolved = []
            for v in value:
                if isinstance(v, str):
                    parts = v.split("/", 1)
                    if len(parts) == 2 and parts[0] in inputs:
                        dep_dir = inputs[parts[0]]
                        resolved.append(dep_dir / parts[1])
                    else:
                        resolved.append(run_dir / v)
            resolved_inputs[key] = resolved
        else:
            resolved_inputs[key] = value

    # Add trajectory from params if present
    if "trajectory" in stage.get("params", {}):
        resolved_inputs["trajectory"] = stage["params"]["trajectory"]
    if "keyframe_interval" in stage.get("params", {}):
        resolved_inputs["keyframe_interval"] = stage["params"]["keyframe_interval"]

    try:
        capture_input = CaptureInput.from_stage_inputs(resolved_inputs, run_dir)
    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [f"Invalid capture inputs: {e}"],
        }

    # Merge params
    capture_params = {**params, **stage.get("params", {})}

    # Run capture
    try:
        result = asyncio.run(
            backend.capture(capture_input, stage_dir, mode, capture_params)
        )
    except Exception as e:
        logger.exception("Capture failed", error=str(e))
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [str(e)],
        }

    # Convert to stage result format
    stage_result = result.to_stage_result()
    stage_result["metadata"]["stage_id"] = stage_id
    stage_result["metadata"]["backend"] = backend_id
    stage_result["metadata"]["mode"] = mode_str

    logger.info(
        "Capture stage complete",
        stage_id=stage_id,
        success=stage_result["success"],
        keyframe_count=result.metadata.get("keyframe_count", len(result.keyframes)),
    )

    return stage_result
