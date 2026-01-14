"""
LOD Generate Stage - Generate Level of Detail meshes for world assets.

This stage:
1. Processes exported GLBs from the export stage
2. Generates LOD0/LOD1/LOD2 variants using mesh decimation
3. Creates Godot .tscn scene wrappers with LOD switching

Uses cyntra.fab.lod_generator for mesh processing.
"""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any

import structlog

from cyntra.fab.lod_generator import (
    LOD_PRESETS,
    LODConfig,
    generate_godot_lod_scene,
    generate_lods,
)

logger = structlog.get_logger()


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: dict[str, Path],
    params: dict[str, Any],
    manifest: dict[str, Any],
) -> dict[str, Any]:
    """Execute the LOD generation stage."""

    errors = []
    outputs = []
    metadata = {
        "lod_meshes_generated": 0,
        "godot_scenes_generated": 0,
        "total_vertex_reduction_pct": 0.0,
    }

    lod_params = params.get("lod", {})
    if not isinstance(lod_params, dict):
        lod_params = {}

    # Get LOD preset from params
    lod_preset = lod_params.get("preset", "desktop")
    generate_scenes = lod_params.get("generate_scenes", True)
    include_main = bool(lod_params.get("include_main", False))
    max_meshes = lod_params.get("max_meshes", 4)
    try:
        max_meshes = int(max_meshes)
    except (TypeError, ValueError):
        max_meshes = 0

    if lod_preset not in LOD_PRESETS:
        errors.append(
            f"Unknown LOD preset: {lod_preset}. Valid: {list(LOD_PRESETS.keys())}"
        )
        return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    config: LODConfig = LOD_PRESETS[lod_preset]

    logger.info(
        "Starting LOD generation",
        preset=lod_preset,
        num_levels=len(config.levels),
        generate_scenes=generate_scenes,
    )

    # Find exported GLBs from the export stage
    export_dir = inputs.get("export")
    if not export_dir:
        errors.append("Missing 'export' stage input")
        return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    world_dir_candidates = [
        export_dir / "world",
        run_dir / "world",
        export_dir,
    ]
    world_dir = next((candidate for candidate in world_dir_candidates if candidate.exists()), None)
    if world_dir is None:
        errors.append(
            "No world directory found (expected export stage output or run_dir/world)"
        )
        return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    # Find all GLBs to process
    glb_files: list[Path] = []

    # Main world GLB
    main_glb = world_dir / "outora_library.glb"
    if main_glb.exists():
        glb_files.append(main_glb)

    # Section GLBs
    sections_dir = world_dir / "sections"
    if sections_dir.exists():
        glb_files.extend(sections_dir.glob("*.glb"))

    if not glb_files:
        errors.append(f"No GLB files found in {world_dir}")
        return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    def _glb_sort_key(path: Path) -> tuple[int, str]:
        try:
            size = path.stat().st_size
        except OSError:
            size = 0
        return (size, path.name)

    selected_glbs = [
        glb_path for glb_path in glb_files if include_main or glb_path != main_glb
    ]
    selected_glbs.sort(key=_glb_sort_key)

    if max_meshes > 0 and len(selected_glbs) > max_meshes:
        selected_glbs = selected_glbs[:max_meshes]

    if not selected_glbs:
        selected_glbs = sorted(glb_files, key=_glb_sort_key)[:1]
        metadata["selection_fallback"] = "no_candidates_after_filters"

    metadata["glbs_total"] = len(glb_files)
    metadata["glbs_selected"] = len(selected_glbs)
    metadata["include_main"] = include_main
    metadata["max_meshes"] = max_meshes if max_meshes > 0 else None

    logger.info(
        "Selected GLBs for LOD generation",
        total=len(glb_files),
        selected=len(selected_glbs),
        include_main=include_main,
        max_meshes=max_meshes if max_meshes > 0 else None,
    )

    # Create output directory for LODs
    lod_dir = run_dir / "world" / "lods"
    lod_dir.mkdir(parents=True, exist_ok=True)

    # Process each GLB
    all_results = []
    total_reduction = 0.0

    for glb_path in selected_glbs:
        logger.info("Processing", mesh=glb_path.name)

        try:
            # Run async LOD generation
            result = asyncio.run(
                generate_lods(
                    source_mesh=glb_path,
                    output_dir=lod_dir,
                    config=config,
                )
            )

            all_results.append(result)

            if result.success:
                # Track generated LOD files
                for lod_name, lod_path in result.lod_meshes.items():
                    outputs.append(str(lod_path))
                    metadata["lod_meshes_generated"] += 1

                    # Track vertex reduction
                    stats = result.lod_stats.get(lod_name, {})
                    if stats.get("reduction_pct"):
                        total_reduction += stats["reduction_pct"]

                # Generate Godot scene if requested
                if generate_scenes:
                    scene_path = generate_godot_lod_scene(result)
                    if scene_path:
                        outputs.append(str(scene_path))
                        metadata["godot_scenes_generated"] += 1

                logger.info(
                    "Generated LODs",
                    mesh=glb_path.name,
                    levels=len(result.lod_meshes),
                )
            else:
                for error in result.errors:
                    errors.append(f"{glb_path.name}: {error}")

        except Exception as e:
            errors.append(f"Failed to process {glb_path.name}: {str(e)}")
            logger.error("LOD generation failed", mesh=glb_path.name, error=str(e))

    # Calculate average vertex reduction
    if metadata["lod_meshes_generated"] > 0:
        metadata["total_vertex_reduction_pct"] = round(
            total_reduction / metadata["lod_meshes_generated"], 1
        )

    # Summary
    metadata["glbs_processed"] = len(selected_glbs)
    metadata["preset_used"] = lod_preset

    success = metadata["lod_meshes_generated"] > 0

    if success:
        logger.info(
            "LOD stage complete",
            meshes_generated=metadata["lod_meshes_generated"],
            scenes_generated=metadata["godot_scenes_generated"],
            avg_reduction=f"{metadata['total_vertex_reduction_pct']}%",
        )
    else:
        logger.error("LOD stage failed", errors=errors)

    return {
        "success": success,
        "outputs": outputs,
        "metadata": metadata,
        "errors": errors,
    }
