"""
Environment Art Type

Backgrounds, landscapes, vistas, scenic environments, and world locations.
Seed-driven generation with biome, time, weather, and mood variations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# ENVIRONMENT ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class EnvironmentBiome(str, Enum):
    """Primary biome/setting type."""

    # Natural outdoor
    FOREST = "forest"
    JUNGLE = "jungle"
    DESERT = "desert"
    TUNDRA = "tundra"
    MOUNTAINS = "mountains"
    PLAINS = "plains"
    SWAMP = "swamp"
    COAST = "coast"
    OCEAN = "ocean"
    VOLCANO = "volcano"
    CANYON = "canyon"
    CAVERN = "cavern"

    # Fantasy outdoor
    FLOATING_ISLANDS = "floating_islands"
    CRYSTAL_FIELDS = "crystal_fields"
    MUSHROOM_FOREST = "mushroom_forest"
    CORRUPTED_LANDS = "corrupted_lands"
    ETHEREAL_PLANE = "ethereal_plane"
    INFERNAL = "infernal"
    CELESTIAL = "celestial"

    # Built environments
    CITY = "city"
    VILLAGE = "village"
    CASTLE = "castle"
    RUINS = "ruins"
    DUNGEON = "dungeon"
    TEMPLE = "temple"
    LIBRARY = "library"
    THRONE_ROOM = "throne_room"
    TAVERN = "tavern"
    MARKETPLACE = "marketplace"

    # Special
    BATTLEFIELD = "battlefield"
    GRAVEYARD = "graveyard"
    UNDERWATER = "underwater"
    SPACE = "space"


class EnvironmentTime(str, Enum):
    """Time of day."""

    DAWN = "dawn"
    MORNING = "morning"
    NOON = "noon"
    AFTERNOON = "afternoon"
    DUSK = "dusk"
    EVENING = "evening"
    NIGHT = "night"
    MIDNIGHT = "midnight"


class EnvironmentWeather(str, Enum):
    """Weather conditions."""

    CLEAR = "clear"
    PARTLY_CLOUDY = "partly_cloudy"
    OVERCAST = "overcast"
    FOGGY = "foggy"
    MISTY = "misty"
    RAINY = "rainy"
    STORMY = "stormy"
    SNOWY = "snowy"
    BLIZZARD = "blizzard"
    SANDSTORM = "sandstorm"
    VOLCANIC_ASH = "volcanic_ash"
    MAGICAL = "magical"


class EnvironmentSeason(str, Enum):
    """Season."""

    SPRING = "spring"
    SUMMER = "summer"
    AUTUMN = "autumn"
    WINTER = "winter"
    ETERNAL = "eternal"  # Timeless/magical


class EnvironmentMood(str, Enum):
    """Emotional atmosphere."""

    PEACEFUL = "peaceful"
    SERENE = "serene"
    MYSTICAL = "mystical"
    OMINOUS = "ominous"
    FOREBODING = "foreboding"
    DESOLATE = "desolate"
    VIBRANT = "vibrant"
    MELANCHOLIC = "melancholic"
    EPIC = "epic"
    COZY = "cozy"
    HAUNTED = "haunted"
    SACRED = "sacred"
    DANGEROUS = "dangerous"


class EnvironmentStyle(str, Enum):
    """Visual rendering style."""

    REALISTIC = "realistic"
    PAINTERLY = "painterly"
    CONCEPT_ART = "concept_art"
    MATTE_PAINTING = "matte_painting"
    STYLIZED = "stylized"
    ANIME = "anime"
    IMPRESSIONIST = "impressionist"
    FANTASY_ART = "fantasy_art"


class EnvironmentScale(str, Enum):
    """Visual scale/scope."""

    INTIMATE = "intimate"  # Close-up, detailed area
    MEDIUM = "medium"  # Standard scene
    WIDE = "wide"  # Broad view
    EPIC = "epic"  # Grand vista
    PANORAMIC = "panoramic"  # Sweeping landscape


class EnvironmentPerspective(str, Enum):
    """Camera/viewing perspective."""

    GROUND_LEVEL = "ground_level"
    LOW_ANGLE = "low_angle"
    EYE_LEVEL = "eye_level"
    HIGH_ANGLE = "high_angle"
    AERIAL = "aerial"
    BIRDS_EYE = "birds_eye"


# ═══════════════════════════════════════════════════════════════════════════════
# ENVIRONMENT TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class EnvironmentTraits:
    """Detected traits of an environment."""

    biome: EnvironmentBiome = EnvironmentBiome.FOREST
    time: EnvironmentTime = EnvironmentTime.NOON
    weather: EnvironmentWeather = EnvironmentWeather.CLEAR
    season: EnvironmentSeason = EnvironmentSeason.SUMMER
    mood: EnvironmentMood = EnvironmentMood.PEACEFUL
    scale: EnvironmentScale = EnvironmentScale.MEDIUM
    perspective: EnvironmentPerspective = EnvironmentPerspective.EYE_LEVEL

    # Features
    has_water: bool = False
    has_structures: bool = False
    has_vegetation: bool = True
    has_characters: bool = False  # Distant figures
    has_creatures: bool = False
    has_magical_elements: bool = False
    has_light_rays: bool = False
    has_atmospheric_effects: bool = False

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        descriptions.append(f"{self.biome.value.replace('_', ' ').title()} Biome")
        descriptions.append(f"{self.time.value.title()} Time")
        descriptions.append(f"{self.weather.value.replace('_', ' ').title()} Weather")
        descriptions.append(f"{self.mood.value.title()} Mood")
        descriptions.append(f"{self.scale.value.title()} Scale")

        if self.has_water:
            descriptions.append("Water Feature")
        if self.has_magical_elements:
            descriptions.append("Magical Elements")
        if self.has_light_rays:
            descriptions.append("Light Rays")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# ENVIRONMENT SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class EnvironmentSpec(ArtSpec):
    """
    Complete environment specification.

    All fields are deterministically derived from the seed.
    """

    style: EnvironmentStyle = EnvironmentStyle.CONCEPT_ART
    traits: EnvironmentTraits = field(default_factory=EnvironmentTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.ENVIRONMENT

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        biome: Optional[EnvironmentBiome] = None,
        time: Optional[EnvironmentTime] = None,
        weather: Optional[EnvironmentWeather] = None,
        season: Optional[EnvironmentSeason] = None,
        mood: Optional[EnvironmentMood] = None,
        style: Optional[EnvironmentStyle] = None,
        scale: Optional[EnvironmentScale] = None,
        perspective: Optional[EnvironmentPerspective] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "EnvironmentSpec":
        """Generate a complete environment spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if biome is None:
            biome = rng.pick(list(EnvironmentBiome))
        if time is None:
            time = rng.pick(list(EnvironmentTime))
        if weather is None:
            weather = cls._derive_weather(biome, rng)
        if season is None:
            season = cls._derive_season(biome, rng)
        if mood is None:
            mood = cls._derive_mood(biome, time, weather, rng)
        if style is None:
            style = rng.pick(list(EnvironmentStyle))
        if scale is None:
            scale = rng.pick(list(EnvironmentScale))
        if perspective is None:
            perspective = cls._derive_perspective(scale, rng)
        if complexity is None:
            complexity = rng.int(4, 9)

        # Generate traits
        traits = cls._generate_traits(
            seed, biome, time, weather, season, mood, scale, perspective, complexity
        )

        # Calculate rarity
        rarity = cls._calculate_rarity(traits, style, complexity)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.ENVIRONMENT,
            intention=intention,
            complexity=complexity,
            style=style,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _derive_weather(biome: EnvironmentBiome, rng: PRNG) -> EnvironmentWeather:
        """Derive weather based on biome."""
        biome_weather = {
            EnvironmentBiome.DESERT: [
                EnvironmentWeather.CLEAR, EnvironmentWeather.SANDSTORM,
            ],
            EnvironmentBiome.TUNDRA: [
                EnvironmentWeather.CLEAR, EnvironmentWeather.SNOWY,
                EnvironmentWeather.BLIZZARD, EnvironmentWeather.OVERCAST,
            ],
            EnvironmentBiome.JUNGLE: [
                EnvironmentWeather.CLEAR, EnvironmentWeather.RAINY,
                EnvironmentWeather.MISTY, EnvironmentWeather.FOGGY,
            ],
            EnvironmentBiome.SWAMP: [
                EnvironmentWeather.FOGGY, EnvironmentWeather.MISTY,
                EnvironmentWeather.OVERCAST, EnvironmentWeather.RAINY,
            ],
            EnvironmentBiome.MOUNTAINS: [
                EnvironmentWeather.CLEAR, EnvironmentWeather.STORMY,
                EnvironmentWeather.SNOWY, EnvironmentWeather.FOGGY,
            ],
            EnvironmentBiome.VOLCANO: [
                EnvironmentWeather.VOLCANIC_ASH, EnvironmentWeather.OVERCAST,
            ],
            EnvironmentBiome.OCEAN: [
                EnvironmentWeather.CLEAR, EnvironmentWeather.STORMY,
                EnvironmentWeather.FOGGY,
            ],
            EnvironmentBiome.ETHEREAL_PLANE: [
                EnvironmentWeather.MAGICAL, EnvironmentWeather.MISTY,
            ],
            EnvironmentBiome.CELESTIAL: [
                EnvironmentWeather.CLEAR, EnvironmentWeather.MAGICAL,
            ],
            EnvironmentBiome.INFERNAL: [
                EnvironmentWeather.VOLCANIC_ASH, EnvironmentWeather.STORMY,
            ],
        }
        options = biome_weather.get(biome, list(EnvironmentWeather)[:8])
        return rng.pick(options)

    @staticmethod
    def _derive_season(biome: EnvironmentBiome, rng: PRNG) -> EnvironmentSeason:
        """Derive season based on biome."""
        # Some biomes are seasonless
        eternal_biomes = [
            EnvironmentBiome.DESERT, EnvironmentBiome.JUNGLE, EnvironmentBiome.VOLCANO,
            EnvironmentBiome.UNDERWATER, EnvironmentBiome.SPACE, EnvironmentBiome.CAVERN,
            EnvironmentBiome.ETHEREAL_PLANE, EnvironmentBiome.CELESTIAL, EnvironmentBiome.INFERNAL,
            EnvironmentBiome.DUNGEON,
        ]
        if biome in eternal_biomes:
            return EnvironmentSeason.ETERNAL

        return rng.pick([
            EnvironmentSeason.SPRING, EnvironmentSeason.SUMMER,
            EnvironmentSeason.AUTUMN, EnvironmentSeason.WINTER,
        ])

    @staticmethod
    def _derive_mood(
        biome: EnvironmentBiome,
        time: EnvironmentTime,
        weather: EnvironmentWeather,
        rng: PRNG,
    ) -> EnvironmentMood:
        """Derive mood from other attributes."""
        # Biome influences
        biome_moods = {
            EnvironmentBiome.FOREST: [EnvironmentMood.PEACEFUL, EnvironmentMood.MYSTICAL, EnvironmentMood.SERENE],
            EnvironmentBiome.SWAMP: [EnvironmentMood.OMINOUS, EnvironmentMood.FOREBODING, EnvironmentMood.HAUNTED],
            EnvironmentBiome.VOLCANO: [EnvironmentMood.DANGEROUS, EnvironmentMood.EPIC, EnvironmentMood.OMINOUS],
            EnvironmentBiome.CELESTIAL: [EnvironmentMood.SACRED, EnvironmentMood.SERENE, EnvironmentMood.EPIC],
            EnvironmentBiome.INFERNAL: [EnvironmentMood.DANGEROUS, EnvironmentMood.FOREBODING, EnvironmentMood.OMINOUS],
            EnvironmentBiome.RUINS: [EnvironmentMood.MELANCHOLIC, EnvironmentMood.DESOLATE, EnvironmentMood.HAUNTED],
            EnvironmentBiome.GRAVEYARD: [EnvironmentMood.HAUNTED, EnvironmentMood.OMINOUS, EnvironmentMood.MELANCHOLIC],
            EnvironmentBiome.TEMPLE: [EnvironmentMood.SACRED, EnvironmentMood.MYSTICAL, EnvironmentMood.PEACEFUL],
            EnvironmentBiome.TAVERN: [EnvironmentMood.COZY, EnvironmentMood.VIBRANT],
            EnvironmentBiome.BATTLEFIELD: [EnvironmentMood.EPIC, EnvironmentMood.DANGEROUS, EnvironmentMood.DESOLATE],
            EnvironmentBiome.PLAINS: [EnvironmentMood.PEACEFUL, EnvironmentMood.SERENE, EnvironmentMood.EPIC],
            EnvironmentBiome.MOUNTAINS: [EnvironmentMood.EPIC, EnvironmentMood.SERENE, EnvironmentMood.MYSTICAL],
            EnvironmentBiome.ETHEREAL_PLANE: [EnvironmentMood.MYSTICAL, EnvironmentMood.SERENE],
        }

        # Time influences
        time_moods = {
            EnvironmentTime.DAWN: [EnvironmentMood.PEACEFUL, EnvironmentMood.SERENE],
            EnvironmentTime.DUSK: [EnvironmentMood.MELANCHOLIC, EnvironmentMood.MYSTICAL],
            EnvironmentTime.NIGHT: [EnvironmentMood.MYSTICAL, EnvironmentMood.OMINOUS],
            EnvironmentTime.MIDNIGHT: [EnvironmentMood.OMINOUS, EnvironmentMood.HAUNTED],
        }

        # Weather influences
        weather_moods = {
            EnvironmentWeather.STORMY: [EnvironmentMood.DANGEROUS, EnvironmentMood.EPIC],
            EnvironmentWeather.FOGGY: [EnvironmentMood.MYSTICAL, EnvironmentMood.OMINOUS],
            EnvironmentWeather.MAGICAL: [EnvironmentMood.MYSTICAL, EnvironmentMood.EPIC],
        }

        # Combine options
        options = []
        if biome in biome_moods:
            options.extend(biome_moods[biome])
        if time in time_moods:
            options.extend(time_moods[time])
        if weather in weather_moods:
            options.extend(weather_moods[weather])

        if not options:
            options = list(EnvironmentMood)

        return rng.pick(options)

    @staticmethod
    def _derive_perspective(scale: EnvironmentScale, rng: PRNG) -> EnvironmentPerspective:
        """Derive perspective based on scale."""
        scale_perspectives = {
            EnvironmentScale.INTIMATE: [
                EnvironmentPerspective.GROUND_LEVEL, EnvironmentPerspective.EYE_LEVEL,
            ],
            EnvironmentScale.MEDIUM: [
                EnvironmentPerspective.EYE_LEVEL, EnvironmentPerspective.LOW_ANGLE,
                EnvironmentPerspective.HIGH_ANGLE,
            ],
            EnvironmentScale.WIDE: [
                EnvironmentPerspective.EYE_LEVEL, EnvironmentPerspective.HIGH_ANGLE,
            ],
            EnvironmentScale.EPIC: [
                EnvironmentPerspective.HIGH_ANGLE, EnvironmentPerspective.AERIAL,
            ],
            EnvironmentScale.PANORAMIC: [
                EnvironmentPerspective.AERIAL, EnvironmentPerspective.BIRDS_EYE,
            ],
        }
        options = scale_perspectives.get(scale, list(EnvironmentPerspective))
        return rng.pick(options)

    @staticmethod
    def _generate_traits(
        seed: str,
        biome: EnvironmentBiome,
        time: EnvironmentTime,
        weather: EnvironmentWeather,
        season: EnvironmentSeason,
        mood: EnvironmentMood,
        scale: EnvironmentScale,
        perspective: EnvironmentPerspective,
        complexity: int,
    ) -> EnvironmentTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Features based on biome
        water_biomes = [
            EnvironmentBiome.COAST, EnvironmentBiome.OCEAN, EnvironmentBiome.SWAMP,
            EnvironmentBiome.JUNGLE, EnvironmentBiome.UNDERWATER,
        ]
        has_water = biome in water_biomes or rng.bool(0.3)

        structure_biomes = [
            EnvironmentBiome.CITY, EnvironmentBiome.VILLAGE, EnvironmentBiome.CASTLE,
            EnvironmentBiome.RUINS, EnvironmentBiome.DUNGEON, EnvironmentBiome.TEMPLE,
            EnvironmentBiome.LIBRARY, EnvironmentBiome.THRONE_ROOM, EnvironmentBiome.TAVERN,
            EnvironmentBiome.MARKETPLACE,
        ]
        has_structures = biome in structure_biomes or rng.bool(0.2)

        vegetation_biomes = [
            EnvironmentBiome.FOREST, EnvironmentBiome.JUNGLE, EnvironmentBiome.PLAINS,
            EnvironmentBiome.SWAMP, EnvironmentBiome.MUSHROOM_FOREST,
        ]
        has_vegetation = biome in vegetation_biomes or (
            biome not in [EnvironmentBiome.DESERT, EnvironmentBiome.TUNDRA,
                         EnvironmentBiome.VOLCANO, EnvironmentBiome.SPACE,
                         EnvironmentBiome.DUNGEON] and rng.bool(0.5)
        )

        # Characters/creatures rare
        has_characters = scale != EnvironmentScale.INTIMATE and rng.bool(0.15)
        has_creatures = rng.bool(0.2)

        # Magical elements
        magical_biomes = [
            EnvironmentBiome.ETHEREAL_PLANE, EnvironmentBiome.CELESTIAL,
            EnvironmentBiome.CRYSTAL_FIELDS, EnvironmentBiome.FLOATING_ISLANDS,
            EnvironmentBiome.MUSHROOM_FOREST, EnvironmentBiome.CORRUPTED_LANDS,
        ]
        has_magical_elements = biome in magical_biomes or (
            mood == EnvironmentMood.MYSTICAL and rng.bool(0.6)
        ) or rng.bool(0.15)

        # Light rays based on time and weather
        has_light_rays = (
            time in [EnvironmentTime.DAWN, EnvironmentTime.DUSK, EnvironmentTime.MORNING] and
            weather in [EnvironmentWeather.CLEAR, EnvironmentWeather.PARTLY_CLOUDY, EnvironmentWeather.FOGGY] and
            rng.bool(0.5)
        )

        # Atmospheric effects
        has_atmospheric_effects = (
            weather in [EnvironmentWeather.FOGGY, EnvironmentWeather.MISTY,
                       EnvironmentWeather.RAINY, EnvironmentWeather.SNOWY,
                       EnvironmentWeather.STORMY, EnvironmentWeather.MAGICAL] or
            complexity >= 7
        )

        return EnvironmentTraits(
            biome=biome,
            time=time,
            weather=weather,
            season=season,
            mood=mood,
            scale=scale,
            perspective=perspective,
            has_water=has_water,
            has_structures=has_structures,
            has_vegetation=has_vegetation,
            has_characters=has_characters,
            has_creatures=has_creatures,
            has_magical_elements=has_magical_elements,
            has_light_rays=has_light_rays,
            has_atmospheric_effects=has_atmospheric_effects,
        )

    @staticmethod
    def _calculate_rarity(
        traits: EnvironmentTraits, style: EnvironmentStyle, complexity: int
    ) -> RarityTier:
        """Calculate rarity tier from traits and style."""
        score = 0.0

        # Complexity adds rarity
        score += complexity / 3.0

        # Exotic biomes
        exotic_biomes = {
            EnvironmentBiome.FLOATING_ISLANDS: 2,
            EnvironmentBiome.CRYSTAL_FIELDS: 2,
            EnvironmentBiome.ETHEREAL_PLANE: 2.5,
            EnvironmentBiome.CELESTIAL: 2.5,
            EnvironmentBiome.INFERNAL: 2,
            EnvironmentBiome.MUSHROOM_FOREST: 1.5,
            EnvironmentBiome.CORRUPTED_LANDS: 1.5,
            EnvironmentBiome.SPACE: 2,
            EnvironmentBiome.UNDERWATER: 1.5,
        }
        score += exotic_biomes.get(traits.biome, 0)

        # Special features
        if traits.has_magical_elements:
            score += 1
        if traits.has_light_rays:
            score += 0.5
        if traits.has_atmospheric_effects:
            score += 0.5

        # Epic scale
        if traits.scale in [EnvironmentScale.EPIC, EnvironmentScale.PANORAMIC]:
            score += 1

        # Dramatic moods
        if traits.mood in [EnvironmentMood.EPIC, EnvironmentMood.MYSTICAL]:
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
            "biome": self.traits.biome.value,
            "time": self.traits.time.value,
            "weather": self.traits.weather.value,
            "season": self.traits.season.value,
            "mood": self.traits.mood.value,
            "scale": self.traits.scale.value,
            "perspective": self.traits.perspective.value,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

BASE_ENVIRONMENT_AESTHETIC = [
    "environment concept art",
    "landscape illustration",
    "scenic environment",
    "background art",
    "fantasy landscape",
]

BIOME_PROMPTS: Dict[EnvironmentBiome, Dict[str, List[str]]] = {
    EnvironmentBiome.FOREST: {
        "subject": ["enchanted forest", "woodland scene", "ancient forest"],
        "details": ["towering trees", "dappled light", "forest floor", "twisted branches"],
    },
    EnvironmentBiome.JUNGLE: {
        "subject": ["dense jungle", "tropical rainforest", "exotic jungle"],
        "details": ["thick canopy", "hanging vines", "exotic plants", "humid atmosphere"],
    },
    EnvironmentBiome.DESERT: {
        "subject": ["vast desert", "endless dunes", "desert wasteland"],
        "details": ["rolling sand dunes", "heat shimmer", "scorched earth", "endless horizon"],
    },
    EnvironmentBiome.TUNDRA: {
        "subject": ["frozen tundra", "arctic landscape", "icy wasteland"],
        "details": ["permafrost", "snow-covered ground", "frozen lakes", "harsh cold"],
    },
    EnvironmentBiome.MOUNTAINS: {
        "subject": ["majestic mountains", "mountain range", "alpine peaks"],
        "details": ["snow-capped peaks", "rocky cliffs", "mountain passes", "dramatic elevation"],
    },
    EnvironmentBiome.PLAINS: {
        "subject": ["vast plains", "rolling grasslands", "open prairie"],
        "details": ["waving grass", "endless horizon", "scattered wildflowers", "open sky"],
    },
    EnvironmentBiome.SWAMP: {
        "subject": ["murky swamp", "misty wetlands", "boggy marshland"],
        "details": ["stagnant water", "hanging moss", "gnarled trees", "eerie mist"],
    },
    EnvironmentBiome.COAST: {
        "subject": ["dramatic coastline", "rocky shore", "coastal cliffs"],
        "details": ["crashing waves", "sea spray", "weathered rocks", "coastal winds"],
    },
    EnvironmentBiome.OCEAN: {
        "subject": ["vast ocean", "open sea", "endless waters"],
        "details": ["rolling waves", "deep blue waters", "distant horizon", "maritime atmosphere"],
    },
    EnvironmentBiome.VOLCANO: {
        "subject": ["active volcano", "volcanic landscape", "fiery mountain"],
        "details": ["flowing lava", "volcanic smoke", "scorched earth", "molten rock"],
    },
    EnvironmentBiome.CANYON: {
        "subject": ["deep canyon", "dramatic gorge", "rocky ravine"],
        "details": ["layered rock", "steep cliffs", "winding river below", "ancient erosion"],
    },
    EnvironmentBiome.CAVERN: {
        "subject": ["underground cavern", "vast cave system", "crystal cave"],
        "details": ["stalactites", "underground lake", "bioluminescence", "echoing depths"],
    },
    EnvironmentBiome.FLOATING_ISLANDS: {
        "subject": ["floating islands", "sky islands", "aerial archipelago"],
        "details": ["suspended landmasses", "cascading waterfalls", "magical levitation", "cloud bridges"],
    },
    EnvironmentBiome.CRYSTAL_FIELDS: {
        "subject": ["crystal fields", "crystalline landscape", "gem-studded terrain"],
        "details": ["towering crystals", "prismatic light", "mineral formations", "geometric beauty"],
    },
    EnvironmentBiome.MUSHROOM_FOREST: {
        "subject": ["giant mushroom forest", "fungal realm", "bioluminescent grove"],
        "details": ["towering mushrooms", "glowing spores", "strange colors", "alien vegetation"],
    },
    EnvironmentBiome.CORRUPTED_LANDS: {
        "subject": ["corrupted landscape", "blighted terrain", "twisted wasteland"],
        "details": ["dark corruption", "withered plants", "unnatural colors", "spreading decay"],
    },
    EnvironmentBiome.ETHEREAL_PLANE: {
        "subject": ["ethereal realm", "spirit world", "otherworldly dimension"],
        "details": ["translucent forms", "flowing energy", "impossible geometry", "dreamlike quality"],
    },
    EnvironmentBiome.INFERNAL: {
        "subject": ["infernal realm", "hellscape", "demonic domain"],
        "details": ["rivers of fire", "tortured landscape", "sulfurous atmosphere", "eternal flames"],
    },
    EnvironmentBiome.CELESTIAL: {
        "subject": ["celestial realm", "heavenly domain", "divine plane"],
        "details": ["golden light", "cloud palaces", "divine architecture", "eternal radiance"],
    },
    EnvironmentBiome.CITY: {
        "subject": ["sprawling city", "urban landscape", "medieval city"],
        "details": ["towering buildings", "busy streets", "architectural detail", "urban life"],
    },
    EnvironmentBiome.VILLAGE: {
        "subject": ["peaceful village", "rural settlement", "quaint hamlet"],
        "details": ["thatched roofs", "cobblestone paths", "village square", "pastoral charm"],
    },
    EnvironmentBiome.CASTLE: {
        "subject": ["grand castle", "fortress stronghold", "medieval keep"],
        "details": ["towering walls", "imposing towers", "defensive architecture", "noble grandeur"],
    },
    EnvironmentBiome.RUINS: {
        "subject": ["ancient ruins", "crumbling remains", "forgotten civilization"],
        "details": ["weathered stone", "overgrown vegetation", "collapsed structures", "lost history"],
    },
    EnvironmentBiome.DUNGEON: {
        "subject": ["dark dungeon", "underground prison", "labyrinthine depths"],
        "details": ["stone corridors", "flickering torches", "iron bars", "oppressive darkness"],
    },
    EnvironmentBiome.TEMPLE: {
        "subject": ["sacred temple", "ancient sanctuary", "holy shrine"],
        "details": ["ornate architecture", "religious symbols", "sacred atmosphere", "divine presence"],
    },
    EnvironmentBiome.LIBRARY: {
        "subject": ["grand library", "vast archive", "hall of knowledge"],
        "details": ["towering bookshelves", "ancient tomes", "reading alcoves", "scholarly atmosphere"],
    },
    EnvironmentBiome.THRONE_ROOM: {
        "subject": ["royal throne room", "grand hall", "seat of power"],
        "details": ["ornate throne", "rich tapestries", "marble columns", "regal splendor"],
    },
    EnvironmentBiome.TAVERN: {
        "subject": ["cozy tavern", "medieval inn", "adventurer's rest"],
        "details": ["warm fireplace", "wooden beams", "hanging lanterns", "friendly atmosphere"],
    },
    EnvironmentBiome.MARKETPLACE: {
        "subject": ["bustling marketplace", "trading bazaar", "merchant square"],
        "details": ["colorful stalls", "exotic goods", "busy merchants", "lively commerce"],
    },
    EnvironmentBiome.BATTLEFIELD: {
        "subject": ["war-torn battlefield", "combat zone", "field of battle"],
        "details": ["scarred terrain", "fallen banners", "smoke and dust", "aftermath of war"],
    },
    EnvironmentBiome.GRAVEYARD: {
        "subject": ["eerie graveyard", "haunted cemetery", "ancient burial ground"],
        "details": ["weathered tombstones", "twisted trees", "iron fences", "spectral mist"],
    },
    EnvironmentBiome.UNDERWATER: {
        "subject": ["underwater realm", "ocean depths", "aquatic world"],
        "details": ["coral formations", "shafts of light", "schools of fish", "deep blue waters"],
    },
    EnvironmentBiome.SPACE: {
        "subject": ["cosmic void", "outer space", "stellar expanse"],
        "details": ["distant stars", "nebula clouds", "asteroid fields", "infinite darkness"],
    },
}

TIME_PROMPTS: Dict[EnvironmentTime, str] = {
    EnvironmentTime.DAWN: "golden dawn, early morning light, sunrise colors, warm horizon glow",
    EnvironmentTime.MORNING: "bright morning, clear daylight, fresh atmosphere, morning clarity",
    EnvironmentTime.NOON: "midday sun, overhead lighting, bright daylight, peak illumination",
    EnvironmentTime.AFTERNOON: "warm afternoon light, golden hour approaching, soft shadows",
    EnvironmentTime.DUSK: "purple dusk, setting sun, twilight colors, fading daylight",
    EnvironmentTime.EVENING: "evening atmosphere, dim lighting, approaching night, quiet hour",
    EnvironmentTime.NIGHT: "moonlit night, starry sky, nocturnal atmosphere, silver moonlight",
    EnvironmentTime.MIDNIGHT: "deep midnight, full darkness, moon high, mysterious darkness",
}

WEATHER_PROMPTS: Dict[EnvironmentWeather, str] = {
    EnvironmentWeather.CLEAR: "clear sky, perfect weather, crisp air, excellent visibility",
    EnvironmentWeather.PARTLY_CLOUDY: "scattered clouds, partial sun, dynamic sky, mixed lighting",
    EnvironmentWeather.OVERCAST: "overcast sky, grey clouds, diffused light, muted colors",
    EnvironmentWeather.FOGGY: "thick fog, limited visibility, mysterious atmosphere, fog banks",
    EnvironmentWeather.MISTY: "light mist, soft atmosphere, gentle haze, dreamy quality",
    EnvironmentWeather.RAINY: "falling rain, wet surfaces, rain drops, stormy weather",
    EnvironmentWeather.STORMY: "dramatic storm, lightning flashes, dark clouds, powerful winds",
    EnvironmentWeather.SNOWY: "falling snow, white blanket, winter wonderland, snowflakes",
    EnvironmentWeather.BLIZZARD: "fierce blizzard, whiteout conditions, driving snow, extreme cold",
    EnvironmentWeather.SANDSTORM: "swirling sandstorm, reduced visibility, wind-blown sand, desert storm",
    EnvironmentWeather.VOLCANIC_ASH: "volcanic ash fall, darkened sky, ash particles, sulfurous air",
    EnvironmentWeather.MAGICAL: "magical atmosphere, ethereal particles, enchanted weather, supernatural ambiance",
}

SEASON_PROMPTS: Dict[EnvironmentSeason, str] = {
    EnvironmentSeason.SPRING: "spring bloom, fresh growth, flowering plants, renewal",
    EnvironmentSeason.SUMMER: "summer abundance, lush vegetation, warm colors, full growth",
    EnvironmentSeason.AUTUMN: "autumn colors, falling leaves, warm oranges and reds, harvest season",
    EnvironmentSeason.WINTER: "winter dormancy, bare branches, cold atmosphere, snow-covered",
    EnvironmentSeason.ETERNAL: "timeless quality, unchanging nature, eternal state",
}

MOOD_PROMPTS: Dict[EnvironmentMood, str] = {
    EnvironmentMood.PEACEFUL: "peaceful atmosphere, calm and serene, tranquil beauty",
    EnvironmentMood.SERENE: "serene setting, quiet beauty, meditative calm",
    EnvironmentMood.MYSTICAL: "mystical atmosphere, magical presence, enchanted feeling",
    EnvironmentMood.OMINOUS: "ominous presence, threatening atmosphere, dark undertones",
    EnvironmentMood.FOREBODING: "foreboding atmosphere, sense of danger, impending doom",
    EnvironmentMood.DESOLATE: "desolate landscape, abandoned feeling, lonely emptiness",
    EnvironmentMood.VIBRANT: "vibrant colors, lively energy, dynamic atmosphere",
    EnvironmentMood.MELANCHOLIC: "melancholic mood, bittersweet beauty, nostalgic feeling",
    EnvironmentMood.EPIC: "epic scale, grand atmosphere, awe-inspiring majesty",
    EnvironmentMood.COZY: "cozy atmosphere, warm and inviting, comfortable feeling",
    EnvironmentMood.HAUNTED: "haunted atmosphere, supernatural presence, ghostly feeling",
    EnvironmentMood.SACRED: "sacred atmosphere, divine presence, holy feeling",
    EnvironmentMood.DANGEROUS: "dangerous atmosphere, threatening environment, perilous setting",
}

STYLE_PROMPTS: Dict[EnvironmentStyle, Dict[str, str]] = {
    EnvironmentStyle.REALISTIC: {
        "core": "photorealistic environment, lifelike rendering",
        "technique": "accurate lighting, realistic textures, natural colors",
    },
    EnvironmentStyle.PAINTERLY: {
        "core": "painterly environment, artistic rendering",
        "technique": "visible brushwork, artistic interpretation, rich colors",
    },
    EnvironmentStyle.CONCEPT_ART: {
        "core": "concept art style, professional illustration",
        "technique": "clean rendering, strong composition, production quality",
    },
    EnvironmentStyle.MATTE_PAINTING: {
        "core": "matte painting style, cinematic quality",
        "technique": "photobashing, epic scale, film production quality",
    },
    EnvironmentStyle.STYLIZED: {
        "core": "stylized environment, distinctive aesthetic",
        "technique": "unique style, artistic license, creative interpretation",
    },
    EnvironmentStyle.ANIME: {
        "core": "anime background style, Japanese animation",
        "technique": "cel shading, vibrant colors, clean lines",
    },
    EnvironmentStyle.IMPRESSIONIST: {
        "core": "impressionist landscape, artistic rendering",
        "technique": "light and color focus, loose brushwork, atmospheric",
    },
    EnvironmentStyle.FANTASY_ART: {
        "core": "fantasy art style, imaginative rendering",
        "technique": "fantastical elements, rich detail, magical quality",
    },
}

SCALE_PROMPTS: Dict[EnvironmentScale, str] = {
    EnvironmentScale.INTIMATE: "intimate scene, close detail, focused view, small scale",
    EnvironmentScale.MEDIUM: "medium shot, balanced view, standard scene, comfortable scale",
    EnvironmentScale.WIDE: "wide view, expansive scene, broad perspective, open space",
    EnvironmentScale.EPIC: "epic scale, grand vista, majestic view, awe-inspiring scope",
    EnvironmentScale.PANORAMIC: "panoramic view, sweeping landscape, vast expanse, endless horizon",
}

PERSPECTIVE_PROMPTS: Dict[EnvironmentPerspective, str] = {
    EnvironmentPerspective.GROUND_LEVEL: "ground level view, low perspective, immersive angle",
    EnvironmentPerspective.LOW_ANGLE: "low angle shot, looking up, dramatic perspective",
    EnvironmentPerspective.EYE_LEVEL: "eye level view, natural perspective, standard viewpoint",
    EnvironmentPerspective.HIGH_ANGLE: "high angle view, elevated perspective, looking down",
    EnvironmentPerspective.AERIAL: "aerial view, high altitude, bird's perspective",
    EnvironmentPerspective.BIRDS_EYE: "bird's eye view, directly overhead, map-like perspective",
}

TECHNICAL_PROMPTS = [
    "detailed environment",
    "professional quality",
    "high resolution",
    "rich atmosphere",
]


# ═══════════════════════════════════════════════════════════════════════════════
# ENVIRONMENT COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class EnvironmentComposer(PromptComposer[EnvironmentSpec]):
    """
    Composes FLUX-optimized prompts from environment specifications.
    """

    artifact_type = ArtifactType.ENVIRONMENT

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: EnvironmentSpec) -> ComposedPrompt:
        """Compose a complete prompt from an environment specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Base aesthetic
        base = rng.pick(BASE_ENVIRONMENT_AESTHETIC)
        components["base"] = base
        prompt_parts.append(base)

        # 2. Biome
        biome_dict = BIOME_PROMPTS[spec.traits.biome]
        subject = rng.pick(biome_dict["subject"])
        detail = rng.pick(biome_dict["details"])
        components["subject"] = subject
        components["detail"] = detail
        prompt_parts.append(subject)
        prompt_parts.append(detail)

        # 3. Time of day
        time_str = TIME_PROMPTS[spec.traits.time]
        components["time"] = time_str
        prompt_parts.append(time_str)

        # 4. Weather
        if spec.traits.weather != EnvironmentWeather.CLEAR:
            weather_str = WEATHER_PROMPTS[spec.traits.weather]
            components["weather"] = weather_str
            prompt_parts.append(weather_str)

        # 5. Season (if applicable)
        if spec.traits.season != EnvironmentSeason.ETERNAL:
            season_str = SEASON_PROMPTS[spec.traits.season]
            components["season"] = season_str
            prompt_parts.append(season_str)

        # 6. Mood
        mood_str = MOOD_PROMPTS[spec.traits.mood]
        components["mood"] = mood_str
        prompt_parts.append(mood_str)

        # 7. Style
        style_dict = STYLE_PROMPTS[spec.style]
        components["style"] = style_dict["core"]
        prompt_parts.append(style_dict["core"])
        prompt_parts.append(style_dict["technique"])

        # 8. Scale and perspective
        scale_str = SCALE_PROMPTS[spec.traits.scale]
        perspective_str = PERSPECTIVE_PROMPTS[spec.traits.perspective]
        components["scale"] = scale_str
        components["perspective"] = perspective_str
        prompt_parts.append(scale_str)
        prompt_parts.append(perspective_str)

        # 9. Features
        features = []
        if spec.traits.has_water:
            features.append("water features")
        if spec.traits.has_magical_elements:
            features.append("magical elements")
        if spec.traits.has_light_rays:
            features.append("god rays, volumetric lighting")
        if spec.traits.has_atmospheric_effects:
            features.append("atmospheric depth")
        if spec.traits.has_structures:
            features.append("architectural elements")

        if features:
            features_str = ", ".join(features)
            components["features"] = features_str
            prompt_parts.append(features_str)

        # 10. Technical prompts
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
                "biome": spec.traits.biome.value,
                "time": spec.traits.time.value,
                "weather": spec.traits.weather.value,
                "season": spec.traits.season.value,
                "mood": spec.traits.mood.value,
                "style": spec.style.value,
                "scale": spec.traits.scale.value,
                "perspective": spec.traits.perspective.value,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: EnvironmentSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "blurry", "low quality", "jpeg artifacts", "noisy",
            # Unwanted elements
            "text", "watermark", "signature", "logo",
            # Characters (usually unwanted in pure environments)
            "people", "characters", "figures", "faces",
            # Modern elements (usually)
            "modern buildings", "cars", "electricity poles",
            # Composition
            "cropped", "cut off", "bad framing",
        ]

        # Allow characters if specified
        if spec.traits.has_characters:
            negatives = [n for n in negatives if n not in ["people", "characters", "figures"]]

        # Style-specific negatives
        if spec.style == EnvironmentStyle.ANIME:
            negatives.extend(["realistic", "photographic"])
        elif spec.style == EnvironmentStyle.REALISTIC:
            negatives.extend(["cartoon", "anime", "stylized"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.ENVIRONMENT, EnvironmentSpec)
register_composer(ArtifactType.ENVIRONMENT, EnvironmentComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_environment_prompt(
    seed: str,
    intention: str = "",
    biome: Optional[EnvironmentBiome] = None,
    time: Optional[EnvironmentTime] = None,
    weather: Optional[EnvironmentWeather] = None,
    season: Optional[EnvironmentSeason] = None,
    mood: Optional[EnvironmentMood] = None,
    style: Optional[EnvironmentStyle] = None,
    scale: Optional[EnvironmentScale] = None,
    perspective: Optional[EnvironmentPerspective] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate an environment prompt from a seed.

    Example:
        >>> result = compose_environment_prompt("mystic_forest", biome=EnvironmentBiome.FOREST, mood=EnvironmentMood.MYSTICAL)
        >>> print(result.prompt)
    """
    spec = EnvironmentSpec.from_seed(
        seed=seed,
        intention=intention,
        biome=biome,
        time=time,
        weather=weather,
        season=season,
        mood=mood,
        style=style,
        scale=scale,
        perspective=perspective,
    )
    composer = EnvironmentComposer()
    return composer.compose(spec)
