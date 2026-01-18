"""
Base abstractions for generative art artifacts.

This module defines the core interfaces for seed-driven art generation:
- ArtSpec: Deterministic specification derived from seed
- PromptComposer: Converts specs to model-optimized prompts
- ArtBackend: Executes generation (FLUX, Hunyuan3D, Suno, etc.)
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Generic, TypeVar


class ArtifactType(str, Enum):
    """Types of generative art artifacts."""

    SIGIL = "sigil"  # Sacred geometry symbols
    PORTRAIT = "portrait"  # Character faces, avatars
    ICON = "icon"  # UI elements, item sprites
    TEXTURE = "texture"  # Tileable materials, surfaces
    BANNER = "banner"  # Heraldic crests, faction emblems
    CARD = "card"  # Trading card art frames
    ENVIRONMENT = "environment"  # Backgrounds, vistas
    MUSIC = "music"  # Audio tracks


class OutputFormat(str, Enum):
    """Output format for generated artifacts."""

    PNG = "png"
    JPG = "jpg"
    WEBP = "webp"
    GLB = "glb"  # 3D mesh
    GLTF = "gltf"
    FBX = "fbx"
    MP3 = "mp3"
    WAV = "wav"
    FLAC = "flac"


class RarityTier(str, Enum):
    """Rarity classification for artifacts."""

    COMMON = "common"
    UNCOMMON = "uncommon"
    RARE = "rare"
    LEGENDARY = "legendary"
    MYTHIC = "mythic"


# ═══════════════════════════════════════════════════════════════════════════════
# ART SPEC - Base specification for any artifact
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class ArtSpec(ABC):
    """
    Base class for artifact specifications.

    All fields should be deterministically derived from the seed.
    Subclasses define type-specific traits (e.g., SigilSpec adds symmetry, style).
    """

    seed: str
    artifact_type: ArtifactType
    complexity: int  # 1-10 scale
    rarity: RarityTier = RarityTier.COMMON

    # Optional metadata
    intention: str = ""  # User-provided meaning/purpose
    tags: list[str] = field(default_factory=list)

    @classmethod
    @abstractmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        **overrides: Any,
    ) -> "ArtSpec":
        """
        Generate a complete spec from a seed.

        Args:
            seed: Hex seed string for deterministic generation
            intention: Optional user-provided meaning
            **overrides: Type-specific parameter overrides

        Returns:
            Fully populated ArtSpec subclass instance
        """
        ...

    @abstractmethod
    def trait_descriptions(self) -> list[str]:
        """Get human-readable trait descriptions for display."""
        ...

    def to_dict(self) -> dict[str, Any]:
        """Serialize spec to dictionary."""
        return {
            "seed": self.seed,
            "artifact_type": self.artifact_type.value,
            "complexity": self.complexity,
            "rarity": self.rarity.value,
            "intention": self.intention,
            "tags": self.tags,
            "traits": self.trait_descriptions(),
        }


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT COMPOSER - Converts specs to model prompts
# ═══════════════════════════════════════════════════════════════════════════════

SpecT = TypeVar("SpecT", bound=ArtSpec)


@dataclass
class ComposedPrompt:
    """Result of prompt composition."""

    prompt: str
    negative_prompt: str
    seed: int  # Numeric seed for model
    components: dict[str, str] = field(default_factory=dict)

    # Optional type-specific metadata
    metadata: dict[str, Any] = field(default_factory=dict)


class PromptComposer(ABC, Generic[SpecT]):
    """
    Abstract base for prompt composers.

    Each artifact type has its own composer with type-specific vocabulary.
    Composers are stateless and deterministic.
    """

    artifact_type: ArtifactType

    @abstractmethod
    def compose(self, spec: SpecT) -> ComposedPrompt:
        """
        Compose a model-optimized prompt from a spec.

        Args:
            spec: The artifact specification

        Returns:
            ComposedPrompt with main prompt, negative prompt, and metadata
        """
        ...

    def compose_batch(self, specs: list[SpecT]) -> list[ComposedPrompt]:
        """Compose prompts for multiple specs."""
        return [self.compose(spec) for spec in specs]


# ═══════════════════════════════════════════════════════════════════════════════
# ART BACKEND - Executes generation
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class GenerationInput:
    """Input for art generation."""

    prompt: ComposedPrompt
    spec: ArtSpec
    output_dir: Path
    output_format: OutputFormat = OutputFormat.PNG

    # Generation parameters
    width: int = 1024
    height: int = 1024
    steps: int = 4
    guidance_scale: float = 3.5

    # 3D generation (if applicable)
    generate_3d: bool = False
    mesh_format: OutputFormat = OutputFormat.GLB

    # Backend-specific params
    params: dict[str, Any] = field(default_factory=dict)


@dataclass
class GenerationOutput:
    """Output from art generation."""

    success: bool
    artifact_type: ArtifactType

    # Generated files
    image_path: Path | None = None
    mesh_path: Path | None = None
    audio_path: Path | None = None

    # Metadata
    seed_used: int = 0
    generation_time_ms: int = 0
    model_used: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)

    # Errors
    errors: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dictionary."""
        result: dict[str, Any] = {
            "success": self.success,
            "artifact_type": self.artifact_type.value,
            "seed_used": self.seed_used,
            "generation_time_ms": self.generation_time_ms,
            "model_used": self.model_used,
            "metadata": self.metadata,
            "errors": self.errors,
        }
        if self.image_path:
            result["image_path"] = str(self.image_path)
        if self.mesh_path:
            result["mesh_path"] = str(self.mesh_path)
        if self.audio_path:
            result["audio_path"] = str(self.audio_path)
        return result


class ArtBackend(ABC):
    """
    Abstract base for art generation backends.

    Backends handle the actual model invocation (FLUX, Hunyuan3D, Suno, etc.).
    """

    name: str
    supported_types: list[ArtifactType]
    supported_formats: list[OutputFormat]

    def supports_type(self, artifact_type: ArtifactType) -> bool:
        """Check if backend supports an artifact type."""
        return artifact_type in self.supported_types

    def supports_format(self, output_format: OutputFormat) -> bool:
        """Check if backend supports an output format."""
        return output_format in self.supported_formats

    @abstractmethod
    async def generate(self, inputs: GenerationInput) -> GenerationOutput:
        """
        Execute art generation.

        Args:
            inputs: Generation input specification

        Returns:
            GenerationOutput with generated files and metadata
        """
        ...

    @abstractmethod
    async def health_check(self) -> bool:
        """Check if backend is available and healthy."""
        ...


# ═══════════════════════════════════════════════════════════════════════════════
# VOCABULARY - Structured prompt vocabulary
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class VocabularyEntry:
    """A single vocabulary entry with variants."""

    key: str
    prompts: list[str]
    weight: float = 1.0  # Selection weight


@dataclass
class Vocabulary:
    """
    Structured vocabulary for prompt composition.

    Organizes prompt fragments by category for deterministic selection.
    """

    name: str
    categories: dict[str, list[VocabularyEntry]] = field(default_factory=dict)

    def get_category(self, category: str) -> list[VocabularyEntry]:
        """Get all entries in a category."""
        return self.categories.get(category, [])

    def get_entry(self, category: str, key: str) -> VocabularyEntry | None:
        """Get a specific entry by category and key."""
        for entry in self.get_category(category):
            if entry.key == key:
                return entry
        return None

    def add_entry(self, category: str, entry: VocabularyEntry) -> None:
        """Add an entry to a category."""
        if category not in self.categories:
            self.categories[category] = []
        self.categories[category].append(entry)
