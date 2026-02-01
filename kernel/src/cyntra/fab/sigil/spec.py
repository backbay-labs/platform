"""
Sigil Specification Types and Generation

Deterministic sigil spec generation from seeds, matching the TypeScript Baia system.
"""

from dataclasses import dataclass, field
from enum import Enum
from typing import Optional, List

try:
    from .prng import PRNG, seed_to_number
except ImportError:
    from prng import PRNG, seed_to_number


class SigilStyle(str, Enum):
    """Visual style of the sigil."""
    GOTHIC = "gothic"      # Cathedral rose windows, sacred geometry
    CIRCUIT = "circuit"    # PCB traces, digital pathways
    RUNIC = "runic"        # Nordic runes, bind-runes, angular
    ORGANIC = "organic"    # Flowing curves, Fibonacci, nature


class SigilPalette(str, Enum):
    """Color palette for the sigil."""
    GOLD = "gold"      # Sacred gold on void - #d4a84b
    STEEL = "steel"    # Cold blue steel - #4a6fa5
    MONO = "mono"      # Monochrome silver - #cccccc
    EMBER = "ember"    # Burning orange - #e85d04
    VOID = "void"      # Deep purple cosmic - #7b2cbf


class SymmetryType(str, Enum):
    """Symmetry pattern of the sigil."""
    NONE = "none"
    BILATERAL = "bilateral"   # Vertical mirror
    RADIAL4 = "radial4"       # 4-fold rotational
    RADIAL6 = "radial6"       # 6-fold rotational
    RADIAL8 = "radial8"       # 8-fold rotational
    PERFECT = "perfect"       # Perfect mandala symmetry (rare)


class SpecialElement(str, Enum):
    """Rare central elements."""
    EYE = "eye"        # All-seeing eye
    SPIRAL = "spiral"  # Golden spiral
    STAR = "star"      # Radiant star
    VOID = "void"      # Void portal/black hole
    FLAME = "flame"    # Sacred flame
    CROWN = "crown"    # Crown of light


class RarityTier(str, Enum):
    """Rarity classification."""
    COMMON = "common"
    UNCOMMON = "uncommon"
    RARE = "rare"
    LEGENDARY = "legendary"
    MYTHIC = "mythic"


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

    def trait_descriptions(self) -> List[str]:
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


@dataclass
class SigilSpec:
    """
    Complete sigil specification.

    All fields are deterministically derived from the seed.
    """
    seed: str
    intention: str
    style: SigilStyle
    complexity: int  # 1-10
    palette: SigilPalette
    traits: SigilTraits = field(default_factory=SigilTraits)
    rarity: RarityTier = RarityTier.COMMON

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        style: Optional[SigilStyle] = None,
        complexity: Optional[int] = None,
        palette: Optional[SigilPalette] = None,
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
        rng = PRNG(seed_num + 7919)  # Offset for trait randomness (matches TS)

        # Simulate geometry generation to determine trait counts
        # These are approximations based on the TypeScript geometry algorithms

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
