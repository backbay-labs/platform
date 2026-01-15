"""Public API for running fab world pipelines."""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any

from cyntra.fab.core.pipeline import PipelineOrchestrator, WorldConfig, WorldManifest
from cyntra.fab.core.stage import StageTypeRegistry
from cyntra.fab.stages import register_builtin_stages


class WorldRunner:
    """API-facing world runner backed by PipelineOrchestrator."""

    def __init__(
        self,
        world_config: WorldConfig,
        run_dir: Path,
        seed: int | None = None,
        param_overrides: dict[str, Any] | None = None,
        until_stage: str | None = None,
        from_stage: str | None = None,
        resume: bool = False,
        prune_intermediates: bool = False,
        stage_registry: StageTypeRegistry | None = None,
        backend_registries: dict[str, Any] | None = None,
    ) -> None:
        self.world_config = world_config
        self.run_dir = run_dir.resolve()
        self.until_stage = until_stage
        self.from_stage = from_stage
        self.resume = bool(resume)
        self.prune_intermediates = prune_intermediates
        if seed is None:
            seed = world_config.get_determinism_config().get("seed", 42)
        self.seed = seed
        self.params = world_config.resolve_parameters(param_overrides or {})

        self.manifest = WorldManifest.open_or_create(
            run_dir=self.run_dir,
            world_config=world_config,
            seed=seed,
            params=self.params,
        )

        registry = stage_registry or StageTypeRegistry()
        self.stage_registry = register_builtin_stages(registry)
        self.orchestrator = PipelineOrchestrator(self.stage_registry, backend_registries)

    def run(self) -> bool:
        result = asyncio.run(
            self.orchestrator.run(
                config=self.world_config,
                run_dir=self.run_dir,
                seed=self.seed,
                params=self.params,
                manifest=self.manifest,
                until_stage=self.until_stage,
                from_stage=self.from_stage,
                resume=self.resume,
                prune_intermediates=self.prune_intermediates,
            )
        )
        return result.status == "success"
