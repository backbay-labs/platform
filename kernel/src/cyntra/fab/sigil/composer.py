"""
Sigil Prompt Composer

Converts sigil specs to FLUX-optimized prompts for generating
techno-gothic sacred geometry art.
"""

from dataclasses import dataclass, field
from typing import List, Optional, Dict

try:
    from .spec import (
        SigilSpec,
        SigilStyle,
        SigilPalette,
        SymmetryType,
        SpecialElement,
        RarityTier,
    )
    from .prng import PRNG, seed_to_number
except ImportError:
    from spec import (
        SigilSpec,
        SigilStyle,
        SigilPalette,
        SymmetryType,
        SpecialElement,
        RarityTier,
    )
    from prng import PRNG, seed_to_number


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY - Techno-Gothic Aesthetic
# ═══════════════════════════════════════════════════════════════════════════════

# Base aesthetic that applies to all sigils
BASE_AESTHETIC = [
    "techno-gothic sacred sigil",
    "dark mystical digital art",
    "sacred geometry symbol",
    "occult technological artifact",
]

# Style-specific prompt fragments
STYLE_PROMPTS: Dict[SigilStyle, Dict[str, List[str]]] = {
    SigilStyle.GOTHIC: {
        "core": [
            "cathedral rose window geometry",
            "gothic tracery patterns",
            "pointed arch motifs",
            "medieval sacred architecture",
        ],
        "details": [
            "intricate stone carving detail",
            "stained glass luminosity",
            "flying buttress radiating lines",
            "ornate filigree borders",
            "quatrefoil and trefoil patterns",
        ],
        "atmosphere": [
            "divine light emanating",
            "holy radiance",
            "sanctuary illumination",
            "ethereal cathedral glow",
        ],
    },
    SigilStyle.CIRCUIT: {
        "core": [
            "circuit board sacred geometry",
            "PCB trace patterns",
            "digital neural pathways",
            "electronic sigil design",
        ],
        "details": [
            "microchip architecture",
            "data flow visualization",
            "terminal nodes and junctions",
            "orthogonal trace routing",
            "via holes and connections",
        ],
        "atmosphere": [
            "electric blue glow",
            "data stream luminescence",
            "digital pulse energy",
            "cyber-mystical aura",
        ],
    },
    SigilStyle.RUNIC: {
        "core": [
            "nordic rune bindrune",
            "elder futhark inscription",
            "carved stone runic sigil",
            "ancient binding spell mark",
        ],
        "details": [
            "angular runic strokes",
            "vertical stave spine",
            "branch and twig marks",
            "carved into obsidian",
            "weathered stone texture",
        ],
        "atmosphere": [
            "ancient power emanating",
            "northern lights aurora",
            "frost and fire duality",
            "primordial force awakening",
        ],
    },
    SigilStyle.ORGANIC: {
        "core": [
            "fibonacci spiral sacred geometry",
            "bioluminescent sigil",
            "mycelium network pattern",
            "cellular sacred symbol",
        ],
        "details": [
            "golden ratio proportions",
            "flowing vine tendrils",
            "petal arrangement pattern",
            "fractal branching structure",
            "seed of life geometry",
        ],
        "atmosphere": [
            "bioluminescent glow",
            "living light pulsing",
            "nature spirit presence",
            "organic energy flow",
        ],
    },
}

# Palette color prompts
PALETTE_PROMPTS: Dict[SigilPalette, Dict[str, str]] = {
    SigilPalette.GOLD: {
        "primary": "radiant gold, warm amber, gilded edges",
        "accent": "holy golden light, divine radiance",
        "hex": "#d4a84b",
        "mood": "sacred, royal, transcendent",
    },
    SigilPalette.STEEL: {
        "primary": "cold blue steel, chrome silver, metallic sheen",
        "accent": "electric blue glow, industrial luminescence",
        "hex": "#4a6fa5",
        "mood": "technological, precise, cold power",
    },
    SigilPalette.MONO: {
        "primary": "silver and shadow, high contrast monochrome",
        "accent": "white light accents, pure luminance",
        "hex": "#cccccc",
        "mood": "minimal, stark, pure",
    },
    SigilPalette.EMBER: {
        "primary": "burning orange, molten gold, volcanic glow",
        "accent": "fire and ember particles, heat distortion",
        "hex": "#e85d04",
        "mood": "transformative, alchemical, intense",
    },
    SigilPalette.VOID: {
        "primary": "deep cosmic purple, nebula violet, abyss darkness",
        "accent": "void energy wisps, event horizon glow",
        "hex": "#7b2cbf",
        "mood": "cosmic, mysterious, infinite",
    },
}

# Symmetry descriptions
SYMMETRY_PROMPTS: Dict[SymmetryType, str] = {
    SymmetryType.NONE: "asymmetric organic composition",
    SymmetryType.BILATERAL: "bilateral mirror symmetry, vertical axis",
    SymmetryType.RADIAL4: "fourfold rotational symmetry, cardinal directions",
    SymmetryType.RADIAL6: "sixfold rotational symmetry, hexagonal harmony",
    SymmetryType.RADIAL8: "eightfold rotational symmetry, octagram pattern",
    SymmetryType.PERFECT: "perfect mandala symmetry, divine geometric perfection",
}

# Special element prompts
ELEMENT_PROMPTS: Dict[SpecialElement, Dict[str, str]] = {
    SpecialElement.EYE: {
        "visual": "central all-seeing eye, divine gaze, geometric iris",
        "meaning": "omniscience, awareness, truth",
        "detail": "radiating eye at center with sacred geometry pupil",
    },
    SpecialElement.SPIRAL: {
        "visual": "golden fibonacci spiral emanating from center",
        "meaning": "growth, evolution, natural order",
        "detail": "phi ratio spiral with mathematical precision",
    },
    SpecialElement.STAR: {
        "visual": "radiant star burst, five or six pointed sacred star",
        "meaning": "guidance, hope, celestial power",
        "detail": "brilliant star with rays of light",
    },
    SpecialElement.VOID: {
        "visual": "central void portal, black hole at center, event horizon",
        "meaning": "emptiness, potential, infinite depth",
        "detail": "darkness pulling inward at the sigil core",
    },
    SpecialElement.FLAME: {
        "visual": "sacred eternal flame at center, phoenix fire",
        "meaning": "transformation, purification, spirit",
        "detail": "stylized flame with geometric fire pattern",
    },
    SpecialElement.CROWN: {
        "visual": "crown of light, royal diadem motif, sovereignty symbol",
        "meaning": "authority, achievement, divine right",
        "detail": "ornate crown emanating upward rays",
    },
}

# Rarity flair
RARITY_PROMPTS: Dict[RarityTier, str] = {
    RarityTier.COMMON: "",
    RarityTier.UNCOMMON: "notable presence, refined detail",
    RarityTier.RARE: "powerful aura, exceptional craftsmanship, masterwork",
    RarityTier.LEGENDARY: "legendary artifact, ancient power, extraordinary presence",
    RarityTier.MYTHIC: "transcendent divine artifact, otherworldly perfection, mythical power",
}

# Complexity modifiers
COMPLEXITY_PROMPTS = {
    "low": "minimalist, clean lines, sparse elegance, essential forms",
    "medium": "balanced detail, harmonious complexity",
    "high": "intricate detail, dense layering, maximum ornamentation, elaborate patterns",
}

# Technical/quality prompts for FLUX
TECHNICAL_PROMPTS = [
    "centered composition",
    "isolated on pure black background #010100",
    "4K ultra detailed",
    "professional digital art",
    "crisp clean edges",
    "perfect geometric precision",
]


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class ComposedPrompt:
    """Result of prompt composition."""

    prompt: str
    negative_prompt: str
    seed: int
    components: Dict[str, str] = field(default_factory=dict)


class SigilPromptComposer:
    """
    Composes FLUX-optimized prompts from sigil specifications.

    The composer combines aesthetic vocabulary with spec-driven selections
    to create deterministic, richly detailed prompts.
    """

    def __init__(self, variation_seed: Optional[int] = None):
        """
        Initialize the composer.

        Args:
            variation_seed: Optional seed for selecting prompt variations.
                           If None, variations are selected deterministically
                           based on the sigil seed.
        """
        self.variation_seed = variation_seed

    def compose(self, spec: SigilSpec) -> ComposedPrompt:
        """
        Compose a complete prompt from a sigil specification.

        Args:
            spec: The sigil specification to convert to a prompt.

        Returns:
            ComposedPrompt with main prompt, negative prompt, and components.
        """
        # Create RNG for variation selection
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Style-specific prompts
        style_dict = STYLE_PROMPTS[spec.style]
        core = rng.pick(style_dict["core"])
        detail = rng.pick(style_dict["details"])
        atmosphere = rng.pick(style_dict["atmosphere"])

        components["style_core"] = core
        components["style_detail"] = detail
        components["style_atmosphere"] = atmosphere

        prompt_parts.append(core)
        prompt_parts.append(detail)

        # 3. Palette
        palette_dict = PALETTE_PROMPTS[spec.palette]
        palette_str = f"{palette_dict['primary']}, {palette_dict['accent']}"
        components["palette"] = palette_str
        prompt_parts.append(palette_str)

        # 4. Symmetry
        if spec.traits.symmetry != SymmetryType.NONE:
            symmetry_str = SYMMETRY_PROMPTS[spec.traits.symmetry]
            components["symmetry"] = symmetry_str
            prompt_parts.append(symmetry_str)

        # 5. Structural traits
        trait_parts = []
        if spec.traits.has_inner_circle:
            trait_parts.append("inner sanctum circle")
        if spec.traits.has_outer_ring:
            trait_parts.append("protective outer ring")
        if spec.traits.has_concentric:
            trait_parts.append("concentric sacred rings")
        if spec.traits.has_runic_marks:
            trait_parts.append("runic inscriptions")

        if trait_parts:
            traits_str = ", ".join(trait_parts)
            components["traits"] = traits_str
            prompt_parts.append(traits_str)

        # 6. Special element (if present)
        if spec.traits.special_element:
            element_dict = ELEMENT_PROMPTS[spec.traits.special_element]
            element_str = element_dict["detail"]
            components["special_element"] = element_str
            prompt_parts.append(element_str)

        # 7. Complexity
        if spec.complexity <= 3:
            complexity_str = COMPLEXITY_PROMPTS["low"]
        elif spec.complexity >= 8:
            complexity_str = COMPLEXITY_PROMPTS["high"]
        else:
            complexity_str = COMPLEXITY_PROMPTS["medium"]

        components["complexity"] = complexity_str
        prompt_parts.append(complexity_str)

        # 8. Rarity flair
        rarity_str = RARITY_PROMPTS[spec.rarity]
        if rarity_str:
            components["rarity"] = rarity_str
            prompt_parts.append(rarity_str)

        # 9. Atmosphere (from style)
        prompt_parts.append(atmosphere)

        # 10. Technical prompts
        tech_str = ", ".join(TECHNICAL_PROMPTS)
        components["technical"] = tech_str
        prompt_parts.append(tech_str)

        # Compose final prompt
        prompt = ", ".join(prompt_parts)

        # Compose negative prompt
        negative_prompt = self._compose_negative_prompt(spec)

        # Convert seed to FLUX-compatible integer
        flux_seed = seed_num % (2**32)

        return ComposedPrompt(
            prompt=prompt,
            negative_prompt=negative_prompt,
            seed=flux_seed,
            components=components,
        )

    def _compose_negative_prompt(self, spec: SigilSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Avoid bad quality
            "blurry",
            "low quality",
            "jpeg artifacts",
            "pixelated",
            "noisy",
            # Avoid unwanted elements
            "text",
            "watermark",
            "signature",
            "logo",
            "words",
            "letters",
            # Avoid wrong aesthetic
            "realistic photo",
            "3d render",
            "cartoon",
            "anime",
            "sketch",
            # Avoid composition issues
            "cropped",
            "off-center",
            "partial",
            "cut off",
            # Avoid wrong background
            "white background",
            "colored background",
            "gradient background",
            "busy background",
        ]

        # Style-specific negatives
        if spec.style == SigilStyle.CIRCUIT:
            negatives.extend(["organic shapes", "curved lines", "flowing"])
        elif spec.style == SigilStyle.RUNIC:
            negatives.extend(["modern", "digital", "circuit", "smooth curves"])
        elif spec.style == SigilStyle.ORGANIC:
            negatives.extend(["sharp angles", "straight lines", "mechanical"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_sigil_prompt(
    seed: str,
    intention: str = "",
    style: Optional[SigilStyle] = None,
    complexity: Optional[int] = None,
    palette: Optional[SigilPalette] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate a prompt from a seed.

    Args:
        seed: Hex seed string for deterministic generation.
        intention: Optional intention phrase (for metadata).
        style: Optional style override.
        complexity: Optional complexity override (1-10).
        palette: Optional palette override.

    Returns:
        ComposedPrompt ready for FLUX generation.

    Example:
        >>> result = compose_sigil_prompt("0x2a7f8c3e", intention="protection")
        >>> print(result.prompt)
        >>> print(result.seed)
    """
    spec = SigilSpec.from_seed(
        seed=seed,
        intention=intention,
        style=style,
        complexity=complexity,
        palette=palette,
    )

    composer = SigilPromptComposer()
    return composer.compose(spec)


def compose_batch_prompts(
    seeds: List[str],
    style: Optional[SigilStyle] = None,
    palette: Optional[SigilPalette] = None,
) -> List[ComposedPrompt]:
    """
    Generate prompts for multiple seeds.

    Useful for batch generation with consistent style/palette.

    Args:
        seeds: List of seed strings.
        style: Optional style to apply to all.
        palette: Optional palette to apply to all.

    Returns:
        List of ComposedPrompts.
    """
    composer = SigilPromptComposer()
    results = []

    for seed in seeds:
        spec = SigilSpec.from_seed(seed=seed, style=style, palette=palette)
        results.append(composer.compose(spec))

    return results
