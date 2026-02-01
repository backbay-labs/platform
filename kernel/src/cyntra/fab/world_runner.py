"""
World Runner - re-exports from canonical location.

The core implementation lives in cyntra.fab.api.runner.
"""

from pathlib import Path
from typing import TYPE_CHECKING, Any

from cyntra.fab.api.runner import WorldRunner

if TYPE_CHECKING:
    from cyntra.infra.cloud import CloudManager

__all__ = [
    "WorldRunner",
    "run_world",
    "run_world_with_cloud",
]


def run_world(
    world_path: Path,
    output_dir: Path,
    seed: int | None = None,
    param_overrides: dict[str, Any] | None = None,
    until_stage: str | None = None,
    from_stage: str | None = None,
    resume: bool = False,
    prune_intermediates: bool = False,
) -> bool:
    """
    Run a world build.

    Args:
        world_path: Path to world directory or world.yaml
        output_dir: Output directory for run
        seed: Random seed override
        param_overrides: Parameter overrides (dot-path keys)
        until_stage: Stop after this stage
        from_stage: Start from this stage
        resume: Resume from last successful stage
        prune_intermediates: Delete intermediate stage outputs

    Returns:
        True if successful, False otherwise
    """
    from cyntra.fab.world_config import load_world_config

    world_config = load_world_config(world_path)

    runner = WorldRunner(
        world_config=world_config,
        run_dir=output_dir,
        seed=seed,
        param_overrides=param_overrides,
        until_stage=until_stage,
        from_stage=from_stage,
        resume=resume,
        prune_intermediates=prune_intermediates,
    )
    return runner.run()


async def run_world_with_cloud(
    world_path: Path,
    output_dir: Path,
    cloud: "CloudManager | None" = None,
    project_id: str | None = None,
    seed: int | None = None,
    param_overrides: dict[str, Any] | None = None,
    until_stage: str | None = None,
    from_stage: str | None = None,
    resume: bool = False,
    prune_intermediates: bool = False,
) -> tuple[bool, dict[str, str]]:
    """
    Run a world build with cloud integration.

    Args:
        world_path: Path to world directory or world.yaml
        output_dir: Output directory for run
        cloud: Optional CloudManager for cloud operations
        project_id: Optional project ID for cloud sync
        seed: Random seed override
        param_overrides: Parameter overrides (dot-path keys)
        until_stage: Stop after this stage
        from_stage: Start from this stage
        resume: Resume from last successful stage
        prune_intermediates: Delete intermediate stage outputs

    Returns:
        Tuple of (success, cloud_urls)
    """
    from cyntra.fab.world_config import load_world_config

    world_config = load_world_config(world_path)

    # TODO: Migrate cloud support to core WorldRunner
    # For now, run without cloud integration
    if cloud and cloud.is_enabled:
        print("⚠ Cloud sync not yet supported in core pipeline; running without cloud.")

    runner = WorldRunner(
        world_config=world_config,
        run_dir=output_dir,
        seed=seed,
        param_overrides=param_overrides,
        until_stage=until_stage,
        from_stage=from_stage,
        resume=resume,
        prune_intermediates=prune_intermediates,
    )

    success = runner.run()
    return success, {}
