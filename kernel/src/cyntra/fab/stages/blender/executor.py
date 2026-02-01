"""Blender stage executor."""

from __future__ import annotations

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.stage_executor import StageExecutor as LegacyStageExecutor


class BlenderStageExecutor(StageExecutor):
    """Executor for blender stages."""

    stage_type = "blender"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec, context)
        legacy = LegacyStageExecutor(context.world_config, context.manifest)
        legacy_result = legacy.execute_blender_stage(
            stage=stage,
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
        "script": stage_config.get("script"),
        "inputs": spec.inputs,
        "params": spec.params,
        "outputs": list(spec.outputs),
    }
