"""
Music Art Type

Generative music, soundtracks, ambient audio, and game music.
Seed-driven generation with genre, mood, tempo, and instrumentation variations.
Targets audio generation models like Suno, Udio, etc.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional

from ..base import ArtifactType, ArtSpec, ComposedPrompt, PromptComposer, RarityTier
from ..prng import PRNG, seed_to_number
from ..registry import register_composer, register_spec


# ═══════════════════════════════════════════════════════════════════════════════
# MUSIC ENUMS
# ═══════════════════════════════════════════════════════════════════════════════


class MusicGenre(str, Enum):
    """Primary musical genre."""

    # Orchestral
    ORCHESTRAL = "orchestral"
    CINEMATIC = "cinematic"
    CLASSICAL = "classical"
    BAROQUE = "baroque"
    CHAMBER = "chamber"

    # Electronic
    ELECTRONIC = "electronic"
    SYNTHWAVE = "synthwave"
    AMBIENT = "ambient"
    CHIPTUNE = "chiptune"
    DUBSTEP = "dubstep"
    DRUM_AND_BASS = "drum_and_bass"
    TRANCE = "trance"
    TECHNO = "techno"

    # Rock/Metal
    ROCK = "rock"
    METAL = "metal"
    PROGRESSIVE = "progressive"
    POST_ROCK = "post_rock"

    # Traditional/Folk
    FOLK = "folk"
    CELTIC = "celtic"
    MEDIEVAL = "medieval"
    EASTERN = "eastern"
    TRIBAL = "tribal"
    NORDIC = "nordic"

    # Jazz/Blues
    JAZZ = "jazz"
    BLUES = "blues"
    LOFI = "lofi"

    # World/Fusion
    WORLD = "world"
    FUSION = "fusion"

    # Game-specific
    CHORAL = "choral"
    BOSS_BATTLE = "boss_battle"


class MusicMood(str, Enum):
    """Emotional mood of the music."""

    # Positive
    TRIUMPHANT = "triumphant"
    HEROIC = "heroic"
    JOYFUL = "joyful"
    PEACEFUL = "peaceful"
    SERENE = "serene"
    HOPEFUL = "hopeful"
    WHIMSICAL = "whimsical"
    ADVENTUROUS = "adventurous"

    # Neutral
    MYSTERIOUS = "mysterious"
    ETHEREAL = "ethereal"
    CONTEMPLATIVE = "contemplative"
    NOSTALGIC = "nostalgic"
    EPIC = "epic"
    MAJESTIC = "majestic"

    # Negative
    MELANCHOLIC = "melancholic"
    SOMBER = "somber"
    TENSE = "tense"
    OMINOUS = "ominous"
    DARK = "dark"
    SINISTER = "sinister"
    TRAGIC = "tragic"

    # Action
    INTENSE = "intense"
    AGGRESSIVE = "aggressive"
    FRANTIC = "frantic"
    SUSPENSEFUL = "suspenseful"


class MusicTempo(str, Enum):
    """Tempo/speed of the music."""

    VERY_SLOW = "very_slow"  # ~40-60 BPM
    SLOW = "slow"  # ~60-80 BPM
    MODERATE = "moderate"  # ~80-110 BPM
    UPBEAT = "upbeat"  # ~110-130 BPM
    FAST = "fast"  # ~130-160 BPM
    VERY_FAST = "very_fast"  # ~160+ BPM
    VARIABLE = "variable"  # Changes throughout


class MusicPurpose(str, Enum):
    """Intended use/context for the music."""

    # Game contexts
    MAIN_THEME = "main_theme"
    MENU = "menu"
    EXPLORATION = "exploration"
    BATTLE = "battle"
    BOSS_FIGHT = "boss_fight"
    VICTORY = "victory"
    DEFEAT = "defeat"
    CUTSCENE = "cutscene"
    AMBIENT = "ambient"
    TAVERN = "tavern"
    DUNGEON = "dungeon"
    OVERWORLD = "overworld"
    TOWN = "town"
    CREDITS = "credits"

    # Emotional
    DRAMATIC = "dramatic"
    ROMANTIC = "romantic"
    COMEDY = "comedy"
    HORROR = "horror"

    # General
    BACKGROUND = "background"
    TRAILER = "trailer"
    INTRO = "intro"
    OUTRO = "outro"


class MusicEra(str, Enum):
    """Musical era/aesthetic period."""

    ANCIENT = "ancient"
    MEDIEVAL = "medieval"
    RENAISSANCE = "renaissance"
    BAROQUE = "baroque"
    CLASSICAL_ERA = "classical_era"
    ROMANTIC = "romantic"
    MODERN = "modern"
    FUTURISTIC = "futuristic"
    TIMELESS = "timeless"


class MusicMode(str, Enum):
    """Musical mode/scale feeling."""

    MAJOR = "major"  # Bright, happy
    MINOR = "minor"  # Sad, serious
    DORIAN = "dorian"  # Minor with bright 6th
    PHRYGIAN = "phrygian"  # Spanish, exotic
    LYDIAN = "lydian"  # Dreamy, floating
    MIXOLYDIAN = "mixolydian"  # Bluesy major
    AEOLIAN = "aeolian"  # Natural minor
    LOCRIAN = "locrian"  # Dark, unstable
    CHROMATIC = "chromatic"  # Tense, atonal
    PENTATONIC = "pentatonic"  # Eastern, folk


class MusicDynamics(str, Enum):
    """Dynamic range and intensity."""

    QUIET = "quiet"  # Soft throughout
    BUILDING = "building"  # Crescendo
    LOUD = "loud"  # Powerful throughout
    DYNAMIC = "dynamic"  # Full range
    INTIMATE = "intimate"  # Close, personal
    EXPLOSIVE = "explosive"  # Sudden peaks


# ═══════════════════════════════════════════════════════════════════════════════
# MUSIC TRAITS
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class MusicTraits:
    """Detected traits of a music piece."""

    genre: MusicGenre = MusicGenre.ORCHESTRAL
    mood: MusicMood = MusicMood.EPIC
    tempo: MusicTempo = MusicTempo.MODERATE
    purpose: MusicPurpose = MusicPurpose.BACKGROUND
    era: MusicEra = MusicEra.TIMELESS
    mode: MusicMode = MusicMode.MINOR
    dynamics: MusicDynamics = MusicDynamics.DYNAMIC

    # Instrumentation
    primary_instruments: List[str] = field(default_factory=list)
    has_vocals: bool = False
    vocal_type: str = ""  # choir, solo, chanting, etc.

    # Structure
    has_buildup: bool = False
    has_drop: bool = False
    is_loopable: bool = True
    duration_hint: str = "medium"  # short, medium, long, extended

    def to_descriptions(self) -> List[str]:
        """Get human-readable trait descriptions."""
        descriptions = []

        descriptions.append(f"{self.genre.value.replace('_', ' ').title()} Genre")
        descriptions.append(f"{self.mood.value.title()} Mood")
        descriptions.append(f"{self.tempo.value.replace('_', ' ').title()} Tempo")
        descriptions.append(f"{self.purpose.value.replace('_', ' ').title()} Purpose")
        descriptions.append(f"{self.era.value.replace('_', ' ').title()} Era")

        if self.has_vocals:
            descriptions.append(f"{self.vocal_type.title()} Vocals")
        if self.has_buildup:
            descriptions.append("Has Buildup")
        if self.is_loopable:
            descriptions.append("Loopable")

        return descriptions


# ═══════════════════════════════════════════════════════════════════════════════
# MUSIC SPEC
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class MusicSpec(ArtSpec):
    """
    Complete music specification.

    All fields are deterministically derived from the seed.
    """

    traits: MusicTraits = field(default_factory=MusicTraits)

    def __post_init__(self):
        self.artifact_type = ArtifactType.MUSIC

    @classmethod
    def from_seed(
        cls,
        seed: str,
        intention: str = "",
        genre: Optional[MusicGenre] = None,
        mood: Optional[MusicMood] = None,
        tempo: Optional[MusicTempo] = None,
        purpose: Optional[MusicPurpose] = None,
        era: Optional[MusicEra] = None,
        mode: Optional[MusicMode] = None,
        dynamics: Optional[MusicDynamics] = None,
        has_vocals: Optional[bool] = None,
        complexity: Optional[int] = None,
        **_kwargs: Any,
    ) -> "MusicSpec":
        """Generate a complete music spec from a seed."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num)

        # Derive attributes if not provided
        if genre is None:
            genre = rng.pick(list(MusicGenre))
        if mood is None:
            mood = cls._derive_mood(genre, rng)
        if tempo is None:
            tempo = cls._derive_tempo(genre, mood, rng)
        if purpose is None:
            purpose = cls._derive_purpose(genre, mood, rng)
        if era is None:
            era = cls._derive_era(genre, rng)
        if mode is None:
            mode = cls._derive_mode(mood, rng)
        if dynamics is None:
            dynamics = cls._derive_dynamics(mood, tempo, rng)
        if has_vocals is None:
            has_vocals = cls._derive_vocals(genre, purpose, rng)
        if complexity is None:
            complexity = rng.int(3, 9)

        # Generate traits
        traits = cls._generate_traits(
            seed, genre, mood, tempo, purpose, era, mode, dynamics, has_vocals, complexity
        )

        # Calculate rarity
        rarity = cls._calculate_rarity(traits, complexity)

        return cls(
            seed=seed,
            artifact_type=ArtifactType.MUSIC,
            intention=intention,
            complexity=complexity,
            traits=traits,
            rarity=rarity,
        )

    @staticmethod
    def _derive_mood(genre: MusicGenre, rng: PRNG) -> MusicMood:
        """Derive mood based on genre."""
        genre_moods = {
            MusicGenre.ORCHESTRAL: [
                MusicMood.EPIC, MusicMood.MAJESTIC, MusicMood.TRIUMPHANT,
                MusicMood.MELANCHOLIC, MusicMood.HEROIC,
            ],
            MusicGenre.CINEMATIC: [
                MusicMood.EPIC, MusicMood.TENSE, MusicMood.EMOTIONAL,
                MusicMood.SUSPENSEFUL, MusicMood.TRIUMPHANT,
            ] if hasattr(MusicMood, 'EMOTIONAL') else [
                MusicMood.EPIC, MusicMood.TENSE, MusicMood.MELANCHOLIC,
                MusicMood.SUSPENSEFUL, MusicMood.TRIUMPHANT,
            ],
            MusicGenre.AMBIENT: [
                MusicMood.PEACEFUL, MusicMood.SERENE, MusicMood.ETHEREAL,
                MusicMood.MYSTERIOUS, MusicMood.CONTEMPLATIVE,
            ],
            MusicGenre.METAL: [
                MusicMood.AGGRESSIVE, MusicMood.INTENSE, MusicMood.DARK,
                MusicMood.EPIC, MusicMood.FRANTIC,
            ],
            MusicGenre.SYNTHWAVE: [
                MusicMood.NOSTALGIC, MusicMood.ADVENTUROUS, MusicMood.DARK,
                MusicMood.INTENSE, MusicMood.HOPEFUL,
            ],
            MusicGenre.CELTIC: [
                MusicMood.ADVENTUROUS, MusicMood.NOSTALGIC, MusicMood.JOYFUL,
                MusicMood.MELANCHOLIC, MusicMood.WHIMSICAL,
            ],
            MusicGenre.MEDIEVAL: [
                MusicMood.ADVENTUROUS, MusicMood.MYSTERIOUS, MusicMood.MAJESTIC,
                MusicMood.SOMBER, MusicMood.HEROIC,
            ],
            MusicGenre.CHIPTUNE: [
                MusicMood.ADVENTUROUS, MusicMood.JOYFUL, MusicMood.INTENSE,
                MusicMood.WHIMSICAL, MusicMood.HEROIC,
            ],
            MusicGenre.LOFI: [
                MusicMood.PEACEFUL, MusicMood.NOSTALGIC, MusicMood.CONTEMPLATIVE,
                MusicMood.MELANCHOLIC, MusicMood.SERENE,
            ],
            MusicGenre.BOSS_BATTLE: [
                MusicMood.INTENSE, MusicMood.AGGRESSIVE, MusicMood.EPIC,
                MusicMood.DARK, MusicMood.FRANTIC,
            ],
            MusicGenre.CHORAL: [
                MusicMood.MAJESTIC, MusicMood.ETHEREAL, MusicMood.SOMBER,
                MusicMood.TRIUMPHANT, MusicMood.OMINOUS,
            ],
        }
        options = genre_moods.get(genre, list(MusicMood))
        return rng.pick(options)

    @staticmethod
    def _derive_tempo(genre: MusicGenre, mood: MusicMood, rng: PRNG) -> MusicTempo:
        """Derive tempo based on genre and mood."""
        # Mood-based tempo tendencies
        mood_tempos = {
            MusicMood.PEACEFUL: [MusicTempo.VERY_SLOW, MusicTempo.SLOW],
            MusicMood.SERENE: [MusicTempo.VERY_SLOW, MusicTempo.SLOW],
            MusicMood.MELANCHOLIC: [MusicTempo.SLOW, MusicTempo.MODERATE],
            MusicMood.SOMBER: [MusicTempo.VERY_SLOW, MusicTempo.SLOW],
            MusicMood.INTENSE: [MusicTempo.FAST, MusicTempo.VERY_FAST],
            MusicMood.AGGRESSIVE: [MusicTempo.FAST, MusicTempo.VERY_FAST],
            MusicMood.FRANTIC: [MusicTempo.VERY_FAST],
            MusicMood.EPIC: [MusicTempo.MODERATE, MusicTempo.UPBEAT, MusicTempo.VARIABLE],
            MusicMood.TRIUMPHANT: [MusicTempo.UPBEAT, MusicTempo.MODERATE],
            MusicMood.JOYFUL: [MusicTempo.UPBEAT, MusicTempo.FAST],
            MusicMood.ADVENTUROUS: [MusicTempo.UPBEAT, MusicTempo.MODERATE],
        }

        # Genre-based overrides
        genre_tempos = {
            MusicGenre.AMBIENT: [MusicTempo.VERY_SLOW, MusicTempo.SLOW],
            MusicGenre.LOFI: [MusicTempo.SLOW, MusicTempo.MODERATE],
            MusicGenre.METAL: [MusicTempo.FAST, MusicTempo.VERY_FAST],
            MusicGenre.DRUM_AND_BASS: [MusicTempo.VERY_FAST],
            MusicGenre.DUBSTEP: [MusicTempo.MODERATE, MusicTempo.UPBEAT],
            MusicGenre.TRANCE: [MusicTempo.UPBEAT, MusicTempo.FAST],
        }

        if genre in genre_tempos:
            return rng.pick(genre_tempos[genre])
        if mood in mood_tempos:
            return rng.pick(mood_tempos[mood])

        return rng.pick(list(MusicTempo))

    @staticmethod
    def _derive_purpose(genre: MusicGenre, mood: MusicMood, rng: PRNG) -> MusicPurpose:
        """Derive purpose based on genre and mood."""
        mood_purposes = {
            MusicMood.PEACEFUL: [MusicPurpose.MENU, MusicPurpose.AMBIENT, MusicPurpose.TOWN],
            MusicMood.INTENSE: [MusicPurpose.BATTLE, MusicPurpose.BOSS_FIGHT],
            MusicMood.AGGRESSIVE: [MusicPurpose.BATTLE, MusicPurpose.BOSS_FIGHT],
            MusicMood.EPIC: [MusicPurpose.MAIN_THEME, MusicPurpose.BOSS_FIGHT, MusicPurpose.TRAILER],
            MusicMood.TRIUMPHANT: [MusicPurpose.VICTORY, MusicPurpose.CREDITS],
            MusicMood.SOMBER: [MusicPurpose.DEFEAT, MusicPurpose.CUTSCENE],
            MusicMood.MYSTERIOUS: [MusicPurpose.EXPLORATION, MusicPurpose.DUNGEON],
            MusicMood.ADVENTUROUS: [MusicPurpose.EXPLORATION, MusicPurpose.OVERWORLD],
            MusicMood.DARK: [MusicPurpose.DUNGEON, MusicPurpose.HORROR],
            MusicMood.WHIMSICAL: [MusicPurpose.TOWN, MusicPurpose.TAVERN],
        }

        genre_purposes = {
            MusicGenre.BOSS_BATTLE: [MusicPurpose.BOSS_FIGHT],
            MusicGenre.AMBIENT: [MusicPurpose.AMBIENT, MusicPurpose.MENU],
            MusicGenre.LOFI: [MusicPurpose.BACKGROUND, MusicPurpose.MENU],
            MusicGenre.CINEMATIC: [MusicPurpose.CUTSCENE, MusicPurpose.TRAILER, MusicPurpose.MAIN_THEME],
        }

        if genre in genre_purposes:
            return rng.pick(genre_purposes[genre])
        if mood in mood_purposes:
            return rng.pick(mood_purposes[mood])

        return rng.pick(list(MusicPurpose))

    @staticmethod
    def _derive_era(genre: MusicGenre, rng: PRNG) -> MusicEra:
        """Derive era based on genre."""
        genre_eras = {
            MusicGenre.MEDIEVAL: [MusicEra.MEDIEVAL],
            MusicGenre.CELTIC: [MusicEra.MEDIEVAL, MusicEra.ANCIENT],
            MusicGenre.BAROQUE: [MusicEra.BAROQUE],
            MusicGenre.CLASSICAL: [MusicEra.CLASSICAL_ERA, MusicEra.ROMANTIC],
            MusicGenre.SYNTHWAVE: [MusicEra.MODERN, MusicEra.FUTURISTIC],
            MusicGenre.CHIPTUNE: [MusicEra.MODERN],
            MusicGenre.ELECTRONIC: [MusicEra.MODERN, MusicEra.FUTURISTIC],
            MusicGenre.TRIBAL: [MusicEra.ANCIENT],
            MusicGenre.EASTERN: [MusicEra.ANCIENT, MusicEra.TIMELESS],
        }
        options = genre_eras.get(genre, [MusicEra.TIMELESS, MusicEra.MODERN])
        return rng.pick(options)

    @staticmethod
    def _derive_mode(mood: MusicMood, rng: PRNG) -> MusicMode:
        """Derive musical mode based on mood."""
        mood_modes = {
            MusicMood.JOYFUL: [MusicMode.MAJOR, MusicMode.LYDIAN, MusicMode.MIXOLYDIAN],
            MusicMood.TRIUMPHANT: [MusicMode.MAJOR, MusicMode.LYDIAN],
            MusicMood.HOPEFUL: [MusicMode.MAJOR, MusicMode.DORIAN],
            MusicMood.PEACEFUL: [MusicMode.MAJOR, MusicMode.PENTATONIC, MusicMode.LYDIAN],
            MusicMood.MELANCHOLIC: [MusicMode.MINOR, MusicMode.AEOLIAN, MusicMode.DORIAN],
            MusicMood.SOMBER: [MusicMode.MINOR, MusicMode.AEOLIAN],
            MusicMood.DARK: [MusicMode.MINOR, MusicMode.PHRYGIAN, MusicMode.LOCRIAN],
            MusicMood.SINISTER: [MusicMode.PHRYGIAN, MusicMode.LOCRIAN, MusicMode.CHROMATIC],
            MusicMood.MYSTERIOUS: [MusicMode.DORIAN, MusicMode.PHRYGIAN, MusicMode.CHROMATIC],
            MusicMood.ETHEREAL: [MusicMode.LYDIAN, MusicMode.PENTATONIC],
            MusicMood.EPIC: [MusicMode.MINOR, MusicMode.DORIAN, MusicMode.MIXOLYDIAN],
            MusicMood.AGGRESSIVE: [MusicMode.PHRYGIAN, MusicMode.MINOR, MusicMode.CHROMATIC],
        }
        options = mood_modes.get(mood, [MusicMode.MINOR, MusicMode.MAJOR])
        return rng.pick(options)

    @staticmethod
    def _derive_dynamics(mood: MusicMood, tempo: MusicTempo, rng: PRNG) -> MusicDynamics:
        """Derive dynamics based on mood and tempo."""
        if mood in [MusicMood.PEACEFUL, MusicMood.SERENE]:
            return rng.pick([MusicDynamics.QUIET, MusicDynamics.INTIMATE])
        if mood in [MusicMood.AGGRESSIVE, MusicMood.FRANTIC]:
            return rng.pick([MusicDynamics.LOUD, MusicDynamics.EXPLOSIVE])
        if mood == MusicMood.EPIC:
            return rng.pick([MusicDynamics.DYNAMIC, MusicDynamics.BUILDING])
        if tempo == MusicTempo.VARIABLE:
            return MusicDynamics.DYNAMIC

        return rng.pick(list(MusicDynamics))

    @staticmethod
    def _derive_vocals(genre: MusicGenre, purpose: MusicPurpose, rng: PRNG) -> bool:
        """Derive whether to include vocals."""
        # Some genres typically have vocals
        vocal_genres = [MusicGenre.CHORAL, MusicGenre.ROCK, MusicGenre.METAL]
        if genre in vocal_genres:
            return rng.bool(0.7)

        # Some purposes typically don't have vocals
        no_vocal_purposes = [
            MusicPurpose.AMBIENT, MusicPurpose.MENU, MusicPurpose.EXPLORATION,
        ]
        if purpose in no_vocal_purposes:
            return rng.bool(0.1)

        return rng.bool(0.25)

    @staticmethod
    def _generate_traits(
        seed: str,
        genre: MusicGenre,
        mood: MusicMood,
        tempo: MusicTempo,
        purpose: MusicPurpose,
        era: MusicEra,
        mode: MusicMode,
        dynamics: MusicDynamics,
        has_vocals: bool,
        complexity: int,
    ) -> MusicTraits:
        """Generate traits based on seed and attributes."""
        seed_num = seed_to_number(seed)
        rng = PRNG(seed_num + 7919)

        # Determine primary instruments based on genre
        instruments = MusicSpec._get_instruments(genre, era, rng)

        # Vocal type if has vocals
        vocal_type = ""
        if has_vocals:
            vocal_types = {
                MusicGenre.CHORAL: ["choir", "gregorian chant", "epic choir", "angelic voices"],
                MusicGenre.METAL: ["harsh vocals", "clean vocals", "growls"],
                MusicGenre.CELTIC: ["folk singer", "bardic vocals"],
                MusicGenre.EASTERN: ["throat singing", "chanting"],
                MusicGenre.TRIBAL: ["tribal chanting", "war chants"],
            }
            options = vocal_types.get(genre, ["choir", "solo vocals", "chanting", "vocalizations"])
            vocal_type = rng.pick(options)

        # Structure based on purpose and complexity
        has_buildup = purpose in [
            MusicPurpose.BOSS_FIGHT, MusicPurpose.TRAILER, MusicPurpose.DRAMATIC,
        ] or (dynamics == MusicDynamics.BUILDING)

        has_drop = genre in [
            MusicGenre.DUBSTEP, MusicGenre.ELECTRONIC, MusicGenre.DRUM_AND_BASS,
        ] and rng.bool(0.6)

        # Loopable based on purpose
        loopable_purposes = [
            MusicPurpose.AMBIENT, MusicPurpose.EXPLORATION, MusicPurpose.BATTLE,
            MusicPurpose.MENU, MusicPurpose.BACKGROUND, MusicPurpose.TOWN,
            MusicPurpose.DUNGEON, MusicPurpose.OVERWORLD, MusicPurpose.TAVERN,
        ]
        is_loopable = purpose in loopable_purposes

        # Duration hint
        if purpose in [MusicPurpose.INTRO, MusicPurpose.VICTORY, MusicPurpose.DEFEAT]:
            duration_hint = "short"
        elif purpose in [MusicPurpose.MAIN_THEME, MusicPurpose.CREDITS, MusicPurpose.TRAILER]:
            duration_hint = "long"
        elif purpose in [MusicPurpose.AMBIENT]:
            duration_hint = "extended"
        else:
            duration_hint = "medium"

        return MusicTraits(
            genre=genre,
            mood=mood,
            tempo=tempo,
            purpose=purpose,
            era=era,
            mode=mode,
            dynamics=dynamics,
            primary_instruments=instruments,
            has_vocals=has_vocals,
            vocal_type=vocal_type,
            has_buildup=has_buildup,
            has_drop=has_drop,
            is_loopable=is_loopable,
            duration_hint=duration_hint,
        )

    @staticmethod
    def _get_instruments(genre: MusicGenre, era: MusicEra, rng: PRNG) -> List[str]:
        """Get appropriate instruments for genre and era."""
        genre_instruments = {
            MusicGenre.ORCHESTRAL: [
                ["strings", "brass", "woodwinds", "percussion"],
                ["full orchestra", "timpani", "french horns"],
                ["violins", "cellos", "trumpets", "choir"],
            ],
            MusicGenre.CINEMATIC: [
                ["epic orchestra", "percussion", "brass"],
                ["strings", "choir", "taiko drums"],
                ["hybrid orchestra", "synths", "percussion"],
            ],
            MusicGenre.ELECTRONIC: [
                ["synthesizers", "drum machine", "bass"],
                ["pads", "arpeggios", "electronic drums"],
                ["synth leads", "sub bass", "hi-hats"],
            ],
            MusicGenre.SYNTHWAVE: [
                ["analog synths", "drum machine", "bass synth"],
                ["retro synths", "gated reverb drums", "arpeggiator"],
            ],
            MusicGenre.AMBIENT: [
                ["pads", "atmospheric textures", "drones"],
                ["field recordings", "synth pads", "reverb"],
            ],
            MusicGenre.METAL: [
                ["distorted guitars", "double bass drums", "bass guitar"],
                ["heavy guitars", "blast beats", "growls"],
            ],
            MusicGenre.ROCK: [
                ["electric guitar", "drums", "bass guitar"],
                ["power chords", "rock drums", "lead guitar"],
            ],
            MusicGenre.CELTIC: [
                ["fiddle", "tin whistle", "bodhrán", "harp"],
                ["uilleann pipes", "acoustic guitar", "flute"],
            ],
            MusicGenre.MEDIEVAL: [
                ["lute", "hurdy-gurdy", "recorder", "drums"],
                ["medieval flute", "harp", "percussion"],
            ],
            MusicGenre.EASTERN: [
                ["sitar", "tabla", "tanpura"],
                ["erhu", "guzheng", "pipa"],
                ["shamisen", "koto", "taiko"],
            ],
            MusicGenre.TRIBAL: [
                ["tribal drums", "djembe", "chanting"],
                ["frame drums", "rattles", "didgeridoo"],
            ],
            MusicGenre.CHIPTUNE: [
                ["8-bit synths", "square waves", "noise channel"],
                ["NES sounds", "pulse waves", "triangle bass"],
            ],
            MusicGenre.JAZZ: [
                ["saxophone", "piano", "double bass", "drums"],
                ["trumpet", "brushed drums", "walking bass"],
            ],
            MusicGenre.LOFI: [
                ["mellow piano", "vinyl crackle", "soft drums"],
                ["rhodes", "tape hiss", "lo-fi beats"],
            ],
            MusicGenre.CHORAL: [
                ["choir", "organ", "bells"],
                ["mixed choir", "strings", "brass"],
            ],
            MusicGenre.BOSS_BATTLE: [
                ["orchestra", "choir", "heavy percussion"],
                ["distorted orchestra", "taiko", "brass stabs"],
            ],
        }

        options = genre_instruments.get(genre, [["orchestra", "strings", "percussion"]])
        return rng.pick(options)

    @staticmethod
    def _calculate_rarity(traits: MusicTraits, complexity: int) -> RarityTier:
        """Calculate rarity tier from traits and complexity."""
        score = 0.0

        # Complexity adds rarity
        score += complexity / 3.0

        # Exotic genres
        exotic_genres = {
            MusicGenre.BOSS_BATTLE: 1.5,
            MusicGenre.CINEMATIC: 1,
            MusicGenre.CHORAL: 1,
            MusicGenre.TRIBAL: 1,
            MusicGenre.EASTERN: 1,
        }
        score += exotic_genres.get(traits.genre, 0)

        # Epic/complex features
        if traits.mood == MusicMood.EPIC:
            score += 1
        if traits.has_vocals:
            score += 0.5
        if traits.has_buildup:
            score += 0.5
        if traits.dynamics == MusicDynamics.DYNAMIC:
            score += 0.5

        # Main theme / boss fight purposes
        if traits.purpose in [MusicPurpose.MAIN_THEME, MusicPurpose.BOSS_FIGHT, MusicPurpose.TRAILER]:
            score += 1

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
            "genre": self.traits.genre.value,
            "mood": self.traits.mood.value,
            "tempo": self.traits.tempo.value,
            "purpose": self.traits.purpose.value,
            "era": self.traits.era.value,
            "mode": self.traits.mode.value,
            "dynamics": self.traits.dynamics.value,
            "has_vocals": self.traits.has_vocals,
            "is_loopable": self.traits.is_loopable,
        })
        return base


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT VOCABULARY
# ═══════════════════════════════════════════════════════════════════════════════

GENRE_PROMPTS: Dict[MusicGenre, Dict[str, str]] = {
    MusicGenre.ORCHESTRAL: {
        "style": "orchestral music, symphonic arrangement",
        "description": "full orchestra, classical instruments, rich harmonies",
    },
    MusicGenre.CINEMATIC: {
        "style": "cinematic score, film music, epic soundtrack",
        "description": "movie quality, dramatic arrangement, production value",
    },
    MusicGenre.CLASSICAL: {
        "style": "classical music, traditional composition",
        "description": "formal structure, acoustic instruments, refined",
    },
    MusicGenre.BAROQUE: {
        "style": "baroque music, ornate classical",
        "description": "harpsichord, ornamental melodies, counterpoint, period instruments",
    },
    MusicGenre.ELECTRONIC: {
        "style": "electronic music, synthesizer-based",
        "description": "electronic production, synth sounds, modern production",
    },
    MusicGenre.SYNTHWAVE: {
        "style": "synthwave, retrowave, 80s synth",
        "description": "retro synthesizers, analog warmth, nostalgic 80s feel",
    },
    MusicGenre.AMBIENT: {
        "style": "ambient music, atmospheric soundscape",
        "description": "atmospheric textures, evolving pads, immersive sound",
    },
    MusicGenre.CHIPTUNE: {
        "style": "chiptune, 8-bit music, retro game music",
        "description": "8-bit sounds, video game style, nostalgic bleeps",
    },
    MusicGenre.METAL: {
        "style": "metal music, heavy metal",
        "description": "heavy guitars, powerful drums, intense energy",
    },
    MusicGenre.ROCK: {
        "style": "rock music, guitar-driven",
        "description": "electric guitars, rock drums, energetic",
    },
    MusicGenre.FOLK: {
        "style": "folk music, traditional acoustic",
        "description": "acoustic instruments, folk melodies, organic sound",
    },
    MusicGenre.CELTIC: {
        "style": "celtic music, Irish/Scottish traditional",
        "description": "celtic instruments, folk melodies, traditional feel",
    },
    MusicGenre.MEDIEVAL: {
        "style": "medieval music, renaissance faire",
        "description": "period instruments, ancient melodies, historical",
    },
    MusicGenre.EASTERN: {
        "style": "eastern music, Asian traditional",
        "description": "traditional eastern instruments, pentatonic scales, exotic",
    },
    MusicGenre.TRIBAL: {
        "style": "tribal music, world percussion",
        "description": "tribal drums, ethnic percussion, primal rhythms",
    },
    MusicGenre.JAZZ: {
        "style": "jazz music, improvisational",
        "description": "jazz instruments, swing feel, sophisticated harmonies",
    },
    MusicGenre.LOFI: {
        "style": "lo-fi music, chill beats",
        "description": "lo-fi aesthetics, mellow vibes, relaxed production",
    },
    MusicGenre.CHORAL: {
        "style": "choral music, vocal ensemble",
        "description": "choir voices, harmonized vocals, sacred sound",
    },
    MusicGenre.BOSS_BATTLE: {
        "style": "boss battle music, intense game music",
        "description": "epic intensity, battle tension, climactic energy",
    },
    MusicGenre.DUBSTEP: {
        "style": "dubstep, bass music",
        "description": "heavy bass drops, wobble bass, electronic beats",
    },
    MusicGenre.DRUM_AND_BASS: {
        "style": "drum and bass, jungle",
        "description": "fast breakbeats, rolling bass, high energy",
    },
    MusicGenre.TRANCE: {
        "style": "trance music, uplifting trance",
        "description": "euphoric synths, driving beats, melodic progression",
    },
    MusicGenre.PROGRESSIVE: {
        "style": "progressive rock/metal, complex arrangement",
        "description": "complex time signatures, technical playing, epic structures",
    },
    MusicGenre.POST_ROCK: {
        "style": "post-rock, atmospheric rock",
        "description": "building crescendos, atmospheric guitars, emotional",
    },
    MusicGenre.NORDIC: {
        "style": "nordic folk, Scandinavian music",
        "description": "nordic instruments, haunting melodies, cold atmosphere",
    },
    MusicGenre.WORLD: {
        "style": "world music, global fusion",
        "description": "multicultural influences, diverse instruments, global sound",
    },
    MusicGenre.FUSION: {
        "style": "fusion music, genre-blending",
        "description": "mixed genres, creative combination, unique blend",
    },
    MusicGenre.CHAMBER: {
        "style": "chamber music, small ensemble",
        "description": "intimate ensemble, refined playing, detailed arrangement",
    },
    MusicGenre.TECHNO: {
        "style": "techno, electronic dance music",
        "description": "driving beats, repetitive patterns, hypnotic groove",
    },
    MusicGenre.BLUES: {
        "style": "blues music, soulful",
        "description": "blues scales, emotional expression, raw feeling",
    },
}

MOOD_PROMPTS: Dict[MusicMood, str] = {
    MusicMood.TRIUMPHANT: "triumphant, victorious, glorious achievement",
    MusicMood.HEROIC: "heroic, brave, courageous spirit",
    MusicMood.JOYFUL: "joyful, happy, uplifting celebration",
    MusicMood.PEACEFUL: "peaceful, calm, tranquil serenity",
    MusicMood.SERENE: "serene, gentle, quiet beauty",
    MusicMood.HOPEFUL: "hopeful, optimistic, bright future",
    MusicMood.WHIMSICAL: "whimsical, playful, lighthearted fun",
    MusicMood.ADVENTUROUS: "adventurous, exciting, journey spirit",
    MusicMood.MYSTERIOUS: "mysterious, enigmatic, intriguing secrets",
    MusicMood.ETHEREAL: "ethereal, otherworldly, floating dreams",
    MusicMood.CONTEMPLATIVE: "contemplative, thoughtful, introspective",
    MusicMood.NOSTALGIC: "nostalgic, wistful, bittersweet memories",
    MusicMood.EPIC: "epic, grand, majestic scale",
    MusicMood.MAJESTIC: "majestic, regal, noble grandeur",
    MusicMood.MELANCHOLIC: "melancholic, sad, sorrowful beauty",
    MusicMood.SOMBER: "somber, dark, heavy mood",
    MusicMood.TENSE: "tense, suspenseful, edge of seat",
    MusicMood.OMINOUS: "ominous, foreboding, dark threat",
    MusicMood.DARK: "dark, sinister, shadowy presence",
    MusicMood.SINISTER: "sinister, evil, malevolent energy",
    MusicMood.TRAGIC: "tragic, heartbreaking, profound loss",
    MusicMood.INTENSE: "intense, powerful, overwhelming force",
    MusicMood.AGGRESSIVE: "aggressive, fierce, raw power",
    MusicMood.FRANTIC: "frantic, chaotic, urgent panic",
    MusicMood.SUSPENSEFUL: "suspenseful, tension building, anticipation",
}

TEMPO_PROMPTS: Dict[MusicTempo, str] = {
    MusicTempo.VERY_SLOW: "very slow tempo, largo, around 50 BPM",
    MusicTempo.SLOW: "slow tempo, adagio, around 70 BPM",
    MusicTempo.MODERATE: "moderate tempo, andante, around 100 BPM",
    MusicTempo.UPBEAT: "upbeat tempo, allegretto, around 120 BPM",
    MusicTempo.FAST: "fast tempo, allegro, around 140 BPM",
    MusicTempo.VERY_FAST: "very fast tempo, presto, around 170 BPM",
    MusicTempo.VARIABLE: "variable tempo, tempo changes, dynamic pacing",
}

PURPOSE_PROMPTS: Dict[MusicPurpose, str] = {
    MusicPurpose.MAIN_THEME: "main theme music, title screen, memorable melody",
    MusicPurpose.MENU: "menu music, title screen, relaxed background",
    MusicPurpose.EXPLORATION: "exploration music, wandering, discovery theme",
    MusicPurpose.BATTLE: "battle music, combat theme, action music",
    MusicPurpose.BOSS_FIGHT: "boss fight music, epic confrontation, climactic battle",
    MusicPurpose.VICTORY: "victory fanfare, triumph music, win theme",
    MusicPurpose.DEFEAT: "defeat music, game over, loss theme",
    MusicPurpose.CUTSCENE: "cutscene music, cinematic score, story moment",
    MusicPurpose.AMBIENT: "ambient background, atmospheric, environmental",
    MusicPurpose.TAVERN: "tavern music, inn theme, cozy establishment",
    MusicPurpose.DUNGEON: "dungeon music, underground theme, dark exploration",
    MusicPurpose.OVERWORLD: "overworld music, world map theme, adventure",
    MusicPurpose.TOWN: "town music, village theme, peaceful settlement",
    MusicPurpose.CREDITS: "credits music, ending theme, conclusion",
    MusicPurpose.DRAMATIC: "dramatic music, emotional moment, story climax",
    MusicPurpose.ROMANTIC: "romantic music, love theme, tender moment",
    MusicPurpose.COMEDY: "comedic music, funny theme, lighthearted",
    MusicPurpose.HORROR: "horror music, scary theme, frightening atmosphere",
    MusicPurpose.BACKGROUND: "background music, underscore, subtle presence",
    MusicPurpose.TRAILER: "trailer music, promotional, hype building",
    MusicPurpose.INTRO: "intro music, opening, beginning theme",
    MusicPurpose.OUTRO: "outro music, ending, closing theme",
}

ERA_PROMPTS: Dict[MusicEra, str] = {
    MusicEra.ANCIENT: "ancient music style, primordial, archaic sound",
    MusicEra.MEDIEVAL: "medieval music style, middle ages, historical",
    MusicEra.RENAISSANCE: "renaissance music style, early modern, refined",
    MusicEra.BAROQUE: "baroque music style, ornate, elaborate",
    MusicEra.CLASSICAL_ERA: "classical era style, formal, structured",
    MusicEra.ROMANTIC: "romantic era style, emotional, expressive",
    MusicEra.MODERN: "modern music style, contemporary, current",
    MusicEra.FUTURISTIC: "futuristic music style, sci-fi, advanced",
    MusicEra.TIMELESS: "timeless quality, eternal, ageless",
}

MODE_PROMPTS: Dict[MusicMode, str] = {
    MusicMode.MAJOR: "major key, bright, uplifting tonality",
    MusicMode.MINOR: "minor key, darker, serious tonality",
    MusicMode.DORIAN: "dorian mode, minor with bright sixth",
    MusicMode.PHRYGIAN: "phrygian mode, spanish, exotic flavor",
    MusicMode.LYDIAN: "lydian mode, dreamy, floating quality",
    MusicMode.MIXOLYDIAN: "mixolydian mode, bluesy major feel",
    MusicMode.AEOLIAN: "aeolian mode, natural minor, melancholic",
    MusicMode.LOCRIAN: "locrian mode, unstable, dark dissonance",
    MusicMode.CHROMATIC: "chromatic, atonal elements, tension",
    MusicMode.PENTATONIC: "pentatonic scale, eastern, folk feel",
}

DYNAMICS_PROMPTS: Dict[MusicDynamics, str] = {
    MusicDynamics.QUIET: "quiet dynamics, soft, gentle volume",
    MusicDynamics.BUILDING: "building dynamics, crescendo, growing intensity",
    MusicDynamics.LOUD: "loud dynamics, powerful, strong volume",
    MusicDynamics.DYNAMIC: "dynamic range, soft to loud, expressive variation",
    MusicDynamics.INTIMATE: "intimate dynamics, close, personal feel",
    MusicDynamics.EXPLOSIVE: "explosive dynamics, sudden peaks, dramatic hits",
}


# ═══════════════════════════════════════════════════════════════════════════════
# MUSIC COMPOSER
# ═══════════════════════════════════════════════════════════════════════════════


class MusicComposer(PromptComposer[MusicSpec]):
    """
    Composes prompts from music specifications.
    Optimized for audio generation models like Suno, Udio, etc.
    """

    artifact_type = ArtifactType.MUSIC

    def __init__(self, variation_seed: Optional[int] = None):
        self.variation_seed = variation_seed

    def compose(self, spec: MusicSpec) -> ComposedPrompt:
        """Compose a complete prompt from a music specification."""
        seed_num = seed_to_number(spec.seed)
        rng = PRNG(self.variation_seed if self.variation_seed else seed_num + 31337)

        components: Dict[str, str] = {}
        prompt_parts: List[str] = []

        # 1. Genre
        genre_dict = GENRE_PROMPTS.get(spec.traits.genre, GENRE_PROMPTS[MusicGenre.ORCHESTRAL])
        components["genre"] = genre_dict["style"]
        prompt_parts.append(genre_dict["style"])
        prompt_parts.append(genre_dict["description"])

        # 2. Mood
        mood_str = MOOD_PROMPTS[spec.traits.mood]
        components["mood"] = mood_str
        prompt_parts.append(mood_str)

        # 3. Tempo
        tempo_str = TEMPO_PROMPTS[spec.traits.tempo]
        components["tempo"] = tempo_str
        prompt_parts.append(tempo_str)

        # 4. Purpose
        purpose_str = PURPOSE_PROMPTS[spec.traits.purpose]
        components["purpose"] = purpose_str
        prompt_parts.append(purpose_str)

        # 5. Era (if not timeless)
        if spec.traits.era != MusicEra.TIMELESS:
            era_str = ERA_PROMPTS[spec.traits.era]
            components["era"] = era_str
            prompt_parts.append(era_str)

        # 6. Mode/tonality
        mode_str = MODE_PROMPTS[spec.traits.mode]
        components["mode"] = mode_str
        prompt_parts.append(mode_str)

        # 7. Dynamics
        dynamics_str = DYNAMICS_PROMPTS[spec.traits.dynamics]
        components["dynamics"] = dynamics_str
        prompt_parts.append(dynamics_str)

        # 8. Instruments
        if spec.traits.primary_instruments:
            instruments_str = ", ".join(spec.traits.primary_instruments)
            components["instruments"] = instruments_str
            prompt_parts.append(instruments_str)

        # 9. Vocals
        if spec.traits.has_vocals and spec.traits.vocal_type:
            components["vocals"] = spec.traits.vocal_type
            prompt_parts.append(spec.traits.vocal_type)

        # 10. Structure hints
        structure_parts = []
        if spec.traits.has_buildup:
            structure_parts.append("building intensity")
        if spec.traits.has_drop:
            structure_parts.append("with drop")
        if spec.traits.is_loopable:
            structure_parts.append("seamlessly loopable")

        if structure_parts:
            structure_str = ", ".join(structure_parts)
            components["structure"] = structure_str
            prompt_parts.append(structure_str)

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
                "genre": spec.traits.genre.value,
                "mood": spec.traits.mood.value,
                "tempo": spec.traits.tempo.value,
                "purpose": spec.traits.purpose.value,
                "era": spec.traits.era.value,
                "mode": spec.traits.mode.value,
                "has_vocals": spec.traits.has_vocals,
                "is_loopable": spec.traits.is_loopable,
                "duration_hint": spec.traits.duration_hint,
                "rarity": spec.rarity.value,
            },
        )

    def _compose_negative_prompt(self, spec: MusicSpec) -> str:
        """Compose negative prompt to avoid common issues."""
        negatives = [
            # Quality
            "low quality", "distorted", "clipping", "noise",
            # Unwanted
            "off-key", "out of tune", "dissonant mistakes",
            "abrupt ending", "awkward transition",
        ]

        # If no vocals wanted
        if not spec.traits.has_vocals:
            negatives.extend(["vocals", "singing", "voice", "lyrics"])

        # Genre-specific negatives
        if spec.traits.genre == MusicGenre.AMBIENT:
            negatives.extend(["drums", "percussion", "fast tempo"])
        elif spec.traits.genre == MusicGenre.CLASSICAL:
            negatives.extend(["electronic", "synthesizer", "distortion"])

        return ", ".join(negatives)


# ═══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ═══════════════════════════════════════════════════════════════════════════════

register_spec(ArtifactType.MUSIC, MusicSpec)
register_composer(ArtifactType.MUSIC, MusicComposer)


# ═══════════════════════════════════════════════════════════════════════════════
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


def compose_music_prompt(
    seed: str,
    intention: str = "",
    genre: Optional[MusicGenre] = None,
    mood: Optional[MusicMood] = None,
    tempo: Optional[MusicTempo] = None,
    purpose: Optional[MusicPurpose] = None,
    era: Optional[MusicEra] = None,
    mode: Optional[MusicMode] = None,
    dynamics: Optional[MusicDynamics] = None,
    has_vocals: Optional[bool] = None,
) -> ComposedPrompt:
    """
    Convenience function to generate a music prompt from a seed.

    Example:
        >>> result = compose_music_prompt("battle_theme", genre=MusicGenre.ORCHESTRAL, mood=MusicMood.EPIC)
        >>> print(result.prompt)
    """
    spec = MusicSpec.from_seed(
        seed=seed,
        intention=intention,
        genre=genre,
        mood=mood,
        tempo=tempo,
        purpose=purpose,
        era=era,
        mode=mode,
        dynamics=dynamics,
        has_vocals=has_vocals,
    )
    composer = MusicComposer()
    return composer.compose(spec)
