"""
Generative Art Artifacts

Seed-driven generation of art primitives: sigils, portraits, icons,
textures, banners, cards, environments, music, and more.

Usage:
    from cyntra.fab.art import create_spec, compose_prompt, ArtifactType

    # Create a sigil spec from seed
    spec = create_spec(ArtifactType.SIGIL, seed="0x2a7f8c3e", intention="protection")

    # Compose prompt for FLUX
    prompt = compose_prompt(ArtifactType.SIGIL, seed="0x2a7f8c3e")
    print(prompt.prompt)

    # Or use artifact-specific imports
    from cyntra.fab.art.artifacts.sigil import SigilSpec, SigilComposer
"""

from .base import (
    ArtifactType,
    ArtSpec,
    ArtBackend,
    ComposedPrompt,
    GenerationInput,
    GenerationOutput,
    OutputFormat,
    PromptComposer,
    RarityTier,
    Vocabulary,
    VocabularyEntry,
)
from .prng import PRNG, combine_seeds, intention_to_seed, seed_to_number
from .registry import (
    compose_prompt,
    create_composer,
    create_spec,
    create_spec_from_intention,
    get_composer_class,
    get_registered_types,
    get_spec_class,
    register_composer,
    register_spec,
)

__all__ = [
    # Base types
    "ArtifactType",
    "ArtSpec",
    "ArtBackend",
    "ComposedPrompt",
    "GenerationInput",
    "GenerationOutput",
    "OutputFormat",
    "PromptComposer",
    "RarityTier",
    "Vocabulary",
    "VocabularyEntry",
    # PRNG
    "PRNG",
    "seed_to_number",
    "intention_to_seed",
    "combine_seeds",
    # Registry
    "create_spec",
    "create_spec_from_intention",
    "create_composer",
    "compose_prompt",
    "get_spec_class",
    "get_composer_class",
    "get_registered_types",
    "register_spec",
    "register_composer",
]
