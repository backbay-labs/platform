"""
Sigil Art Type

Techno-gothic sacred geometry sigils with seed-driven generation.
Supports 4 styles (gothic, circuit, runic, organic), 5 palettes,
symmetry patterns, and special elements.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# SIGIL ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class SigilStyle(str, Enum):
    """Visual style of the sigil."""

    GOTHIC = "gothic"  # Cathedral rose windows, sacred geometry
    CIRCUIT = "circuit"  # PCB traces, digital pathways
    RUNIC = "runic"  # Nordic runes, bind-runes, angular
    ORGANIC = "organic"  # Flowing curves, Fibonacci, nature


class SigilPalette(str, Enum):
    """Color palette for the sigil."""

    GOLD = "gold"  # Sacred gold on void - #d4a84b
    STEEL = "steel"  # Cold blue steel - #4a6fa5
    MONO = "mono"  # Monochrome silver - #cccccc
    EMBER = "ember"  # Burning orange - #e85d04
    VOID = "void"  # Deep purple cosmic - #7b2cbf


class SymmetryType(str, Enum):
    """Symmetry pattern of the sigil."""

    NONE = "none"
    BILATERAL = "bilateral"  # Vertical mirror
    RADIAL4 = "radial4"  # 4-fold rotational
    RADIAL6 = "radial6"  # 6-fold rotational
    RADIAL8 = "radial8"  # 8-fold rotational
    PERFECT = "perfect"  # Perfect mandala symmetry (rare)


class SpecialElement(str, Enum):
    """Rare central elements."""

    EYE = "eye"  # All-seeing eye
    SPIRAL = "spiral"  # Golden spiral
    STAR = "star"  # Radiant star
    VOID = "void"  # Void portal/black hole
    FLAME = "flame"  # Sacred flame
    CROWN = "crown"  # Crown of light


# ═══════════════════════════════════════════════════════════════════════════════
# SIGIL TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class SigilTraits:
    """Detected traits of a sigil."""

    symmetry: SymmetryType = SymmetryType.NONE
    glyph_count: int = 0
    node_count: int = 0
    has_inner_circle: bool = False
    has_outer_ring: bool = False
    has_runic_marks: bool = False
    has_concentric: bool = False
    special_element: Optional[SpecialElement] = None

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        symmetry_names = {
            SymmetryType.NONE: "Asymmetric",
            SymmetryType.BILATERAL: "Bilateral Symmetry",
            SymmetryType.RADIAL4: "Fourfold Symmetry",
            SymmetryType.RADIAL6: "Sixfold Symmetry",
            SymmetryType.RADIAL8: "Eightfold Symmetry",
            SymmetryType.PERFECT: "Perfect Symmetry",
        }
        if self.symmetry != SymmetryType.NONE:
            descriptions.append(symmetry_names[self.symmetry])

        if self.has_inner_circle:
            descriptions.append("Inner Circle")
        if self.has_outer_ring:
            descriptions.append("Outer Ring")
        if self.has_runic_marks:
            descriptions.append("Runic Marks")
        if self.has_concentric:
            descriptions.append("Concentric Rings")

        if self.special_element:
            element_names = {
                SpecialElement.EYE: "The Eye",
                SpecialElement.SPIRAL: "Golden Spiral",
                SpecialElement.STAR: "Star of Power",
                SpecialElement.VOID: "Void Gate",
                SpecialElement.FLAME: "Sacred Flame",
                SpecialElement.CROWN: "Crown of Light",
            }
            descriptions.append(element_names[self.special_element])

        descriptions.append(f"{self.glyph_count} Glyphs")
        descriptions.append(f"{self.node_count} Nodes")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# SIGIL SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class SigilSpec(ArtSpec):
    """
    Complete sigil specification.

    All fields are deterministically derived from the seed.
    """

    style: SigilStyle = SigilStyle.GOTHIC
    palette: SigilPalette = SigilPalette.GOLD
    traits: SigilTraits = field(default_factory=SigilTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.SIGIL

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        style: Optional[SigilStyle] = None,
        complexity: Optional[int] = None,
        palette: Optional[SigilPalette] = None,
        **_kwargs: Any,
    ) -> "SigilSpec":
        """
        Generate a complete sigil spec from a seed.

        If style, complexity, or palette are not provided, they are
        derived deterministically from the seed.
        """
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive style if not provided
        if style is None:
            style = rng.pick(list(SigilStyle))

        # Derive complexity if not provided (1-10)
        if complexity is None:
            complexity = rng.int(3, 8)  # Bias toward middle values

        # Derive palette if not provided
        if palette is None:
            palette = rng.pick(list(SigilPalette))

        # Generate traits
        traits = cls._generate_traits(seed, style, complexity)

        # Calculate rarity
        rarity = cls._calculate_rarity(traits)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.SIGIL,
            intention=intention,
            style=style,
            complexity=complexity,
            palette=palette,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _generate_traits(seed: str, style: SigilStyle, complexity: int) -> SigilTraits:
        """Generate traits based on seed, style, and complexity."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)  # Offset for trait randomness

        # Glyph count based on style and complexity
        if style == SigilStyle.GOTHIC:
            glyph_count = rng.int(2, 4 + complexity // 2)
        elif style == SigilStyle.CIRCUIT:
            glyph_count = rng.int(1, 3)
        elif style == SigilStyle.RUNIC:
            glyph_count = rng.int(1, 2 + complexity // 3)
        else:  # organic
            glyph_count = rng.int(2, 4)

        # Node count based on style and complexity
        if style == SigilStyle.CIRCUIT:
            node_count = rng.int(4, 8 + complexity)
        elif style == SigilStyle.GOTHIC:
            node_count = rng.int(4, 8 + complexity // 2)
        elif style == SigilStyle.RUNIC:
            node_count = rng.int(2, 4 + complexity // 2)
        else:  # organic
            node_count = rng.int(5, 8 + complexity // 2)

        # Structural features
        has_inner_circle = style in [SigilStyle.GOTHIC, SigilStyle.ORGANIC] and rng.bool(0.6)
        has_outer_ring = rng.bool(0.7 if style == SigilStyle.GOTHIC else 0.4)
        has_runic_marks = style == SigilStyle.RUNIC or rng.bool(0.2)
        has_concentric = style == SigilStyle.GOTHIC and rng.bool(0.5 + complexity / 20)

        # Determine symmetry
        symmetry = SigilSpec._detect_symmetry(style, complexity, rng)

        # Special element (rare)
        special_element = SigilSpec._detect_special_element(style, complexity, rng)

        return SigilTraits(
            symmetry=symmetry,
            glyph_count=glyph_count,
            node_count=node_count,
            has_inner_circle=has_inner_circle,
            has_outer_ring=has_outer_ring,
            has_runic_marks=has_runic_marks,
            has_concentric=has_concentric,
            special_element=special_element,
        )

    @staticmethod
    def _detect_symmetry(style: SigilStyle, complexity: int, rng: PRNG) -> SymmetryType:
        """Detect symmetry type based on style and complexity."""
        if style == SigilStyle.RUNIC:
            return SymmetryType.BILATERAL

        if style == SigilStyle.CIRCUIT:
            return rng.pick([SymmetryType.NONE, SymmetryType.RADIAL4, SymmetryType.BILATERAL])

        if style == SigilStyle.GOTHIC:
            if complexity >= 8 and rng.bool(0.1):
                return SymmetryType.PERFECT
            if complexity >= 6:
                return rng.pick([SymmetryType.RADIAL6, SymmetryType.RADIAL8])
            return rng.pick([SymmetryType.RADIAL4, SymmetryType.RADIAL6])

        # Organic
        if complexity >= 7:
            return rng.pick([SymmetryType.RADIAL6, SymmetryType.RADIAL8])
        return rng.pick([SymmetryType.RADIAL4, SymmetryType.RADIAL6, SymmetryType.NONE])

    @staticmethod
    def _detect_special_element(
        style: SigilStyle, complexity: int, rng: PRNG
    ) -> Optional[SpecialElement]:
        """Detect special element (rare, ~5% each)."""
        base_prob = 0.03 + (complexity / 100)

        # Style affinities
        style_affinities = {
            SigilStyle.GOTHIC: [SpecialElement.EYE, SpecialElement.CROWN, SpecialElement.STAR],
            SigilStyle.CIRCUIT: [SpecialElement.VOID, SpecialElement.STAR],
            SigilStyle.RUNIC: [SpecialElement.FLAME, SpecialElement.EYE],
            SigilStyle.ORGANIC: [SpecialElement.SPIRAL],
        }

        preferred = style_affinities.get(style, [])

        for element in SpecialElement:
            is_preferred = element in preferred
            probability = base_prob * 1.5 if is_preferred else base_prob
            if rng.bool(probability):
                return element

        return None

    @staticmethod
    def _calculate_rarity(traits: SigilTraits) -> RarityTier:
        """Calculate rarity tier from traits."""
        trait_count = 0.0

        # Count boolean traits
        if traits.has_inner_circle:
            trait_count += 1
        if traits.has_outer_ring:
            trait_count += 1
        if traits.has_runic_marks:
            trait_count += 1
        if traits.has_concentric:
            trait_count += 1

        # Symmetry contributes
        symmetry_values = {
            SymmetryType.NONE: 0,
            SymmetryType.BILATERAL: 0.5,
            SymmetryType.RADIAL4: 1,
            SymmetryType.RADIAL6: 1.5,
            SymmetryType.RADIAL8: 2,
            SymmetryType.PERFECT: 3,
        }
        trait_count += symmetry_values[traits.symmetry]

        # Special element is significant
        if traits.special_element:
            trait_count += 2

        # High counts contribute
        if traits.glyph_count >= 8:
            trait_count += 0.5
        if traits.node_count >= 10:
            trait_count += 0.5

        # Determine tier
        if traits.symmetry == SymmetryType.PERFECT and traits.special_element:
            return RarityTier.MYTHIC

        if trait_count >= 5:
            return RarityTier.LEGENDARY
        if trait_count >= 3.5:
            return RarityTier.RARE
        if trait_count >= 2:
            return RarityTier.UNCOMMON

        return RarityTier.COMMON

    def trait_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        return self.traits.to_descriptions()

    def to_dict(self) -> Dict[str, Any]:
        """Serialize to dictionary."""
        base = super().to_dict()
        base.update({
            "style": self.style.value,
            "palette": self.palette.value,
            "symmetry": self.traits.symmetry.value,
            "special_element": self.traits.special_element.value if self.traits.special_element else None,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_AESTHETIC = [
    "techno-gothic sacred sigil",
    "dark mystical digital art",
    "sacred geometry symbol",
    "occult technological artifact",
]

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

PALETTE_PROMPTS: Dict[SigilPalette, Dict[str, str]] = {
    SigilPalette.GOLD: {
        "primary": "radiant gold, warm amber, gilded edges",
        "accent": "holy golden light, divine radiance",
        "hex": "#d4a84b",
    },
    SigilPalette.STEEL: {
        "primary": "cold blue steel, chrome silver, metallic sheen",
        "accent": "electric blue glow, industrial luminescence",
        "hex": "#4a6fa5",
    },
    SigilPalette.MONO: {
        "primary": "silver and shadow, high contrast monochrome",
        "accent": "white light accents, pure luminance",
        "hex": "#cccccc",
    },
    SigilPalette.EMBER: {
        "primary": "burning orange, molten gold, volcanic glow",
        "accent": "fire and ember particles, heat distortion",
        "hex": "#e85d04",
    },
    SigilPalette.VOID: {
        "primary": "deep cosmic purple, nebula violet, abyss darkness",
        "accent": "void energy wisps, event horizon glow",
        "hex": "#7b2cbf",
    },
}

SYMMETRY_PROMPTS: Dict[SymmetryType, str] = {
    SymmetryType.NONE: "asymmetric organic composition",
    SymmetryType.BILATERAL: "bilateral mirror symmetry, vertical axis",
    SymmetryType.RADIAL4: "fourfold rotational symmetry, cardinal directions",
    SymmetryType.RADIAL6: "sixfold rotational symmetry, hexagonal harmony",
    SymmetryType.RADIAL8: "eightfold rotational symmetry, octagram pattern",
    SymmetryType.PERFECT: "perfect mandala symmetry, divine geometric perfection",
}

ELEMENT_PROMPTS: Dict[SpecialElement, Dict[str, str]] = {
    SpecialElement.EYE: {
        "visual": "central all-seeing eye, divine gaze, geometric iris",
        "detail": "radiating eye at center with sacred geometry pupil",
    },
    SpecialElement.SPIRAL: {
        "visual": "golden fibonacci spiral emanating from center",
        "detail": "phi ratio spiral with mathematical precision",
    },
    SpecialElement.STAR: {
        "visual": "radiant star burst, five or six pointed sacred star",
        "detail": "brilliant star with rays of light",
    },
    SpecialElement.VOID: {
        "visual": "central void portal, black hole at center, event horizon",
        "detail": "darkness pulling inward at the sigil core",
    },
    SpecialElement.FLAME: {
        "visual": "sacred eternal flame at center, phoenix fire",
        "detail": "stylized flame with geometric fire pattern",
    },
    SpecialElement.CROWN: {
        "visual": "crown of light, royal diadem motif, sovereignty symbol",
        "detail": "ornate crown emanating upward rays",
    },
}

RARITY_PROMPTS: Dict[RarityTier, str] = {
    RarityTier.COMMON: "",
    RarityTier.UNCOMMON: "notable presence, refined detail",
    RarityTier.RARE: "powerful aura, exceptional craftsmanship, masterwork",
    RarityTier.LEGENDARY: "legendary artifact, ancient power, extraordinary presence",
    RarityTier.MYTHIC: "transcendent divine artifact, otherworldly perfection, mythical power",
}

COMPLEXITY_PROMPTS = {
    "low": "minimalist, clean lines, sparse elegance, essential forms",
    "medium": "balanced detail, harmonious complexity",
    "high": "intricate detail, dense layering, maximum ornamentation, elaborate patterns",
}

TECHNICAL_PROMPTS = [
    "centered composition",
    "isolated on pure black background #010100",
    "4K ultra detailed",
    "professional digital art",
    "crisp clean edges",
    "perfect geometric precision",
]


# ═══════════════════════════════════════════════════════════════════════════════
# SIGIL COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class SigilComposer(PromptComposer[SigilSpec]):
    """
    Composes FLUX-optimized prompts from sigil specifications.

    Combines aesthetic vocabulary with spec-driven selections
    to create deterministic, richly detailed prompts.
    """

    artifact_type = ArtifactType.SIGIL

    def __init__(self, variation_seed: Optional[int] = None):
        """
        Initialize the composer.

        Args:
            variation_seed: Optional seed for selecting prompt variations.
                           If None, uses sigil seed for determinism.
        """
        self.variation_seed = variation_seed

    def compose(self, spec: SigilSpec) -> ComposedPrompt:
        """Compose a complete prompt from a sigil specification."""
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

        # 6. Special element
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

        # 9. Atmosphere
        prompt_parts.append(atmosphere)

        # 10. Technical prompts
        tech_str = ", ".join(TECHNICAL_PROMPTS)
        components["technical"] = tech_str
        prompt_parts.append(tech_str)

        # Compose final prompt
        prompt = ", ".join(prompt_parts)

        # Compose negative prompt
        negative_prompt = self._compose_negative_prompt(spec)

        # Convert seed to model-compatible integer
        flux_seed = seed_num % (2**32)

        return ComposedPrompt(
            prompt=prompt,
            negative_prompt=negative_prompt,
            seed=flux_seed,
            components=components,
            metadata={
                "style": spec.style.value,
                "palette": spec.palette.value,
                "complexity": spec.complexity,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: SigilSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "pixelated", "noisy",
            # Unwanted elements
            "text", "watermark", "signature", "logo", "words", "letters",
            # Wrong aesthetic
            "realistic photo", "3d render", "cartoon", "anime", "sketch",
            # Composition
            "cropped", "off-center", "partial", "cut off",
            # Background
            "white background", "colored background", "gradient background", "busy background",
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
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

# Register sigil type with the art registry
register_spec(ArtifactType.SIGIL, SigilSpec)
register_composer(ArtifactType.SIGIL, SigilComposer)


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
    Convenience function to generate a sigil prompt from a seed.

    Example:
        >>> result = compose_sigil_prompt("0x2a7f8c3e", intention="protection")
        >>> print(result.prompt)
    """
    spec = SigilSpec.from_seed(
        seed=seed,
        intention=intention,
        style=style,
        complexity=complexity,
        palette=palette,
    )
    composer = SigilComposer()
    return composer.compose(spec)
