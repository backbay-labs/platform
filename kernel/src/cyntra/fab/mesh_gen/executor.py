"""Mesh generation stage executor."""

from __future__ import annotations

import asyncio
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import structlog

from cyntra.fab.mesh_gen.backends.base import MeshGenInput
from cyntra.fab.mesh_gen.registry import BackendRegistry, create_default_registry

logger = structlog.get_logger()

# Module-level registry (lazily initialized)
_registry: BackendRegistry | None = None


def get_registry() -> BackendRegistry:
    """Get or create the default backend registry."""
    global _registry
    if _registry is None:
        _registry = create_default_registry()
    return _registry


def execute_mesh_gen_stage(
    stage: dict[str, Any],
    world_config: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
) -> dict[str, Any]:
    """
    Execute a mesh generation stage.

    Stage config example:
    ```yaml
    - id: generate_mesh
      type: mesh_gen
      backend: hunyuan3d
      inputs:
        image: "capture/keyframes/keyframe_0000.png"
      params:
        num_inference_steps: 50
        guidance_scale: 5.5
        generate_texture: true
      refine: ultrashape  # optional refinement pass
      outputs: ["mesh.glb"]
    ```

    Args:
        stage: Stage configuration
        world_config: World configuration (for global settings)
        run_dir: Root run directory
        stage_dir: This stage's output directory
        inputs: Map of {stage_id: stage_dir} for dependencies
        params: Resolved parameters from world config

    Returns:
        Stage result dict with success, outputs, metadata, errors
    """
    stage_id = stage["id"]
    backend_id = stage.get("backend", "hunyuan3d")

    logger.info(
        "Executing mesh_gen stage",
        stage_id=stage_id,
        backend=backend_id,
    )

    # Create output directory
    stage_dir.mkdir(parents=True, exist_ok=True)

    # Build mesh gen inputs from stage config
    stage_inputs = stage.get("inputs", {})

    # Resolve input paths relative to dependency stage outputs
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
            # Handle list of paths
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

    try:
        mesh_input = MeshGenInput.from_stage_inputs(resolved_inputs, run_dir)
    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [f"Invalid mesh_gen inputs: {e}"],
        }

    # Get backend from registry
    registry = get_registry()
    backend = registry.get(backend_id)

    if backend is None:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"stage_id": stage_id, "backend": backend_id},
            "errors": [f"Unknown mesh_gen backend: {backend_id}"],
        }

    # Merge stage params with world params
    gen_params = {**params, **stage.get("params", {})}

    # Run generation (async in sync context)
    try:
        result = asyncio.run(_run_generation(backend, mesh_input, stage_dir, gen_params))
    except Exception as e:
        logger.exception("Mesh generation failed", error=str(e))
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

    logger.info(
        "Mesh_gen stage complete",
        stage_id=stage_id,
        success=stage_result["success"],
        output_count=len(stage_result["outputs"]),
    )

    return stage_result


async def _run_generation(backend, inputs, output_dir, params):
    """Run mesh generation with proper async context."""
    async with backend:
        return await backend.generate(inputs, output_dir, params)
