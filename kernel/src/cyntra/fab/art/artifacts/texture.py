"""
Texture Art Type

Tileable materials, surfaces, and procedural patterns.
Seed-driven generation with material type, surface, and weathering variations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# TEXTURE ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class TextureMaterial(str, Enum):
    """Primary material type."""

    # Natural
    STONE = "stone"
    WOOD = "wood"
    EARTH = "earth"
    SAND = "sand"
    GRASS = "grass"
    BARK = "bark"
    LEAF = "leaf"
    WATER = "water"
    ICE = "ice"
    SNOW = "snow"
    LAVA = "lava"

    # Manufactured
    METAL = "metal"
    BRICK = "brick"
    TILE = "tile"
    CONCRETE = "concrete"
    PLASTER = "plaster"
    FABRIC = "fabric"
    LEATHER = "leather"
    PAPER = "paper"
    GLASS = "glass"

    # Decorative
    MARBLE = "marble"

    # Fantasy
    CRYSTAL = "crystal"
    BONE = "bone"
    SCALES = "scales"
    CHITIN = "chitin"
    FLESH = "flesh"
    MAGICAL = "magical"


class TextureSurface(str, Enum):
    """Surface finish/quality."""

    ROUGH = "rough"
    SMOOTH = "smooth"
    POLISHED = "polished"
    MATTE = "matte"
    GLOSSY = "glossy"
    BUMPY = "bumpy"
    RIDGED = "ridged"
    POROUS = "porous"
    GRAINY = "grainy"
    FIBROUS = "fibrous"


class TextureWeathering(str, Enum):
    """Weathering/age state."""

    PRISTINE = "pristine"
    NEW = "new"
    USED = "used"
    WORN = "worn"
    AGED = "aged"
    WEATHERED = "weathered"
    DAMAGED = "damaged"
    ANCIENT = "ancient"
    RUINED = "ruined"


class TextureStyle(str, Enum):
    """Visual rendering style."""

    PHOTOREALISTIC = "photorealistic"
    STYLIZED = "stylized"
    PAINTERLY = "painterly"
    PIXEL = "pixel"
    HANDPAINTED = "handpainted"
    TOON = "toon"
    PBR = "pbr"  # Physically-based rendering ready


class TexturePattern(str, Enum):
    """Repeating pattern type."""

    SOLID = "solid"
    UNIFORM = "uniform"
    RANDOM = "random"
    ORGANIC = "organic"
    GEOMETRIC = "geometric"
    GRID = "grid"
    HERRINGBONE = "herringbone"
    HEXAGONAL = "hexagonal"
    VORONOI = "voronoi"
    NOISE = "noise"
    MARBLE = "marble"
    WOOD_GRAIN = "wood_grain"


class TextureScale(str, Enum):
    """Intended scale of the texture."""

    MICRO = "micro"  # Close-up detail (skin pores, fabric weave)
    SMALL = "small"  # Small objects (pebbles, small tiles)
    MEDIUM = "medium"  # Standard scale (bricks, planks)
    LARGE = "large"  # Large surfaces (rock faces, walls)
    MACRO = "macro"  # Aerial/distant (terrain, landscapes)


# ═══════════════════════════════════════════════════════════════════════════════
# TEXTURE TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class TextureTraits:
    """Detected traits of a texture."""

    material: TextureMaterial = TextureMaterial.STONE
    surface: TextureSurface = TextureSurface.ROUGH
    weathering: TextureWeathering = TextureWeathering.USED
    pattern: TexturePattern = TexturePattern.ORGANIC
    scale: TextureScale = TextureScale.MEDIUM

    # Properties
    is_tileable: bool = True
    is_seamless: bool = True
    has_normal_map_detail: bool = False
    has_displacement: bool = False

    # Color properties
    color_variation: float = 0.3  # 0-1
    saturation: float = 0.5  # 0-1

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        descriptions.append(f"{self.material.value.title()} Material")
        descriptions.append(f"{self.surface.value.title()} Surface")
        descriptions.append(f"{self.weathering.value.title()} Condition")
        descriptions.append(f"{self.pattern.value.title()} Pattern")

        if self.is_tileable:
            descriptions.append("Tileable")
        if self.is_seamless:
            descriptions.append("Seamless")
        if self.has_displacement:
            descriptions.append("High Displacement")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# TEXTURE SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class TextureSpec(ArtSpec):
    """
    Complete texture specification.

    All fields are deterministically derived from the seed.
    """

    style: TextureStyle = TextureStyle.PBR
    traits: TextureTraits = field(default_factory=TextureTraits)

    # Resolution hint
    target_resolution: int = 1024  # 512, 1024, 2048, 4096

    def __post_init__(self):
        self.artifact_type = ArtifactType.TEXTURE

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        material: Optional[TextureMaterial] = None,
        surface: Optional[TextureSurface] = None,
        weathering: Optional[TextureWeathering] = None,
        style: Optional[TextureStyle] = None,
        pattern: Optional[TexturePattern] = None,
        scale: Optional[TextureScale] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "TextureSpec":
        """Generate a complete texture spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if material is None:
            material = rng.pick(list(TextureMaterial))
        if surface is None:
            surface = cls._derive_surface(material, rng)
        if weathering is None:
            weathering = rng.pick(list(TextureWeathering))
        if style is None:
            style = rng.pick(list(TextureStyle))
        if pattern is None:
            pattern = cls._derive_pattern(material, rng)
        if scale is None:
            scale = rng.pick(list(TextureScale))
        if complexity is None:
            complexity = rng.int(3, 9)

        # Generate traits
        traits = cls._generate_traits(
            seed, material, surface, weathering, pattern, scale, complexity
        )

        # Calculate rarity
        rarity = cls._calculate_rarity(traits, style, complexity)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.TEXTURE,
            intention=intention,
            complexity=complexity,
            style=style,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _derive_surface(material: TextureMaterial, rng: PRNG) -> TextureSurface:
        """Derive surface based on material."""
        material_surfaces = {
            TextureMaterial.STONE: [TextureSurface.ROUGH, TextureSurface.BUMPY, TextureSurface.GRAINY],
            TextureMaterial.WOOD: [TextureSurface.GRAINY, TextureSurface.SMOOTH, TextureSurface.RIDGED],
            TextureMaterial.METAL: [TextureSurface.SMOOTH, TextureSurface.POLISHED, TextureSurface.MATTE],
            TextureMaterial.FABRIC: [TextureSurface.FIBROUS, TextureSurface.SMOOTH, TextureSurface.ROUGH],
            TextureMaterial.LEATHER: [TextureSurface.GRAINY, TextureSurface.SMOOTH, TextureSurface.ROUGH],
            TextureMaterial.GLASS: [TextureSurface.SMOOTH, TextureSurface.GLOSSY, TextureSurface.POLISHED],
            TextureMaterial.CRYSTAL: [TextureSurface.GLOSSY, TextureSurface.POLISHED, TextureSurface.SMOOTH],
            TextureMaterial.EARTH: [TextureSurface.ROUGH, TextureSurface.GRAINY, TextureSurface.BUMPY],
            TextureMaterial.SAND: [TextureSurface.GRAINY, TextureSurface.ROUGH, TextureSurface.POROUS],
            TextureMaterial.GRASS: [TextureSurface.FIBROUS, TextureSurface.ROUGH],
            TextureMaterial.ICE: [TextureSurface.SMOOTH, TextureSurface.GLOSSY, TextureSurface.BUMPY],
            TextureMaterial.BONE: [TextureSurface.SMOOTH, TextureSurface.POROUS, TextureSurface.ROUGH],
            TextureMaterial.SCALES: [TextureSurface.GLOSSY, TextureSurface.RIDGED, TextureSurface.SMOOTH],
        }
        options = material_surfaces.get(material, list(TextureSurface))
        return rng.pick(options)

    @staticmethod
    def _derive_pattern(material: TextureMaterial, rng: PRNG) -> TexturePattern:
        """Derive pattern based on material."""
        material_patterns = {
            TextureMaterial.STONE: [TexturePattern.ORGANIC, TexturePattern.VORONOI, TexturePattern.NOISE],
            TextureMaterial.WOOD: [TexturePattern.WOOD_GRAIN, TexturePattern.ORGANIC],
            TextureMaterial.METAL: [TexturePattern.UNIFORM, TexturePattern.NOISE, TexturePattern.SOLID],
            TextureMaterial.BRICK: [TexturePattern.GRID, TexturePattern.HERRINGBONE],
            TextureMaterial.TILE: [TexturePattern.GRID, TexturePattern.HEXAGONAL, TexturePattern.GEOMETRIC],
            TextureMaterial.FABRIC: [TexturePattern.UNIFORM, TexturePattern.GEOMETRIC, TexturePattern.GRID],
            TextureMaterial.CRYSTAL: [TexturePattern.VORONOI, TexturePattern.GEOMETRIC, TexturePattern.HEXAGONAL],
            TextureMaterial.EARTH: [TexturePattern.ORGANIC, TexturePattern.NOISE, TexturePattern.RANDOM],
            TextureMaterial.GRASS: [TexturePattern.ORGANIC, TexturePattern.RANDOM],
            TextureMaterial.MARBLE: [TexturePattern.MARBLE, TexturePattern.ORGANIC],
            TextureMaterial.SCALES: [TexturePattern.HEXAGONAL, TexturePattern.GEOMETRIC, TexturePattern.ORGANIC],
            TextureMaterial.LAVA: [TexturePattern.ORGANIC, TexturePattern.VORONOI, TexturePattern.NOISE],
        }
        options = material_patterns.get(material, list(TexturePattern))
        return rng.pick(options)

    @staticmethod
    def _generate_traits(
        seed: str,
        material: TextureMaterial,
        surface: TextureSurface,
        weathering: TextureWeathering,
        pattern: TexturePattern,
        scale: TextureScale,
        complexity: int,
    ) -> TextureTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Base properties - textures usually tileable
        is_tileable = rng.bool(0.9)
        is_seamless = is_tileable and rng.bool(0.85)

        # PBR properties based on complexity
        has_normal_map_detail = complexity >= 5
        has_displacement = complexity >= 7 and rng.bool(0.5)

        # Color properties
        color_variation = 0.1 + rng.random() * 0.6
        saturation = 0.2 + rng.random() * 0.6

        # Adjust for material
        if material in [TextureMaterial.METAL, TextureMaterial.GLASS]:
            saturation *= 0.5
        elif material in [TextureMaterial.LAVA, TextureMaterial.MAGICAL]:
            saturation = min(1.0, saturation * 1.5)

        return TextureTraits(
            material=material,
            surface=surface,
            weathering=weathering,
            pattern=pattern,
            scale=scale,
            is_tileable=is_tileable,
            is_seamless=is_seamless,
            has_normal_map_detail=has_normal_map_detail,
            has_displacement=has_displacement,
            color_variation=color_variation,
            saturation=saturation,
        )

    @staticmethod
    def _calculate_rarity(
        traits: TextureTraits, style: TextureStyle, complexity: int
    ) -> RarityTier:
        """Calculate rarity tier from traits and style."""
        score = 0.0

        # Complexity adds rarity
        score += complexity / 3.0

        # Exotic materials
        exotic_materials = {
            TextureMaterial.CRYSTAL: 2,
            TextureMaterial.MAGICAL: 3,
            TextureMaterial.LAVA: 2,
            TextureMaterial.SCALES: 1,
            TextureMaterial.CHITIN: 1,
            TextureMaterial.BONE: 1,
        }
        score += exotic_materials.get(traits.material, 0)

        # Ancient/pristine weathering
        if traits.weathering in [TextureWeathering.ANCIENT, TextureWeathering.PRISTINE]:
            score += 1

        # High quality properties
        if traits.has_displacement:
            score += 1
        if traits.is_seamless:
            score += 0.5

        # Determine tier
        if score >= 6:
            return RarityTier.MYTHIC
        if score >= 5:
            return RarityTier.LEGENDARY
        if score >= 4:
            return RarityTier.RARE
        if score >= 2.5:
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
            "material": self.traits.material.value,
            "surface": self.traits.surface.value,
            "weathering": self.traits.weathering.value,
            "pattern": self.traits.pattern.value,
            "scale": self.traits.scale.value,
            "is_tileable": self.traits.is_tileable,
            "is_seamless": self.traits.is_seamless,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_TEXTURE_AESTHETIC = [
    "seamless texture",
    "tileable material",
    "game texture",
    "3D material texture",
    "surface texture",
]

MATERIAL_PROMPTS: Dict[TextureMaterial, Dict[str, List[str]]] = {
    TextureMaterial.STONE: {
        "subject": ["stone texture", "rock surface", "mineral texture"],
        "details": ["natural cracks", "sediment layers", "geological detail", "stone grain"],
    },
    TextureMaterial.WOOD: {
        "subject": ["wood texture", "timber surface", "wooden plank"],
        "details": ["wood grain", "tree rings", "natural knots", "organic fiber"],
    },
    TextureMaterial.EARTH: {
        "subject": ["dirt texture", "soil surface", "earth ground"],
        "details": ["organic matter", "root traces", "mineral particles", "natural debris"],
    },
    TextureMaterial.SAND: {
        "subject": ["sand texture", "beach sand", "desert dune"],
        "details": ["fine grains", "wind ripples", "scattered particles", "golden particles"],
    },
    TextureMaterial.GRASS: {
        "subject": ["grass texture", "lawn surface", "meadow ground"],
        "details": ["grass blades", "green foliage", "natural growth", "organic strands"],
    },
    TextureMaterial.BARK: {
        "subject": ["bark texture", "tree bark", "trunk surface"],
        "details": ["deep ridges", "natural cracks", "organic patterns", "weathered wood"],
    },
    TextureMaterial.LEAF: {
        "subject": ["leaf texture", "foliage surface", "plant leaves"],
        "details": ["leaf veins", "organic cells", "chlorophyll pattern", "natural texture"],
    },
    TextureMaterial.WATER: {
        "subject": ["water texture", "liquid surface", "wave pattern"],
        "details": ["rippling surface", "light caustics", "flowing motion", "transparent depth"],
    },
    TextureMaterial.ICE: {
        "subject": ["ice texture", "frozen surface", "frost pattern"],
        "details": ["crystal formation", "frozen cracks", "translucent ice", "cold surface"],
    },
    TextureMaterial.SNOW: {
        "subject": ["snow texture", "winter ground", "powder snow"],
        "details": ["snow crystals", "white powder", "frozen particles", "winter surface"],
    },
    TextureMaterial.LAVA: {
        "subject": ["lava texture", "molten rock", "magma surface"],
        "details": ["glowing cracks", "cooling rock", "volcanic heat", "ember glow"],
    },
    TextureMaterial.METAL: {
        "subject": ["metal texture", "metallic surface", "alloy material"],
        "details": ["brushed finish", "metal sheen", "industrial surface", "forged metal"],
    },
    TextureMaterial.BRICK: {
        "subject": ["brick texture", "brick wall", "masonry surface"],
        "details": ["mortar lines", "clay bricks", "stacked pattern", "construction blocks"],
    },
    TextureMaterial.TILE: {
        "subject": ["tile texture", "ceramic tiles", "floor tiles"],
        "details": ["grout lines", "glazed surface", "geometric pattern", "tiled surface"],
    },
    TextureMaterial.CONCRETE: {
        "subject": ["concrete texture", "cement surface", "industrial concrete"],
        "details": ["aggregate visible", "rough surface", "construction material", "urban texture"],
    },
    TextureMaterial.PLASTER: {
        "subject": ["plaster texture", "stucco wall", "plaster surface"],
        "details": ["smooth coat", "wall finish", "textured surface", "architectural detail"],
    },
    TextureMaterial.FABRIC: {
        "subject": ["fabric texture", "cloth material", "textile surface"],
        "details": ["woven threads", "fabric weave", "soft material", "textile pattern"],
    },
    TextureMaterial.LEATHER: {
        "subject": ["leather texture", "hide material", "leather surface"],
        "details": ["natural grain", "tanned hide", "organic pattern", "durable material"],
    },
    TextureMaterial.PAPER: {
        "subject": ["paper texture", "parchment surface", "paper material"],
        "details": ["fiber texture", "natural grain", "thin material", "document surface"],
    },
    TextureMaterial.GLASS: {
        "subject": ["glass texture", "glass surface", "transparent material"],
        "details": ["smooth surface", "reflective", "transparent material", "clear glass"],
    },
    TextureMaterial.MARBLE: {
        "subject": ["marble texture", "polished marble", "stone marble"],
        "details": ["veined pattern", "natural swirls", "elegant stone", "flowing veins"],
    },
    TextureMaterial.CRYSTAL: {
        "subject": ["crystal texture", "gem surface", "crystalline material"],
        "details": ["faceted surface", "light refraction", "prismatic colors", "mineral formation"],
    },
    TextureMaterial.BONE: {
        "subject": ["bone texture", "skeletal surface", "osseous material"],
        "details": ["calcium texture", "organic structure", "aged surface", "natural bone"],
    },
    TextureMaterial.SCALES: {
        "subject": ["scale texture", "reptile scales", "dragon scales"],
        "details": ["overlapping pattern", "armored surface", "natural protection", "scaled hide"],
    },
    TextureMaterial.CHITIN: {
        "subject": ["chitin texture", "insect shell", "exoskeleton surface"],
        "details": ["segmented armor", "natural plates", "organic shell", "hardened surface"],
    },
    TextureMaterial.FLESH: {
        "subject": ["flesh texture", "skin surface", "organic tissue"],
        "details": ["skin pores", "organic detail", "living tissue", "natural surface"],
    },
    TextureMaterial.MAGICAL: {
        "subject": ["magical texture", "enchanted surface", "arcane material"],
        "details": ["glowing runes", "energy flow", "mystical pattern", "ethereal surface"],
    },
}

SURFACE_PROMPTS: Dict[TextureSurface, str] = {
    TextureSurface.ROUGH: "rough surface, uneven texture, tactile roughness",
    TextureSurface.SMOOTH: "smooth surface, even texture, polished feel",
    TextureSurface.POLISHED: "highly polished, mirror-like, reflective surface",
    TextureSurface.MATTE: "matte finish, non-reflective, soft appearance",
    TextureSurface.GLOSSY: "glossy finish, shiny surface, wet look",
    TextureSurface.BUMPY: "bumpy surface, raised texture, uneven bumps",
    TextureSurface.RIDGED: "ridged surface, parallel grooves, linear texture",
    TextureSurface.POROUS: "porous surface, small holes, permeable texture",
    TextureSurface.GRAINY: "grainy texture, fine particles, granular surface",
    TextureSurface.FIBROUS: "fibrous texture, visible fibers, thread-like structure",
}

WEATHERING_PROMPTS: Dict[TextureWeathering, str] = {
    TextureWeathering.PRISTINE: "pristine condition, brand new, perfect state",
    TextureWeathering.NEW: "new condition, minimal wear, fresh appearance",
    TextureWeathering.USED: "slightly used, minor wear, light use marks",
    TextureWeathering.WORN: "worn surface, visible wear, used appearance",
    TextureWeathering.AGED: "aged texture, patina, time-worn",
    TextureWeathering.WEATHERED: "weathered surface, environmental wear, exposed to elements",
    TextureWeathering.DAMAGED: "damaged surface, cracks and chips, deteriorated",
    TextureWeathering.ANCIENT: "ancient texture, centuries old, historical wear",
    TextureWeathering.RUINED: "ruined surface, heavily damaged, crumbling decay",
}

STYLE_PROMPTS: Dict[TextureStyle, Dict[str, str]] = {
    TextureStyle.PHOTOREALISTIC: {
        "core": "photorealistic texture, highly detailed, real-world accuracy",
        "technique": "photographic quality, natural lighting, true-to-life",
    },
    TextureStyle.STYLIZED: {
        "core": "stylized texture, artistic interpretation, game-ready",
        "technique": "enhanced colors, clear forms, readable detail",
    },
    TextureStyle.PAINTERLY: {
        "core": "painterly texture, hand-painted look, artistic brushwork",
        "technique": "visible strokes, color blending, artistic style",
    },
    TextureStyle.PIXEL: {
        "core": "pixel art texture, retro style, 8-bit aesthetic",
        "technique": "crisp pixels, limited palette, nostalgic look",
    },
    TextureStyle.HANDPAINTED: {
        "core": "hand-painted texture, WoW style, stylized game art",
        "technique": "painted detail, color variation, artistic interpretation",
    },
    TextureStyle.TOON: {
        "core": "toon texture, cel-shaded style, cartoon aesthetic",
        "technique": "flat colors, bold outlines, simplified detail",
    },
    TextureStyle.PBR: {
        "core": "PBR texture, physically based, material accurate",
        "technique": "albedo map ready, realistic response, game engine compatible",
    },
}

PATTERN_PROMPTS: Dict[TexturePattern, str] = {
    TexturePattern.SOLID: "solid uniform color, consistent tone",
    TexturePattern.UNIFORM: "uniform distribution, even pattern, consistent detail",
    TexturePattern.RANDOM: "random variation, natural chaos, organic randomness",
    TexturePattern.ORGANIC: "organic pattern, natural variation, irregular forms",
    TexturePattern.GEOMETRIC: "geometric pattern, mathematical precision, regular shapes",
    TexturePattern.GRID: "grid pattern, regular squares, aligned layout",
    TexturePattern.HERRINGBONE: "herringbone pattern, zigzag arrangement, classic layout",
    TexturePattern.HEXAGONAL: "hexagonal pattern, honeycomb structure, six-sided tiles",
    TexturePattern.VORONOI: "voronoi pattern, cell-like structure, natural division",
    TexturePattern.NOISE: "noise pattern, perlin noise, procedural variation",
    TexturePattern.MARBLE: "marble veins, flowing pattern, natural stone swirls",
    TexturePattern.WOOD_GRAIN: "wood grain pattern, growth rings, natural timber lines",
}

SCALE_PROMPTS: Dict[TextureScale, str] = {
    TextureScale.MICRO: "micro detail, extreme close-up, fine texture",
    TextureScale.SMALL: "small scale detail, close view, detailed texture",
    TextureScale.MEDIUM: "medium scale, standard view, balanced detail",
    TextureScale.LARGE: "large scale pattern, wide view, broad texture",
    TextureScale.MACRO: "macro scale, distant view, terrain-like",
}

TECHNICAL_PROMPTS = [
    "seamless edges",
    "tileable pattern",
    "even lighting",
    "no shadows",
    "flat lighting",
    "square format",
    "texture atlas ready",
]


# ═══════════════════════════════════════════════════════════════════════════════
# TEXTURE COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class TextureComposer(PromptComposer[TextureSpec]):
    """
    Composes FLUX-optimized prompts from texture specifications.
    """

    artifact_type = ArtifactType.TEXTURE

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: TextureSpec) -> ComposedPrompt:
        """Compose a complete prompt from a texture specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_TEXTURE_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Material
        material_dict = MATERIAL_PROMPTS[spec.traits.material]
        subject = rng.pick(material_dict["subject"])
        detail = rng.pick(material_dict["details"])
        components["subject"] = subject
        components["detail"] = detail
        prompt_parts.append(subject)
        prompt_parts.append(detail)

        # 3. Surface
        surface_str = SURFACE_PROMPTS[spec.traits.surface]
        components["surface"] = surface_str
        prompt_parts.append(surface_str)

        # 4. Weathering
        weathering_str = WEATHERING_PROMPTS[spec.traits.weathering]
        components["weathering"] = weathering_str
        prompt_parts.append(weathering_str)

        # 5. Style
        style_dict = STYLE_PROMPTS[spec.style]
        components["style"] = style_dict["core"]
        prompt_parts.append(style_dict["core"])
        prompt_parts.append(style_dict["technique"])

        # 6. Pattern
        pattern_str = PATTERN_PROMPTS[spec.traits.pattern]
        components["pattern"] = pattern_str
        prompt_parts.append(pattern_str)

        # 7. Scale
        scale_str = SCALE_PROMPTS[spec.traits.scale]
        components["scale"] = scale_str
        prompt_parts.append(scale_str)

        # 8. Technical prompts for tileability
        if spec.traits.is_tileable:
            tech_str = ", ".join(TECHNICAL_PROMPTS)
            components["technical"] = tech_str
            prompt_parts.append(tech_str)

        # Compose final prompt
        prompt = ", ".join(prompt_parts)

        # Compose negative prompt
        negative_prompt = self._compose_negative_prompt(spec)

        # Convert seed
        model_seed = seed_num % (2**32)

        return ComposedPrompt(
            prompt=prompt,
            negative_prompt=negative_prompt,
            seed=model_seed,
            components=components,
            metadata={
                "material": spec.traits.material.value,
                "surface": spec.traits.surface.value,
                "weathering": spec.traits.weathering.value,
                "style": spec.style.value,
                "pattern": spec.traits.pattern.value,
                "scale": spec.traits.scale.value,
                "is_tileable": spec.traits.is_tileable,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: TextureSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "noisy",
            # Unwanted elements
            "text", "watermark", "signature", "logo",
            # Composition issues
            "visible seams", "obvious tiling", "edge artifacts",
            # Lighting issues for textures
            "harsh shadows", "directional lighting", "specular highlights",
            "uneven lighting", "dark corners",
            # Objects
            "objects", "items", "characters", "hands", "face",
        ]

        # Style-specific negatives
        if spec.style == TextureStyle.PIXEL:
            negatives.extend(["smooth", "anti-aliased", "high resolution detail"])
        elif spec.style == TextureStyle.TOON:
            negatives.extend(["realistic", "photographic", "detailed shading"])
        elif spec.style == TextureStyle.PHOTOREALISTIC:
            negatives.extend(["stylized", "cartoon", "painted"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.TEXTURE, TextureSpec)
register_composer(ArtifactType.TEXTURE, TextureComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_texture_prompt(
    seed: str,
    intention: str = "",
    material: Optional[TextureMaterial] = None,
    surface: Optional[TextureSurface] = None,
    weathering: Optional[TextureWeathering] = None,
    style: Optional[TextureStyle] = None,
    pattern: Optional[TexturePattern] = None,
    scale: Optional[TextureScale] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate a texture prompt from a seed.

    Example:
        >>> result = compose_texture_prompt("stone001", material=TextureMaterial.STONE)
        >>> print(result.prompt)
    """
    spec = TextureSpec.from_seed(
        seed=seed,
        intention=intention,
        material=material,
        surface=surface,
        weathering=weathering,
        style=style,
        pattern=pattern,
        scale=scale,
    )
    composer = TextureComposer()
    return composer.compose(spec)
