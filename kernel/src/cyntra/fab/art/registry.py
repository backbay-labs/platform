"""
Art Artifact Registry

Central registry for artifact types, specs, and composers.
Provides factory functions for creating specs and composers by type.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Type

from .base import ArtifactType, ArtSpec, PromptComposer, ComposedPrompt
from .prng import seed_to_number, intention_to_seed

if TYPE_CHECKING:
    pass


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRY STORAGE
# ═══════════════════════════════════════════════════════════════════════════════

_SPEC_REGISTRY: dict[ArtifactType, Type[ArtSpec]] = {}
_COMPOSER_REGISTRY: dict[ArtifactType, Type[PromptComposer]] = {}


def register_spec(artifact_type: ArtifactType, spec_class: Type[ArtSpec]) -> None:
    """Register a spec class for an artifact type."""
    _SPEC_REGISTRY[artifact_type] = spec_class


def register_composer(
    artifact_type: ArtifactType, composer_class: Type[PromptComposer]
) -> None:
    """Register a composer class for an artifact type."""
    _COMPOSER_REGISTRY[artifact_type] = composer_class


def get_spec_class(artifact_type: ArtifactType) -> Type[ArtSpec] | None:
    """Get the spec class for an artifact type."""
    return _SPEC_REGISTRY.get(artifact_type)


def get_composer_class(artifact_type: ArtifactType) -> Type[PromptComposer] | None:
    """Get the composer class for an artifact type."""
    return _COMPOSER_REGISTRY.get(artifact_type)


def get_composer(artifact_type: ArtifactType) -> PromptComposer | None:
    """
    Get a composer instance for an artifact type.

    Returns None if not registered (unlike create_composer which raises).
    """
    composer_class = get_composer_class(artifact_type)
    if composer_class is None:
        return None
    return composer_class()


def get_registered_types() -> list[ArtifactType]:
    """Get all registered artifact types."""
    return list(_SPEC_REGISTRY.keys())


# ═══════════════════════════════════════════════════════════════════════════════
# FACTORY FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def create_spec(
    artifact_type: ArtifactType,
    seed: str,
    intention: str = "",
    **overrides: Any,
) -> ArtSpec:
    """
    Create an artifact spec by type.

    Args:
        artifact_type: The type of artifact to create
        seed: Hex seed string for deterministic generation
        intention: Optional user-provided meaning
        **overrides: Type-specific parameter overrides

    Returns:
        ArtSpec subclass instance

    Raises:
        ValueError: If artifact type is not registered
    """
    spec_class = get_spec_class(artifact_type)
    if spec_class is None:
        raise ValueError(f"No spec registered for artifact type: {artifact_type}")
    return spec_class.from_seed(seed=seed, intention=intention, **overrides)


def create_spec_from_intention(
    artifact_type: ArtifactType,
    intention: str,
    **overrides: Any,
) -> ArtSpec:
    """
    Create an artifact spec from an intention phrase.

    The intention is hashed to create a deterministic seed.

    Args:
        artifact_type: The type of artifact to create
        intention: User-provided meaning (converted to seed)
        **overrides: Type-specific parameter overrides

    Returns:
        ArtSpec subclass instance
    """
    seed = intention_to_seed(intention)
    return create_spec(artifact_type, seed=seed, intention=intention, **overrides)


def create_composer(artifact_type: ArtifactType) -> PromptComposer:
    """
    Create a prompt composer by type.

    Args:
        artifact_type: The type of artifact

    Returns:
        PromptComposer subclass instance

    Raises:
        ValueError: If artifact type is not registered
    """
    composer_class = get_composer_class(artifact_type)
    if composer_class is None:
        raise ValueError(f"No composer registered for artifact type: {artifact_type}")
    return composer_class()


def compose_prompt(
    artifact_type: ArtifactType,
    seed: str,
    intention: str = "",
    **overrides: Any,
) -> ComposedPrompt:
    """
    One-shot: create spec and compose prompt.

    Args:
        artifact_type: The type of artifact
        seed: Hex seed string
        intention: Optional user-provided meaning
        **overrides: Type-specific parameter overrides

    Returns:
        ComposedPrompt ready for generation
    """
    spec = create_spec(artifact_type, seed=seed, intention=intention, **overrides)
    composer = create_composer(artifact_type)
    return composer.compose(spec)


# ═══════════════════════════════════════════════════════════════════════════════
# AUTO-REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════


def _auto_register() -> None:
    """
    Auto-register all available artifact types.
    Called on module import to populate registry.
    """
    # Import artifacts module to trigger registration
    try:
        from . import artifacts  # noqa: F401
    except ImportError:
        pass


# Auto-register on import
_auto_register()
