"""Core fab abstractions (stage, backend, artifact, gate, repair, state, pipeline)."""

from .artifact import ArtifactRef, CanonicalContract, CoordinateSystem
from .backend import (
    Backend,
    BackendCapability,
    BackendRequirements,
    BackendRegistry,
    BackendSelection,
    BackendSelector,
    HardwareRequirements,
)
from .gate import Critic, CriticResult, GateEvaluator, GateVerdict
from .pipeline import PipelineOrchestrator, WorldManifest, WorldConfig
from .repair import RepairAction, RepairDecision, RepairHistory, RepairRouter
from .stage import StageContext, StageResult, StageSpec, StageTypeRegistry

__all__ = [
    "ArtifactRef",
    "CanonicalContract",
    "CoordinateSystem",
    "Backend",
    "BackendCapability",
    "BackendRequirements",
    "BackendRegistry",
    "BackendSelection",
    "BackendSelector",
    "HardwareRequirements",
    "Critic",
    "CriticResult",
    "GateEvaluator",
    "GateVerdict",
    "PipelineOrchestrator",
    "WorldManifest",
    "WorldConfig",
    "RepairAction",
    "RepairDecision",
    "RepairHistory",
    "RepairRouter",
    "StageContext",
    "StageResult",
    "StageSpec",
    "StageTypeRegistry",
]
