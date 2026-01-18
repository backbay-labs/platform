"""
Icon Art Type

UI icons, item sprites, skill icons, and game elements.
Seed-driven generation with category, style, and effect variations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# ICON ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class IconCategory(str, Enum):
    """Category of the icon."""

    # Equipment
    WEAPON = "weapon"
    ARMOR = "armor"
    ACCESSORY = "accessory"

    # Consumables
    POTION = "potion"
    FOOD = "food"
    SCROLL = "scroll"

    # Magic
    SPELL = "spell"
    SKILL = "skill"
    BUFF = "buff"
    DEBUFF = "debuff"

    # Resources
    RESOURCE = "resource"
    CURRENCY = "currency"
    CRAFTING = "crafting"

    # UI
    QUEST = "quest"
    ACHIEVEMENT = "achievement"
    STATUS = "status"

    # Misc
    KEY = "key"
    TOOL = "tool"
    MISC = "misc"


class IconShape(str, Enum):
    """Frame shape of the icon."""

    SQUARE = "square"
    ROUNDED = "rounded"
    CIRCLE = "circle"
    HEXAGON = "hexagon"
    DIAMOND = "diamond"
    SHIELD = "shield"
    OCTAGON = "octagon"


class IconStyle(str, Enum):
    """Visual style of the icon."""

    FLAT = "flat"  # Clean, minimal
    GRADIENT = "gradient"  # Smooth color transitions
    RENDERED = "rendered"  # 3D-like shading
    OUTLINED = "outlined"  # Strong outlines
    PAINTERLY = "painterly"  # Hand-painted look
    PIXEL = "pixel"  # Retro pixel art


class IconPalette(str, Enum):
    """Color palette for the icon."""

    COMMON = "common"  # Grays, browns - mundane items
    UNCOMMON = "uncommon"  # Greens - slightly magical
    RARE = "rare"  # Blues - notable magic
    EPIC = "epic"  # Purples - powerful
    LEGENDARY = "legendary"  # Oranges/golds - legendary
    MYTHIC = "mythic"  # Reds/crimsons - mythical
    HOLY = "holy"  # Whites/golds - divine
    SHADOW = "shadow"  # Dark purples/blacks - shadow magic
    NATURE = "nature"  # Greens/browns - natural
    FIRE = "fire"  # Reds/oranges - fire element
    ICE = "ice"  # Blues/whites - ice element
    LIGHTNING = "lightning"  # Yellows/blues - electric


class IconEffect(str, Enum):
    """Special visual effects."""

    NONE = "none"
    GLOW = "glow"  # Soft outer glow
    SPARKLE = "sparkle"  # Particle sparkles
    FLAME = "flame"  # Fire particles
    FROST = "frost"  # Ice crystals
    SHADOW = "shadow"  # Dark wisps
    HOLY = "holy"  # Divine light rays
    ARCANE = "arcane"  # Magic runes/symbols


# ═══════════════════════════════════════════════════════════════════════════════
# ICON TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class IconTraits:
    """Detected traits of an icon."""

    category: IconCategory = IconCategory.MISC
    shape: IconShape = IconShape.SQUARE

    # Visual features
    has_border: bool = True
    has_background: bool = True
    has_shadow: bool = False
    has_highlight: bool = False

    # Effects
    effect: IconEffect = IconEffect.NONE
    effect_intensity: float = 0.5  # 0-1

    # Content features
    has_text: bool = False
    has_quantity_badge: bool = False
    has_rarity_frame: bool = False

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        descriptions.append(f"{self.category.value.title()} Icon")
        descriptions.append(f"{self.shape.value.title()} Shape")

        if self.has_border:
            descriptions.append("Bordered")
        if self.has_shadow:
            descriptions.append("Drop Shadow")
        if self.has_highlight:
            descriptions.append("Highlighted")
        if self.has_rarity_frame:
            descriptions.append("Rarity Frame")

        if self.effect != IconEffect.NONE:
            descriptions.append(f"{self.effect.value.title()} Effect")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# ICON SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class IconSpec(ArtSpec):
    """
    Complete icon specification.

    All fields are deterministically derived from the seed.
    """

    style: IconStyle = IconStyle.RENDERED
    palette: IconPalette = IconPalette.COMMON
    traits: IconTraits = field(default_factory=IconTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.ICON

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        category: Optional[IconCategory] = None,
        shape: Optional[IconShape] = None,
        style: Optional[IconStyle] = None,
        palette: Optional[IconPalette] = None,
        effect: Optional[IconEffect] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "IconSpec":
        """Generate a complete icon spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if category is None:
            category = rng.pick(list(IconCategory))
        if shape is None:
            shape = rng.pick(list(IconShape))
        if style is None:
            style = rng.pick(list(IconStyle))
        if palette is None:
            palette = cls._derive_palette(category, rng)
        if effect is None:
            effect = cls._derive_effect(category, palette, rng)
        if complexity is None:
            complexity = rng.int(3, 8)

        # Generate traits
        traits = cls._generate_traits(seed, category, shape, effect, complexity)

        # Calculate rarity
        rarity = cls._calculate_rarity(traits, palette)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.ICON,
            intention=intention,
            complexity=complexity,
            style=style,
            palette=palette,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _derive_palette(category: IconCategory, rng: PRNG) -> IconPalette:
        """Derive palette based on category."""
        category_palettes = {
            IconCategory.WEAPON: [IconPalette.COMMON, IconPalette.RARE, IconPalette.EPIC],
            IconCategory.ARMOR: [IconPalette.COMMON, IconPalette.UNCOMMON, IconPalette.RARE],
            IconCategory.POTION: [IconPalette.NATURE, IconPalette.FIRE, IconPalette.ICE],
            IconCategory.SPELL: [IconPalette.RARE, IconPalette.EPIC, IconPalette.SHADOW],
            IconCategory.SKILL: [IconPalette.UNCOMMON, IconPalette.RARE, IconPalette.LIGHTNING],
            IconCategory.BUFF: [IconPalette.HOLY, IconPalette.NATURE, IconPalette.UNCOMMON],
            IconCategory.DEBUFF: [IconPalette.SHADOW, IconPalette.FIRE, IconPalette.MYTHIC],
            IconCategory.RESOURCE: [IconPalette.COMMON, IconPalette.NATURE, IconPalette.UNCOMMON],
            IconCategory.CURRENCY: [IconPalette.LEGENDARY, IconPalette.COMMON, IconPalette.RARE],
            IconCategory.QUEST: [IconPalette.LEGENDARY, IconPalette.EPIC, IconPalette.HOLY],
            IconCategory.KEY: [IconPalette.LEGENDARY, IconPalette.RARE, IconPalette.SHADOW],
        }
        options = category_palettes.get(category, list(IconPalette))
        return rng.pick(options)

    @staticmethod
    def _derive_effect(category: IconCategory, palette: IconPalette, rng: PRNG) -> IconEffect:
        """Derive effect based on category and palette."""
        # Low chance of no effect for magical items
        if rng.bool(0.3):
            return IconEffect.NONE

        palette_effects = {
            IconPalette.FIRE: IconEffect.FLAME,
            IconPalette.ICE: IconEffect.FROST,
            IconPalette.HOLY: IconEffect.HOLY,
            IconPalette.SHADOW: IconEffect.SHADOW,
            IconPalette.LIGHTNING: IconEffect.SPARKLE,
            IconPalette.LEGENDARY: IconEffect.GLOW,
            IconPalette.MYTHIC: IconEffect.ARCANE,
            IconPalette.EPIC: IconEffect.GLOW,
        }

        if palette in palette_effects:
            return palette_effects[palette]

        category_effects = {
            IconCategory.SPELL: [IconEffect.ARCANE, IconEffect.GLOW],
            IconCategory.SKILL: [IconEffect.GLOW, IconEffect.SPARKLE],
            IconCategory.BUFF: [IconEffect.HOLY, IconEffect.SPARKLE],
            IconCategory.DEBUFF: [IconEffect.SHADOW, IconEffect.FLAME],
            IconCategory.POTION: [IconEffect.GLOW, IconEffect.SPARKLE],
        }

        if category in category_effects:
            return rng.pick(category_effects[category])

        return IconEffect.NONE

    @staticmethod
    def _generate_traits(
        seed: str,
        category: IconCategory,
        shape: IconShape,
        effect: IconEffect,
        complexity: int,
    ) -> IconTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Base features
        has_border = rng.bool(0.85)
        has_background = rng.bool(0.9)
        has_shadow = complexity >= 5 and rng.bool(0.5)
        has_highlight = complexity >= 6 and rng.bool(0.4)

        # Rarity frame for high complexity
        has_rarity_frame = complexity >= 7 and rng.bool(0.3)

        # Effect intensity based on complexity
        effect_intensity = 0.3 + (complexity / 10) * 0.5

        return IconTraits(
            category=category,
            shape=shape,
            has_border=has_border,
            has_background=has_background,
            has_shadow=has_shadow,
            has_highlight=has_highlight,
            effect=effect,
            effect_intensity=effect_intensity,
            has_rarity_frame=has_rarity_frame,
        )

    @staticmethod
    def _calculate_rarity(traits: IconTraits, palette: IconPalette) -> RarityTier:
        """Calculate rarity tier from traits and palette."""
        score = 0.0

        # Palette rarity
        palette_scores = {
            IconPalette.COMMON: 0,
            IconPalette.UNCOMMON: 1,
            IconPalette.RARE: 2,
            IconPalette.EPIC: 3,
            IconPalette.LEGENDARY: 4,
            IconPalette.MYTHIC: 5,
            IconPalette.HOLY: 3,
            IconPalette.SHADOW: 3,
            IconPalette.NATURE: 1,
            IconPalette.FIRE: 2,
            IconPalette.ICE: 2,
            IconPalette.LIGHTNING: 2,
        }
        score += palette_scores.get(palette, 0)

        # Effect adds rarity
        if traits.effect != IconEffect.NONE:
            score += 1
        if traits.effect in [IconEffect.ARCANE, IconEffect.HOLY]:
            score += 0.5

        # Features
        if traits.has_rarity_frame:
            score += 1
        if traits.has_highlight:
            score += 0.5

        # Determine tier
        if score >= 5:
            return RarityTier.MYTHIC
        if score >= 4:
            return RarityTier.LEGENDARY
        if score >= 3:
            return RarityTier.RARE
        if score >= 1.5:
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
            "category": self.traits.category.value,
            "shape": self.traits.shape.value,
            "effect": self.traits.effect.value,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_ICON_AESTHETIC = [
    "game icon",
    "RPG item icon",
    "fantasy game icon",
    "UI icon design",
]

CATEGORY_PROMPTS: Dict[IconCategory, Dict[str, List[str]]] = {
    IconCategory.WEAPON: {
        "subject": ["sword icon", "blade weapon", "combat weapon", "battle armament"],
        "details": ["sharp edge", "polished metal", "ornate hilt", "deadly weapon"],
    },
    IconCategory.ARMOR: {
        "subject": ["armor piece icon", "protective gear", "defensive equipment"],
        "details": ["metal plates", "chainmail texture", "protective padding", "battle-worn"],
    },
    IconCategory.ACCESSORY: {
        "subject": ["ring icon", "amulet", "trinket", "magical accessory"],
        "details": ["gem inlay", "precious metal", "intricate design", "enchanted item"],
    },
    IconCategory.POTION: {
        "subject": ["potion bottle icon", "elixir flask", "magical brew"],
        "details": ["glass vial", "bubbling liquid", "cork stopper", "swirling contents"],
    },
    IconCategory.FOOD: {
        "subject": ["food item icon", "consumable", "provisions"],
        "details": ["appetizing", "fresh ingredients", "nourishing", "hearty meal"],
    },
    IconCategory.SCROLL: {
        "subject": ["scroll icon", "parchment", "ancient document"],
        "details": ["rolled paper", "wax seal", "arcane writing", "aged texture"],
    },
    IconCategory.SPELL: {
        "subject": ["spell icon", "magic ability", "arcane power"],
        "details": ["magical energy", "mystical symbols", "power emanating", "arcane force"],
    },
    IconCategory.SKILL: {
        "subject": ["skill icon", "ability icon", "talent symbol"],
        "details": ["dynamic pose", "action symbol", "power indicator", "mastery mark"],
    },
    IconCategory.BUFF: {
        "subject": ["buff icon", "enhancement", "positive effect"],
        "details": ["upward arrow", "golden glow", "empowering aura", "blessing symbol"],
    },
    IconCategory.DEBUFF: {
        "subject": ["debuff icon", "curse", "negative effect"],
        "details": ["downward symbol", "dark energy", "weakening effect", "affliction mark"],
    },
    IconCategory.RESOURCE: {
        "subject": ["resource icon", "material", "gathering item"],
        "details": ["raw material", "natural resource", "crafting component"],
    },
    IconCategory.CURRENCY: {
        "subject": ["coin icon", "gold currency", "treasure"],
        "details": ["shiny metal", "embossed design", "valuable currency", "wealth symbol"],
    },
    IconCategory.CRAFTING: {
        "subject": ["crafting material icon", "ingredient", "component"],
        "details": ["workshop item", "artisan material", "quality ingredient"],
    },
    IconCategory.QUEST: {
        "subject": ["quest marker icon", "mission symbol", "objective indicator"],
        "details": ["exclamation mark", "important marker", "adventure call", "heroic quest"],
    },
    IconCategory.ACHIEVEMENT: {
        "subject": ["achievement badge", "trophy icon", "accomplishment"],
        "details": ["medal design", "star emblem", "victory symbol", "milestone marker"],
    },
    IconCategory.STATUS: {
        "subject": ["status icon", "condition indicator", "state symbol"],
        "details": ["clear indicator", "readable symbol", "status effect"],
    },
    IconCategory.KEY: {
        "subject": ["key icon", "unlock item", "access key"],
        "details": ["ornate key", "mysterious lock", "ancient mechanism", "secret passage"],
    },
    IconCategory.TOOL: {
        "subject": ["tool icon", "equipment", "utility item"],
        "details": ["functional design", "well-crafted", "practical tool"],
    },
    IconCategory.MISC: {
        "subject": ["item icon", "object", "miscellaneous item"],
        "details": ["interesting object", "unique item", "curious artifact"],
    },
}

SHAPE_PROMPTS: Dict[IconShape, str] = {
    IconShape.SQUARE: "square frame, sharp corners, rectangular bounds",
    IconShape.ROUNDED: "rounded square frame, soft corners, smooth edges",
    IconShape.CIRCLE: "circular frame, round icon, disc shape",
    IconShape.HEXAGON: "hexagonal frame, six-sided, honeycomb shape",
    IconShape.DIAMOND: "diamond frame, rotated square, rhombus shape",
    IconShape.SHIELD: "shield-shaped frame, heraldic shape, protective emblem",
    IconShape.OCTAGON: "octagonal frame, eight-sided, stop sign shape",
}

STYLE_PROMPTS: Dict[IconStyle, Dict[str, str]] = {
    IconStyle.FLAT: {
        "core": "flat design icon, minimal shading, clean vectors",
        "technique": "solid colors, no gradients, simple shapes",
    },
    IconStyle.GRADIENT: {
        "core": "gradient shading, smooth color transitions",
        "technique": "soft gradients, color blending, depth through color",
    },
    IconStyle.RENDERED: {
        "core": "3D rendered icon, realistic shading, dimensional",
        "technique": "light and shadow, material textures, depth rendering",
    },
    IconStyle.OUTLINED: {
        "core": "outlined icon, bold strokes, clear silhouette",
        "technique": "thick outlines, defined edges, graphic style",
    },
    IconStyle.PAINTERLY: {
        "core": "hand-painted icon, artistic brushwork",
        "technique": "visible strokes, artistic interpretation, painterly texture",
    },
    IconStyle.PIXEL: {
        "core": "pixel art icon, retro game style, 8-bit aesthetic",
        "technique": "crisp pixels, limited palette, nostalgic design",
    },
}

PALETTE_PROMPTS: Dict[IconPalette, Dict[str, str]] = {
    IconPalette.COMMON: {
        "colors": "gray and brown tones, muted colors, mundane palette",
        "mood": "ordinary, simple, basic quality",
    },
    IconPalette.UNCOMMON: {
        "colors": "green tones, forest colors, emerald accents",
        "mood": "slightly magical, nature-touched, enhanced quality",
    },
    IconPalette.RARE: {
        "colors": "blue tones, sapphire colors, azure accents",
        "mood": "magical, notable power, quality craftsmanship",
    },
    IconPalette.EPIC: {
        "colors": "purple tones, amethyst colors, violet accents",
        "mood": "powerful magic, impressive, exceptional quality",
    },
    IconPalette.LEGENDARY: {
        "colors": "orange and gold tones, amber colors, gilded accents",
        "mood": "legendary power, prestigious, masterwork quality",
    },
    IconPalette.MYTHIC: {
        "colors": "red and crimson tones, ruby colors, blood accents",
        "mood": "mythical power, ancient, godly quality",
    },
    IconPalette.HOLY: {
        "colors": "white and gold tones, divine light, celestial glow",
        "mood": "holy power, blessed, sacred quality",
    },
    IconPalette.SHADOW: {
        "colors": "dark purple and black tones, void colors, shadow accents",
        "mood": "dark power, mysterious, forbidden quality",
    },
    IconPalette.NATURE: {
        "colors": "green and brown tones, earth colors, leaf accents",
        "mood": "natural power, organic, druidic quality",
    },
    IconPalette.FIRE: {
        "colors": "red and orange tones, flame colors, ember accents",
        "mood": "fire power, burning, elemental heat",
    },
    IconPalette.ICE: {
        "colors": "blue and white tones, frost colors, crystal accents",
        "mood": "ice power, frozen, elemental cold",
    },
    IconPalette.LIGHTNING: {
        "colors": "yellow and blue tones, electric colors, spark accents",
        "mood": "electric power, crackling, elemental energy",
    },
}

EFFECT_PROMPTS: Dict[IconEffect, str] = {
    IconEffect.NONE: "",
    IconEffect.GLOW: "soft outer glow, luminous aura, light emanating",
    IconEffect.SPARKLE: "sparkle particles, glittering effect, shimmering stars",
    IconEffect.FLAME: "flame particles, fire wisps, burning embers",
    IconEffect.FROST: "frost crystals, ice particles, freezing mist",
    IconEffect.SHADOW: "shadow wisps, dark tendrils, void particles",
    IconEffect.HOLY: "divine light rays, holy radiance, blessing beams",
    IconEffect.ARCANE: "arcane runes, magic symbols, mystical glyphs orbiting",
}

TECHNICAL_PROMPTS = [
    "centered composition",
    "clear silhouette",
    "readable at small size",
    "game-ready icon",
    "professional icon design",
    "transparent background",
]


# ═══════════════════════════════════════════════════════════════════════════════
# ICON COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class IconComposer(PromptComposer[IconSpec]):
    """
    Composes FLUX-optimized prompts from icon specifications.
    """

    artifact_type = ArtifactType.ICON

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: IconSpec) -> ComposedPrompt:
        """Compose a complete prompt from an icon specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_ICON_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Category
        category_dict = CATEGORY_PROMPTS[spec.traits.category]
        subject = rng.pick(category_dict["subject"])
        detail = rng.pick(category_dict["details"])
        components["subject"] = subject
        components["detail"] = detail
        prompt_parts.append(subject)
        prompt_parts.append(detail)

        # 3. Shape
        shape_str = SHAPE_PROMPTS[spec.traits.shape]
        components["shape"] = shape_str
        prompt_parts.append(shape_str)

        # 4. Style
        style_dict = STYLE_PROMPTS[spec.style]
        components["style"] = style_dict["core"]
        prompt_parts.append(style_dict["core"])
        prompt_parts.append(style_dict["technique"])

        # 5. Palette
        palette_dict = PALETTE_PROMPTS[spec.palette]
        components["palette"] = palette_dict["colors"]
        prompt_parts.append(palette_dict["colors"])
        prompt_parts.append(palette_dict["mood"])

        # 6. Effect
        if spec.traits.effect != IconEffect.NONE:
            effect_str = EFFECT_PROMPTS[spec.traits.effect]
            components["effect"] = effect_str
            prompt_parts.append(effect_str)

        # 7. Features
        feature_parts = []
        if spec.traits.has_border:
            feature_parts.append("defined border")
        if spec.traits.has_shadow:
            feature_parts.append("drop shadow")
        if spec.traits.has_highlight:
            feature_parts.append("highlight accent")
        if spec.traits.has_rarity_frame:
            feature_parts.append("ornate rarity frame")

        if feature_parts:
            features_str = ", ".join(feature_parts)
            components["features"] = features_str
            prompt_parts.append(features_str)

        # 8. Technical prompts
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
                "category": spec.traits.category.value,
                "shape": spec.traits.shape.value,
                "style": spec.style.value,
                "palette": spec.palette.value,
                "effect": spec.traits.effect.value,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: IconSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "noisy",
            # Unwanted elements
            "text", "watermark", "signature", "words", "letters",
            # Wrong style
            "realistic photo", "photograph",
            # Composition
            "cropped", "cut off", "partial",
            # Icon-specific
            "complex background", "busy background", "cluttered",
            "multiple items", "duplicate objects",
        ]

        # Style-specific negatives
        if spec.style == IconStyle.FLAT:
            negatives.extend(["gradients", "3d shading", "shadows"])
        elif spec.style == IconStyle.PIXEL:
            negatives.extend(["smooth", "anti-aliased", "high resolution"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.ICON, IconSpec)
register_composer(ArtifactType.ICON, IconComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_icon_prompt(
    seed: str,
    intention: str = "",
    category: Optional[IconCategory] = None,
    shape: Optional[IconShape] = None,
    style: Optional[IconStyle] = None,
    palette: Optional[IconPalette] = None,
    effect: Optional[IconEffect] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate an icon prompt from a seed.

    Example:
        >>> result = compose_icon_prompt("sword123", category=IconCategory.WEAPON)
        >>> print(result.prompt)
    """
    spec = IconSpec.from_seed(
        seed=seed,
        intention=intention,
        category=category,
        shape=shape,
        style=style,
        palette=palette,
        effect=effect,
    )
    composer = IconComposer()
    return composer.compose(spec)
