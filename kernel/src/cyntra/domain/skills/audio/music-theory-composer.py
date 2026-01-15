#!/usr/bin/env python3
"""
Music Theory Composer Skill - Music theory engine for procedural composition.

Provides:
- Chord creation and analysis
- Progression generation from templates or tension curves
- Leitmotif creation for characters/themes
- Tension curve generation
- Melody harmonization
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from pathlib import Path
from typing import Any

# Import music theory components
try:
    from cyntra.eval.universe.music_theory import (
        Chord,
        ChordProgression,
        ChordQuality,
        Leitmotif,  # noqa: F401
        LeitmotifGenerator,
        MelodicFragment,  # noqa: F401
        Note,
        ProgressionGenerator,
        Scale,
        ScaleType,
        TensionCurve,
        VoiceLeading,
        create_cadence,  # noqa: F401
    )

    MUSIC_THEORY_AVAILABLE = True
except ImportError:
    MUSIC_THEORY_AVAILABLE = False

# Check for numpy
try:
    import numpy as np

    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None


# Note name to MIDI pitch mapping
NOTE_TO_PITCH = {
    "C": 0,
    "C#": 1,
    "Db": 1,
    "D": 2,
    "D#": 3,
    "Eb": 3,
    "E": 4,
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
}

# Scale type mapping
SCALE_TYPES = {
    "major": "major",
    "minor": "minor",
    "dorian": "dorian",
    "phrygian": "phrygian",
    "lydian": "lydian",
    "mixolydian": "mixolydian",
    "aeolian": "minor",  # Alias
    "locrian": "locrian",
    "harmonic_minor": "harmonic_minor",
    "melodic_minor": "melodic_minor",
    "pentatonic": "major_pentatonic",
    "blues": "blues",
}

# Chord quality mapping
CHORD_QUALITIES = {
    "major": ChordQuality.MAJOR if MUSIC_THEORY_AVAILABLE else "major",
    "minor": ChordQuality.MINOR if MUSIC_THEORY_AVAILABLE else "minor",
    "dim": ChordQuality.DIMINISHED if MUSIC_THEORY_AVAILABLE else "dim",
    "aug": ChordQuality.AUGMENTED if MUSIC_THEORY_AVAILABLE else "aug",
    "maj7": ChordQuality.MAJOR_SEVENTH if MUSIC_THEORY_AVAILABLE else "maj7",
    "min7": ChordQuality.MINOR_SEVENTH if MUSIC_THEORY_AVAILABLE else "min7",
    "dom7": ChordQuality.DOMINANT_SEVENTH if MUSIC_THEORY_AVAILABLE else "dom7",
    "dim7": ChordQuality.DIMINISHED_SEVENTH if MUSIC_THEORY_AVAILABLE else "dim7",
    "sus2": ChordQuality.SUS2 if MUSIC_THEORY_AVAILABLE else "sus2",
    "sus4": ChordQuality.SUS4 if MUSIC_THEORY_AVAILABLE else "sus4",
}

# Progression style templates
PROGRESSION_STYLES = {
    "pop": ["I", "V", "vi", "IV"],
    "jazz": ["ii", "V", "I", "vi"],
    "classical": ["I", "IV", "V", "I"],
    "cinematic": ["i", "VI", "III", "VII"],
    "epic": ["i", "VI", "VII", "i"],
    "melancholic": ["i", "iv", "VI", "III"],
    "triumphant": ["I", "IV", "V", "vi", "IV", "I", "V", "I"],
    "mysterious": ["i", "bVII", "bVI", "V"],
    "tense": ["i", "bII", "i", "V"],
}

# Emotion to leitmotif parameters
EMOTION_PARAMS = {
    "heroic": {"scale": "major", "contour": "ascending", "rhythm": "marchlike"},
    "menacing": {"scale": "phrygian", "contour": "descending", "rhythm": "ominous"},
    "tragic": {"scale": "harmonic_minor", "contour": "falling", "rhythm": "slow"},
    "hopeful": {"scale": "lydian", "contour": "rising", "rhythm": "flowing"},
    "mysterious": {"scale": "dorian", "contour": "wandering", "rhythm": "irregular"},
    "playful": {"scale": "major", "contour": "jumping", "rhythm": "bouncy"},
    "romantic": {"scale": "major", "contour": "arching", "rhythm": "rubato"},
    "aggressive": {"scale": "phrygian", "contour": "jagged", "rhythm": "driving"},
}


def _parse_note(note_str: str) -> int:
    """Parse note string to pitch class (0-11)."""
    return NOTE_TO_PITCH.get(note_str, 0)


def _parse_scale_type(scale_str: str) -> Any:
    """Parse scale string to ScaleType."""
    mapped = SCALE_TYPES.get(scale_str, "major")
    if MUSIC_THEORY_AVAILABLE:
        return ScaleType(mapped)
    return mapped


def _create_chord(
    root_note: str,
    chord_type: str = "major",
) -> dict[str, Any]:
    """Create a single chord."""
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available",
        }

    try:
        root = _parse_note(root_note)
        quality = CHORD_QUALITIES.get(chord_type, ChordQuality.MAJOR)

        chord = Chord(root=root, quality=quality)
        notes = chord.get_notes()
        note_names = [n.name() for n in notes]

        return {
            "success": True,
            "chord_symbol": f"{root_note}{'' if chord_type == 'major' else chord_type}",
            "root": root_note,
            "quality": chord_type,
            "notes_midi": notes,
            "notes_names": note_names,
            "intervals": list(chord.intervals),
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to create chord: {str(e)}"}


def _create_progression(
    root_note: str,
    scale: str,
    progression_style: str,
    progression_length: int = 4,
    tempo_bpm: int = 120,
    time_signature: list[int] | None = None,
) -> dict[str, Any]:
    """Create a chord progression from a style template."""
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available",
        }

    time_signature = time_signature or [4, 4]

    try:
        root = _parse_note(root_note)
        scale_type = _parse_scale_type(scale)
        key = Scale(root=root, scale_type=scale_type)

        # Get template or create custom
        if progression_style in PROGRESSION_STYLES:
            numerals = PROGRESSION_STYLES[progression_style]
            # Repeat to match length
            while len(numerals) < progression_length:
                numerals = numerals + numerals
            numerals = numerals[:progression_length]
        else:
            # Generate using ProgressionGenerator
            generator = ProgressionGenerator(key)
            progression = generator.generate_from_template(progression_style)
            numerals = [str(c) for c in progression.chords]

        # Create progression
        progression = ChordProgression.from_numerals(numerals, key)

        # Build chord symbols
        chord_symbols = []
        for chord, _duration in progression:
            note_name = Note(chord.root).name()
            quality_str = (
                chord.quality.value if hasattr(chord.quality, "value") else str(chord.quality)
            )
            symbol = f"{note_name}{quality_str}" if quality_str != "maj" else note_name
            chord_symbols.append(symbol)

        # Calculate durations in seconds
        beat_duration_s = 60.0 / tempo_bpm
        bar_duration_s = beat_duration_s * time_signature[0]
        total_duration_s = bar_duration_s * len(chord_symbols)

        return {
            "success": True,
            "chord_symbols": chord_symbols,
            "roman_numerals": numerals[: len(chord_symbols)],
            "key": f"{root_note} {scale}",
            "progression_style": progression_style,
            "tempo_bpm": tempo_bpm,
            "time_signature": time_signature,
            "total_bars": len(chord_symbols),
            "total_duration_seconds": total_duration_s,
            "progression_data": {
                "chords": [
                    {
                        "symbol": sym,
                        "numeral": num,
                        "bar": i + 1,
                        "duration_beats": time_signature[0],
                    }
                    for i, (sym, num) in enumerate(zip(chord_symbols, numerals, strict=False))
                ],
            },
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to create progression: {str(e)}"}


def _create_leitmotif(
    leitmotif_character: str,
    leitmotif_emotion: str,
    root_note: str = "C",
    scale: str = "major",
    duration_bars: int = 4,
    tempo_bpm: int = 120,
) -> dict[str, Any]:
    """Create a leitmotif for a character or theme."""
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available",
        }

    try:
        # Get emotion parameters
        params = EMOTION_PARAMS.get(leitmotif_emotion, EMOTION_PARAMS["heroic"])
        effective_scale = params.get("scale", scale)

        root = _parse_note(root_note)
        scale_type = _parse_scale_type(effective_scale)
        key = Scale(root=root, scale_type=scale_type)

        # Generate leitmotif using the generator
        generator = LeitmotifGenerator(key)
        leitmotif = generator.generate_for_character(
            character_id=leitmotif_character,
            character_name=leitmotif_character.replace("_", " ").title(),
            emotion=leitmotif_emotion,
            num_notes=duration_bars * 4,  # Roughly 4 notes per bar
        )

        # Extract melody data
        melody_notes = [n.midi for n in leitmotif.theme.notes]
        melody_names = [n.name() for n in leitmotif.theme.notes]

        return {
            "success": True,
            "leitmotif_id": f"leit_{leitmotif_character}_{uuid.uuid4().hex[:6]}",
            "character": leitmotif_character,
            "emotion": leitmotif_emotion,
            "name": leitmotif.name,
            "description": leitmotif.description,
            "key": f"{root_note} {effective_scale}",
            "duration_bars": duration_bars,
            "tempo_bpm": tempo_bpm,
            "melody_midi": melody_notes,
            "melody_names": melody_names,
            "contour": params.get("contour"),
            "rhythm_style": params.get("rhythm"),
            "transformation_hints": [
                "Can be transposed for different contexts",
                "Try diminution for action scenes",
                "Try augmentation for emotional moments",
                "Invert for antagonist response",
            ],
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to create leitmotif: {str(e)}"}


def _create_tension_curve(
    tension_start: float,
    tension_end: float,
    duration_bars: int,
    root_note: str = "C",
    scale: str = "minor",
    tempo_bpm: int = 120,
) -> dict[str, Any]:
    """Create a tension curve with corresponding chord progression."""
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available",
        }

    try:
        root = _parse_note(root_note)
        scale_type = _parse_scale_type(scale)
        key = Scale(root=root, scale_type=scale_type)

        # Create tension curve
        curve = TensionCurve(
            start_tension=tension_start,
            end_tension=tension_end,
            duration_bars=duration_bars,
        )

        # Generate progression from tension curve
        generator = ProgressionGenerator(key)
        progression = generator.generate_from_tension(curve, num_measures=duration_bars)

        # Build chord symbols and tension values
        chord_symbols = []
        tension_values = []

        for i, (chord, _duration) in enumerate(progression):
            # Calculate tension at this bar
            t = curve.get_tension_at(i / duration_bars)
            tension_values.append(round(t, 3))

            note_name = Note(chord.root).name()
            quality_str = (
                chord.quality.value if hasattr(chord.quality, "value") else str(chord.quality)
            )
            symbol = f"{note_name}{quality_str}" if quality_str != "maj" else note_name
            chord_symbols.append(symbol)

        return {
            "success": True,
            "chord_symbols": chord_symbols,
            "tension_curve": tension_values,
            "tension_start": tension_start,
            "tension_end": tension_end,
            "key": f"{root_note} {scale}",
            "duration_bars": duration_bars,
            "tempo_bpm": tempo_bpm,
            "beat_duration_seconds": 60.0 / tempo_bpm,
            "total_duration_seconds": (60.0 / tempo_bpm) * 4 * duration_bars,
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to create tension curve: {str(e)}"}


def _harmonize_melody(
    melody_midi: list[int],
    root_note: str = "C",
    scale: str = "major",
) -> dict[str, Any]:
    """Harmonize a melody with chords."""
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available",
        }

    try:
        root = _parse_note(root_note)
        scale_type = _parse_scale_type(scale)
        key = Scale(root=root, scale_type=scale_type)

        # Simple harmonization: find diatonic chords for each melody note
        diatonic_chords = key.get_diatonic_chords()
        harmonized = []

        for midi_note in melody_midi:
            pitch_class = midi_note % 12

            # Find chord containing this note
            best_chord = None
            best_score = -1

            for chord in diatonic_chords:
                chord_notes = chord.get_notes()
                if pitch_class in chord_notes:
                    # Prefer root position
                    score = 2 if pitch_class == chord.root else 1
                    if score > best_score:
                        best_score = score
                        best_chord = chord

            if best_chord:
                note_name = Note(best_chord.root).name()
                quality_str = (
                    best_chord.quality.value
                    if hasattr(best_chord.quality, "value")
                    else str(best_chord.quality)
                )
                symbol = f"{note_name}{quality_str}" if quality_str != "major" else note_name
                harmonized.append(symbol)
            else:
                harmonized.append("?")  # No match found

        # Analyze voice leading
        voice_leading = VoiceLeading()
        vl_score = voice_leading.analyze_quality(harmonized) if harmonized else 0.0

        return {
            "success": True,
            "melody_midi": melody_midi,
            "harmonization": harmonized,
            "key": f"{root_note} {scale}",
            "voice_leading_score": round(vl_score, 3) if isinstance(vl_score, float) else 0.0,
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to harmonize melody: {str(e)}"}


def _analyze_harmony(
    chord_symbols: list[str],
    root_note: str = "C",
    scale: str = "major",
) -> dict[str, Any]:
    """Analyze harmonic content of chord progression."""
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available",
        }

    try:
        root = _parse_note(root_note)
        scale_type = _parse_scale_type(scale)
        key = Scale(root=root, scale_type=scale_type)

        # Parse chords
        progression = ChordProgression.from_names(chord_symbols)

        # Analyze
        analysis = {
            "num_chords": len(chord_symbols),
            "key": f"{root_note} {scale}",
            "chord_functions": [],
            "borrowed_chords": [],
            "cadences_detected": [],
        }

        # Detect borrowed chords (simple heuristic)
        diatonic_roots = [n % 12 for n in key.get_scale_notes()]
        for chord in progression.chords:
            if chord.root not in diatonic_roots:
                analysis["borrowed_chords"].append(Note(chord.root).name())

            # Determine function (simplified)
            degree = (chord.root - root) % 12
            if degree == 0:
                analysis["chord_functions"].append("tonic")
            elif degree in [5, 7]:  # V or vii
                analysis["chord_functions"].append("dominant")
            elif degree in [2, 4]:  # ii or IV
                analysis["chord_functions"].append("subdominant")
            else:
                analysis["chord_functions"].append("mediant/other")

        # Detect cadences (simple pattern matching)
        for i in range(len(analysis["chord_functions"]) - 1):
            if (
                analysis["chord_functions"][i] == "dominant"
                and analysis["chord_functions"][i + 1] == "tonic"
            ):
                analysis["cadences_detected"].append(f"Authentic cadence at bars {i + 1}-{i + 2}")

        return {
            "success": True,
            "harmonic_analysis": analysis,
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to analyze harmony: {str(e)}"}


def execute(
    action: str,
    root_note: str = "C",
    scale: str = "major",
    chord_type: str = "major",
    progression_style: str = "pop",
    progression_length: int = 4,
    tension_start: float = 0.3,
    tension_end: float = 0.7,
    duration_bars: int = 8,
    tempo_bpm: int = 120,
    time_signature: list[int] | None = None,
    melody_midi: list[int] | None = None,
    leitmotif_character: str | None = None,
    leitmotif_emotion: str = "heroic",
    chord_symbols: list[str] | None = None,
    output_format: str = "json",
) -> dict[str, Any]:
    """
    Execute music theory composer actions.

    Args:
        action: Action to perform
        root_note: Root note (C, C#, D, etc.)
        scale: Scale/mode to use
        chord_type: Chord quality for create_chord
        progression_style: Progression archetype
        progression_length: Number of chords
        tension_start: Starting tension 0.0-1.0
        tension_end: Ending tension 0.0-1.0
        duration_bars: Duration in bars
        tempo_bpm: Tempo in BPM
        time_signature: [numerator, denominator]
        melody_midi: MIDI notes for harmonization
        leitmotif_character: Character name for leitmotif
        leitmotif_emotion: Emotion for leitmotif
        chord_symbols: Chord symbols for analysis
        output_format: Output format (midi, musicxml, json, lilypond)

    Returns:
        Result with success status and music data
    """
    if not MUSIC_THEORY_AVAILABLE:
        return {
            "success": False,
            "error": "Music theory module not available. Ensure cyntra.universe.music_theory is importable.",
        }

    if action == "create_chord":
        return _create_chord(root_note, chord_type)

    elif action == "create_progression":
        return _create_progression(
            root_note=root_note,
            scale=scale,
            progression_style=progression_style,
            progression_length=progression_length,
            tempo_bpm=tempo_bpm,
            time_signature=time_signature,
        )

    elif action == "create_leitmotif":
        if leitmotif_character is None:
            return {
                "success": False,
                "error": "leitmotif_character required for create_leitmotif action",
            }
        return _create_leitmotif(
            leitmotif_character=leitmotif_character,
            leitmotif_emotion=leitmotif_emotion,
            root_note=root_note,
            scale=scale,
            duration_bars=duration_bars,
            tempo_bpm=tempo_bpm,
        )

    elif action == "create_tension_curve":
        return _create_tension_curve(
            tension_start=tension_start,
            tension_end=tension_end,
            duration_bars=duration_bars,
            root_note=root_note,
            scale=scale,
            tempo_bpm=tempo_bpm,
        )

    elif action == "harmonize_melody":
        if melody_midi is None:
            return {"success": False, "error": "melody_midi required for harmonize_melody action"}
        return _harmonize_melody(
            melody_midi=melody_midi,
            root_note=root_note,
            scale=scale,
        )

    elif action == "analyze_harmony":
        if chord_symbols is None:
            return {"success": False, "error": "chord_symbols required for analyze_harmony action"}
        return _analyze_harmony(
            chord_symbols=chord_symbols,
            root_note=root_note,
            scale=scale,
        )

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: create_chord, create_progression, create_leitmotif, create_tension_curve, harmonize_melody, analyze_harmony",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Music theory composer")
    parser.add_argument(
        "action",
        choices=[
            "create_chord",
            "create_progression",
            "create_leitmotif",
            "create_tension_curve",
            "harmonize_melody",
            "analyze_harmony",
        ],
        help="Action to perform",
    )
    parser.add_argument("--root-note", default="C", help="Root note")
    parser.add_argument("--scale", default="major", help="Scale/mode")
    parser.add_argument("--chord-type", default="major", help="Chord quality")
    parser.add_argument("--progression-style", default="pop", help="Progression style")
    parser.add_argument("--progression-length", type=int, default=4, help="Progression length")
    parser.add_argument("--tension-start", type=float, default=0.3, help="Starting tension")
    parser.add_argument("--tension-end", type=float, default=0.7, help="Ending tension")
    parser.add_argument("--duration-bars", type=int, default=8, help="Duration in bars")
    parser.add_argument("--tempo-bpm", type=int, default=120, help="Tempo BPM")
    parser.add_argument("--time-signature", help="Time signature as JSON [4, 4]")
    parser.add_argument("--melody-midi", help="Melody as JSON array of MIDI notes")
    parser.add_argument("--leitmotif-character", help="Character name")
    parser.add_argument("--leitmotif-emotion", default="heroic", help="Emotion")
    parser.add_argument("--chord-symbols", help="Chord symbols as JSON array")
    parser.add_argument("--output", "-o", help="Output file (default: stdout)")

    args = parser.parse_args()

    time_signature = json.loads(args.time_signature) if args.time_signature else None
    melody_midi = json.loads(args.melody_midi) if args.melody_midi else None
    chord_symbols = json.loads(args.chord_symbols) if args.chord_symbols else None

    result = execute(
        action=args.action,
        root_note=args.root_note,
        scale=args.scale,
        chord_type=args.chord_type,
        progression_style=args.progression_style,
        progression_length=args.progression_length,
        tension_start=args.tension_start,
        tension_end=args.tension_end,
        duration_bars=args.duration_bars,
        tempo_bpm=args.tempo_bpm,
        time_signature=time_signature,
        melody_midi=melody_midi,
        leitmotif_character=args.leitmotif_character,
        leitmotif_emotion=args.leitmotif_emotion,
        chord_symbols=chord_symbols,
    )

    output = json.dumps(result, indent=2, default=str)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)

    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
