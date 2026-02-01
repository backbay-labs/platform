"""Base classes for mesh generation backends."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any


class BackendCapability(Enum):
    """Capabilities that mesh generation backends can support."""

    SINGLE_IMAGE = "single_image"
    MULTI_VIEW = "multi_view"
    TEXT_PROMPT = "text_prompt"
    VIDEO_INPUT = "video_input"
    SCENE_COMPOSITION = "scene_composition"
    TEXTURE_SYNTHESIS = "texture_synthesis"
    REFINES_GEOMETRY = "refines_geometry"


@dataclass
class BackendRequirements:
    """Hardware requirements for a mesh generation backend."""

    vram_gb: float
    vram_gb_with_texture: float | None = None
    cuda: bool = True
    min_cpu_cores: int = 4
    min_ram_gb: int = 16


@dataclass
class MeshGenInput:
    """Input specification for mesh generation."""

    # Primary inputs (at least one required)
    image: Path | None = None
    images: list[Path] | None = None
    text_prompt: str | None = None
    video: Path | None = None

    # Optional refinement input
    base_mesh: Path | None = None

    # Segmentation mask for foreground extraction
    segmentation: Path | None = None

    def validate(self) -> None:
        """Validate that at least one input is provided."""
        has_input = any([
            self.image is not None,
            self.images and len(self.images) > 0,
            self.text_prompt is not None,
            self.video is not None,
            self.base_mesh is not None,
        ])
        if not has_input:
            raise ValueError("MeshGenInput requires at least one input (image, images, text_prompt, video, or base_mesh)")

    @classmethod
    def from_stage_inputs(cls, inputs: dict[str, Any], stage_dir: Path) -> MeshGenInput:
        """Create MeshGenInput from stage input configuration."""
        def resolve_path(p: str | Path | None) -> Path | None:
            if p is None:
                return None
            path = Path(p)
            if path.is_absolute():
                return path
            return stage_dir / path

        image = resolve_path(inputs.get("image"))
        images_raw = inputs.get("images", [])
        images = [resolve_path(p) for p in images_raw] if images_raw else None
        images = [p for p in (images or []) if p is not None] or None

        return cls(
            image=image,
            images=images,
            text_prompt=inputs.get("text_prompt"),
            video=resolve_path(inputs.get("video")),
            base_mesh=resolve_path(inputs.get("base_mesh")),
            segmentation=resolve_path(inputs.get("segmentation")),
        )


@dataclass
class MeshGenOutput:
    """Output from mesh generation."""

    success: bool
    mesh_path: Path | None = None
    texture_path: Path | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)

    # Statistics
    vertex_count: int | None = None
    face_count: int | None = None
    has_uvs: bool = False
    has_normals: bool = False
    duration_ms: int | None = None

    def to_stage_result(self) -> dict[str, Any]:
        """Convert to stage executor result format."""
        outputs = []
        if self.mesh_path:
            outputs.append(str(self.mesh_path))
        if self.texture_path:
            outputs.append(str(self.texture_path))

        return {
            "success": self.success,
            "outputs": outputs,
            "metadata": {
                **self.metadata,
                "vertex_count": self.vertex_count,
                "face_count": self.face_count,
                "has_uvs": self.has_uvs,
                "has_normals": self.has_normals,
                "duration_ms": self.duration_ms,
            },
            "errors": self.errors,
        }


class MeshGenBackend(ABC):
    """Abstract base class for mesh generation backends."""

    name: str
    capabilities: list[BackendCapability]
    requirements: BackendRequirements

    def __init__(self) -> None:
        self._model_loaded = False

    @property
    def is_loaded(self) -> bool:
        """Check if model is currently loaded."""
        return self._model_loaded

    def supports(self, capability: BackendCapability) -> bool:
        """Check if backend supports a capability."""
        return capability in self.capabilities

    def can_handle(self, inputs: MeshGenInput) -> bool:
        """Check if backend can handle the given inputs."""
        if inputs.image and not self.supports(BackendCapability.SINGLE_IMAGE):
            return False
        if inputs.images and not self.supports(BackendCapability.MULTI_VIEW):
            return False
        if inputs.text_prompt and not self.supports(BackendCapability.TEXT_PROMPT):
            return False
        if inputs.video and not self.supports(BackendCapability.VIDEO_INPUT):
            return False
        if inputs.base_mesh and not self.supports(BackendCapability.REFINES_GEOMETRY):
            return False
        return True

    @abstractmethod
    async def load_model(self) -> None:
        """Load the model into memory/VRAM."""
        ...

    @abstractmethod
    async def unload_model(self) -> None:
        """Unload the model from memory/VRAM."""
        ...

    @abstractmethod
    async def generate(
        self,
        inputs: MeshGenInput,
        output_dir: Path,
        params: dict[str, Any],
    ) -> MeshGenOutput:
        """
        Generate a 3D mesh from inputs.

        Args:
            inputs: Input specification (image, text, etc.)
            output_dir: Directory to write output files
            params: Backend-specific parameters

        Returns:
            MeshGenOutput with results and metadata
        """
        ...

    async def __aenter__(self) -> MeshGenBackend:
        await self.load_model()
        return self

    async def __aexit__(self, *args: Any) -> None:
        await self.unload_model()
