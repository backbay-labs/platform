"""Stage execution context."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING

from cyntra.fab.core.artifact import ArtifactRef

if TYPE_CHECKING:
    from cyntra.fab.core.backend import BackendRegistry
    from cyntra.fab.core.pipeline import WorldConfig, WorldManifest
    from cyntra.fab.core.stage.registry import StageTypeRegistry


@dataclass
class StageContext:
    """Context passed to stage executors."""

    run_dir: Path
    stage_dir: Path
    world_dir: Path
    world_config: "WorldConfig"
    seed: int
    manifest: "WorldManifest"
    resolved_inputs: dict[str, ArtifactRef]
    stage_registry: "StageTypeRegistry"
    backend_registries: dict[str, "BackendRegistry"]
    current_stage_id: str | None = None
    worker_pool: object | None = None
    repair_hints: str | None = None
    asset_path_override: Path | None = None
    legacy_stage_dirs: dict[str, Path] = field(default_factory=dict)
