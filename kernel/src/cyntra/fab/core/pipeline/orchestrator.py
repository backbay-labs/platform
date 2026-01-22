"""Pipeline orchestration."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from cyntra.fab.core.pipeline.dag import DAG
from cyntra.fab.core.stage import StageContext, StageResult, StageSpec, StageTypeRegistry

from .manifest import WorldManifest
from .world_config import WorldConfig


@dataclass
class PipelineResult:
    """Result of running a pipeline."""

    status: str
    completed_stages: list[str] = field(default_factory=list)
    failed_stage: str | None = None
    stage_results: dict[str, StageResult] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)
    optional_failures: list[str] = field(default_factory=list)
    fail_codes: list[str] = field(default_factory=list)
    repair_context: dict[str, Any] | None = None


class PipelineOrchestrator:
    """Orchestrates world pipeline stages."""

    def __init__(
        self,
        stage_registry: StageTypeRegistry,
        backend_registries: dict[str, Any] | None = None,
    ) -> None:
        self._stage_registry = stage_registry
        self._backend_registries = backend_registries or {}

    def _build_stage_specs(self, config: WorldConfig, params: dict[str, Any]) -> dict[str, StageSpec]:
        specs: dict[str, StageSpec] = {}
        for stage in config.stages:
            stage_id = stage["id"]
            stage_params = self._resolve_stage_params(stage, params)
            specs[stage_id] = StageSpec(
                id=stage_id,
                type=stage.get("type", "blender"),
                depends_on=tuple(stage.get("requires", []) or stage.get("depends_on", [])),
                inputs=dict(stage.get("inputs", {})),
                params=stage_params,
                outputs=tuple(stage.get("outputs", []) or []),
                optional=bool(stage.get("optional", False)),
                backend=stage.get("backend"),
                backend_fallback_chain=stage.get("backend_fallback_chain"),
            )
        return specs

    def _resolve_stage_params(self, stage: dict[str, Any], params: dict[str, Any]) -> dict[str, Any]:
        stage_params = stage.get("params")
        if stage_params is None:
            return params

        if isinstance(stage_params, dict):
            return {**params, **stage_params}

        if isinstance(stage_params, (list, tuple)):
            filtered: dict[str, Any] = {}
            for key in stage_params:
                if not isinstance(key, str):
                    continue
                parts = key.split(".")
                value: Any = params
                try:
                    for part in parts:
                        value = value[part]
                except (KeyError, TypeError):
                    continue

                current = filtered
                for part in parts[:-1]:
                    if part not in current:
                        current[part] = {}
                    current = current[part]
                current[parts[-1]] = value
            return filtered

        return params

    async def run(
        self,
        config: WorldConfig,
        run_dir: Path,
        seed: int,
        params: dict[str, Any],
        manifest: WorldManifest,
        *,
        until_stage: str | None = None,
        from_stage: str | None = None,
        resume: bool = False,
        prune_intermediates: bool = False,
        repair_hints: str | None = None,
    ) -> PipelineResult:
        stage_specs = self._build_stage_specs(config, params)
        dag = DAG(stage_specs)
        stage_order = dag.topological_order()
        has_export_stage = any(
            "export" in stage_id.lower() or stage_id.lower() == "export" for stage_id in stage_specs
        )

        start_index = 0
        if from_stage:
            if from_stage not in stage_order:
                return PipelineResult(status="failed", errors=[f"Stage '{from_stage}' not found"])
            start_index = stage_order.index(from_stage)

        until_index = len(stage_order) - 1
        if until_stage:
            if until_stage not in stage_order:
                return PipelineResult(status="failed", errors=[f"Stage '{until_stage}' not found"])
            until_index = stage_order.index(until_stage)

        if start_index > until_index:
            return PipelineResult(status="failed", errors=["--from stage comes after --until stage"])

        stages_to_run = stage_order[start_index : until_index + 1]

        stage_results: dict[str, StageResult] = {}
        completed: list[str] = []
        optional_failures: list[str] = []
        legacy_stage_dirs: dict[str, Path] = {}

        # When rebuilding from a later stage in an existing run dir, stages that ran
        # earlier (and succeeded) are not part of `stages_to_run`, but their outputs
        # are still needed to resolve `<stage_id>/...` input paths in downstream stages.
        if start_index > 0:
            for prior_stage_id in stage_order[:start_index]:
                prior_dir = run_dir / "stages" / prior_stage_id
                if prior_dir.exists() and manifest.stage_succeeded(prior_stage_id):
                    legacy_stage_dirs[prior_stage_id] = prior_dir

        for stage_id in stages_to_run:
            spec = stage_specs[stage_id]
            stage_dir = run_dir / "stages" / stage_id
            stage_dir.mkdir(parents=True, exist_ok=True)

            if resume and manifest.stage_succeeded(stage_id):
                legacy_stage_dirs[stage_id] = stage_dir
                completed.append(stage_id)
                continue

            resolved_inputs = {}
            for dep in spec.depends_on:
                dep_result = stage_results.get(dep)
                if dep_result and dep_result.artifacts:
                    resolved_inputs[dep] = dep_result.artifacts[0]

            context = StageContext(
                run_dir=run_dir,
                stage_dir=stage_dir,
                world_dir=config.world_dir,
                world_config=config,
                seed=seed,
                manifest=manifest,
                resolved_inputs=resolved_inputs,
                stage_registry=self._stage_registry,
                backend_registries=self._backend_registries,
                current_stage_id=stage_id,
                repair_hints=repair_hints,
                legacy_stage_dirs=legacy_stage_dirs,
            )

            manifest.start_stage(stage_id)
            start_time = time.perf_counter()
            try:
                result = await self._stage_registry.execute(spec, context)
            except Exception as exc:
                result = StageResult.failure_result(str(exc))
            duration_ms = int((time.perf_counter() - start_time) * 1000)

            outputs = result.outputs or [str(a.path) for a in result.artifacts]
            manifest.complete_stage(
                stage_id,
                success=result.success,
                outputs=outputs,
                metadata=result.metadata,
                errors=result.errors,
                duration_ms=duration_ms,
                optional=spec.optional,
            )

            stage_results[stage_id] = result

            if result.success:
                legacy_stage_dirs[stage_id] = stage_dir
                completed.append(stage_id)
                if self._should_add_final_outputs(
                    stage_id=stage_id,
                    has_export_stage=has_export_stage,
                    prune_intermediates=prune_intermediates,
                ):
                    if spec.outputs:
                        manifest.add_final_outputs(list(spec.outputs))
                if prune_intermediates:
                    self._prune_intermediate(run_dir, stage_id, stage_specs, completed)
                continue

            if spec.optional:
                optional_failures.append(stage_id)
                continue

            return PipelineResult(
                status="failed",
                completed_stages=completed,
                failed_stage=stage_id,
                stage_results=stage_results,
                errors=result.errors,
                optional_failures=optional_failures,
            )

        return PipelineResult(
            status="success",
            completed_stages=completed,
            stage_results=stage_results,
            optional_failures=optional_failures,
        )

    def _should_add_final_outputs(
        self,
        *,
        stage_id: str,
        has_export_stage: bool,
        prune_intermediates: bool,
    ) -> bool:
        lower = stage_id.lower()
        if "export" in lower or lower == "export":
            return True
        if stage_id == "bake" and (not prune_intermediates or not has_export_stage):
            return True
        return False

    def _prune_intermediate(
        self,
        run_dir: Path,
        stage_id: str,
        specs: dict[str, StageSpec],
        completed: list[str],
    ) -> None:
        dependents = [
            spec.id
            for spec in specs.values()
            if stage_id in spec.depends_on and spec.id not in completed
        ]
        if dependents:
            return
        stage_dir = run_dir / "stages" / stage_id
        if stage_dir.exists():
            for path in stage_dir.iterdir():
                if path.is_dir():
                    continue
            try:
                import shutil

                shutil.rmtree(stage_dir)
            except Exception:
                return
