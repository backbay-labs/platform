"""
Portrait Art Type

Character portraits and avatars with seed-driven generation.
Supports species, expression, costume/role, and aesthetic variations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# PORTRAIT ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class PortraitSpecies(str, Enum):
    """Species/race of the portrait subject."""

    HUMAN = "human"
    ELF = "elf"
    DWARF = "dwarf"
    ORC = "orc"
    DEMON = "demon"
    ANGEL = "angel"
    UNDEAD = "undead"
    AUTOMATON = "automaton"  # Techno-gothic construct
    FAE = "fae"
    DRAGONKIN = "dragonkin"


class PortraitGender(str, Enum):
    """Gender presentation."""

    MASCULINE = "masculine"
    FEMININE = "feminine"
    ANDROGYNOUS = "androgynous"


class PortraitAge(str, Enum):
    """Age category."""

    YOUNG = "young"
    ADULT = "adult"
    ELDER = "elder"
    AGELESS = "ageless"  # For immortal/supernatural beings


class PortraitExpression(str, Enum):
    """Facial expression/mood."""

    NEUTRAL = "neutral"
    FIERCE = "fierce"
    SERENE = "serene"
    MISCHIEVOUS = "mischievous"
    STERN = "stern"
    WISE = "wise"
    MELANCHOLIC = "melancholic"
    ENIGMATIC = "enigmatic"


class PortraitRole(str, Enum):
    """Character archetype/costume."""

    WARRIOR = "warrior"
    MAGE = "mage"
    ROGUE = "rogue"
    PRIEST = "priest"
    NOBLE = "noble"
    PEASANT = "peasant"
    MERCHANT = "merchant"
    SCHOLAR = "scholar"
    ARTIFICER = "artificer"  # Techno-gothic craftsman
    INQUISITOR = "inquisitor"
    NECROMANCER = "necromancer"
    PALADIN = "paladin"


class PortraitStyle(str, Enum):
    """Art style for the portrait."""

    REALISTIC = "realistic"
    PAINTERLY = "painterly"
    GRAPHIC = "graphic"
    ETHEREAL = "ethereal"


class PortraitPalette(str, Enum):
    """Color palette."""

    WARM = "warm"  # Golds, reds, oranges
    COOL = "cool"  # Blues, silvers, teals
    DRAMATIC = "dramatic"  # High contrast, deep shadows
    ETHEREAL = "ethereal"  # Soft glows, pastels
    DARK = "dark"  # Deep blacks, muted colors
    GOLDEN = "golden"  # Holy light, divine radiance


# ═══════════════════════════════════════════════════════════════════════════════
# PORTRAIT TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class PortraitTraits:
    """Detected traits of a portrait."""

    species: PortraitSpecies = PortraitSpecies.HUMAN
    gender: PortraitGender = PortraitGender.ANDROGYNOUS
    age: PortraitAge = PortraitAge.ADULT
    expression: PortraitExpression = PortraitExpression.NEUTRAL
    role: PortraitRole = PortraitRole.WARRIOR

    # Special features
    has_scars: bool = False
    has_tattoos: bool = False
    has_glowing_eyes: bool = False
    has_halo: bool = False
    has_horns: bool = False
    has_pointed_ears: bool = False
    has_crown: bool = False
    has_mask: bool = False

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        # Core traits
        descriptions.append(self.species.value.title())
        descriptions.append(self.gender.value.title())
        descriptions.append(f"{self.age.value.title()} Age")
        descriptions.append(f"{self.expression.value.title()} Expression")
        descriptions.append(f"{self.role.value.title()} Role")

        # Special features
        if self.has_scars:
            descriptions.append("Battle Scars")
        if self.has_tattoos:
            descriptions.append("Ritual Tattoos")
        if self.has_glowing_eyes:
            descriptions.append("Glowing Eyes")
        if self.has_halo:
            descriptions.append("Divine Halo")
        if self.has_horns:
            descriptions.append("Horns")
        if self.has_pointed_ears:
            descriptions.append("Pointed Ears")
        if self.has_crown:
            descriptions.append("Crown")
        if self.has_mask:
            descriptions.append("Masked")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# PORTRAIT SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class PortraitSpec(ArtSpec):
    """
    Complete portrait specification.

    All fields are deterministically derived from the seed.
    """

    style: PortraitStyle = PortraitStyle.PAINTERLY
    palette: PortraitPalette = PortraitPalette.DRAMATIC
    traits: PortraitTraits = field(default_factory=PortraitTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.PORTRAIT

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        species: Optional[PortraitSpecies] = None,
        gender: Optional[PortraitGender] = None,
        age: Optional[PortraitAge] = None,
        expression: Optional[PortraitExpression] = None,
        role: Optional[PortraitRole] = None,
        style: Optional[PortraitStyle] = None,
        palette: Optional[PortraitPalette] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "PortraitSpec":
        """Generate a complete portrait spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if species is None:
            species = rng.pick(list(PortraitSpecies))
        if gender is None:
            gender = rng.pick(list(PortraitGender))
        if age is None:
            age = rng.pick(list(PortraitAge))
        if expression is None:
            expression = rng.pick(list(PortraitExpression))
        if role is None:
            role = rng.pick(list(PortraitRole))
        if style is None:
            style = rng.pick(list(PortraitStyle))
        if palette is None:
            palette = rng.pick(list(PortraitPalette))
        if complexity is None:
            complexity = rng.int(3, 8)

        # Generate traits
        traits = cls._generate_traits(seed, species, gender, age, expression, role, complexity)

        # Calculate rarity
        rarity = cls._calculate_rarity(traits)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.PORTRAIT,
            intention=intention,
            complexity=complexity,
            style=style,
            palette=palette,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _generate_traits(
        seed: str,
        species: PortraitSpecies,
        gender: PortraitGender,
        age: PortraitAge,
        expression: PortraitExpression,
        role: PortraitRole,
        complexity: int,
    ) -> PortraitTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Species-based features
        has_pointed_ears = species in [PortraitSpecies.ELF, PortraitSpecies.FAE] or (
            species == PortraitSpecies.DEMON and rng.bool(0.5)
        )
        has_horns = species in [PortraitSpecies.DEMON, PortraitSpecies.DRAGONKIN] or rng.bool(0.05)
        has_glowing_eyes = species in [
            PortraitSpecies.DEMON,
            PortraitSpecies.ANGEL,
            PortraitSpecies.UNDEAD,
            PortraitSpecies.AUTOMATON,
        ] or rng.bool(0.1)
        has_halo = species == PortraitSpecies.ANGEL or (
            role == PortraitRole.PALADIN and rng.bool(0.3)
        )

        # Role-based features
        has_scars = role in [PortraitRole.WARRIOR, PortraitRole.ROGUE] and rng.bool(0.4)
        has_tattoos = role in [PortraitRole.MAGE, PortraitRole.NECROMANCER] and rng.bool(0.3)
        has_crown = role == PortraitRole.NOBLE and rng.bool(0.4)
        has_mask = role in [PortraitRole.ROGUE, PortraitRole.INQUISITOR] and rng.bool(0.25)

        # Complexity adds more features
        if complexity >= 7:
            if rng.bool(0.2):
                has_tattoos = True
            if rng.bool(0.15):
                has_scars = True

        return PortraitTraits(
            species=species,
            gender=gender,
            age=age,
            expression=expression,
            role=role,
            has_scars=has_scars,
            has_tattoos=has_tattoos,
            has_glowing_eyes=has_glowing_eyes,
            has_halo=has_halo,
            has_horns=has_horns,
            has_pointed_ears=has_pointed_ears,
            has_crown=has_crown,
            has_mask=has_mask,
        )

    @staticmethod
    def _calculate_rarity(traits: PortraitTraits) -> RarityTier:
        """Calculate rarity tier from traits."""
        score = 0.0

        # Rare species
        if traits.species in [PortraitSpecies.ANGEL, PortraitSpecies.DEMON, PortraitSpecies.DRAGONKIN]:
            score += 2
        elif traits.species in [PortraitSpecies.AUTOMATON, PortraitSpecies.FAE, PortraitSpecies.UNDEAD]:
            score += 1.5
        elif traits.species in [PortraitSpecies.ELF, PortraitSpecies.ORC, PortraitSpecies.DWARF]:
            score += 0.5

        # Special features
        if traits.has_glowing_eyes:
            score += 1
        if traits.has_halo:
            score += 1.5
        if traits.has_horns:
            score += 1
        if traits.has_crown:
            score += 1
        if traits.has_tattoos:
            score += 0.5
        if traits.has_scars:
            score += 0.5
        if traits.has_mask:
            score += 0.5

        # Determine tier
        if traits.has_halo and traits.has_glowing_eyes and traits.species == PortraitSpecies.ANGEL:
            return RarityTier.MYTHIC

        if score >= 5:
            return RarityTier.LEGENDARY
        if score >= 3.5:
            return RarityTier.RARE
        if score >= 2:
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
            "species": self.traits.species.value,
            "gender": self.traits.gender.value,
            "age": self.traits.age.value,
            "expression": self.traits.expression.value,
            "role": self.traits.role.value,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_PORTRAIT_AESTHETIC = [
    "fantasy character portrait",
    "detailed character portrait",
    "epic fantasy portrait",
    "dark fantasy character art",
]

SPECIES_PROMPTS: Dict[PortraitSpecies, Dict[str, List[str]]] = {
    PortraitSpecies.HUMAN: {
        "core": ["human character", "human portrait", "mortal hero"],
        "details": ["weathered skin", "determined features", "noble bearing"],
    },
    PortraitSpecies.ELF: {
        "core": ["elven character", "high elf portrait", "ethereal elven features"],
        "details": ["graceful features", "ageless beauty", "otherworldly elegance", "delicate bone structure"],
    },
    PortraitSpecies.DWARF: {
        "core": ["dwarven character", "stout dwarf portrait", "mountain dwarf"],
        "details": ["thick braided beard", "sturdy features", "deep-set eyes", "weathered stone-like skin"],
    },
    PortraitSpecies.ORC: {
        "core": ["orcish character", "orc warrior portrait", "savage orc features"],
        "details": ["tusked jaw", "battle-hardened features", "tribal markings", "powerful jawline"],
    },
    PortraitSpecies.DEMON: {
        "core": ["demonic entity", "infernal being portrait", "hellborn creature"],
        "details": ["corrupted features", "sulfurous aura", "burning veins", "obsidian skin tones"],
    },
    PortraitSpecies.ANGEL: {
        "core": ["celestial being", "angelic portrait", "divine messenger"],
        "details": ["radiant features", "perfect symmetry", "luminous skin", "otherworldly beauty"],
    },
    PortraitSpecies.UNDEAD: {
        "core": ["undead character", "revenant portrait", "deathless being"],
        "details": ["pallid complexion", "hollow eyes", "spectral glow", "decayed elegance"],
    },
    PortraitSpecies.AUTOMATON: {
        "core": ["clockwork being", "mechanical construct portrait", "techno-gothic automaton"],
        "details": ["brass filigree face", "gear mechanisms visible", "glowing core", "articulated metal features"],
    },
    PortraitSpecies.FAE: {
        "core": ["fae creature", "faerie portrait", "wild fae being"],
        "details": ["mercurial features", "inhuman beauty", "nature-touched", "shifting iridescent eyes"],
    },
    PortraitSpecies.DRAGONKIN: {
        "core": ["dragonborn character", "draconic portrait", "dragon-blooded being"],
        "details": ["scaled skin patches", "reptilian eyes", "draconic features", "ancient presence"],
    },
}

GENDER_PROMPTS: Dict[PortraitGender, str] = {
    PortraitGender.MASCULINE: "masculine features, strong jawline, broad shoulders",
    PortraitGender.FEMININE: "feminine features, elegant bone structure, graceful proportions",
    PortraitGender.ANDROGYNOUS: "androgynous features, balanced proportions, striking ambiguity",
}

AGE_PROMPTS: Dict[PortraitAge, str] = {
    PortraitAge.YOUNG: "youthful features, smooth skin, bright eyes",
    PortraitAge.ADULT: "mature features, defined character, experienced gaze",
    PortraitAge.ELDER: "aged features, wisdom lines, silver hair, weathered dignity",
    PortraitAge.AGELESS: "timeless features, eternal youth, ancient eyes",
}

EXPRESSION_PROMPTS: Dict[PortraitExpression, str] = {
    PortraitExpression.NEUTRAL: "neutral expression, calm demeanor, composed",
    PortraitExpression.FIERCE: "fierce expression, intense gaze, warrior spirit",
    PortraitExpression.SERENE: "serene expression, peaceful countenance, inner calm",
    PortraitExpression.MISCHIEVOUS: "mischievous smirk, playful eyes, cunning expression",
    PortraitExpression.STERN: "stern expression, authoritative gaze, commanding presence",
    PortraitExpression.WISE: "wise expression, knowing eyes, contemplative",
    PortraitExpression.MELANCHOLIC: "melancholic expression, sorrowful eyes, haunted beauty",
    PortraitExpression.ENIGMATIC: "enigmatic expression, mysterious smile, unreadable",
}

ROLE_PROMPTS: Dict[PortraitRole, Dict[str, str]] = {
    PortraitRole.WARRIOR: {
        "costume": "battle armor, war-worn plate, combat gear",
        "accessories": "weapon scars, military insignia, battle trophies",
    },
    PortraitRole.MAGE: {
        "costume": "arcane robes, mystical vestments, enchanted cloth",
        "accessories": "glowing runes, magical aura, arcane symbols",
    },
    PortraitRole.ROGUE: {
        "costume": "dark leather armor, hooded cloak, shadow garb",
        "accessories": "hidden daggers, lockpicks, thieves guild mark",
    },
    PortraitRole.PRIEST: {
        "costume": "holy vestments, religious robes, sacred garments",
        "accessories": "holy symbol, prayer beads, divine light",
    },
    PortraitRole.NOBLE: {
        "costume": "fine silk attire, noble regalia, aristocratic dress",
        "accessories": "family crest, jeweled accessories, signet ring",
    },
    PortraitRole.PEASANT: {
        "costume": "simple cloth garments, work-worn clothes, humble attire",
        "accessories": "calloused hands, honest face, simple charm",
    },
    PortraitRole.MERCHANT: {
        "costume": "wealthy trader garb, traveling clothes, guild colors",
        "accessories": "coin purse, trade goods, merchant seal",
    },
    PortraitRole.SCHOLAR: {
        "costume": "academic robes, ink-stained sleeves, learned attire",
        "accessories": "spectacles, quill, ancient tome",
    },
    PortraitRole.ARTIFICER: {
        "costume": "workshop apron, brass-fitted coat, inventor's gear",
        "accessories": "clockwork tools, goggles, mechanical familiar",
    },
    PortraitRole.INQUISITOR: {
        "costume": "severe black coat, official regalia, judgment robes",
        "accessories": "holy seal, chains of office, burning gaze",
    },
    PortraitRole.NECROMANCER: {
        "costume": "death-touched robes, bone-adorned vestments, shadow cloth",
        "accessories": "skull motifs, death magic aura, necrotic glow",
    },
    PortraitRole.PALADIN: {
        "costume": "shining plate armor, holy knight regalia, blessed steel",
        "accessories": "divine weapon, holy symbol, righteous aura",
    },
}

STYLE_PROMPTS: Dict[PortraitStyle, Dict[str, str]] = {
    PortraitStyle.REALISTIC: {
        "core": "highly detailed realistic portrait, photorealistic rendering",
        "technique": "precise anatomical detail, lifelike textures, natural lighting",
    },
    PortraitStyle.PAINTERLY: {
        "core": "painterly portrait, oil painting style, classical art",
        "technique": "visible brushstrokes, rich color layering, artistic interpretation",
    },
    PortraitStyle.GRAPHIC: {
        "core": "stylized graphic portrait, bold linework, dynamic composition",
        "technique": "clean lines, strong shapes, graphic novel aesthetic",
    },
    PortraitStyle.ETHEREAL: {
        "core": "ethereal portrait, dreamlike quality, soft focus",
        "technique": "glowing highlights, soft edges, magical atmosphere",
    },
}

PALETTE_PROMPTS: Dict[PortraitPalette, Dict[str, str]] = {
    PortraitPalette.WARM: {
        "colors": "warm color palette, rich golds, deep reds, amber tones",
        "mood": "inviting warmth, firelit ambiance",
    },
    PortraitPalette.COOL: {
        "colors": "cool color palette, silver blues, icy teals, moonlit hues",
        "mood": "mysterious coolness, twilight atmosphere",
    },
    PortraitPalette.DRAMATIC: {
        "colors": "dramatic lighting, deep shadows, high contrast, chiaroscuro",
        "mood": "theatrical intensity, striking presence",
    },
    PortraitPalette.ETHEREAL: {
        "colors": "soft ethereal colors, pastel glow, luminous whites",
        "mood": "otherworldly radiance, divine light",
    },
    PortraitPalette.DARK: {
        "colors": "dark color palette, deep blacks, muted earth tones",
        "mood": "ominous atmosphere, shadowed mystery",
    },
    PortraitPalette.GOLDEN: {
        "colors": "golden light, divine radiance, holy illumination",
        "mood": "sacred presence, blessed aura",
    },
}

FEATURE_PROMPTS = {
    "scars": "battle scars across face, warrior marks, combat wounds",
    "tattoos": "ritual tattoos, mystical markings, arcane ink",
    "glowing_eyes": "glowing eyes, supernatural gaze, luminous irises",
    "halo": "divine halo, holy light behind head, celestial crown",
    "horns": "curved horns, demonic protrusions, bone horns",
    "pointed_ears": "pointed elven ears, elongated ears",
    "crown": "ornate crown, royal diadem, sovereign headpiece",
    "mask": "partial face mask, mysterious covering, identity concealing",
}

TECHNICAL_PROMPTS = [
    "portrait composition",
    "head and shoulders view",
    "detailed face",
    "4K ultra detailed",
    "professional character art",
    "dark fantasy background",
]


# ═══════════════════════════════════════════════════════════════════════════════
# PORTRAIT COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class PortraitComposer(PromptComposer[PortraitSpec]):
    """
    Composes FLUX-optimized prompts from portrait specifications.
    """

    artifact_type = ArtifactType.PORTRAIT

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: PortraitSpec) -> ComposedPrompt:
        """Compose a complete prompt from a portrait specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_PORTRAIT_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Species
        species_dict = SPECIES_PROMPTS[spec.traits.species]
        species_core = rng.pick(species_dict["core"])
        species_detail = rng.pick(species_dict["details"])
        components["species"] = species_core
        prompt_parts.append(species_core)
        prompt_parts.append(species_detail)

        # 3. Gender and age
        gender_str = GENDER_PROMPTS[spec.traits.gender]
        age_str = AGE_PROMPTS[spec.traits.age]
        components["gender"] = gender_str
        components["age"] = age_str
        prompt_parts.append(gender_str)
        prompt_parts.append(age_str)

        # 4. Expression
        expression_str = EXPRESSION_PROMPTS[spec.traits.expression]
        components["expression"] = expression_str
        prompt_parts.append(expression_str)

        # 5. Role/costume
        role_dict = ROLE_PROMPTS[spec.traits.role]
        components["costume"] = role_dict["costume"]
        components["accessories"] = role_dict["accessories"]
        prompt_parts.append(role_dict["costume"])
        prompt_parts.append(role_dict["accessories"])

        # 6. Style
        style_dict = STYLE_PROMPTS[spec.style]
        components["style"] = style_dict["core"]
        prompt_parts.append(style_dict["core"])
        prompt_parts.append(style_dict["technique"])

        # 7. Palette
        palette_dict = PALETTE_PROMPTS[spec.palette]
        components["palette"] = palette_dict["colors"]
        prompt_parts.append(palette_dict["colors"])
        prompt_parts.append(palette_dict["mood"])

        # 8. Special features
        feature_parts = []
        if spec.traits.has_scars:
            feature_parts.append(FEATURE_PROMPTS["scars"])
        if spec.traits.has_tattoos:
            feature_parts.append(FEATURE_PROMPTS["tattoos"])
        if spec.traits.has_glowing_eyes:
            feature_parts.append(FEATURE_PROMPTS["glowing_eyes"])
        if spec.traits.has_halo:
            feature_parts.append(FEATURE_PROMPTS["halo"])
        if spec.traits.has_horns:
            feature_parts.append(FEATURE_PROMPTS["horns"])
        if spec.traits.has_pointed_ears:
            feature_parts.append(FEATURE_PROMPTS["pointed_ears"])
        if spec.traits.has_crown:
            feature_parts.append(FEATURE_PROMPTS["crown"])
        if spec.traits.has_mask:
            feature_parts.append(FEATURE_PROMPTS["mask"])

        if feature_parts:
            features_str = ", ".join(feature_parts)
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
                "species": spec.traits.species.value,
                "gender": spec.traits.gender.value,
                "age": spec.traits.age.value,
                "expression": spec.traits.expression.value,
                "role": spec.traits.role.value,
                "style": spec.style.value,
                "palette": spec.palette.value,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: PortraitSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "pixelated", "noisy",
            # Unwanted elements
            "text", "watermark", "signature", "logo",
            # Wrong style
            "anime", "cartoon", "chibi", "manga",
            # Anatomical issues
            "deformed", "mutated", "extra limbs", "bad anatomy", "disfigured",
            # Composition
            "cropped face", "cut off", "out of frame",
            # Background
            "busy background", "cluttered",
        ]

        # Style-specific negatives
        if spec.style == PortraitStyle.REALISTIC:
            negatives.extend(["stylized", "painterly", "abstract"])
        elif spec.style == PortraitStyle.GRAPHIC:
            negatives.extend(["realistic", "photorealistic", "3d render"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.PORTRAIT, PortraitSpec)
register_composer(ArtifactType.PORTRAIT, PortraitComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_portrait_prompt(
    seed: str,
    intention: str = "",
    species: Optional[PortraitSpecies] = None,
    gender: Optional[PortraitGender] = None,
    role: Optional[PortraitRole] = None,
    style: Optional[PortraitStyle] = None,
    palette: Optional[PortraitPalette] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate a portrait prompt from a seed.

    Example:
        >>> result = compose_portrait_prompt("hero123", species=PortraitSpecies.ELF)
        >>> print(result.prompt)
    """
    spec = PortraitSpec.from_seed(
        seed=seed,
        intention=intention,
        species=species,
        gender=gender,
        role=role,
        style=style,
        palette=palette,
    )
    composer = PortraitComposer()
    return composer.compose(spec)
