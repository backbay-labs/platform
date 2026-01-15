"""Scene understanding stage executor."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.stages.scene_understanding.heuristics import analyze_scene


class SceneUnderstandingStageExecutor(StageExecutor):
    """Executor for scene_understanding stages."""

    stage_type = "scene_understanding"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage_dir = context.stage_dir
        stage_dir.mkdir(parents=True, exist_ok=True)

        inputs = _resolve_inputs(spec.inputs, context)
        scene_path = _as_path(inputs.get("scene") or inputs.get("mesh") or inputs.get("asset"))
        if scene_path and not scene_path.exists():
            return StageResult.failure_result(f"scene input not found: {scene_path}")

        analysis = analyze_scene(scene_path=scene_path, params=spec.params)
        labels = analysis.get("labels") if isinstance(analysis, dict) else None
        spawns = analysis.get("spawns") if isinstance(analysis, dict) else None

        labels_payload = {
            "scene": str(scene_path) if scene_path else None,
            "labels": labels or {},
        }
        spawns_payload = {
            "scene": str(scene_path) if scene_path else None,
            "spawns": spawns or [],
        }

        labels_path = stage_dir / "semantic_labels.json"
        spawns_path = stage_dir / "spawn_analysis.json"
        labels_path.write_text(json.dumps(labels_payload, indent=2, ensure_ascii=True))
        spawns_path.write_text(json.dumps(spawns_payload, indent=2, ensure_ascii=True))

        return StageResult.success_result(
            outputs=[str(labels_path), str(spawns_path)],
            metadata={"scene": str(scene_path) if scene_path else None},
        )

    def validate_spec(self, spec: StageSpec) -> list[str]:
        return []


def _as_path(value: Any | None) -> Path | None:
    if value is None:
        return None
    return Path(str(value))


def _resolve_inputs(inputs: dict[str, Any], context: StageContext) -> dict[str, Any]:
    resolved: dict[str, Any] = {}
    for key, value in inputs.items():
        if isinstance(value, str):
            resolved[key] = _resolve_path(value, context)
        elif isinstance(value, list):
            resolved[key] = [_resolve_path(v, context) for v in value]
        else:
            resolved[key] = value
    return resolved


def _resolve_path(value: str, context: StageContext) -> Path:
    parts = value.split("/", 1)
    if len(parts) == 2 and parts[0] in context.legacy_stage_dirs:
        return context.legacy_stage_dirs[parts[0]] / parts[1]
    return (context.run_dir / value).resolve()
