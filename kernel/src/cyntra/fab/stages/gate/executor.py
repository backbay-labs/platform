"""Gate stage executor."""

from __future__ import annotations

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.stage_executor import execute_gate_stage


class GateStageExecutor(StageExecutor):
    """Executor for gate stages."""

    stage_type = "gate"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage = _legacy_stage_from_spec(spec, context)
        legacy_result = execute_gate_stage(
            stage=stage,
            world_config=context.world_config,
            run_dir=context.run_dir,
            stage_dir=context.stage_dir,
            inputs=context.legacy_stage_dirs,
            asset_path=context.asset_path_override,
        )
        return StageResult.from_legacy(legacy_result, spec.id)

    def validate_spec(self, spec: StageSpec) -> list[str]:
        return []


def _legacy_stage_from_spec(spec: StageSpec, context: StageContext) -> dict:
    stage_config = context.world_config.get_stage(spec.id) or {}
    return {
        "id": spec.id,
        "type": spec.type,
        "config": stage_config.get("config"),
        "gates": stage_config.get("gates"),
        "asset_path": stage_config.get("asset_path"),
        "asset_glob": stage_config.get("asset_glob"),
        "inputs": spec.inputs,
        "params": spec.params,
        "outputs": list(spec.outputs),
    }
