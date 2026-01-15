"""Godot stage executor."""

from __future__ import annotations

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.stage_executor import execute_godot_stage


class GodotStageExecutor(StageExecutor):
    """Executor for godot stages."""

    stage_type = "godot"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec, context)
        legacy_result = execute_godot_stage(
            stage=stage,
            world_config=context.world_config,
            run_dir=context.run_dir,
            stage_dir=context.stage_dir,
            inputs=context.legacy_stage_dirs,
            params=spec.params,
        )
        return StageResult.from_legacy(legacy_result, spec.id)

    def validate_spec(self, spec: StageSpec) -> list[str]:
        return []


def _legacy_stage_from_spec(spec: StageSpec, context: StageContext) -> dict:
    stage_config = context.world_config.get_stage(spec.id) or {}
    return {
        "id": spec.id,
        "type": spec.type,
        "inputs": spec.inputs,
        "params": spec.params,
        "outputs": list(spec.outputs),
        "gate_config": stage_config.get("gate_config"),
    }
