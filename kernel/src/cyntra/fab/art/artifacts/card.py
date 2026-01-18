"""
Card Art Type

Trading card art, collectible cards, tarot cards, and game cards.
Seed-driven generation with card type, frame, element, and style variations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# CARD ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class CardType(str, Enum):
    """Type of card content."""

    # Characters
    CHARACTER = "character"  # Hero, villain, NPC
    CREATURE = "creature"  # Monster, beast, summon
    CHAMPION = "champion"  # Legendary hero

    # Actions
    SPELL = "spell"  # Magic ability
    SKILL = "skill"  # Physical ability
    TRAP = "trap"  # Reactive card

    # Objects
    ITEM = "item"  # Equipment, artifact
    WEAPON = "weapon"  # Sword, staff, etc.
    ARTIFACT = "artifact"  # Powerful relic

    # Places
    LOCATION = "location"  # Battlefield, land
    REALM = "realm"  # Dimension, world

    # Events
    EVENT = "event"  # Story moment
    QUEST = "quest"  # Mission card

    # Mystical
    TAROT = "tarot"  # Tarot-style card
    DIVINATION = "divination"  # Fortune card


class CardFrame(str, Enum):
    """Frame style/rarity tier."""

    COMMON = "common"  # Simple, basic frame
    UNCOMMON = "uncommon"  # Slightly ornate
    RARE = "rare"  # Decorative frame
    EPIC = "epic"  # Elaborate frame
    LEGENDARY = "legendary"  # Highly ornate
    MYTHIC = "mythic"  # Most elaborate, unique


class CardElement(str, Enum):
    """Elemental affinity."""

    NEUTRAL = "neutral"
    FIRE = "fire"
    WATER = "water"
    EARTH = "earth"
    AIR = "air"
    LIGHTNING = "lightning"
    ICE = "ice"
    NATURE = "nature"
    LIGHT = "light"
    DARK = "dark"
    ARCANE = "arcane"
    VOID = "void"


class CardStyle(str, Enum):
    """Art style for the card illustration."""

    PAINTED = "painted"  # Traditional painting
    DIGITAL = "digital"  # Modern digital art
    ANIME = "anime"  # Japanese animation style
    REALISTIC = "realistic"  # Photorealistic
    STYLIZED = "stylized"  # Distinctive artistic style
    COMIC = "comic"  # Comic book style
    WATERCOLOR = "watercolor"  # Soft watercolor
    OIL = "oil"  # Oil painting style


class CardLayout(str, Enum):
    """Card art layout."""

    PORTRAIT = "portrait"  # Standard portrait in frame
    FULL_ART = "full_art"  # Art extends to edges
    EXTENDED = "extended"  # Art extends beyond normal bounds
    BORDERLESS = "borderless"  # No frame border
    SHOWCASE = "showcase"  # Special alternate frame
    TEXTLESS = "textless"  # Art only, no text box


class CardEffect(str, Enum):
    """Special visual effects."""

    NONE = "none"
    FOIL = "foil"  # Reflective foil
    HOLOGRAPHIC = "holographic"  # Rainbow holographic
    ETCHED = "etched"  # Etched foil pattern
    GILDED = "gilded"  # Gold edges
    TEXTURED = "textured"  # Raised texture
    CONSTELLATION = "constellation"  # Star pattern overlay


# ═══════════════════════════════════════════════════════════════════════════════
# CARD TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class CardTraits:
    """Detected traits of a card."""

    card_type: CardType = CardType.CHARACTER
    frame: CardFrame = CardFrame.COMMON
    element: CardElement = CardElement.NEUTRAL
    layout: CardLayout = CardLayout.PORTRAIT

    # Visual features
    has_gem_inlay: bool = False
    has_metallic_border: bool = False
    has_glow_effect: bool = False
    has_particle_effects: bool = False

    # Special features
    effect: CardEffect = CardEffect.NONE
    is_alternate_art: bool = False
    is_promo: bool = False

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        descriptions.append(f"{self.card_type.value.title()} Card")
        descriptions.append(f"{self.frame.value.title()} Frame")
        descriptions.append(f"{self.element.value.title()} Element")
        descriptions.append(f"{self.layout.value.replace('_', ' ').title()} Layout")

        if self.effect != CardEffect.NONE:
            descriptions.append(f"{self.effect.value.title()} Effect")
        if self.has_gem_inlay:
            descriptions.append("Gem Inlay")
        if self.has_metallic_border:
            descriptions.append("Metallic Border")
        if self.is_alternate_art:
            descriptions.append("Alternate Art")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# CARD SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class CardSpec(ArtSpec):
    """
    Complete card specification.

    All fields are deterministically derived from the seed.
    """

    style: CardStyle = CardStyle.DIGITAL
    traits: CardTraits = field(default_factory=CardTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.CARD

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        card_type: Optional[CardType] = None,
        frame: Optional[CardFrame] = None,
        element: Optional[CardElement] = None,
        style: Optional[CardStyle] = None,
        layout: Optional[CardLayout] = None,
        effect: Optional[CardEffect] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "CardSpec":
        """Generate a complete card spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if card_type is None:
            card_type = rng.pick(list(CardType))
        if element is None:
            element = cls._derive_element(card_type, rng)
        if style is None:
            style = rng.pick(list(CardStyle))
        if layout is None:
            layout = cls._derive_layout(rng)
        if complexity is None:
            complexity = rng.int(3, 9)
        if frame is None:
            frame = cls._derive_frame(complexity, rng)
        if effect is None:
            effect = cls._derive_effect(frame, complexity, rng)

        # Generate traits
        traits = cls._generate_traits(
            seed, card_type, frame, element, layout, effect, complexity
        )

        # Calculate rarity
        rarity = cls._calculate_rarity(traits, complexity)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.CARD,
            intention=intention,
            complexity=complexity,
            style=style,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _derive_element(card_type: CardType, rng: PRNG) -> CardElement:
        """Derive element based on card type."""
        type_elements = {
            CardType.SPELL: [
                CardElement.FIRE, CardElement.ICE, CardElement.LIGHTNING,
                CardElement.ARCANE, CardElement.LIGHT, CardElement.DARK,
            ],
            CardType.CREATURE: [
                CardElement.FIRE, CardElement.WATER, CardElement.EARTH,
                CardElement.AIR, CardElement.NATURE, CardElement.DARK,
            ],
            CardType.LOCATION: [
                CardElement.EARTH, CardElement.WATER, CardElement.NATURE,
                CardElement.FIRE, CardElement.VOID,
            ],
            CardType.ARTIFACT: [
                CardElement.ARCANE, CardElement.LIGHT, CardElement.DARK,
                CardElement.VOID,
            ],
            CardType.TAROT: [
                CardElement.ARCANE, CardElement.LIGHT, CardElement.DARK,
                CardElement.VOID, CardElement.NEUTRAL,
            ],
        }
        options = type_elements.get(card_type, list(CardElement))
        return rng.pick(options)

    @staticmethod
    def _derive_frame(complexity: int, rng: PRNG) -> CardFrame:
        """Derive frame rarity based on complexity."""
        if complexity >= 8:
            return rng.pick([CardFrame.LEGENDARY, CardFrame.MYTHIC])
        elif complexity >= 6:
            return rng.pick([CardFrame.RARE, CardFrame.EPIC])
        elif complexity >= 4:
            return rng.pick([CardFrame.UNCOMMON, CardFrame.RARE])
        else:
            return rng.pick([CardFrame.COMMON, CardFrame.UNCOMMON])

    @staticmethod
    def _derive_layout(rng: PRNG) -> CardLayout:
        """Derive layout with weighted probabilities."""
        weights = [
            (CardLayout.PORTRAIT, 40),
            (CardLayout.FULL_ART, 20),
            (CardLayout.EXTENDED, 15),
            (CardLayout.BORDERLESS, 10),
            (CardLayout.SHOWCASE, 10),
            (CardLayout.TEXTLESS, 5),
        ]
        return rng.pick_weighted(weights)

    @staticmethod
    def _derive_effect(frame: CardFrame, complexity: int, rng: PRNG) -> CardEffect:
        """Derive special effect based on frame and complexity."""
        # Higher rarity frames more likely to have effects
        if frame in [CardFrame.COMMON, CardFrame.UNCOMMON]:
            if rng.bool(0.1):
                return rng.pick([CardEffect.FOIL, CardEffect.ETCHED])
            return CardEffect.NONE

        if frame == CardFrame.RARE:
            if rng.bool(0.4):
                return rng.pick([CardEffect.FOIL, CardEffect.ETCHED, CardEffect.GILDED])
            return CardEffect.NONE

        if frame == CardFrame.EPIC:
            if rng.bool(0.6):
                return rng.pick([
                    CardEffect.FOIL, CardEffect.HOLOGRAPHIC,
                    CardEffect.GILDED, CardEffect.TEXTURED,
                ])
            return CardEffect.NONE

        # Legendary and Mythic almost always have effects
        if rng.bool(0.85):
            return rng.pick([
                CardEffect.HOLOGRAPHIC, CardEffect.GILDED,
                CardEffect.CONSTELLATION, CardEffect.TEXTURED,
            ])
        return CardEffect.FOIL

    @staticmethod
    def _generate_traits(
        seed: str,
        card_type: CardType,
        frame: CardFrame,
        element: CardElement,
        layout: CardLayout,
        effect: CardEffect,
        complexity: int,
    ) -> CardTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Visual features based on frame rarity
        has_gem_inlay = frame in [CardFrame.EPIC, CardFrame.LEGENDARY, CardFrame.MYTHIC] and rng.bool(0.4)
        has_metallic_border = frame in [CardFrame.RARE, CardFrame.EPIC, CardFrame.LEGENDARY, CardFrame.MYTHIC] and rng.bool(0.5)
        has_glow_effect = element in [CardElement.LIGHT, CardElement.FIRE, CardElement.ARCANE] and rng.bool(0.4)
        has_particle_effects = complexity >= 7 and rng.bool(0.3)

        # Special features
        is_alternate_art = rng.bool(0.1)
        is_promo = rng.bool(0.05)

        return CardTraits(
            card_type=card_type,
            frame=frame,
            element=element,
            layout=layout,
            has_gem_inlay=has_gem_inlay,
            has_metallic_border=has_metallic_border,
            has_glow_effect=has_glow_effect,
            has_particle_effects=has_particle_effects,
            effect=effect,
            is_alternate_art=is_alternate_art,
            is_promo=is_promo,
        )

    @staticmethod
    def _calculate_rarity(traits: CardTraits, complexity: int) -> RarityTier:
        """Calculate rarity tier from traits."""
        score = 0.0

        # Frame rarity directly maps
        frame_scores = {
            CardFrame.COMMON: 0,
            CardFrame.UNCOMMON: 1,
            CardFrame.RARE: 2,
            CardFrame.EPIC: 3,
            CardFrame.LEGENDARY: 4,
            CardFrame.MYTHIC: 5,
        }
        score += frame_scores.get(traits.frame, 0)

        # Effects add rarity
        effect_scores = {
            CardEffect.NONE: 0,
            CardEffect.FOIL: 0.5,
            CardEffect.ETCHED: 0.5,
            CardEffect.GILDED: 1,
            CardEffect.HOLOGRAPHIC: 1.5,
            CardEffect.TEXTURED: 1,
            CardEffect.CONSTELLATION: 2,
        }
        score += effect_scores.get(traits.effect, 0)

        # Special layouts
        if traits.layout in [CardLayout.FULL_ART, CardLayout.BORDERLESS, CardLayout.SHOWCASE]:
            score += 0.5

        # Features
        if traits.has_gem_inlay:
            score += 0.5
        if traits.is_alternate_art:
            score += 1
        if traits.is_promo:
            score += 1

        # Determine tier
        if score >= 6:
            return RarityTier.MYTHIC
        if score >= 4.5:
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
            "card_type": self.traits.card_type.value,
            "frame": self.traits.frame.value,
            "element": self.traits.element.value,
            "layout": self.traits.layout.value,
            "effect": self.traits.effect.value,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_CARD_AESTHETIC = [
    "trading card art",
    "collectible card game art",
    "fantasy card illustration",
    "TCG card art",
    "game card artwork",
]

CARD_TYPE_PROMPTS: Dict[CardType, Dict[str, List[str]]] = {
    CardType.CHARACTER: {
        "subject": ["heroic character portrait", "fantasy hero", "adventurer"],
        "details": ["determined expression", "dynamic pose", "heroic stance", "detailed costume"],
    },
    CardType.CREATURE: {
        "subject": ["fantasy creature", "mythical beast", "summoned monster"],
        "details": ["fearsome appearance", "powerful presence", "wild nature", "impressive scale"],
    },
    CardType.CHAMPION: {
        "subject": ["legendary champion", "epic hero", "mythical warrior"],
        "details": ["awe-inspiring", "legendary aura", "battle-hardened", "iconic appearance"],
    },
    CardType.SPELL: {
        "subject": ["magical spell effect", "arcane magic", "mystical power"],
        "details": ["swirling energy", "magical particles", "spell manifestation", "ethereal glow"],
    },
    CardType.SKILL: {
        "subject": ["combat skill", "martial technique", "special ability"],
        "details": ["dynamic action", "power unleashed", "skilled execution", "energy burst"],
    },
    CardType.TRAP: {
        "subject": ["trap card", "hidden danger", "surprise effect"],
        "details": ["concealed threat", "springing mechanism", "sudden activation", "cunning design"],
    },
    CardType.ITEM: {
        "subject": ["magical item", "enchanted object", "powerful artifact"],
        "details": ["ornate design", "glowing with power", "ancient craftsmanship", "mystical aura"],
    },
    CardType.WEAPON: {
        "subject": ["legendary weapon", "enchanted blade", "powerful armament"],
        "details": ["masterwork craftsmanship", "magical enhancement", "battle-ready", "gleaming edge"],
    },
    CardType.ARTIFACT: {
        "subject": ["ancient artifact", "mystical relic", "powerful talisman"],
        "details": ["pulsing with energy", "ancient inscriptions", "otherworldly glow", "immense power"],
    },
    CardType.LOCATION: {
        "subject": ["fantasy landscape", "mystical location", "battlefield terrain"],
        "details": ["atmospheric lighting", "environmental detail", "sense of scale", "mood setting"],
    },
    CardType.REALM: {
        "subject": ["otherworldly realm", "dimensional plane", "magical dimension"],
        "details": ["surreal environment", "cosmic scale", "ethereal atmosphere", "impossible geometry"],
    },
    CardType.EVENT: {
        "subject": ["dramatic event", "pivotal moment", "story scene"],
        "details": ["narrative tension", "emotional impact", "action frozen", "climactic moment"],
    },
    CardType.QUEST: {
        "subject": ["quest objective", "adventure goal", "mission marker"],
        "details": ["mysterious destination", "challenging journey", "epic scope", "heroic endeavor"],
    },
    CardType.TAROT: {
        "subject": ["tarot card art", "arcana imagery", "mystical symbolism"],
        "details": ["symbolic imagery", "occult design", "fortune telling", "mystic revelation"],
    },
    CardType.DIVINATION: {
        "subject": ["divination card", "oracle imagery", "prophetic vision"],
        "details": ["mystical sight", "cosmic knowledge", "fate revealed", "destiny glimpsed"],
    },
}

FRAME_PROMPTS: Dict[CardFrame, Dict[str, str]] = {
    CardFrame.COMMON: {
        "frame": "simple card frame, basic border, clean design",
        "quality": "standard quality, readable design",
    },
    CardFrame.UNCOMMON: {
        "frame": "slightly ornate frame, subtle decorations, refined border",
        "quality": "enhanced quality, polished design",
    },
    CardFrame.RARE: {
        "frame": "decorative card frame, elegant border, fine details",
        "quality": "high quality, impressive craftsmanship",
    },
    CardFrame.EPIC: {
        "frame": "elaborate card frame, intricate patterns, ornamental design",
        "quality": "exceptional quality, stunning detail",
    },
    CardFrame.LEGENDARY: {
        "frame": "legendary card frame, highly ornate, magnificent border",
        "quality": "masterwork quality, breathtaking detail",
    },
    CardFrame.MYTHIC: {
        "frame": "mythic card frame, transcendent design, ultimate craftsmanship",
        "quality": "divine quality, incomparable artistry",
    },
}

ELEMENT_PROMPTS: Dict[CardElement, Dict[str, str]] = {
    CardElement.NEUTRAL: {
        "color": "balanced colors, neutral tones",
        "effect": "subtle energy, balanced aura",
    },
    CardElement.FIRE: {
        "color": "fiery reds and oranges, flame colors",
        "effect": "burning flames, heat distortion, ember particles",
    },
    CardElement.WATER: {
        "color": "deep blues and teals, ocean colors",
        "effect": "flowing water, rippling surface, aquatic shimmer",
    },
    CardElement.EARTH: {
        "color": "earthy browns and greens, natural tones",
        "effect": "stone texture, crystal formations, grounded energy",
    },
    CardElement.AIR: {
        "color": "light blues and whites, sky colors",
        "effect": "wind currents, floating particles, ethereal wisps",
    },
    CardElement.LIGHTNING: {
        "color": "electric yellows and blues, storm colors",
        "effect": "crackling electricity, lightning bolts, static energy",
    },
    CardElement.ICE: {
        "color": "icy blues and whites, frost colors",
        "effect": "frozen crystals, frost patterns, cold mist",
    },
    CardElement.NATURE: {
        "color": "vibrant greens and browns, forest colors",
        "effect": "growing vines, leaf particles, natural glow",
    },
    CardElement.LIGHT: {
        "color": "golden yellows and whites, radiant colors",
        "effect": "holy radiance, divine light, blessed aura",
    },
    CardElement.DARK: {
        "color": "deep purples and blacks, shadow colors",
        "effect": "shadow tendrils, dark mist, ominous presence",
    },
    CardElement.ARCANE: {
        "color": "mystic purples and blues, magical colors",
        "effect": "arcane runes, magical particles, spell circles",
    },
    CardElement.VOID: {
        "color": "cosmic blacks and purples, void colors",
        "effect": "reality distortion, cosmic energy, dimensional rift",
    },
}

STYLE_PROMPTS: Dict[CardStyle, Dict[str, str]] = {
    CardStyle.PAINTED: {
        "core": "traditional painting style, classic illustration",
        "technique": "visible brushwork, rich colors, painterly quality",
    },
    CardStyle.DIGITAL: {
        "core": "digital art style, modern illustration",
        "technique": "clean rendering, vibrant colors, polished finish",
    },
    CardStyle.ANIME: {
        "core": "anime art style, Japanese illustration",
        "technique": "cel shading, expressive features, dynamic lines",
    },
    CardStyle.REALISTIC: {
        "core": "photorealistic style, lifelike rendering",
        "technique": "detailed textures, accurate lighting, realistic proportions",
    },
    CardStyle.STYLIZED: {
        "core": "stylized art, distinctive aesthetic",
        "technique": "unique style, artistic interpretation, creative design",
    },
    CardStyle.COMIC: {
        "core": "comic book style, graphic novel art",
        "technique": "bold lines, dramatic shading, action-oriented",
    },
    CardStyle.WATERCOLOR: {
        "core": "watercolor painting style, soft illustration",
        "technique": "flowing colors, soft edges, transparent layers",
    },
    CardStyle.OIL: {
        "core": "oil painting style, classical technique",
        "technique": "rich textures, deep colors, museum quality",
    },
}

LAYOUT_PROMPTS: Dict[CardLayout, str] = {
    CardLayout.PORTRAIT: "standard card portrait, framed illustration, traditional layout",
    CardLayout.FULL_ART: "full art card, edge-to-edge illustration, immersive artwork",
    CardLayout.EXTENDED: "extended art, art beyond frame, expansive illustration",
    CardLayout.BORDERLESS: "borderless card, no frame edges, seamless art",
    CardLayout.SHOWCASE: "showcase frame, alternate art treatment, special presentation",
    CardLayout.TEXTLESS: "textless card, art only, pure illustration",
}

EFFECT_PROMPTS: Dict[CardEffect, str] = {
    CardEffect.NONE: "",
    CardEffect.FOIL: "foil card effect, reflective surface, shimmering finish",
    CardEffect.HOLOGRAPHIC: "holographic effect, rainbow shimmer, prismatic surface",
    CardEffect.ETCHED: "etched foil, textured pattern, subtle shine",
    CardEffect.GILDED: "gilded edges, gold trim, metallic border",
    CardEffect.TEXTURED: "textured surface, raised pattern, tactile design",
    CardEffect.CONSTELLATION: "constellation pattern, starfield overlay, cosmic sparkle",
}

TECHNICAL_PROMPTS = [
    "card game illustration",
    "vertical composition",
    "high detail",
    "professional quality",
    "collectible card art",
]


# ═══════════════════════════════════════════════════════════════════════════════
# CARD COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class CardComposer(PromptComposer[CardSpec]):
    """
    Composes FLUX-optimized prompts from card specifications.
    """

    artifact_type = ArtifactType.CARD

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: CardSpec) -> ComposedPrompt:
        """Compose a complete prompt from a card specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_CARD_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Card type
        type_dict = CARD_TYPE_PROMPTS[spec.traits.card_type]
        subject = rng.pick(type_dict["subject"])
        detail = rng.pick(type_dict["details"])
        components["subject"] = subject
        components["detail"] = detail
        prompt_parts.append(subject)
        prompt_parts.append(detail)

        # 3. Frame
        frame_dict = FRAME_PROMPTS[spec.traits.frame]
        components["frame"] = frame_dict["frame"]
        prompt_parts.append(frame_dict["frame"])
        prompt_parts.append(frame_dict["quality"])

        # 4. Element
        if spec.traits.element != CardElement.NEUTRAL:
            element_dict = ELEMENT_PROMPTS[spec.traits.element]
            components["element_color"] = element_dict["color"]
            components["element_effect"] = element_dict["effect"]
            prompt_parts.append(element_dict["color"])
            prompt_parts.append(element_dict["effect"])

        # 5. Style
        style_dict = STYLE_PROMPTS[spec.style]
        components["style"] = style_dict["core"]
        prompt_parts.append(style_dict["core"])
        prompt_parts.append(style_dict["technique"])

        # 6. Layout
        layout_str = LAYOUT_PROMPTS[spec.traits.layout]
        components["layout"] = layout_str
        prompt_parts.append(layout_str)

        # 7. Special effect
        if spec.traits.effect != CardEffect.NONE:
            effect_str = EFFECT_PROMPTS[spec.traits.effect]
            components["effect"] = effect_str
            prompt_parts.append(effect_str)

        # 8. Visual features
        features = []
        if spec.traits.has_gem_inlay:
            features.append("gem-encrusted frame")
        if spec.traits.has_metallic_border:
            features.append("metallic border")
        if spec.traits.has_glow_effect:
            features.append("glowing aura")
        if spec.traits.has_particle_effects:
            features.append("magical particles")

        if features:
            features_str = ", ".join(features)
            components["features"] = features_str
            prompt_parts.append(features_str)

        # 9. Technical prompts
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
                "card_type": spec.traits.card_type.value,
                "frame": spec.traits.frame.value,
                "element": spec.traits.element.value,
                "style": spec.style.value,
                "layout": spec.traits.layout.value,
                "effect": spec.traits.effect.value,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: CardSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "noisy",
            # Unwanted elements
            "watermark", "signature", "logo",
            # Text issues
            "readable text", "card text", "game rules text",
            # Composition
            "cropped", "cut off", "partial figure",
            # Card-specific
            "real photo", "screenshot", "game screenshot",
            "UI elements", "mana symbols", "card numbers",
        ]

        # Style-specific negatives
        if spec.style == CardStyle.ANIME:
            negatives.extend(["realistic", "photographic", "western art"])
        elif spec.style == CardStyle.REALISTIC:
            negatives.extend(["cartoon", "anime", "stylized"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.CARD, CardSpec)
register_composer(ArtifactType.CARD, CardComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_card_prompt(
    seed: str,
    intention: str = "",
    card_type: Optional[CardType] = None,
    frame: Optional[CardFrame] = None,
    element: Optional[CardElement] = None,
    style: Optional[CardStyle] = None,
    layout: Optional[CardLayout] = None,
    effect: Optional[CardEffect] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate a card prompt from a seed.

    Example:
        >>> result = compose_card_prompt("dragon_card", card_type=CardType.CREATURE, element=CardElement.FIRE)
        >>> print(result.prompt)
    """
    spec = CardSpec.from_seed(
        seed=seed,
        intention=intention,
        card_type=card_type,
        frame=frame,
        element=element,
        style=style,
        layout=layout,
        effect=effect,
    )
    composer = CardComposer()
    return composer.compose(spec)
