"""
Banner Art Type

Heraldic banners, faction emblems, crests, flags, and standards.
Seed-driven generation with shape, division, charge, and color variations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# BANNER ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class BannerShape(str, Enum):
    """Physical shape of the banner."""

    RECTANGULAR = "rectangular"  # Standard flag
    POINTED = "pointed"  # Pennon, tapered point
    SWALLOWTAIL = "swallowtail"  # Forked end
    PENNANT = "pennant"  # Triangular
    GONFALON = "gonfalon"  # Hanging banner with tails
    SHIELD = "shield"  # Shield-shaped coat of arms
    ROUND = "round"  # Circular emblem
    ORIFLAMME = "oriflamme"  # Medieval war banner with flames


class BannerDivision(str, Enum):
    """Heraldic field division."""

    PLAIN = "plain"  # Solid field
    HALVED = "halved"  # Per pale (vertical split)
    QUARTERED = "quartered"  # Four sections
    PARTY = "party"  # Per fess (horizontal split)
    BEND = "bend"  # Diagonal stripe
    SALTIRE = "saltire"  # X-shaped cross
    CHEVRON = "chevron"  # V-shape
    CHIEF = "chief"  # Top band
    PALE = "pale"  # Vertical stripe
    CROSS = "cross"  # Plus-shaped cross
    GYRONNY = "gyronny"  # Radiating triangles
    BARRY = "barry"  # Horizontal stripes


class BannerCharge(str, Enum):
    """Central emblem/charge on the banner."""

    # Animals
    LION = "lion"
    EAGLE = "eagle"
    DRAGON = "dragon"
    GRIFFIN = "griffin"
    UNICORN = "unicorn"
    WOLF = "wolf"
    BEAR = "bear"
    STAG = "stag"
    SERPENT = "serpent"
    PHOENIX = "phoenix"
    RAVEN = "raven"
    BOAR = "boar"

    # Symbols
    CROWN = "crown"
    SWORD = "sword"
    CROSSED_SWORDS = "crossed_swords"
    AXE = "axe"
    HAMMER = "hammer"
    SHIELD = "shield"
    TOWER = "tower"
    CASTLE = "castle"
    KEY = "key"
    ANCHOR = "anchor"

    # Nature
    TREE = "tree"
    ROSE = "rose"
    LILY = "lily"
    OAK = "oak"
    THISTLE = "thistle"
    STAR = "star"
    SUN = "sun"
    MOON = "moon"
    MOUNTAIN = "mountain"

    # Geometric
    CROSS = "cross"
    FLEUR_DE_LIS = "fleur_de_lis"
    TREFOIL = "trefoil"
    SKULL = "skull"
    WINGS = "wings"


class BannerTincture(str, Enum):
    """Heraldic color (tincture)."""

    # Metals
    OR = "or"  # Gold
    ARGENT = "argent"  # Silver/White

    # Colors
    GULES = "gules"  # Red
    AZURE = "azure"  # Blue
    SABLE = "sable"  # Black
    VERT = "vert"  # Green
    PURPURE = "purpure"  # Purple

    # Stains (less common)
    MURREY = "murrey"  # Mulberry/maroon
    SANGUINE = "sanguine"  # Blood red
    TENNE = "tenne"  # Orange-brown

    # Furs (patterns)
    ERMINE = "ermine"  # White with black spots
    VAIR = "vair"  # Blue and white pattern


class BannerStyle(str, Enum):
    """Visual rendering style."""

    HERALDIC = "heraldic"  # Traditional flat heraldry
    MEDIEVAL = "medieval"  # Worn, fabric texture
    FANTASY = "fantasy"  # Magical, glowing elements
    MILITARY = "military"  # Regimental, precise
    NOBLE = "noble"  # Ornate, luxurious
    ANCIENT = "ancient"  # Weathered, historical
    DARK = "dark"  # Gothic, ominous


class BannerMood(str, Enum):
    """Emotional tone of the banner."""

    NOBLE = "noble"
    FIERCE = "fierce"
    HOLY = "holy"
    DARK = "dark"
    REGAL = "regal"
    MARTIAL = "martial"
    MYSTICAL = "mystical"
    SAVAGE = "savage"


# ═══════════════════════════════════════════════════════════════════════════════
# BANNER TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class BannerTraits:
    """Detected traits of a banner."""

    shape: BannerShape = BannerShape.RECTANGULAR
    division: BannerDivision = BannerDivision.PLAIN
    charge: BannerCharge = BannerCharge.LION

    # Colors
    primary_tincture: BannerTincture = BannerTincture.GULES
    secondary_tincture: BannerTincture = BannerTincture.OR

    # Decorations
    has_border: bool = False
    has_fringe: bool = False
    has_tassels: bool = False
    has_motto_scroll: bool = False
    has_supporters: bool = False  # Flanking figures
    has_crest: bool = False  # Above shield

    # Complexity
    charge_count: int = 1  # Number of charges
    is_counterchanged: bool = False  # Colors swap across division

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        descriptions.append(f"{self.shape.value.title()} Banner")
        descriptions.append(f"{self.division.value.title()} Division")
        descriptions.append(f"{self.charge.value.replace('_', ' ').title()} Charge")

        if self.has_border:
            descriptions.append("Bordered")
        if self.has_fringe:
            descriptions.append("Fringed")
        if self.has_supporters:
            descriptions.append("With Supporters")
        if self.has_crest:
            descriptions.append("With Crest")
        if self.is_counterchanged:
            descriptions.append("Counterchanged")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# BANNER SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class BannerSpec(ArtSpec):
    """
    Complete banner specification.

    All fields are deterministically derived from the seed.
    """

    style: BannerStyle = BannerStyle.HERALDIC
    mood: BannerMood = BannerMood.NOBLE
    traits: BannerTraits = field(default_factory=BannerTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.BANNER

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        shape: Optional[BannerShape] = None,
        division: Optional[BannerDivision] = None,
        charge: Optional[BannerCharge] = None,
        primary_tincture: Optional[BannerTincture] = None,
        secondary_tincture: Optional[BannerTincture] = None,
        style: Optional[BannerStyle] = None,
        mood: Optional[BannerMood] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "BannerSpec":
        """Generate a complete banner spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if shape is None:
            shape = rng.pick(list(BannerShape))
        if division is None:
            division = rng.pick(list(BannerDivision))
        if charge is None:
            charge = rng.pick(list(BannerCharge))
        if primary_tincture is None:
            primary_tincture = cls._pick_tincture(rng, is_primary=True)
        if secondary_tincture is None:
            secondary_tincture = cls._pick_contrasting_tincture(primary_tincture, rng)
        if style is None:
            style = rng.pick(list(BannerStyle))
        if mood is None:
            mood = cls._derive_mood(charge, style, rng)
        if complexity is None:
            complexity = rng.int(3, 9)

        # Generate traits
        traits = cls._generate_traits(
            seed, shape, division, charge, primary_tincture, secondary_tincture, complexity
        )

        # Calculate rarity
        rarity = cls._calculate_rarity(traits, style, complexity)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.BANNER,
            intention=intention,
            complexity=complexity,
            style=style,
            mood=mood,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _pick_tincture(rng: PRNG, is_primary: bool) -> BannerTincture:
        """Pick a tincture with proper heraldic weighting."""
        # Common tinctures weighted higher
        weights = [
            (BannerTincture.GULES, 20),
            (BannerTincture.AZURE, 20),
            (BannerTincture.SABLE, 15),
            (BannerTincture.VERT, 12),
            (BannerTincture.OR, 18),
            (BannerTincture.ARGENT, 18),
            (BannerTincture.PURPURE, 8),
            (BannerTincture.MURREY, 3),
            (BannerTincture.SANGUINE, 3),
            (BannerTincture.TENNE, 3),
            (BannerTincture.ERMINE, 5),
            (BannerTincture.VAIR, 5),
        ]
        return rng.pick_weighted(weights)

    @staticmethod
    def _pick_contrasting_tincture(
        primary: BannerTincture, rng: PRNG
    ) -> BannerTincture:
        """Pick a contrasting tincture following rule of tincture."""
        metals = [BannerTincture.OR, BannerTincture.ARGENT]
        colors = [
            BannerTincture.GULES,
            BannerTincture.AZURE,
            BannerTincture.SABLE,
            BannerTincture.VERT,
            BannerTincture.PURPURE,
        ]

        # Rule of tincture: metal on color or color on metal
        if primary in metals:
            return rng.pick(colors)
        elif primary in colors:
            return rng.pick(metals)
        else:
            # Furs and stains can go with anything
            return rng.pick(metals + colors)

    @staticmethod
    def _derive_mood(
        charge: BannerCharge, style: BannerStyle, rng: PRNG
    ) -> BannerMood:
        """Derive mood from charge and style."""
        charge_moods = {
            BannerCharge.LION: [BannerMood.NOBLE, BannerMood.FIERCE, BannerMood.REGAL],
            BannerCharge.EAGLE: [BannerMood.NOBLE, BannerMood.REGAL, BannerMood.MARTIAL],
            BannerCharge.DRAGON: [BannerMood.FIERCE, BannerMood.MYSTICAL, BannerMood.DARK],
            BannerCharge.GRIFFIN: [BannerMood.NOBLE, BannerMood.MYSTICAL, BannerMood.FIERCE],
            BannerCharge.UNICORN: [BannerMood.HOLY, BannerMood.NOBLE, BannerMood.MYSTICAL],
            BannerCharge.WOLF: [BannerMood.FIERCE, BannerMood.SAVAGE, BannerMood.MARTIAL],
            BannerCharge.SKULL: [BannerMood.DARK, BannerMood.FIERCE, BannerMood.SAVAGE],
            BannerCharge.PHOENIX: [BannerMood.MYSTICAL, BannerMood.HOLY, BannerMood.NOBLE],
            BannerCharge.CROWN: [BannerMood.REGAL, BannerMood.NOBLE],
            BannerCharge.CROSSED_SWORDS: [BannerMood.MARTIAL, BannerMood.FIERCE],
            BannerCharge.ROSE: [BannerMood.NOBLE, BannerMood.HOLY],
            BannerCharge.SUN: [BannerMood.HOLY, BannerMood.REGAL, BannerMood.NOBLE],
        }

        if charge in charge_moods:
            return rng.pick(charge_moods[charge])

        # Style-based fallback
        style_moods = {
            BannerStyle.DARK: [BannerMood.DARK, BannerMood.FIERCE],
            BannerStyle.FANTASY: [BannerMood.MYSTICAL, BannerMood.NOBLE],
            BannerStyle.MILITARY: [BannerMood.MARTIAL, BannerMood.FIERCE],
            BannerStyle.NOBLE: [BannerMood.NOBLE, BannerMood.REGAL],
            BannerStyle.ANCIENT: [BannerMood.MYSTICAL, BannerMood.NOBLE],
        }

        if style in style_moods:
            return rng.pick(style_moods[style])

        return rng.pick(list(BannerMood))

    @staticmethod
    def _generate_traits(
        seed: str,
        shape: BannerShape,
        division: BannerDivision,
        charge: BannerCharge,
        primary_tincture: BannerTincture,
        secondary_tincture: BannerTincture,
        complexity: int,
    ) -> BannerTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Decorations based on complexity
        has_border = complexity >= 4 and rng.bool(0.4)
        has_fringe = complexity >= 5 and rng.bool(0.3)
        has_tassels = shape in [BannerShape.GONFALON, BannerShape.RECTANGULAR] and rng.bool(0.25)
        has_motto_scroll = complexity >= 6 and rng.bool(0.3)
        has_supporters = complexity >= 7 and shape == BannerShape.SHIELD and rng.bool(0.4)
        has_crest = complexity >= 7 and shape == BannerShape.SHIELD and rng.bool(0.35)

        # Charge count
        charge_count = 1
        if complexity >= 5 and rng.bool(0.3):
            charge_count = 3  # Heraldic three
        elif complexity >= 6 and rng.bool(0.2):
            charge_count = 2

        # Counterchanged (colors swap across division)
        is_counterchanged = division != BannerDivision.PLAIN and rng.bool(0.15)

        return BannerTraits(
            shape=shape,
            division=division,
            charge=charge,
            primary_tincture=primary_tincture,
            secondary_tincture=secondary_tincture,
            has_border=has_border,
            has_fringe=has_fringe,
            has_tassels=has_tassels,
            has_motto_scroll=has_motto_scroll,
            has_supporters=has_supporters,
            has_crest=has_crest,
            charge_count=charge_count,
            is_counterchanged=is_counterchanged,
        )

    @staticmethod
    def _calculate_rarity(
        traits: BannerTraits, style: BannerStyle, complexity: int
    ) -> RarityTier:
        """Calculate rarity tier from traits and style."""
        score = 0.0

        # Complexity adds rarity
        score += complexity / 3.0

        # Exotic charges
        exotic_charges = {
            BannerCharge.DRAGON: 2,
            BannerCharge.PHOENIX: 2,
            BannerCharge.GRIFFIN: 1.5,
            BannerCharge.UNICORN: 1.5,
            BannerCharge.SERPENT: 1,
        }
        score += exotic_charges.get(traits.charge, 0)

        # Rare tinctures
        rare_tinctures = [
            BannerTincture.ERMINE,
            BannerTincture.VAIR,
            BannerTincture.PURPURE,
        ]
        if traits.primary_tincture in rare_tinctures:
            score += 1
        if traits.secondary_tincture in rare_tinctures:
            score += 0.5

        # Complex features
        if traits.has_supporters:
            score += 1.5
        if traits.has_crest:
            score += 1
        if traits.is_counterchanged:
            score += 0.5
        if traits.charge_count > 1:
            score += 0.5

        # Fantasy/Dark styles
        if style in [BannerStyle.FANTASY, BannerStyle.DARK]:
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
            "mood": self.mood.value,
            "shape": self.traits.shape.value,
            "division": self.traits.division.value,
            "charge": self.traits.charge.value,
            "primary_tincture": self.traits.primary_tincture.value,
            "secondary_tincture": self.traits.secondary_tincture.value,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_BANNER_AESTHETIC = [
    "heraldic banner",
    "medieval banner",
    "coat of arms",
    "royal standard",
    "faction banner",
    "war banner",
]

SHAPE_PROMPTS: Dict[BannerShape, str] = {
    BannerShape.RECTANGULAR: "rectangular banner, standard flag shape, fabric banner",
    BannerShape.POINTED: "pointed pennon banner, tapered end, medieval pennon",
    BannerShape.SWALLOWTAIL: "swallowtail banner, forked end, double-pointed tail",
    BannerShape.PENNANT: "triangular pennant, tapered flag, pointed banner",
    BannerShape.GONFALON: "gonfalon banner, hanging banner with tails, processional standard",
    BannerShape.SHIELD: "shield-shaped coat of arms, heraldic shield, escutcheon",
    BannerShape.ROUND: "circular emblem, round seal, medallion design",
    BannerShape.ORIFLAMME: "oriflamme war banner, flame-shaped tails, sacred battle standard",
}

DIVISION_PROMPTS: Dict[BannerDivision, str] = {
    BannerDivision.PLAIN: "solid field, undivided background",
    BannerDivision.HALVED: "per pale division, vertically split field, two-tone vertical",
    BannerDivision.QUARTERED: "quartered field, four sections, quadrants",
    BannerDivision.PARTY: "per fess division, horizontally split, two-tone horizontal",
    BannerDivision.BEND: "bend division, diagonal stripe, slanted band",
    BannerDivision.SALTIRE: "saltire division, X-shaped cross, diagonal cross",
    BannerDivision.CHEVRON: "chevron division, V-shaped band, inverted V",
    BannerDivision.CHIEF: "chief division, top band, upper section",
    BannerDivision.PALE: "pale division, vertical stripe, central band",
    BannerDivision.CROSS: "cross division, plus-shaped cross, quartered by cross",
    BannerDivision.GYRONNY: "gyronny division, radiating triangles, pinwheel pattern",
    BannerDivision.BARRY: "barry division, horizontal stripes, banded",
}

CHARGE_PROMPTS: Dict[BannerCharge, Dict[str, List[str]]] = {
    # Animals
    BannerCharge.LION: {
        "subject": ["heraldic lion", "lion rampant", "royal lion"],
        "details": ["fierce pose", "claws extended", "majestic mane", "powerful stance"],
    },
    BannerCharge.EAGLE: {
        "subject": ["heraldic eagle", "eagle displayed", "imperial eagle"],
        "details": ["spread wings", "fierce gaze", "talons extended", "noble bearing"],
    },
    BannerCharge.DRAGON: {
        "subject": ["heraldic dragon", "dragon rampant", "wyvern"],
        "details": ["fearsome pose", "wings spread", "breathing fire", "serpentine body"],
    },
    BannerCharge.GRIFFIN: {
        "subject": ["heraldic griffin", "griffin segreant", "gryphon"],
        "details": ["eagle head", "lion body", "powerful wings", "fierce talons"],
    },
    BannerCharge.UNICORN: {
        "subject": ["heraldic unicorn", "unicorn rampant"],
        "details": ["spiral horn", "noble stance", "flowing mane", "pure white"],
    },
    BannerCharge.WOLF: {
        "subject": ["heraldic wolf", "wolf rampant", "wolf passant"],
        "details": ["fierce snarl", "sharp fangs", "wild stance", "predatory pose"],
    },
    BannerCharge.BEAR: {
        "subject": ["heraldic bear", "bear rampant"],
        "details": ["powerful stance", "raised claws", "fierce expression", "muscular form"],
    },
    BannerCharge.STAG: {
        "subject": ["heraldic stag", "stag lodged", "hart"],
        "details": ["branching antlers", "noble bearing", "proud stance", "majestic"],
    },
    BannerCharge.SERPENT: {
        "subject": ["heraldic serpent", "coiled serpent", "snake"],
        "details": ["coiled form", "forked tongue", "scaled body", "sinuous pose"],
    },
    BannerCharge.PHOENIX: {
        "subject": ["heraldic phoenix", "phoenix rising"],
        "details": ["rising from flames", "spread wings", "fiery plumage", "reborn glory"],
    },
    BannerCharge.RAVEN: {
        "subject": ["heraldic raven", "raven displayed", "crow"],
        "details": ["black feathers", "sharp beak", "intelligent gaze", "dark wings"],
    },
    BannerCharge.BOAR: {
        "subject": ["heraldic boar", "boar passant", "wild boar"],
        "details": ["tusked", "bristled", "fierce stance", "savage power"],
    },
    # Symbols
    BannerCharge.CROWN: {
        "subject": ["royal crown", "heraldic crown", "coronet"],
        "details": ["jeweled", "golden", "regal symbol", "points and arches"],
    },
    BannerCharge.SWORD: {
        "subject": ["heraldic sword", "sword erect", "blade"],
        "details": ["upright blade", "crossguard", "noble weapon", "sharp steel"],
    },
    BannerCharge.CROSSED_SWORDS: {
        "subject": ["crossed swords", "swords in saltire"],
        "details": ["X formation", "martial symbol", "battle ready", "dual blades"],
    },
    BannerCharge.AXE: {
        "subject": ["heraldic axe", "battle axe", "pole axe"],
        "details": ["broad blade", "war weapon", "fearsome edge", "warrior symbol"],
    },
    BannerCharge.HAMMER: {
        "subject": ["heraldic hammer", "war hammer", "forge hammer"],
        "details": ["heavy head", "crafted metal", "symbol of strength", "smith's tool"],
    },
    BannerCharge.SHIELD: {
        "subject": ["heraldic shield", "escutcheon inescutcheon"],
        "details": ["protective symbol", "nested shield", "defensive emblem"],
    },
    BannerCharge.TOWER: {
        "subject": ["heraldic tower", "castle tower", "turret"],
        "details": ["stone fortress", "crenellated", "defensive structure", "stronghold"],
    },
    BannerCharge.CASTLE: {
        "subject": ["heraldic castle", "fortress", "keep"],
        "details": ["twin towers", "gatehouse", "fortified walls", "stone stronghold"],
    },
    BannerCharge.KEY: {
        "subject": ["heraldic key", "crossed keys", "ornate key"],
        "details": ["intricate design", "symbol of authority", "ward pattern", "golden key"],
    },
    BannerCharge.ANCHOR: {
        "subject": ["heraldic anchor", "naval anchor"],
        "details": ["maritime symbol", "fouled with rope", "nautical emblem", "steadfast"],
    },
    # Nature
    BannerCharge.TREE: {
        "subject": ["heraldic tree", "oak tree", "tree eradicated"],
        "details": ["spreading branches", "deep roots", "symbol of strength", "ancient tree"],
    },
    BannerCharge.ROSE: {
        "subject": ["heraldic rose", "Tudor rose", "rose proper"],
        "details": ["five petals", "seeded center", "noble flower", "classic design"],
    },
    BannerCharge.LILY: {
        "subject": ["heraldic lily", "fleur-de-lis", "lily flower"],
        "details": ["three petals", "royal symbol", "elegant form", "French lily"],
    },
    BannerCharge.OAK: {
        "subject": ["oak leaves", "acorn and oak", "oak branch"],
        "details": ["lobed leaves", "acorns", "symbol of strength", "English oak"],
    },
    BannerCharge.THISTLE: {
        "subject": ["heraldic thistle", "Scottish thistle"],
        "details": ["spiny leaves", "purple flower", "Scottish symbol", "defensive plant"],
    },
    BannerCharge.STAR: {
        "subject": ["heraldic star", "mullet", "estoile"],
        "details": ["pointed rays", "celestial symbol", "guiding light", "five-pointed"],
    },
    BannerCharge.SUN: {
        "subject": ["heraldic sun", "sun in splendor", "sunburst"],
        "details": ["radiating rays", "human face", "golden orb", "glory symbol"],
    },
    BannerCharge.MOON: {
        "subject": ["heraldic moon", "crescent moon", "increscent"],
        "details": ["curved crescent", "silver orb", "night symbol", "lunar emblem"],
    },
    BannerCharge.MOUNTAIN: {
        "subject": ["heraldic mountain", "triple mount"],
        "details": ["peaked summit", "rocky form", "steadfast symbol", "elevated ground"],
    },
    # Geometric
    BannerCharge.CROSS: {
        "subject": ["heraldic cross", "Latin cross", "cross patonce"],
        "details": ["equal arms", "sacred symbol", "Christian emblem", "ornate ends"],
    },
    BannerCharge.FLEUR_DE_LIS: {
        "subject": ["fleur-de-lis", "French lily", "royal fleur"],
        "details": ["stylized lily", "three petals", "royal French symbol", "ornate design"],
    },
    BannerCharge.TREFOIL: {
        "subject": ["heraldic trefoil", "three-leaf clover", "shamrock"],
        "details": ["three lobes", "Irish symbol", "lucky charm", "natural form"],
    },
    BannerCharge.SKULL: {
        "subject": ["heraldic skull", "death's head", "memento mori"],
        "details": ["grinning teeth", "dark symbol", "mortality emblem", "fearsome"],
    },
    BannerCharge.WINGS: {
        "subject": ["heraldic wings", "angel wings", "wing conjoined"],
        "details": ["spread feathers", "heavenly symbol", "freedom emblem", "soaring form"],
    },
}

TINCTURE_PROMPTS: Dict[BannerTincture, Dict[str, str]] = {
    BannerTincture.OR: {
        "color": "gold", "description": "rich golden yellow, metallic gold, gilded",
    },
    BannerTincture.ARGENT: {
        "color": "silver", "description": "pure white, metallic silver, bright white",
    },
    BannerTincture.GULES: {
        "color": "red", "description": "deep red, blood red, crimson",
    },
    BannerTincture.AZURE: {
        "color": "blue", "description": "royal blue, deep azure, sky blue",
    },
    BannerTincture.SABLE: {
        "color": "black", "description": "jet black, dark black, ebony",
    },
    BannerTincture.VERT: {
        "color": "green", "description": "forest green, deep green, emerald",
    },
    BannerTincture.PURPURE: {
        "color": "purple", "description": "royal purple, deep violet, imperial purple",
    },
    BannerTincture.MURREY: {
        "color": "mulberry", "description": "dark mulberry, maroon, burgundy",
    },
    BannerTincture.SANGUINE: {
        "color": "blood-red", "description": "dark blood red, oxblood, deep crimson",
    },
    BannerTincture.TENNE: {
        "color": "orange-brown", "description": "tawny orange, burnt orange, russet",
    },
    BannerTincture.ERMINE: {
        "color": "ermine", "description": "white with black spots, ermine fur pattern",
    },
    BannerTincture.VAIR: {
        "color": "vair", "description": "blue and white shield pattern, fur pattern",
    },
}

STYLE_PROMPTS: Dict[BannerStyle, Dict[str, str]] = {
    BannerStyle.HERALDIC: {
        "core": "traditional heraldic style, flat colors, classic design",
        "technique": "bold outlines, proper tinctures, formal heraldry",
    },
    BannerStyle.MEDIEVAL: {
        "core": "medieval fabric banner, worn textile, authentic period",
        "technique": "fabric texture, slight wear, historical accuracy",
    },
    BannerStyle.FANTASY: {
        "core": "fantasy banner, magical elements, enchanted",
        "technique": "glowing edges, mystical aura, ethereal quality",
    },
    BannerStyle.MILITARY: {
        "core": "military standard, regimental banner, martial precision",
        "technique": "crisp design, military formality, disciplined layout",
    },
    BannerStyle.NOBLE: {
        "core": "noble house banner, luxurious, aristocratic",
        "technique": "rich materials, ornate details, regal bearing",
    },
    BannerStyle.ANCIENT: {
        "core": "ancient banner, weathered, historical artifact",
        "technique": "faded colors, aged texture, time-worn appearance",
    },
    BannerStyle.DARK: {
        "core": "dark banner, gothic style, ominous presence",
        "technique": "shadowy tones, sinister design, foreboding atmosphere",
    },
}

MOOD_PROMPTS: Dict[BannerMood, str] = {
    BannerMood.NOBLE: "noble bearing, dignified, honorable presence",
    BannerMood.FIERCE: "fierce and aggressive, battle-ready, intimidating",
    BannerMood.HOLY: "sacred and divine, blessed, religious reverence",
    BannerMood.DARK: "dark and ominous, shadowy, sinister presence",
    BannerMood.REGAL: "royal and majestic, kingly, imperial grandeur",
    BannerMood.MARTIAL: "warlike and military, battle standard, warrior spirit",
    BannerMood.MYSTICAL: "mystical and magical, arcane, otherworldly",
    BannerMood.SAVAGE: "savage and wild, untamed, primal power",
}

TECHNICAL_PROMPTS = [
    "centered composition",
    "symmetrical design",
    "clean heraldic lines",
    "professional emblem",
    "high detail",
]


# ═══════════════════════════════════════════════════════════════════════════════
# BANNER COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class BannerComposer(PromptComposer[BannerSpec]):
    """
    Composes FLUX-optimized prompts from banner specifications.
    """

    artifact_type = ArtifactType.BANNER

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: BannerSpec) -> ComposedPrompt:
        """Compose a complete prompt from a banner specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_BANNER_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Shape
        shape_str = SHAPE_PROMPTS[spec.traits.shape]
        components["shape"] = shape_str
        prompt_parts.append(shape_str)

        # 3. Division
        if spec.traits.division != BannerDivision.PLAIN:
            division_str = DIVISION_PROMPTS[spec.traits.division]
            components["division"] = division_str
            prompt_parts.append(division_str)

        # 4. Charge
        charge_dict = CHARGE_PROMPTS[spec.traits.charge]
        subject = rng.pick(charge_dict["subject"])
        detail = rng.pick(charge_dict["details"])
        components["charge"] = subject
        components["charge_detail"] = detail
        prompt_parts.append(subject)
        prompt_parts.append(detail)

        # 5. Colors
        primary = TINCTURE_PROMPTS[spec.traits.primary_tincture]
        secondary = TINCTURE_PROMPTS[spec.traits.secondary_tincture]
        color_str = f"{primary['description']} and {secondary['description']}"
        components["colors"] = color_str
        prompt_parts.append(color_str)

        # 6. Style
        style_dict = STYLE_PROMPTS[spec.style]
        components["style"] = style_dict["core"]
        prompt_parts.append(style_dict["core"])
        prompt_parts.append(style_dict["technique"])

        # 7. Mood
        mood_str = MOOD_PROMPTS[spec.mood]
        components["mood"] = mood_str
        prompt_parts.append(mood_str)

        # 8. Decorations
        decorations = []
        if spec.traits.has_border:
            decorations.append("ornate border")
        if spec.traits.has_fringe:
            decorations.append("golden fringe")
        if spec.traits.has_tassels:
            decorations.append("decorative tassels")
        if spec.traits.has_motto_scroll:
            decorations.append("motto scroll below")
        if spec.traits.has_supporters:
            decorations.append("heraldic supporters")
        if spec.traits.has_crest:
            decorations.append("crest above shield")
        if spec.traits.is_counterchanged:
            decorations.append("counterchanged colors")

        if decorations:
            deco_str = ", ".join(decorations)
            components["decorations"] = deco_str
            prompt_parts.append(deco_str)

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
                "shape": spec.traits.shape.value,
                "division": spec.traits.division.value,
                "charge": spec.traits.charge.value,
                "primary_tincture": spec.traits.primary_tincture.value,
                "secondary_tincture": spec.traits.secondary_tincture.value,
                "style": spec.style.value,
                "mood": spec.mood.value,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: BannerSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "noisy",
            # Unwanted elements
            "text", "watermark", "signature", "words",
            # Wrong style
            "realistic photo", "photograph", "3d render",
            # Composition
            "cropped", "cut off", "partial", "asymmetrical",
            # Banner-specific
            "modern design", "corporate logo", "simple clipart",
            "cartoon style", "stick figure",
        ]

        # Style-specific negatives
        if spec.style == BannerStyle.HERALDIC:
            negatives.extend(["gradients", "shadows", "3d effects"])
        elif spec.style == BannerStyle.ANCIENT:
            negatives.extend(["bright colors", "clean edges", "new looking"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.BANNER, BannerSpec)
register_composer(ArtifactType.BANNER, BannerComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_banner_prompt(
    seed: str,
    intention: str = "",
    shape: Optional[BannerShape] = None,
    division: Optional[BannerDivision] = None,
    charge: Optional[BannerCharge] = None,
    primary_tincture: Optional[BannerTincture] = None,
    secondary_tincture: Optional[BannerTincture] = None,
    style: Optional[BannerStyle] = None,
    mood: Optional[BannerMood] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate a banner prompt from a seed.

    Example:
        >>> result = compose_banner_prompt("house_stark", charge=BannerCharge.WOLF)
        >>> print(result.prompt)
    """
    spec = BannerSpec.from_seed(
        seed=seed,
        intention=intention,
        shape=shape,
        division=division,
        charge=charge,
        primary_tincture=primary_tincture,
        secondary_tincture=secondary_tincture,
        style=style,
        mood=mood,
    )
    composer = BannerComposer()
    return composer.compose(spec)
