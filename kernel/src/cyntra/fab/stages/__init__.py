"""Stage implementations and registration."""

from cyntra.fab.core.stage import StageTypeRegistry

from .audio import AudioStageExecutor
from .blender import BlenderStageExecutor
from .capture import CaptureStageExecutor
from .comfyui import ComfyUIStageExecutor
from .gate import GateStageExecutor
from .godot import GodotStageExecutor
from .mesh_gen import MeshGenStageExecutor
from .python import PythonStageExecutor
from .reconstruction import ReconstructionStageExecutor
from .scene_understanding import SceneUnderstandingStageExecutor
from .template import TemplateStageExecutor


def register_builtin_stages(registry: StageTypeRegistry) -> StageTypeRegistry:
    """Register built-in stage executors."""
    registry.register(BlenderStageExecutor())
    registry.register(PythonStageExecutor())
    registry.register(MeshGenStageExecutor())
    registry.register(CaptureStageExecutor())
    registry.register(ReconstructionStageExecutor())
    registry.register(SceneUnderstandingStageExecutor())
    registry.register(TemplateStageExecutor())
    registry.register(GateStageExecutor())
    registry.register(GodotStageExecutor())
    registry.register(ComfyUIStageExecutor())
    registry.register(AudioStageExecutor())
    return registry


__all__ = [
    "AudioStageExecutor",
    "BlenderStageExecutor",
    "CaptureStageExecutor",
    "ComfyUIStageExecutor",
    "GateStageExecutor",
    "GodotStageExecutor",
    "MeshGenStageExecutor",
    "PythonStageExecutor",
    "ReconstructionStageExecutor",
    "SceneUnderstandingStageExecutor",
    "TemplateStageExecutor",
    "register_builtin_stages",
]
