"""Audio stage executor."""

from __future__ import annotations

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.stage_executor import execute_audio_stage


class AudioStageExecutor(StageExecutor):
    """Executor for audio stages."""

    stage_type = "audio"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec, context)
        legacy_result = execute_audio_stage(
            stage=stage,
            world_config=context.world_config,
            run_dir=context.run_dir,
            stage_dir=context.stage_dir,
            inputs=context.legacy_stage_dirs,
            params=spec.params,
            manifest=context.manifest,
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
        "audio_config": stage_config.get("audio_config"),
        "settings": stage_config.get("settings"),
    }
