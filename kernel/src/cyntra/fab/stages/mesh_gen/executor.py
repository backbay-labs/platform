"""Mesh generation stage executor."""

from __future__ import annotations

import asyncio

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.mesh_gen.executor import execute_mesh_gen_stage


class MeshGenStageExecutor(StageExecutor):
    """Executor for mesh_gen stages."""

    stage_type = "mesh_gen"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec)
        legacy_result = await asyncio.to_thread(
            execute_mesh_gen_stage,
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
            errors.append("mesh_gen stage requires inputs")
        return errors


def _legacy_stage_from_spec(spec: StageSpec) -> dict:
    return {
        "id": spec.id,
        "type": spec.type,
        "inputs": spec.inputs,
        "params": spec.params,
        "outputs": list(spec.outputs),
        "backend": spec.backend,
        "backend_fallback_chain": spec.backend_fallback_chain,
    }
