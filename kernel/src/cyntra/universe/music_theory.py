"""
MusicTheoryCore - Comprehensive music theory library for procedural composition.

Provides:
1. Note/Pitch representation with enharmonic awareness
2. Intervals and interval arithmetic
3. Scales (major, minor, modes, pentatonic, blues, etc.)
4. Chords (triads, 7ths, 9ths, 11ths, 13ths, alterations)
5. Chord progressions with functional harmony
6. Tension/release curves for emotional arcs
7. Key detection and modulation paths
8. Leitmotif system with theme transformations

Based on common practice harmony with extensions for film/game scoring.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, field
from enum import Enum, IntEnum

# =============================================================================
# Core Pitch Classes
# =============================================================================


class PitchClass(IntEnum):
    """The 12 pitch classes (semitones from C)."""

    C = 0
    Cs = Db = 1
    D = 2
    Ds = Eb = 3
    E = 4
    F = 5
    Fs = Gb = 6
    G = 7
    Gs = Ab = 8
    A = 9
    As = Bb = 10
    B = 11


# Enharmonic name mappings
PITCH_NAMES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
PITCH_NAMES_FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]

# Parse pitch names to semitones
PITCH_NAME_TO_SEMITONE = {
    "C": 0,
    "C#": 1,
    "Db": 1,
    "D": 2,
    "D#": 3,
    "Eb": 3,
    "E": 4,
    "Fb": 4,
    "E#": 5,
    "F": 5,
    "F#": 6,
    "Gb": 6,
    "G": 7,
    "G#": 8,
    "Ab": 8,
    "A": 9,
    "A#": 10,
    "Bb": 10,
    "B": 11,
    "Cb": 11,
    "B#": 0,
}


@dataclass(frozen=True)
class Note:
    """A musical note with pitch class and octave."""

    pitch_class: int  # 0-11 semitones from C
    octave: int = 4  # MIDI octave (middle C = C4 = 60)

    @classmethod
    def from_name(cls, name: str) -> Note:
        """Parse note from string like 'C4', 'F#5', 'Bb3'."""
        # Extract pitch and octave
        if len(name) >= 2 and name[-1].isdigit():
            if len(name) >= 3 and name[-2].isdigit():
                pitch_str = name[:-2]
                octave = int(name[-2:])
            else:
                pitch_str = name[:-1]
                octave = int(name[-1])
        else:
            pitch_str = name
            octave = 4

        pitch_class = PITCH_NAME_TO_SEMITONE.get(pitch_str)
        if pitch_class is None:
            raise ValueError(f"Invalid pitch: {pitch_str}")

        return cls(pitch_class=pitch_class, octave=octave)

    @classmethod
    def from_midi(cls, midi_note: int) -> Note:
        """Create note from MIDI note number."""
        return cls(pitch_class=midi_note % 12, octave=midi_note // 12 - 1)

    @property
    def midi(self) -> int:
        """Get MIDI note number."""
        return (self.octave + 1) * 12 + self.pitch_class

    @property
    def frequency(self) -> float:
        """Get frequency in Hz (A4 = 440Hz)."""
        return 440.0 * (2 ** ((self.midi - 69) / 12))

    def transpose(self, semitones: int) -> Note:
        """Transpose by semitones."""
        new_midi = self.midi + semitones
        return Note.from_midi(new_midi)

    def name(self, prefer_sharps: bool = True) -> str:
        """Get note name."""
        names = PITCH_NAMES_SHARP if prefer_sharps else PITCH_NAMES_FLAT
        return f"{names[self.pitch_class]}{self.octave}"

    def __str__(self) -> str:
        return self.name()

    def __repr__(self) -> str:
        return f"Note({self.name()})"


# =============================================================================
# Intervals
# =============================================================================


class Interval(IntEnum):
    """Musical intervals in semitones."""

    UNISON = P1 = 0
    MINOR_SECOND = m2 = 1
    MAJOR_SECOND = M2 = 2
    MINOR_THIRD = m3 = 3
    MAJOR_THIRD = M3 = 4
    PERFECT_FOURTH = P4 = 5
    TRITONE = TT = 6
    PERFECT_FIFTH = P5 = 7
    MINOR_SIXTH = m6 = 8
    MAJOR_SIXTH = M6 = 9
    MINOR_SEVENTH = m7 = 10
    MAJOR_SEVENTH = M7 = 11
    OCTAVE = P8 = 12
    MINOR_NINTH = m9 = 13
    MAJOR_NINTH = M9 = 14
    MINOR_TENTH = m10 = 15
    MAJOR_TENTH = M10 = 16
    PERFECT_ELEVENTH = P11 = 17
    SHARP_ELEVENTH = s11 = 18
    PERFECT_TWELFTH = P12 = 19
    MINOR_THIRTEENTH = m13 = 20
    MAJOR_THIRTEENTH = M13 = 21


INTERVAL_NAMES = {
    0: "P1",
    1: "m2",
    2: "M2",
    3: "m3",
    4: "M3",
    5: "P4",
    6: "TT",
    7: "P5",
    8: "m6",
    9: "M6",
    10: "m7",
    11: "M7",
    12: "P8",
    13: "m9",
    14: "M9",
    15: "m10",
    16: "M10",
    17: "P11",
    18: "#11",
    19: "P12",
    20: "m13",
    21: "M13",
}


# =============================================================================
# Scales
# =============================================================================


class ScaleType(str, Enum):
    """Common scale types."""

    MAJOR = "major"
    NATURAL_MINOR = "natural_minor"
    HARMONIC_MINOR = "harmonic_minor"
    MELODIC_MINOR = "melodic_minor"

    # Modes
    IONIAN = "ionian"  # Same as major
    DORIAN = "dorian"
    PHRYGIAN = "phrygian"
    LYDIAN = "lydian"
    MIXOLYDIAN = "mixolydian"
    AEOLIAN = "aeolian"  # Same as natural minor
    LOCRIAN = "locrian"

    # Pentatonic
    MAJOR_PENTATONIC = "major_pentatonic"
    MINOR_PENTATONIC = "minor_pentatonic"

    # Blues
    BLUES = "blues"

    # Exotic
    WHOLE_TONE = "whole_tone"
    DIMINISHED = "diminished"  # Half-whole
    CHROMATIC = "chromatic"


# Scale intervals from root (in semitones)
SCALE_INTERVALS: dict[ScaleType, tuple[int, ...]] = {
    ScaleType.MAJOR: (0, 2, 4, 5, 7, 9, 11),
    ScaleType.NATURAL_MINOR: (0, 2, 3, 5, 7, 8, 10),
    ScaleType.HARMONIC_MINOR: (0, 2, 3, 5, 7, 8, 11),
    ScaleType.MELODIC_MINOR: (0, 2, 3, 5, 7, 9, 11),
    ScaleType.IONIAN: (0, 2, 4, 5, 7, 9, 11),
    ScaleType.DORIAN: (0, 2, 3, 5, 7, 9, 10),
    ScaleType.PHRYGIAN: (0, 1, 3, 5, 7, 8, 10),
    ScaleType.LYDIAN: (0, 2, 4, 6, 7, 9, 11),
    ScaleType.MIXOLYDIAN: (0, 2, 4, 5, 7, 9, 10),
    ScaleType.AEOLIAN: (0, 2, 3, 5, 7, 8, 10),
    ScaleType.LOCRIAN: (0, 1, 3, 5, 6, 8, 10),
    ScaleType.MAJOR_PENTATONIC: (0, 2, 4, 7, 9),
    ScaleType.MINOR_PENTATONIC: (0, 3, 5, 7, 10),
    ScaleType.BLUES: (0, 3, 5, 6, 7, 10),
    ScaleType.WHOLE_TONE: (0, 2, 4, 6, 8, 10),
    ScaleType.DIMINISHED: (0, 1, 3, 4, 6, 7, 9, 10),
    ScaleType.CHROMATIC: tuple(range(12)),
}


@dataclass
class Scale:
    """A musical scale."""

    root: int  # Pitch class (0-11)
    scale_type: ScaleType

    @classmethod
    def from_name(cls, name: str) -> Scale:
        """Parse scale from string like 'C major', 'F# minor'."""
        parts = name.split()
        root_name = parts[0]
        scale_name = " ".join(parts[1:]).lower().replace(" ", "_")

        root = PITCH_NAME_TO_SEMITONE.get(root_name)
        if root is None:
            raise ValueError(f"Invalid root: {root_name}")

        # Map common names
        name_mapping = {
            "major": ScaleType.MAJOR,
            "minor": ScaleType.NATURAL_MINOR,
            "natural_minor": ScaleType.NATURAL_MINOR,
            "harmonic_minor": ScaleType.HARMONIC_MINOR,
            "melodic_minor": ScaleType.MELODIC_MINOR,
        }

        scale_type = name_mapping.get(scale_name)
        if scale_type is None:
            try:
                scale_type = ScaleType(scale_name)
            except ValueError as e:
                raise ValueError(f"Unknown scale type: {scale_name}") from e

        return cls(root=root, scale_type=scale_type)

    @property
    def intervals(self) -> tuple[int, ...]:
        """Get scale intervals."""
        return SCALE_INTERVALS[self.scale_type]

    def notes(self, octave: int = 4) -> list[Note]:
        """Get all notes in the scale for given octave."""
        return [
            Note(pitch_class=(self.root + interval) % 12, octave=octave)
            for interval in self.intervals
        ]

    def pitch_classes(self) -> list[int]:
        """Get pitch classes in the scale."""
        return [(self.root + i) % 12 for i in self.intervals]

    def contains(self, note: Note) -> bool:
        """Check if note is in scale."""
        return note.pitch_class in self.pitch_classes()

    def degree(self, n: int, octave: int = 4) -> Note:
        """Get nth degree of scale (1-indexed)."""
        if n < 1 or n > len(self.intervals):
            raise ValueError(f"Degree {n} out of range for scale")
        interval = self.intervals[n - 1]
        return Note(pitch_class=(self.root + interval) % 12, octave=octave)

    def relative_minor(self) -> Scale:
        """Get relative minor (if major)."""
        if self.scale_type == ScaleType.MAJOR:
            return Scale(root=(self.root + 9) % 12, scale_type=ScaleType.NATURAL_MINOR)
        raise ValueError("Relative minor only defined for major scales")

    def relative_major(self) -> Scale:
        """Get relative major (if minor)."""
        if self.scale_type == ScaleType.NATURAL_MINOR:
            return Scale(root=(self.root + 3) % 12, scale_type=ScaleType.MAJOR)
        raise ValueError("Relative major only defined for natural minor scales")

    def parallel_minor(self) -> Scale:
        """Get parallel minor (same root)."""
        return Scale(root=self.root, scale_type=ScaleType.NATURAL_MINOR)

    def parallel_major(self) -> Scale:
        """Get parallel major (same root)."""
        return Scale(root=self.root, scale_type=ScaleType.MAJOR)

    def name(self, prefer_sharps: bool = True) -> str:
        """Get scale name."""
        names = PITCH_NAMES_SHARP if prefer_sharps else PITCH_NAMES_FLAT
        return f"{names[self.root]} {self.scale_type.value}"

    def __str__(self) -> str:
        return self.name()


# =============================================================================
# Chords
# =============================================================================


class ChordQuality(str, Enum):
    """Chord qualities."""

    MAJOR = "maj"
    MINOR = "min"
    DIMINISHED = "dim"
    AUGMENTED = "aug"

    # Seventh chords
    MAJOR_SEVENTH = "maj7"
    MINOR_SEVENTH = "min7"
    DOMINANT_SEVENTH = "7"
    DIMINISHED_SEVENTH = "dim7"
    HALF_DIMINISHED = "m7b5"
    MINOR_MAJOR_SEVENTH = "minMaj7"
    AUGMENTED_MAJOR_SEVENTH = "augMaj7"

    # Extended
    NINTH = "9"
    MAJOR_NINTH = "maj9"
    MINOR_NINTH = "min9"
    ELEVENTH = "11"
    THIRTEENTH = "13"

    # Suspended
    SUS2 = "sus2"
    SUS4 = "sus4"

    # Power chord
    POWER = "5"


# Chord intervals from root
CHORD_INTERVALS: dict[ChordQuality, tuple[int, ...]] = {
    ChordQuality.MAJOR: (0, 4, 7),
    ChordQuality.MINOR: (0, 3, 7),
    ChordQuality.DIMINISHED: (0, 3, 6),
    ChordQuality.AUGMENTED: (0, 4, 8),
    ChordQuality.MAJOR_SEVENTH: (0, 4, 7, 11),
    ChordQuality.MINOR_SEVENTH: (0, 3, 7, 10),
    ChordQuality.DOMINANT_SEVENTH: (0, 4, 7, 10),
    ChordQuality.DIMINISHED_SEVENTH: (0, 3, 6, 9),
    ChordQuality.HALF_DIMINISHED: (0, 3, 6, 10),
    ChordQuality.MINOR_MAJOR_SEVENTH: (0, 3, 7, 11),
    ChordQuality.AUGMENTED_MAJOR_SEVENTH: (0, 4, 8, 11),
    ChordQuality.NINTH: (0, 4, 7, 10, 14),
    ChordQuality.MAJOR_NINTH: (0, 4, 7, 11, 14),
    ChordQuality.MINOR_NINTH: (0, 3, 7, 10, 14),
    ChordQuality.ELEVENTH: (0, 4, 7, 10, 14, 17),
    ChordQuality.THIRTEENTH: (0, 4, 7, 10, 14, 17, 21),
    ChordQuality.SUS2: (0, 2, 7),
    ChordQuality.SUS4: (0, 5, 7),
    ChordQuality.POWER: (0, 7),
}


@dataclass
class Chord:
    """A musical chord."""

    root: int  # Pitch class (0-11)
    quality: ChordQuality
    bass: int | None = None  # For slash chords (e.g., C/E)
    additions: tuple[int, ...] = ()  # Added notes

    @classmethod
    def from_name(cls, name: str) -> Chord:
        """Parse chord from string like 'Cmaj7', 'F#m', 'Bb7'."""
        # Handle slash chords
        bass = None
        if "/" in name:
            name, bass_str = name.split("/")
            bass = PITCH_NAME_TO_SEMITONE.get(bass_str)

        # Extract root
        if len(name) >= 2 and name[1] in "#b":
            root_str = name[:2]
            quality_str = name[2:]
        else:
            root_str = name[0]
            quality_str = name[1:]

        root = PITCH_NAME_TO_SEMITONE.get(root_str)
        if root is None:
            raise ValueError(f"Invalid root: {root_str}")

        # Parse quality
        quality_mapping = {
            "": ChordQuality.MAJOR,
            "m": ChordQuality.MINOR,
            "min": ChordQuality.MINOR,
            "dim": ChordQuality.DIMINISHED,
            "aug": ChordQuality.AUGMENTED,
            "+": ChordQuality.AUGMENTED,
            "7": ChordQuality.DOMINANT_SEVENTH,
            "maj7": ChordQuality.MAJOR_SEVENTH,
            "M7": ChordQuality.MAJOR_SEVENTH,
            "m7": ChordQuality.MINOR_SEVENTH,
            "min7": ChordQuality.MINOR_SEVENTH,
            "dim7": ChordQuality.DIMINISHED_SEVENTH,
            "m7b5": ChordQuality.HALF_DIMINISHED,
            "9": ChordQuality.NINTH,
            "maj9": ChordQuality.MAJOR_NINTH,
            "m9": ChordQuality.MINOR_NINTH,
            "11": ChordQuality.ELEVENTH,
            "13": ChordQuality.THIRTEENTH,
            "sus2": ChordQuality.SUS2,
            "sus4": ChordQuality.SUS4,
            "5": ChordQuality.POWER,
        }

        quality = quality_mapping.get(quality_str)
        if quality is None:
            raise ValueError(f"Unknown chord quality: {quality_str}")

        return cls(root=root, quality=quality, bass=bass)

    @property
    def intervals(self) -> tuple[int, ...]:
        """Get chord intervals."""
        base = CHORD_INTERVALS[self.quality]
        return base + self.additions

    def notes(self, octave: int = 4) -> list[Note]:
        """Get all notes in the chord."""
        notes = [
            Note(pitch_class=(self.root + interval) % 12, octave=octave + interval // 12)
            for interval in self.intervals
        ]
        if self.bass is not None:
            # Add bass note below root
            bass_note = Note(pitch_class=self.bass, octave=octave - 1)
            notes.insert(0, bass_note)
        return notes

    # Alias for compatibility
    def get_notes(self, octave: int = 4) -> list[Note]:
        """Alias for notes() method."""
        return self.notes(octave)

    def pitch_classes(self) -> list[int]:
        """Get pitch classes in chord."""
        pcs = [(self.root + i) % 12 for i in self.intervals]
        if self.bass is not None:
            pcs.insert(0, self.bass)
        return pcs

    @property
    def is_major(self) -> bool:
        """Check if chord is major quality."""
        return self.quality in (
            ChordQuality.MAJOR,
            ChordQuality.MAJOR_SEVENTH,
            ChordQuality.DOMINANT_SEVENTH,
            ChordQuality.NINTH,
            ChordQuality.MAJOR_NINTH,
            ChordQuality.ELEVENTH,
            ChordQuality.THIRTEENTH,
        )

    @property
    def is_minor(self) -> bool:
        """Check if chord is minor quality."""
        return self.quality in (
            ChordQuality.MINOR,
            ChordQuality.MINOR_SEVENTH,
            ChordQuality.MINOR_NINTH,
            ChordQuality.MINOR_MAJOR_SEVENTH,
        )

    @property
    def is_diminished(self) -> bool:
        """Check if chord is diminished."""
        return self.quality in (
            ChordQuality.DIMINISHED,
            ChordQuality.DIMINISHED_SEVENTH,
            ChordQuality.HALF_DIMINISHED,
        )

    def name(self, prefer_sharps: bool = True) -> str:
        """Get chord name."""
        names = PITCH_NAMES_SHARP if prefer_sharps else PITCH_NAMES_FLAT
        result = f"{names[self.root]}{self.quality.value}"
        if self.bass is not None:
            result += f"/{names[self.bass]}"
        return result

    def __str__(self) -> str:
        return self.name()

    def __repr__(self) -> str:
        return f"Chord({self.name()})"


# =============================================================================
# Harmonic Functions & Progressions
# =============================================================================


class HarmonicFunction(str, Enum):
    """Harmonic function in tonal music."""

    TONIC = "T"
    SUBDOMINANT = "S"
    DOMINANT = "D"
    TONIC_SUBSTITUTE = "Ts"  # iii, vi
    SUBDOMINANT_SUBSTITUTE = "Ss"  # ii
    DOMINANT_SUBSTITUTE = "Ds"  # vii°


# Roman numeral chord symbols
@dataclass
class RomanNumeral:
    """A chord in roman numeral notation."""

    degree: int  # 1-7
    quality: ChordQuality
    inversion: int = 0  # 0 = root, 1 = first, etc.
    secondary: int | None = None  # For secondary dominants (V/V)

    @classmethod
    def from_str(cls, s: str) -> RomanNumeral:
        """Parse from string like 'I', 'ii', 'V7', 'viio'."""
        # Determine if major or minor from case
        is_upper = s[0].isupper()

        # Parse degree
        degree_map = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7}
        numeral = ""
        i = 0
        while i < len(s) and s[i].lower() in "iv":
            numeral += s[i].lower()
            i += 1

        degree = degree_map.get(numeral)
        if degree is None:
            raise ValueError(f"Invalid roman numeral: {s}")

        # Parse quality suffix
        suffix = s[i:].lower()
        if suffix == "" or suffix == "7":
            quality = ChordQuality.MAJOR if is_upper else ChordQuality.MINOR
        elif suffix in ("o", "dim"):
            quality = ChordQuality.DIMINISHED
        elif suffix == "+":
            quality = ChordQuality.AUGMENTED
        elif suffix == "maj7":
            quality = ChordQuality.MAJOR_SEVENTH
        elif suffix in ("7",) and is_upper:
            quality = ChordQuality.DOMINANT_SEVENTH
        elif suffix == "m7":
            quality = ChordQuality.MINOR_SEVENTH
        else:
            quality = ChordQuality.MAJOR if is_upper else ChordQuality.MINOR

        return cls(degree=degree, quality=quality)

    def to_chord(self, key: Scale) -> Chord:
        """Convert to actual chord in given key."""
        root = key.degree(self.degree).pitch_class
        return Chord(root=root, quality=self.quality)

    def function(self) -> HarmonicFunction:
        """Get harmonic function of this chord."""
        if self.degree == 1:
            return HarmonicFunction.TONIC
        elif self.degree == 4:
            return HarmonicFunction.SUBDOMINANT
        elif self.degree == 5:
            return HarmonicFunction.DOMINANT
        elif self.degree in (3, 6):
            return HarmonicFunction.TONIC_SUBSTITUTE
        elif self.degree == 2:
            return HarmonicFunction.SUBDOMINANT_SUBSTITUTE
        elif self.degree == 7:
            return HarmonicFunction.DOMINANT_SUBSTITUTE
        return HarmonicFunction.TONIC


@dataclass
class ChordProgression:
    """A sequence of chords with timing."""

    chords: list[Chord]
    durations: list[float]  # Duration in beats for each chord
    key: Scale | None = None

    @classmethod
    def from_numerals(
        cls,
        numerals: list[str],
        key: Scale,
        durations: list[float] | None = None,
    ) -> ChordProgression:
        """Create from roman numerals in a key."""
        roman = [RomanNumeral.from_str(n) for n in numerals]
        chords = [r.to_chord(key) for r in roman]
        if durations is None:
            durations = [1.0] * len(chords)
        return cls(chords=chords, durations=durations, key=key)

    @classmethod
    def from_names(
        cls,
        names: list[str],
        durations: list[float] | None = None,
    ) -> ChordProgression:
        """Create from chord names."""
        chords = [Chord.from_name(n) for n in names]
        if durations is None:
            durations = [1.0] * len(chords)
        return cls(chords=chords, durations=durations)

    def total_duration(self) -> float:
        """Total duration in beats."""
        return sum(self.durations)

    def transpose(self, semitones: int) -> ChordProgression:
        """Transpose entire progression."""
        new_chords = [
            Chord(root=(c.root + semitones) % 12, quality=c.quality, bass=c.bass)
            for c in self.chords
        ]
        new_key = None
        if self.key:
            new_key = Scale(root=(self.key.root + semitones) % 12, scale_type=self.key.scale_type)
        return ChordProgression(chords=new_chords, durations=self.durations.copy(), key=new_key)

    def __iter__(self) -> Iterator[tuple[Chord, float]]:
        return iter(zip(self.chords, self.durations, strict=False))

    def __len__(self) -> int:
        return len(self.chords)


# =============================================================================
# Tension Curves & Emotional Arcs
# =============================================================================


@dataclass
class TensionPoint:
    """A point on a tension curve."""

    time: float  # 0.0 to 1.0 (normalized position)
    tension: float  # 0.0 (calm) to 1.0 (maximum tension)
    label: str = ""  # Optional description


@dataclass
class TensionCurve:
    """Defines emotional tension over time."""

    points: list[TensionPoint] = field(default_factory=list)

    # Alternative constructor parameters (for simple linear curves)
    start_tension: float | None = field(default=None, repr=False)
    end_tension: float | None = field(default=None, repr=False)
    duration_bars: int | None = field(default=None, repr=False)

    def __post_init__(self):
        """Initialize from start/end tension if points not provided."""
        if not self.points and self.start_tension is not None and self.end_tension is not None:
            self.points = [
                TensionPoint(0.0, self.start_tension),
                TensionPoint(1.0, self.end_tension),
            ]

    @classmethod
    def from_arc(cls, arc_type: str) -> TensionCurve:
        """Create from common arc types."""
        arcs = {
            "rising": [
                TensionPoint(0.0, 0.2),
                TensionPoint(0.5, 0.5),
                TensionPoint(1.0, 1.0),
            ],
            "falling": [
                TensionPoint(0.0, 0.8),
                TensionPoint(0.5, 0.5),
                TensionPoint(1.0, 0.2),
            ],
            "peak": [
                TensionPoint(0.0, 0.3),
                TensionPoint(0.4, 0.6),
                TensionPoint(0.6, 1.0, "climax"),
                TensionPoint(0.8, 0.6),
                TensionPoint(1.0, 0.3),
            ],
            "double_peak": [
                TensionPoint(0.0, 0.2),
                TensionPoint(0.25, 0.7, "first peak"),
                TensionPoint(0.4, 0.4),
                TensionPoint(0.7, 1.0, "climax"),
                TensionPoint(1.0, 0.3),
            ],
            "suspense": [
                TensionPoint(0.0, 0.4),
                TensionPoint(0.3, 0.6),
                TensionPoint(0.7, 0.8),
                TensionPoint(0.9, 0.9),
                TensionPoint(1.0, 0.3, "release"),
            ],
            "calm": [
                TensionPoint(0.0, 0.2),
                TensionPoint(0.5, 0.3),
                TensionPoint(1.0, 0.2),
            ],
            "heroic": [
                TensionPoint(0.0, 0.5),
                TensionPoint(0.3, 0.7),
                TensionPoint(0.5, 0.9, "triumph"),
                TensionPoint(0.7, 0.8),
                TensionPoint(1.0, 0.6),
            ],
        }

        if arc_type not in arcs:
            raise ValueError(f"Unknown arc type: {arc_type}")

        return cls(points=arcs[arc_type])

    def tension_at(self, t: float) -> float:
        """Get tension at normalized time t (0-1)."""
        if not self.points:
            return 0.5

        t = max(0.0, min(1.0, t))

        # Find surrounding points
        for i in range(len(self.points) - 1):
            if self.points[i].time <= t <= self.points[i + 1].time:
                # Linear interpolation
                p1, p2 = self.points[i], self.points[i + 1]
                if p2.time == p1.time:
                    return p1.tension
                ratio = (t - p1.time) / (p2.time - p1.time)
                return p1.tension + ratio * (p2.tension - p1.tension)

        return self.points[-1].tension

    # Alias for compatibility
    get_tension_at = tension_at

    @classmethod
    def from_endpoints(
        cls,
        start_tension: float,
        end_tension: float,
        duration_bars: int = 8,
    ) -> TensionCurve:
        """Create a simple linear tension curve from start to end values."""
        return cls(
            points=[
                TensionPoint(0.0, start_tension),
                TensionPoint(1.0, end_tension),
            ]
        )


# =============================================================================
# Chord Progression Generator
# =============================================================================


class ProgressionGenerator:
    """Generate chord progressions based on harmonic theory and tension curves."""

    # Common progressions by style/mood
    PROGRESSIONS = {
        "pop_major": ["I", "V", "vi", "IV"],
        "pop_minor": ["i", "VI", "III", "VII"],
        "jazz_major": ["IΔ7", "vi7", "ii7", "V7"],
        "jazz_minor": ["i7", "iv7", "VII7", "III7"],
        "epic": ["I", "V", "vi", "IV", "I", "V", "iii", "IV"],
        "dark": ["i", "iv", "v", "i"],
        "hopeful": ["I", "IV", "vi", "V"],
        "sad": ["vi", "IV", "I", "V"],
        "mysterious": ["i", "bVI", "bVII", "i"],
        "heroic": ["I", "IV", "V", "I"],
        "tension_building": ["i", "iv", "i", "V"],
        "resolution": ["IV", "V", "I"],
        "deceptive": ["I", "V", "vi"],
    }

    # Chord substitutions for variety
    SUBSTITUTIONS = {
        "I": ["iii", "vi"],
        "IV": ["ii", "IVmaj7"],
        "V": ["viio", "V7"],
        "vi": ["IV", "I"],
    }

    def __init__(self, key: Scale):
        self.key = key

    def generate_from_tension(
        self,
        tension_curve: TensionCurve,
        num_measures: int = 8,
        beats_per_measure: int = 4,
    ) -> ChordProgression:
        """Generate progression that follows a tension curve."""
        chords = []
        durations = []

        for measure in range(num_measures):
            # Get tension at this point
            t = measure / num_measures
            tension = tension_curve.tension_at(t)

            # Choose chord based on tension
            chord = self._chord_for_tension(tension, len(chords))
            chords.append(chord)
            durations.append(float(beats_per_measure))

        return ChordProgression(chords=chords, durations=durations, key=self.key)

    def _chord_for_tension(self, tension: float, position: int) -> Chord:
        """Select chord based on tension level."""
        # Low tension: tonic, subdominant
        # High tension: dominant, diminished

        if tension < 0.3:
            # Very calm - tonic or tonic substitute
            degrees = [1, 6, 3]
            qualities = [ChordQuality.MAJOR, ChordQuality.MINOR, ChordQuality.MINOR]
        elif tension < 0.5:
            # Moderate - subdominant area
            degrees = [4, 2, 6]
            qualities = [ChordQuality.MAJOR, ChordQuality.MINOR, ChordQuality.MINOR]
        elif tension < 0.7:
            # Building - dominant area
            degrees = [5, 7, 2]
            qualities = [
                ChordQuality.DOMINANT_SEVENTH,
                ChordQuality.HALF_DIMINISHED,
                ChordQuality.MINOR_SEVENTH,
            ]
        else:
            # High tension - dominant, altered chords
            degrees = [5, 7, 5]
            qualities = [ChordQuality.DOMINANT_SEVENTH, ChordQuality.DIMINISHED, ChordQuality.NINTH]

        # Select based on position for variety
        idx = position % len(degrees)
        degree = degrees[idx]
        quality = qualities[idx]

        root = self.key.degree(degree).pitch_class
        return Chord(root=root, quality=quality)

    def generate_from_template(
        self,
        template: str,
        num_repetitions: int = 1,
    ) -> ChordProgression:
        """Generate from a named template."""
        if template not in self.PROGRESSIONS:
            raise ValueError(f"Unknown template: {template}")

        numerals = self.PROGRESSIONS[template] * num_repetitions
        return ChordProgression.from_numerals(numerals, self.key)

    def generate_modulating(
        self,
        target_key: Scale,
        num_measures: int = 8,
    ) -> ChordProgression:
        """Generate progression that modulates to a new key."""
        chords = []
        durations = []

        # Start in original key
        for _ in range(num_measures // 2):
            chord = self._chord_for_tension(0.4, len(chords))
            chords.append(chord)
            durations.append(4.0)

        # Pivot chord (common to both keys)
        pivot_root = (self.key.root + 7) % 12  # V of original
        pivot = Chord(root=pivot_root, quality=ChordQuality.DOMINANT_SEVENTH)
        chords.append(pivot)
        durations.append(4.0)

        # Resolve to new key
        target_gen = ProgressionGenerator(target_key)
        for _ in range(num_measures // 2 - 1):
            chord = target_gen._chord_for_tension(0.3, len(chords))
            chords.append(chord)
            durations.append(4.0)

        return ChordProgression(chords=chords, durations=durations, key=target_key)


# =============================================================================
# Leitmotif System
# =============================================================================


class ThemeTransform(str, Enum):
    """Transformations that can be applied to themes."""

    ORIGINAL = "original"
    INVERSION = "inversion"  # Flip intervals
    RETROGRADE = "retrograde"  # Reverse order
    AUGMENTATION = "augmentation"  # Slower (double durations)
    DIMINUTION = "diminution"  # Faster (halve durations)
    TRANSPOSITION = "transposition"  # Shift pitch
    MODE_CHANGE = "mode_change"  # Major to minor or vice versa
    FRAGMENTATION = "fragmentation"  # Use only part of theme
    SEQUENCE = "sequence"  # Repeat at different pitch levels


@dataclass
class MelodicFragment:
    """A short melodic motif."""

    notes: list[Note]
    durations: list[float]  # In beats
    name: str = ""

    def transpose(self, semitones: int) -> MelodicFragment:
        """Transpose the fragment."""
        return MelodicFragment(
            notes=[n.transpose(semitones) for n in self.notes],
            durations=self.durations.copy(),
            name=f"{self.name}_T{semitones}",
        )

    def invert(self, axis: Note | None = None) -> MelodicFragment:
        """Invert intervals around an axis."""
        if not self.notes:
            return MelodicFragment([], [], f"{self.name}_inv")

        axis = axis or self.notes[0]
        axis_midi = axis.midi

        inverted = []
        for note in self.notes:
            interval = note.midi - axis_midi
            new_midi = axis_midi - interval
            inverted.append(Note.from_midi(new_midi))

        return MelodicFragment(
            notes=inverted,
            durations=self.durations.copy(),
            name=f"{self.name}_inv",
        )

    def retrograde(self) -> MelodicFragment:
        """Reverse the fragment."""
        return MelodicFragment(
            notes=list(reversed(self.notes)),
            durations=list(reversed(self.durations)),
            name=f"{self.name}_ret",
        )

    def augment(self, factor: float = 2.0) -> MelodicFragment:
        """Augment (slow down) the fragment."""
        return MelodicFragment(
            notes=self.notes.copy(),
            durations=[d * factor for d in self.durations],
            name=f"{self.name}_aug",
        )

    def diminish(self, factor: float = 2.0) -> MelodicFragment:
        """Diminish (speed up) the fragment."""
        return MelodicFragment(
            notes=self.notes.copy(),
            durations=[d / factor for d in self.durations],
            name=f"{self.name}_dim",
        )

    def to_minor(self) -> MelodicFragment:
        """Convert to minor mode (lower 3rd, 6th, 7th)."""
        # Simple heuristic: lower major 3rds to minor
        # This is a simplified version
        return MelodicFragment(
            notes=self.notes.copy(),  # Would need scale context for proper conversion
            durations=self.durations.copy(),
            name=f"{self.name}_min",
        )

    def fragment(self, start: int = 0, end: int | None = None) -> MelodicFragment:
        """Extract a portion of the theme."""
        end = end or len(self.notes)
        return MelodicFragment(
            notes=self.notes[start:end],
            durations=self.durations[start:end],
            name=f"{self.name}_frag",
        )

    def total_duration(self) -> float:
        """Total duration in beats."""
        return sum(self.durations)

    def to_midi_sequence(self) -> list[tuple[int, float, float]]:
        """Convert to (midi_note, start_time, duration) tuples."""
        result = []
        time = 0.0
        for note, dur in zip(self.notes, self.durations, strict=False):
            result.append((note.midi, time, dur))
            time += dur
        return result


@dataclass
class Leitmotif:
    """A leitmotif - a theme associated with a character, place, or concept."""

    id: str
    name: str
    description: str
    theme: MelodicFragment
    harmony: ChordProgression | None = None

    # Associated entity
    character_id: str | None = None
    location_id: str | None = None
    concept: str | None = None

    # Emotional mapping
    base_tension: float = 0.5
    base_mood: str = "neutral"  # heroic, tragic, mysterious, romantic, etc.

    def transform(self, transform: ThemeTransform, **kwargs) -> MelodicFragment:
        """Apply a transformation to the theme."""
        if transform == ThemeTransform.ORIGINAL:
            return self.theme
        elif transform == ThemeTransform.INVERSION:
            return self.theme.invert()
        elif transform == ThemeTransform.RETROGRADE:
            return self.theme.retrograde()
        elif transform == ThemeTransform.AUGMENTATION:
            return self.theme.augment(kwargs.get("factor", 2.0))
        elif transform == ThemeTransform.DIMINUTION:
            return self.theme.diminish(kwargs.get("factor", 2.0))
        elif transform == ThemeTransform.TRANSPOSITION:
            return self.theme.transpose(kwargs.get("semitones", 0))
        elif transform == ThemeTransform.FRAGMENTATION:
            return self.theme.fragment(
                kwargs.get("start", 0),
                kwargs.get("end", len(self.theme.notes) // 2),
            )
        else:
            return self.theme


class LeitmotifManager:
    """Manages a collection of leitmotifs for a universe."""

    def __init__(self):
        self.leitmotifs: dict[str, Leitmotif] = {}
        self.character_themes: dict[str, str] = {}  # character_id -> leitmotif_id
        self.location_themes: dict[str, str] = {}  # location_id -> leitmotif_id

    def add_leitmotif(self, leitmotif: Leitmotif) -> None:
        """Add a leitmotif to the collection."""
        self.leitmotifs[leitmotif.id] = leitmotif

        if leitmotif.character_id:
            self.character_themes[leitmotif.character_id] = leitmotif.id
        if leitmotif.location_id:
            self.location_themes[leitmotif.location_id] = leitmotif.id

    def get_character_theme(
        self,
        character_id: str,
        transform: ThemeTransform = ThemeTransform.ORIGINAL,
        **kwargs,
    ) -> MelodicFragment | None:
        """Get theme for a character, optionally transformed."""
        leitmotif_id = self.character_themes.get(character_id)
        if not leitmotif_id:
            return None

        leitmotif = self.leitmotifs.get(leitmotif_id)
        if not leitmotif:
            return None

        return leitmotif.transform(transform, **kwargs)

    def get_location_theme(
        self,
        location_id: str,
        transform: ThemeTransform = ThemeTransform.ORIGINAL,
        **kwargs,
    ) -> MelodicFragment | None:
        """Get theme for a location, optionally transformed."""
        leitmotif_id = self.location_themes.get(location_id)
        if not leitmotif_id:
            return None

        leitmotif = self.leitmotifs.get(leitmotif_id)
        if not leitmotif:
            return None

        return leitmotif.transform(transform, **kwargs)

    def combine_themes(
        self,
        theme_ids: list[str],
        method: str = "sequence",
    ) -> MelodicFragment | None:
        """Combine multiple themes."""
        themes = [self.leitmotifs[tid].theme for tid in theme_ids if tid in self.leitmotifs]

        if not themes:
            return None

        if method == "sequence":
            # Play one after another
            all_notes = []
            all_durations = []
            for theme in themes:
                all_notes.extend(theme.notes)
                all_durations.extend(theme.durations)
            return MelodicFragment(
                notes=all_notes,
                durations=all_durations,
                name="combined",
            )

        return themes[0]


class LeitmotifGenerator:
    """Generate leitmotifs for characters, locations, and concepts."""

    # Melodic contours by emotion
    CONTOURS = {
        "heroic": [0, 4, 7, 12, 7, 4],  # Rising arpeggio
        "tragic": [12, 11, 9, 7, 5, 4],  # Falling steps
        "mysterious": [0, 1, 5, 6, 1, 0],  # Chromatic, ambiguous
        "romantic": [0, 4, 7, 5, 4, 2, 0],  # Lyrical arch
        "menacing": [0, 1, 0, -1, 0, 3],  # Minor 2nds, tritone
        "triumphant": [0, 7, 12, 14, 12, 7],  # Bold leaps
        "melancholy": [7, 5, 4, 2, 0, -1],  # Descending with sighs
        "playful": [0, 2, 4, 2, 0, 4, 7],  # Bouncy intervals
        "tense": [0, 1, 0, 6, 5, 6],  # Semitones and tritones
        "peaceful": [0, 2, 4, 5, 4, 2, 0],  # Stepwise, gentle
    }

    # Rhythm patterns by style
    RHYTHMS = {
        "heroic": [1.0, 0.5, 0.5, 2.0, 0.5, 0.5],
        "tragic": [2.0, 1.0, 1.0, 1.0, 1.0, 2.0],
        "mysterious": [1.5, 0.5, 1.0, 1.0, 0.5, 1.5],
        "romantic": [1.0, 1.0, 2.0, 1.0, 0.5, 0.5, 2.0],
        "menacing": [0.5, 0.5, 0.5, 0.5, 1.0, 1.0],
        "triumphant": [1.0, 1.0, 2.0, 1.0, 1.0, 2.0],
        "melancholy": [2.0, 1.0, 1.0, 1.0, 2.0, 1.0],
        "playful": [0.5, 0.5, 0.5, 0.5, 1.0, 0.5, 0.5],
        "tense": [0.5, 0.5, 1.0, 0.5, 0.5, 1.0],
        "peaceful": [1.0, 1.0, 2.0, 1.0, 1.0, 1.0, 2.0],
    }

    def __init__(self, key: Scale):
        self.key = key

    def generate_for_character(
        self,
        character_id: str,
        character_name: str,
        emotion: str = "heroic",
        num_notes: int = 8,
    ) -> Leitmotif:
        """Generate a leitmotif for a character based on emotion."""
        # Get contour and rhythm for this emotion
        contour = self.CONTOURS.get(emotion, self.CONTOURS["heroic"])
        rhythm = self.RHYTHMS.get(emotion, self.RHYTHMS["heroic"])

        # Extend or truncate to desired length
        while len(contour) < num_notes:
            contour = contour + contour
        contour = contour[:num_notes]

        while len(rhythm) < num_notes:
            rhythm = rhythm + rhythm
        rhythm = rhythm[:num_notes]

        # Generate notes based on key and contour
        root_note = self.key.degree(1)
        notes = []
        for interval in contour:
            midi = root_note.midi + interval
            notes.append(Note.from_midi(midi))

        # Create the melodic fragment
        theme = MelodicFragment(
            notes=notes,
            durations=rhythm,
            name=f"{character_name}_theme",
        )

        # Create leitmotif
        return Leitmotif(
            id=f"leit_{character_id}",
            name=f"{character_name}'s Theme",
            description=f"A {emotion} theme for {character_name}",
            theme=theme,
            character_id=character_id,
            base_mood=emotion,
            base_tension=0.5 if emotion in ["peaceful", "romantic"] else 0.7,
        )

    def generate_for_location(
        self,
        location_id: str,
        location_name: str,
        atmosphere: str = "mysterious",
        num_notes: int = 6,
    ) -> Leitmotif:
        """Generate a leitmotif for a location."""
        return self.generate_for_character(
            character_id=location_id,
            character_name=location_name,
            emotion=atmosphere,
            num_notes=num_notes,
        )

    def generate_for_concept(
        self,
        concept_id: str,
        concept_name: str,
        mood: str = "tense",
        num_notes: int = 4,
    ) -> Leitmotif:
        """Generate a short motif for an abstract concept."""
        leitmotif = self.generate_for_character(
            character_id=concept_id,
            character_name=concept_name,
            emotion=mood,
            num_notes=num_notes,
        )
        leitmotif.concept = concept_name
        leitmotif.character_id = None
        return leitmotif


class VoiceLeading:
    """Analyze and optimize voice leading in chord progressions."""

    # Voice leading rules (lower = better)
    MAX_VOICE_JUMP = 7  # Semitones; larger jumps are less smooth

    def __init__(self):
        pass

    def analyze_quality(self, chord_symbols: list[str]) -> float:
        """
        Analyze voice leading quality of a chord progression.

        Returns a score from 0.0 (poor) to 1.0 (excellent).
        """
        if not chord_symbols or len(chord_symbols) < 2:
            return 1.0  # Single chord or empty = perfect by default

        total_score = 0.0
        comparisons = 0

        for i in range(len(chord_symbols) - 1):
            current = chord_symbols[i]
            next_chord = chord_symbols[i + 1]

            # Analyze the transition
            score = self._analyze_transition(current, next_chord)
            total_score += score
            comparisons += 1

        return total_score / comparisons if comparisons > 0 else 1.0

    def _analyze_transition(self, from_chord: str, to_chord: str) -> float:
        """Analyze a single chord transition."""
        # Simple heuristic based on root movement
        # In a full implementation, this would analyze actual voice parts

        # Parse root notes (simplified - just look at first char)
        from_root = self._parse_root(from_chord)
        to_root = self._parse_root(to_chord)

        if from_root is None or to_root is None:
            return 0.5  # Unknown chords get neutral score

        # Calculate interval (simplified as pitch class distance)
        interval = abs(to_root - from_root)
        if interval > 6:
            interval = 12 - interval  # Use smaller interval

        # Score based on common voice leading preferences
        # Perfect 4ths/5ths (5,7 semitones) = common, good
        # Steps (1,2 semitones) = smooth, excellent
        # Thirds (3,4 semitones) = common, good
        # Tritone (6 semitones) = tension, acceptable
        if interval in [1, 2]:
            return 0.95  # Stepwise = excellent
        elif interval in [3, 4]:
            return 0.85  # Thirds = good
        elif interval in [5, 7]:
            return 0.80  # 4ths/5ths = common
        elif interval == 0:
            return 0.70  # Same chord = neutral
        else:
            return 0.60  # Other intervals = acceptable

    def _parse_root(self, chord_symbol: str) -> int | None:
        """Parse root pitch class from chord symbol."""
        if not chord_symbol or chord_symbol == "?":
            return None

        # Handle accidentals
        if len(chord_symbol) >= 2 and chord_symbol[1] in "#b":
            root_name = chord_symbol[:2]
        else:
            root_name = chord_symbol[0]

        return PITCH_NAME_TO_SEMITONE.get(root_name)

    def suggest_voicing(
        self,
        chord: Chord,
        previous_voicing: list[int] | None = None,
    ) -> list[int]:
        """Suggest MIDI notes for a chord voicing."""
        # Get chord tones
        intervals = CHORD_INTERVALS.get(chord.quality, [0, 4, 7])
        base_midi = 48 + chord.root  # Start around C3

        if previous_voicing is None:
            # Default close voicing
            return [base_midi + i for i in intervals]

        # Try to minimize movement from previous voicing
        voicing = []
        for i, interval in enumerate(intervals):
            target = base_midi + interval

            if i < len(previous_voicing):
                prev = previous_voicing[i]
                # Find octave that minimizes distance
                best = target
                best_dist = abs(target - prev)

                for octave_shift in [-12, 0, 12]:
                    candidate = target + octave_shift
                    dist = abs(candidate - prev)
                    if dist < best_dist:
                        best = candidate
                        best_dist = dist

                voicing.append(best)
            else:
                voicing.append(target)

        return voicing


# =============================================================================
# Convenience Functions
# =============================================================================


def analyze_key(notes: list[Note]) -> Scale | None:
    """Attempt to detect the key of a set of notes."""
    if not notes:
        return None

    # Count pitch class occurrences
    pitch_counts = [0] * 12
    for note in notes:
        pitch_counts[note.pitch_class] += 1

    # Try each major key and score
    best_score = -1
    best_key = None

    for root in range(12):
        for scale_type in [ScaleType.MAJOR, ScaleType.NATURAL_MINOR]:
            scale = Scale(root=root, scale_type=scale_type)
            scale_pcs = set(scale.pitch_classes())

            score = sum(pitch_counts[pc] for pc in scale_pcs)

            if score > best_score:
                best_score = score
                best_key = scale

    return best_key


def suggest_next_chord(
    current: Chord,
    key: Scale,
    tension_target: float = 0.5,
) -> Chord:
    """Suggest a good next chord based on voice leading and function."""
    gen = ProgressionGenerator(key)
    return gen._chord_for_tension(tension_target, 0)


def create_cadence(
    cadence_type: str,
    key: Scale,
) -> ChordProgression:
    """Create a cadential progression."""
    cadences = {
        "authentic": ["V", "I"],
        "perfect": ["V7", "I"],
        "plagal": ["IV", "I"],
        "deceptive": ["V", "vi"],
        "half": ["I", "V"],
    }

    if cadence_type not in cadences:
        raise ValueError(f"Unknown cadence: {cadence_type}")

    return ChordProgression.from_numerals(cadences[cadence_type], key)
