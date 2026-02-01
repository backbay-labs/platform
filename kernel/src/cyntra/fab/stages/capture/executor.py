"""Capture stage executor."""

from __future__ import annotations

import asyncio

from cyntra.fab.capture.executor import execute_capture_stage
from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec


class CaptureStageExecutor(StageExecutor):
    """Executor for capture stages."""

    stage_type = "capture"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec, context)
        legacy_result = await asyncio.to_thread(
            execute_capture_stage,
            stage=stage,
            world_config=context.world_config,
            run_dir=context.run_dir,
            stage_dir=context.stage_dir,
            inputs=context.legacy_stage_dirs,
            params=spec.params,
        )
        return StageResult.from_legacy(legacy_result, spec.id)

    def validate_spec(self, spec: StageSpec) -> list[str]:
        errors: list[str] = []
        if not spec.inputs:
            errors.append("capture stage requires inputs")
        return errors


def _legacy_stage_from_spec(spec: StageSpec, context: StageContext) -> dict:
    stage_config = context.world_config.get_stage(spec.id) or {}
    return {
        "id": spec.id,
        "type": spec.type,
        "inputs": spec.inputs,
        "params": spec.params,
        "outputs": list(spec.outputs),
        "backend": stage_config.get("backend"),
        "mode": stage_config.get("mode"),
    }
