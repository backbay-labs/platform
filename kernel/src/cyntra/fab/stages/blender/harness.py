"""Blender subprocess harness alias."""

from cyntra.fab.stage_executor import StageExecutor


def run_blender_stage(*args, **kwargs):
    executor = StageExecutor(kwargs.pop("world_config"), kwargs.pop("manifest"))
    return executor.execute_blender_stage(*args, **kwargs)


__all__ = ["StageExecutor", "run_blender_stage"]
