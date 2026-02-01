"""
Tests for MusicTheoryCore module.

Tests cover:
- Note representation and transposition
- Scales and modes
- Chords and chord qualities
- Chord progressions
- Tension curves
- Leitmotif system
"""

from __future__ import annotations

import pytest

from cyntra.eval.universe.music_theory import (
    Chord,
    ChordProgression,
    ChordQuality,
    HarmonicFunction,
    Interval,
    Leitmotif,
    LeitmotifManager,
    MelodicFragment,
    Note,
    PitchClass,
    ProgressionGenerator,
    RomanNumeral,
    Scale,
    ScaleType,
    TensionCurve,
    TensionPoint,
    ThemeTransform,
    analyze_key,
    create_cadence,
    suggest_next_chord,
)


# =============================================================================
# Note Tests
# =============================================================================


class TestNote:
    """Tests for Note class."""

    def test_note_from_name(self):
        """Test parsing note from string."""
        note = Note.from_name("C4")
        assert note.pitch_class == 0
        assert note.octave == 4

        note = Note.from_name("F#5")
        assert note.pitch_class == 6
        assert note.octave == 5

        note = Note.from_name("Bb3")
        assert note.pitch_class == 10
        assert note.octave == 3

    def test_note_from_midi(self):
        """Test creating note from MIDI number."""
        # Middle C = 60
        note = Note.from_midi(60)
        assert note.pitch_class == 0
        assert note.octave == 4

        # A4 = 69
        note = Note.from_midi(69)
        assert note.pitch_class == 9
        assert note.octave == 4

    def test_note_midi_property(self):
        """Test MIDI number calculation."""
        note = Note(pitch_class=0, octave=4)  # C4
        assert note.midi == 60

        note = Note(pitch_class=9, octave=4)  # A4
        assert note.midi == 69

    def test_note_frequency(self):
        """Test frequency calculation."""
        # A4 should be 440 Hz
        note = Note(pitch_class=9, octave=4)
        assert note.frequency == pytest.approx(440.0)

        # A5 should be 880 Hz
        note = Note(pitch_class=9, octave=5)
        assert note.frequency == pytest.approx(880.0)

    def test_note_transpose(self):
        """Test note transposition."""
        note = Note.from_name("C4")
        transposed = note.transpose(7)  # Up a fifth
        assert transposed.pitch_class == 7  # G
        assert transposed.octave == 4

        # Transpose across octave boundary
        note = Note.from_name("G4")
        transposed = note.transpose(7)  # Up a fifth to D5
        assert transposed.pitch_class == 2  # D
        assert transposed.octave == 5

    def test_note_name(self):
        """Test note name generation."""
        note = Note(pitch_class=0, octave=4)
        assert note.name() == "C4"

        note = Note(pitch_class=6, octave=5)
        assert note.name(prefer_sharps=True) == "F#5"
        assert note.name(prefer_sharps=False) == "Gb5"

    def test_note_equality(self):
        """Test note equality (frozen dataclass)."""
        note1 = Note(pitch_class=0, octave=4)
        note2 = Note(pitch_class=0, octave=4)
        assert note1 == note2

        # Same pitch class, different octave
        note3 = Note(pitch_class=0, octave=5)
        assert note1 != note3


# =============================================================================
# Interval Tests
# =============================================================================


class TestInterval:
    """Tests for Interval enum."""

    def test_interval_values(self):
        """Test interval semitone values."""
        assert Interval.UNISON == 0
        assert Interval.MINOR_SECOND == 1
        assert Interval.MAJOR_THIRD == 4
        assert Interval.PERFECT_FIFTH == 7
        assert Interval.OCTAVE == 12

    def test_interval_aliases(self):
        """Test interval aliases."""
        assert Interval.P1 == Interval.UNISON
        assert Interval.m3 == Interval.MINOR_THIRD
        assert Interval.P5 == Interval.PERFECT_FIFTH


# =============================================================================
# Scale Tests
# =============================================================================


class TestScale:
    """Tests for Scale class."""

    def test_scale_from_name(self):
        """Test parsing scale from string."""
        scale = Scale.from_name("C major")
        assert scale.root == 0
        assert scale.scale_type == ScaleType.MAJOR

        scale = Scale.from_name("A minor")
        assert scale.root == 9
        assert scale.scale_type == ScaleType.NATURAL_MINOR

    def test_scale_intervals(self):
        """Test scale interval patterns."""
        major = Scale(root=0, scale_type=ScaleType.MAJOR)
        assert major.intervals == (0, 2, 4, 5, 7, 9, 11)

        minor = Scale(root=0, scale_type=ScaleType.NATURAL_MINOR)
        assert minor.intervals == (0, 2, 3, 5, 7, 8, 10)

    def test_scale_notes(self):
        """Test generating scale notes."""
        c_major = Scale(root=0, scale_type=ScaleType.MAJOR)
        notes = c_major.notes(octave=4)

        assert len(notes) == 7
        assert notes[0].pitch_class == 0  # C
        assert notes[1].pitch_class == 2  # D
        assert notes[2].pitch_class == 4  # E
        assert notes[3].pitch_class == 5  # F
        assert notes[4].pitch_class == 7  # G
        assert notes[5].pitch_class == 9  # A
        assert notes[6].pitch_class == 11  # B

    def test_scale_pitch_classes(self):
        """Test pitch class extraction."""
        g_major = Scale(root=7, scale_type=ScaleType.MAJOR)
        pcs = g_major.pitch_classes()

        assert 7 in pcs  # G
        assert 9 in pcs  # A
        assert 11 in pcs  # B
        assert 0 in pcs  # C
        assert 2 in pcs  # D
        assert 4 in pcs  # E
        assert 6 in pcs  # F#

    def test_scale_contains(self):
        """Test note containment."""
        c_major = Scale(root=0, scale_type=ScaleType.MAJOR)

        assert c_major.contains(Note(pitch_class=0, octave=4))  # C
        assert c_major.contains(Note(pitch_class=4, octave=5))  # E
        assert not c_major.contains(Note(pitch_class=1, octave=4))  # C#

    def test_scale_degree(self):
        """Test scale degree extraction."""
        c_major = Scale(root=0, scale_type=ScaleType.MAJOR)

        assert c_major.degree(1).pitch_class == 0  # C
        assert c_major.degree(3).pitch_class == 4  # E
        assert c_major.degree(5).pitch_class == 7  # G

    def test_relative_minor(self):
        """Test relative minor calculation."""
        c_major = Scale(root=0, scale_type=ScaleType.MAJOR)
        a_minor = c_major.relative_minor()

        assert a_minor.root == 9  # A
        assert a_minor.scale_type == ScaleType.NATURAL_MINOR

    def test_relative_major(self):
        """Test relative major calculation."""
        a_minor = Scale(root=9, scale_type=ScaleType.NATURAL_MINOR)
        c_major = a_minor.relative_major()

        assert c_major.root == 0  # C
        assert c_major.scale_type == ScaleType.MAJOR

    def test_parallel_modes(self):
        """Test parallel major/minor."""
        c_major = Scale(root=0, scale_type=ScaleType.MAJOR)
        c_minor = c_major.parallel_minor()

        assert c_minor.root == 0  # Same root
        assert c_minor.scale_type == ScaleType.NATURAL_MINOR

    def test_modes(self):
        """Test mode scale patterns."""
        dorian = Scale(root=0, scale_type=ScaleType.DORIAN)
        assert dorian.intervals == (0, 2, 3, 5, 7, 9, 10)

        lydian = Scale(root=0, scale_type=ScaleType.LYDIAN)
        assert lydian.intervals == (0, 2, 4, 6, 7, 9, 11)

    def test_pentatonic(self):
        """Test pentatonic scales."""
        major_pent = Scale(root=0, scale_type=ScaleType.MAJOR_PENTATONIC)
        assert len(major_pent.intervals) == 5
        assert major_pent.intervals == (0, 2, 4, 7, 9)

        minor_pent = Scale(root=0, scale_type=ScaleType.MINOR_PENTATONIC)
        assert minor_pent.intervals == (0, 3, 5, 7, 10)

    def test_blues_scale(self):
        """Test blues scale."""
        blues = Scale(root=0, scale_type=ScaleType.BLUES)
        assert 6 in blues.intervals  # Blue note


# =============================================================================
# Chord Tests
# =============================================================================


class TestChord:
    """Tests for Chord class."""

    def test_chord_from_name(self):
        """Test parsing chord from string."""
        chord = Chord.from_name("C")
        assert chord.root == 0
        assert chord.quality == ChordQuality.MAJOR

        chord = Chord.from_name("Am")
        assert chord.root == 9
        assert chord.quality == ChordQuality.MINOR

        chord = Chord.from_name("G7")
        assert chord.root == 7
        assert chord.quality == ChordQuality.DOMINANT_SEVENTH

    def test_chord_intervals(self):
        """Test chord interval patterns."""
        major = Chord(root=0, quality=ChordQuality.MAJOR)
        assert major.intervals == (0, 4, 7)

        minor = Chord(root=0, quality=ChordQuality.MINOR)
        assert minor.intervals == (0, 3, 7)

        dom7 = Chord(root=0, quality=ChordQuality.DOMINANT_SEVENTH)
        assert dom7.intervals == (0, 4, 7, 10)

    def test_chord_notes(self):
        """Test generating chord notes."""
        c_major = Chord(root=0, quality=ChordQuality.MAJOR)
        notes = c_major.notes(octave=4)

        assert len(notes) == 3
        assert notes[0].pitch_class == 0  # C
        assert notes[1].pitch_class == 4  # E
        assert notes[2].pitch_class == 7  # G

    def test_chord_with_bass(self):
        """Test slash chords."""
        chord = Chord.from_name("C/E")
        assert chord.root == 0
        assert chord.bass == 4  # E

        notes = chord.notes(octave=4)
        assert notes[0].pitch_class == 4  # Bass E
        assert notes[0].octave == 3  # Below root

    def test_chord_quality_checks(self):
        """Test chord quality methods."""
        major = Chord(root=0, quality=ChordQuality.MAJOR)
        assert major.is_major
        assert not major.is_minor

        minor = Chord(root=0, quality=ChordQuality.MINOR)
        assert minor.is_minor
        assert not minor.is_major

        dim = Chord(root=0, quality=ChordQuality.DIMINISHED)
        assert dim.is_diminished

    def test_extended_chords(self):
        """Test extended chords (9ths, 11ths, 13ths)."""
        ninth = Chord(root=0, quality=ChordQuality.NINTH)
        assert len(ninth.intervals) == 5
        assert 14 in ninth.intervals  # Major 9th

        thirteenth = Chord(root=0, quality=ChordQuality.THIRTEENTH)
        assert 21 in thirteenth.intervals  # Major 13th

    def test_suspended_chords(self):
        """Test suspended chords."""
        sus2 = Chord(root=0, quality=ChordQuality.SUS2)
        assert sus2.intervals == (0, 2, 7)

        sus4 = Chord(root=0, quality=ChordQuality.SUS4)
        assert sus4.intervals == (0, 5, 7)


# =============================================================================
# Roman Numeral Tests
# =============================================================================


class TestRomanNumeral:
    """Tests for RomanNumeral class."""

    def test_parse_basic_numerals(self):
        """Test parsing basic roman numerals."""
        rn = RomanNumeral.from_str("I")
        assert rn.degree == 1
        assert rn.quality == ChordQuality.MAJOR

        rn = RomanNumeral.from_str("ii")
        assert rn.degree == 2
        assert rn.quality == ChordQuality.MINOR

    def test_parse_with_quality(self):
        """Test parsing numerals with quality suffixes."""
        rn = RomanNumeral.from_str("viio")
        assert rn.degree == 7
        assert rn.quality == ChordQuality.DIMINISHED

    def test_to_chord(self):
        """Test converting to actual chord."""
        c_major = Scale(root=0, scale_type=ScaleType.MAJOR)

        rn = RomanNumeral.from_str("I")
        chord = rn.to_chord(c_major)
        assert chord.root == 0  # C

        rn = RomanNumeral.from_str("V")
        chord = rn.to_chord(c_major)
        assert chord.root == 7  # G

    def test_harmonic_function(self):
        """Test harmonic function identification."""
        assert RomanNumeral.from_str("I").function() == HarmonicFunction.TONIC
        assert RomanNumeral.from_str("IV").function() == HarmonicFunction.SUBDOMINANT
        assert RomanNumeral.from_str("V").function() == HarmonicFunction.DOMINANT


# =============================================================================
# Chord Progression Tests
# =============================================================================


class TestChordProgression:
    """Tests for ChordProgression class."""

    def test_from_numerals(self):
        """Test creating progression from roman numerals."""
        key = Scale(root=0, scale_type=ScaleType.MAJOR)
        prog = ChordProgression.from_numerals(["I", "V", "vi", "IV"], key)

        assert len(prog.chords) == 4
        assert prog.chords[0].root == 0  # C
        assert prog.chords[1].root == 7  # G
        assert prog.chords[2].root == 9  # Am
        assert prog.chords[3].root == 5  # F

    def test_from_names(self):
        """Test creating progression from chord names."""
        prog = ChordProgression.from_names(["C", "G", "Am", "F"])

        assert len(prog.chords) == 4
        assert prog.chords[0].root == 0
        assert prog.chords[2].quality == ChordQuality.MINOR

    def test_total_duration(self):
        """Test duration calculation."""
        prog = ChordProgression.from_names(
            ["C", "G", "Am", "F"],
            durations=[4.0, 4.0, 4.0, 4.0],
        )
        assert prog.total_duration() == 16.0

    def test_transpose(self):
        """Test transposing a progression."""
        prog = ChordProgression.from_names(["C", "G", "Am", "F"])
        transposed = prog.transpose(2)  # Up a whole step

        assert transposed.chords[0].root == 2  # D
        assert transposed.chords[1].root == 9  # A

    def test_iteration(self):
        """Test iterating over progression."""
        prog = ChordProgression.from_names(
            ["C", "G"],
            durations=[4.0, 4.0],
        )

        items = list(prog)
        assert len(items) == 2
        assert items[0][0].root == 0  # Chord
        assert items[0][1] == 4.0  # Duration


# =============================================================================
# Tension Curve Tests
# =============================================================================


class TestTensionCurve:
    """Tests for TensionCurve class."""

    def test_from_arc_rising(self):
        """Test rising arc."""
        curve = TensionCurve.from_arc("rising")
        assert curve.tension_at(0.0) < curve.tension_at(1.0)

    def test_from_arc_peak(self):
        """Test peak arc."""
        curve = TensionCurve.from_arc("peak")
        # Middle should be higher than start and end
        assert curve.tension_at(0.6) > curve.tension_at(0.0)
        assert curve.tension_at(0.6) > curve.tension_at(1.0)

    def test_tension_at_interpolation(self):
        """Test tension interpolation."""
        curve = TensionCurve(points=[
            TensionPoint(0.0, 0.0),
            TensionPoint(1.0, 1.0),
        ])

        assert curve.tension_at(0.0) == pytest.approx(0.0)
        assert curve.tension_at(0.5) == pytest.approx(0.5)
        assert curve.tension_at(1.0) == pytest.approx(1.0)

    def test_tension_at_clamping(self):
        """Test clamping of t values."""
        curve = TensionCurve.from_arc("rising")
        # Should not error on out-of-range values
        assert curve.tension_at(-0.5) >= 0.0
        assert curve.tension_at(1.5) <= 1.0


# =============================================================================
# Progression Generator Tests
# =============================================================================


class TestProgressionGenerator:
    """Tests for ProgressionGenerator class."""

    def test_generate_from_tension(self):
        """Test generating from tension curve."""
        key = Scale(root=0, scale_type=ScaleType.MAJOR)
        gen = ProgressionGenerator(key)
        curve = TensionCurve.from_arc("rising")

        prog = gen.generate_from_tension(curve, num_measures=4)

        assert len(prog.chords) == 4
        assert all(isinstance(c, Chord) for c in prog.chords)

    def test_generate_from_template(self):
        """Test generating from template."""
        key = Scale(root=0, scale_type=ScaleType.MAJOR)
        gen = ProgressionGenerator(key)

        prog = gen.generate_from_template("pop_major")
        assert len(prog.chords) == 4

    def test_generate_modulating(self):
        """Test modulating progression."""
        key = Scale(root=0, scale_type=ScaleType.MAJOR)  # C major
        target = Scale(root=7, scale_type=ScaleType.MAJOR)  # G major
        gen = ProgressionGenerator(key)

        prog = gen.generate_modulating(target, num_measures=8)
        assert len(prog.chords) >= 4
        assert prog.key == target


# =============================================================================
# Melodic Fragment Tests
# =============================================================================


class TestMelodicFragment:
    """Tests for MelodicFragment class."""

    def test_transpose(self):
        """Test fragment transposition."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4"), Note.from_name("G4")],
            durations=[1.0, 1.0, 1.0],
        )

        transposed = fragment.transpose(2)  # Up a whole step
        assert transposed.notes[0].pitch_class == 2  # D

    def test_invert(self):
        """Test fragment inversion."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4")],
            durations=[1.0, 1.0],
        )

        inverted = fragment.invert()
        # C4 -> C4 (axis), E4 -> Ab3 (4 semitones below axis)
        assert inverted.notes[0].pitch_class == 0  # Axis stays

    def test_retrograde(self):
        """Test fragment retrograde."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("D4"), Note.from_name("E4")],
            durations=[1.0, 2.0, 1.0],
        )

        retro = fragment.retrograde()
        assert retro.notes[0].pitch_class == 4  # E (was last)
        assert retro.notes[-1].pitch_class == 0  # C (was first)
        assert retro.durations == [1.0, 2.0, 1.0]  # Reversed

    def test_augment(self):
        """Test fragment augmentation."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4")],
            durations=[1.0],
        )

        augmented = fragment.augment(2.0)
        assert augmented.durations[0] == 2.0

    def test_diminish(self):
        """Test fragment diminution."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4")],
            durations=[4.0],
        )

        diminished = fragment.diminish(2.0)
        assert diminished.durations[0] == 2.0

    def test_fragment_extraction(self):
        """Test extracting portion of theme."""
        fragment = MelodicFragment(
            notes=[Note.from_name(n) for n in ["C4", "D4", "E4", "F4"]],
            durations=[1.0] * 4,
        )

        extracted = fragment.fragment(start=1, end=3)
        assert len(extracted.notes) == 2
        assert extracted.notes[0].pitch_class == 2  # D

    def test_total_duration(self):
        """Test duration calculation."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4")],
            durations=[2.0, 3.0],
        )

        assert fragment.total_duration() == 5.0

    def test_to_midi_sequence(self):
        """Test MIDI sequence generation."""
        fragment = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4")],
            durations=[1.0, 2.0],
        )

        seq = fragment.to_midi_sequence()
        assert len(seq) == 2
        assert seq[0] == (60, 0.0, 1.0)  # (midi, start, duration)
        assert seq[1] == (64, 1.0, 2.0)


# =============================================================================
# Leitmotif Tests
# =============================================================================


class TestLeitmotif:
    """Tests for Leitmotif class."""

    def test_create_leitmotif(self):
        """Test creating a leitmotif."""
        theme = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4"), Note.from_name("G4")],
            durations=[1.0, 1.0, 2.0],
            name="hero_theme",
        )

        leitmotif = Leitmotif(
            id="hero",
            name="Hero's Theme",
            description="Triumphant major triad motif",
            theme=theme,
            character_id="protagonist",
            base_mood="heroic",
        )

        assert leitmotif.id == "hero"
        assert leitmotif.character_id == "protagonist"

    def test_transform(self):
        """Test leitmotif transformations."""
        theme = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4")],
            durations=[1.0, 1.0],
        )

        leitmotif = Leitmotif(
            id="test",
            name="Test",
            description="Test theme",
            theme=theme,
        )

        # Original
        result = leitmotif.transform(ThemeTransform.ORIGINAL)
        assert result.notes == theme.notes

        # Retrograde
        result = leitmotif.transform(ThemeTransform.RETROGRADE)
        assert result.notes[0].pitch_class == 4  # E

        # Transposition
        result = leitmotif.transform(ThemeTransform.TRANSPOSITION, semitones=5)
        assert result.notes[0].pitch_class == 5  # F


class TestLeitmotifManager:
    """Tests for LeitmotifManager class."""

    def test_add_and_get_character_theme(self):
        """Test adding and retrieving character themes."""
        manager = LeitmotifManager()

        theme = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4"), Note.from_name("G4")],
            durations=[1.0, 1.0, 2.0],
        )

        leitmotif = Leitmotif(
            id="hero",
            name="Hero's Theme",
            description="Triumphant motif",
            theme=theme,
            character_id="protagonist",
        )

        manager.add_leitmotif(leitmotif)

        retrieved = manager.get_character_theme("protagonist")
        assert retrieved is not None
        assert len(retrieved.notes) == 3

    def test_get_transformed_theme(self):
        """Test retrieving transformed character theme."""
        manager = LeitmotifManager()

        theme = MelodicFragment(
            notes=[Note.from_name("C4"), Note.from_name("E4")],
            durations=[1.0, 1.0],
        )

        leitmotif = Leitmotif(
            id="villain",
            name="Villain's Theme",
            description="Dark minor motif",
            theme=theme,
            character_id="antagonist",
        )

        manager.add_leitmotif(leitmotif)

        # Get inverted version
        inverted = manager.get_character_theme("antagonist", ThemeTransform.INVERSION)
        assert inverted is not None

    def test_location_themes(self):
        """Test location theme management."""
        manager = LeitmotifManager()

        theme = MelodicFragment(
            notes=[Note.from_name("D4"), Note.from_name("A4")],
            durations=[2.0, 2.0],
        )

        leitmotif = Leitmotif(
            id="castle",
            name="Castle Theme",
            description="Majestic castle motif",
            theme=theme,
            location_id="kings_castle",
        )

        manager.add_leitmotif(leitmotif)

        retrieved = manager.get_location_theme("kings_castle")
        assert retrieved is not None

    def test_combine_themes(self):
        """Test combining multiple themes."""
        manager = LeitmotifManager()

        theme1 = MelodicFragment(
            notes=[Note.from_name("C4")],
            durations=[1.0],
        )
        theme2 = MelodicFragment(
            notes=[Note.from_name("G4")],
            durations=[1.0],
        )

        manager.add_leitmotif(Leitmotif(
            id="theme1", name="Theme 1", description="", theme=theme1
        ))
        manager.add_leitmotif(Leitmotif(
            id="theme2", name="Theme 2", description="", theme=theme2
        ))

        combined = manager.combine_themes(["theme1", "theme2"], method="sequence")
        assert combined is not None
        assert len(combined.notes) == 2


# =============================================================================
# Utility Function Tests
# =============================================================================


class TestUtilityFunctions:
    """Tests for utility functions."""

    def test_analyze_key(self):
        """Test key detection."""
        # C major scale notes
        notes = [Note.from_name(n) for n in ["C4", "D4", "E4", "F4", "G4", "A4", "B4"]]
        key = analyze_key(notes)

        assert key is not None
        assert key.root == 0  # C
        assert key.scale_type == ScaleType.MAJOR

    def test_analyze_key_empty(self):
        """Test key detection with empty input."""
        key = analyze_key([])
        assert key is None

    def test_suggest_next_chord(self):
        """Test chord suggestion."""
        key = Scale(root=0, scale_type=ScaleType.MAJOR)
        current = Chord.from_name("G7")

        suggested = suggest_next_chord(current, key, tension_target=0.3)
        assert isinstance(suggested, Chord)

    def test_create_cadence(self):
        """Test cadence creation."""
        key = Scale(root=0, scale_type=ScaleType.MAJOR)

        authentic = create_cadence("authentic", key)
        assert len(authentic.chords) == 2
        assert authentic.chords[0].root == 7  # V
        assert authentic.chords[1].root == 0  # I

        plagal = create_cadence("plagal", key)
        assert plagal.chords[0].root == 5  # IV
        assert plagal.chords[1].root == 0  # I

        deceptive = create_cadence("deceptive", key)
        assert deceptive.chords[1].root == 9  # vi instead of I
