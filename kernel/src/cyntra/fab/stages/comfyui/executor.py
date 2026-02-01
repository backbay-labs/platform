"""ComfyUI stage executor."""

from __future__ import annotations

import asyncio

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.stage_executor import execute_comfyui_stage


class ComfyUIStageExecutor(StageExecutor):
    """Executor for comfyui stages."""

    stage_type = "comfyui"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec, context)
        legacy_result = await asyncio.to_thread(
            execute_comfyui_stage,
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
        "workflow": stage_config.get("workflow"),
        "script": stage_config.get("script"),
        "comfyui_params": stage_config.get("comfyui_params"),
        "settings": stage_config.get("settings"),
    }
