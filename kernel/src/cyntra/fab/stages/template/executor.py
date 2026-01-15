"""Template stage executor."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec
from cyntra.fab.templates import TemplateChecker, TemplateRegistry


class TemplateStageExecutor(StageExecutor):
    """Executor for template stages."""

    stage_type = "template"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage_dir = context.stage_dir
        stage_dir.mkdir(parents=True, exist_ok=True)

        inputs = _resolve_inputs(spec.inputs, context)
        template_id = inputs.get("template_id") or spec.params.get("template_id")
        template_dir = _as_path(inputs.get("template_dir"))

        registry = TemplateRegistry()
        template = registry.get_template(template_id) if template_id else None
        if template and template_dir is None:
            template_dir = template.path

        if template_dir is None:
            return StageResult.failure_result("template stage requires template_id or template_dir")

        if not template_dir.exists():
            return StageResult.failure_result(f"template directory not found: {template_dir}")

        output_root = stage_dir / "template"
        if output_root.exists():
            shutil.rmtree(output_root)
        shutil.copytree(template_dir, output_root)

        adherence_payload = None
        if template:
            checker = TemplateChecker(template)
            adherence_payload = checker.check_adherence(
                asset_bounds=inputs.get("asset_bounds"),
                asset_parts=inputs.get("asset_parts"),
                asset_triangle_count=int(inputs.get("asset_triangle_count") or 0),
                template_triangle_count=template.golden_scores.get("triangle_count", 0),
            ).to_dict()

        adherence_path = None
        if adherence_payload is not None:
            adherence_path = stage_dir / "template_adherence.json"
            adherence_path.write_text(
                json.dumps(adherence_payload, indent=2, ensure_ascii=True)
            )

        outputs = [str(output_root)]
        if adherence_path is not None:
            outputs.append(str(adherence_path))

        metadata = {
            "template_id": template_id,
            "template_dir": str(template_dir),
        }
        if adherence_payload is not None:
            metadata["adherence"] = adherence_payload

        return StageResult.success_result(outputs=outputs, metadata=metadata)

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
