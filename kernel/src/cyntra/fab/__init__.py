"""
Fab - Asset Creation & World Pipeline Subsystem.

This package powers deterministic Fab world builds (Blender/Python/ComfyUI/etc)
and related tooling. Keep top-level imports lightweight so submodules can be
imported without pulling in optional dependencies.
"""

from __future__ import annotations

from pathlib import Path

__version__ = "0.1.0"

# Module paths
FAB_ROOT = Path(__file__).parent
SCHEMAS_ROOT = FAB_ROOT.parent.parent.parent / "schemas" / "fab"

# Core pipeline (optional; keep import surface small)
try:
    from .api.runner import WorldRunner
    from .core.pipeline import PipelineOrchestrator
    from .core.pipeline.world_config import WorldConfig, load_world_config
    from .core.stage import StageContext, StageSpec, StageTypeRegistry

    _HAS_PIPELINE = True
except Exception:  # pragma: no cover - optional dependency surface
    _HAS_PIPELINE = False
    WorldRunner = None  # type: ignore
    PipelineOrchestrator = None  # type: ignore
    WorldConfig = None  # type: ignore
    load_world_config = None  # type: ignore
    StageContext = None  # type: ignore
    StageSpec = None  # type: ignore
    StageTypeRegistry = None  # type: ignore

__all__ = [
    "__version__",
    "FAB_ROOT",
    "SCHEMAS_ROOT",
    # Pipeline
    "WorldRunner",
    "PipelineOrchestrator",
    "WorldConfig",
    "load_world_config",
    "StageContext",
    "StageSpec",
    "StageTypeRegistry",
]

