"""Stage type definitions."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, NewType

if TYPE_CHECKING:
    from .registry import StageTypeRegistry

StageType = NewType("StageType", str)

BUILTIN_STAGE_TYPES: set[str] = {
    "blender",
    "mesh_gen",
    "capture",
    "reconstruction",
    "scene_understanding",
    "template",
    "gate",
    "godot",
    "comfyui",
    "python",
    "audio",
}


def validate_stage_type(stage_type: str, registry: "StageTypeRegistry") -> list[str]:
    """Validate stage type is registered."""
    if stage_type not in registry.registered_types:
        return [f"Unknown stage type: {stage_type}. Registered: {sorted(registry.registered_types)}"]
    return []


@dataclass(frozen=True)
class StageSpec:
    """Specification for a stage in a pipeline."""

    id: str
    type: str
    depends_on: tuple[str, ...] = ()
    inputs: dict[str, Any] = field(default_factory=dict)
    params: dict[str, Any] = field(default_factory=dict)
    outputs: tuple[str, ...] = ()
    optional: bool = False

    backend: str | None = None
    backend_fallback_chain: str | None = None
