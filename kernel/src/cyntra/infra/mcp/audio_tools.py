"""
Audio MCP Tools - Expose Cyntra Audio Engine as MCP tools.

Provides tools for:
- Adaptive music orchestration (stem mixing, transitions, stingers)
- Spatial audio processing (3D positioning, HRTF, ambisonics)
- Loudness metering and mastering (EBU R128, normalization, limiting)
- Procedural sound synthesis (SFX generation, synthesis patches)
- Music theory operations (chords, progressions, leitmotifs)

These tools enable AI agents to create, mix, and master audio
for video generation, game development, and content creation.
"""

from __future__ import annotations

import base64
import io
import json
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()

# Check for numpy
try:
    import numpy as np
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None

# Check for scipy (for WAV I/O)
try:
    from scipy.io import wavfile
    SCIPY_AVAILABLE = True
except ImportError:
    SCIPY_AVAILABLE = False
    wavfile = None

# Import audio engine components
from cyntra.eval.universe.stem_orchestrator import (
    AdaptiveMusicCue,
    MusicSegment,
    MusicState,
    MusicStem,
    OrchestratorConfig,
    StemCategory,
    StemOrchestrator,
    Stinger,
    TransitionType,
    VolumeCurve,
    create_orchestrator,
    load_cue_from_dict,
)
from cyntra.eval.universe.spatial_audio import (
    AudioSource,
    DistanceModel,
    Listener,
    Quaternion,
    RoomAcoustics,
    RoomShape,
    SpatialAudioMix,
    SpatializationMode,
    SpatialMixConfig,
    SurfaceMaterial,
    Vector3,
    create_spatial_mix,
)
from cyntra.eval.universe.loudness_master import (
    CompressorSettings,
    DynamicCompressor,
    LimiterMode,
    LoudnessMaster,
    LoudnessMeter,
    LoudnessNormalizer,
    LoudnessResult,
    LoudnessStandard,
    MasterConfig,
    TruePeakLimiter,
    create_loudness_master,
    measure_loudness,
    normalize_to_lufs,
)
from cyntra.eval.universe.music_theory import (
    Chord,
    ChordProgression,
    ChordQuality,
    Leitmotif,
    LeitmotifManager,
    MelodicFragment,
    Note,
    PITCH_NAME_TO_SEMITONE,
    Scale,
    ScaleType,
    TensionCurve,
    TensionPoint,
    analyze_key,
    create_cadence,
    suggest_next_chord,
)

# Optional Pyo synthesis
try:
    from cyntra.eval.universe.pyo_synthesis import (
        AmbienceGenerator,
        FootstepGenerator,
        ImpactGenerator,
        ProceduralSFX,
        SynthesizerPatch,
        WhooshGenerator,
        is_pyo_available,
    )
    PYO_SYNTHESIS_AVAILABLE = True
except ImportError:
    PYO_SYNTHESIS_AVAILABLE = False
    is_pyo_available = lambda: False


# =============================================================================
# Audio Session State
# =============================================================================


class AudioSession:
    """
    Maintains state for an audio editing session.

    Holds references to orchestrators, spatial mixers, and masters
    so that tools can operate on persistent state.
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate

        # Core components
        self.orchestrator = create_orchestrator(OrchestratorConfig(sample_rate=sample_rate))
        self.spatial_mix = create_spatial_mix(SpatialMixConfig(sample_rate=sample_rate))
        self.master = create_loudness_master(MasterConfig(sample_rate=sample_rate))

        # Music theory
        self.leitmotif_manager = LeitmotifManager()
        # ProgressionGenerator requires a Scale - created per-request in tools

        # Audio buffers (for processing)
        self._buffers: dict[str, np.ndarray] = {}

        # Loaded cues
        self._cues: dict[str, AdaptiveMusicCue] = {}

    def store_buffer(self, name: str, audio: np.ndarray) -> None:
        """Store an audio buffer."""
        self._buffers[name] = audio

    def get_buffer(self, name: str) -> np.ndarray | None:
        """Get a stored audio buffer."""
        return self._buffers.get(name)

    def list_buffers(self) -> list[str]:
        """List all buffer names."""
        return list(self._buffers.keys())

    def store_cue(self, cue: AdaptiveMusicCue) -> None:
        """Store a music cue."""
        self._cues[cue.id] = cue

    def get_cue(self, cue_id: str) -> AdaptiveMusicCue | None:
        """Get a stored cue."""
        return self._cues.get(cue_id)


# Global session (lazily initialized)
_session: AudioSession | None = None


def get_session() -> AudioSession:
    """Get or create the global audio session."""
    global _session
    if _session is None:
        _session = AudioSession()
    return _session


# =============================================================================
# Tool Handlers - Orchestrator
# =============================================================================


async def orchestrator_load_cue(
    cue_id: str,
    name: str,
    bpm: float = 120.0,
    time_signature: list[int] | None = None,
    key_root: int = 0,
    key_mode: str = "major",
    stems: list[dict[str, Any]] | None = None,
    stingers: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Load an adaptive music cue into the orchestrator.

    Args:
        cue_id: Unique identifier for the cue
        name: Human-readable name
        bpm: Beats per minute
        time_signature: Time signature as [beats, note_value], e.g. [4, 4]
        key_root: Key root as pitch class (0=C, 1=C#, ... 11=B)
        key_mode: "major" or "minor"
        stems: List of stem definitions with id, category, intensity_min, intensity_max
        stingers: List of stinger definitions with id, sync_to_beat, duck_db

    Returns:
        Status and cue info
    """
    session = get_session()

    time_sig = tuple(time_signature) if time_signature else (4, 4)

    # Build stems
    stem_objects = []
    for s in (stems or []):
        stem = MusicStem(
            id=s.get("id", f"stem_{len(stem_objects)}"),
            audio_path=Path(s.get("audio_path", "/tmp/placeholder.wav")),
            category=StemCategory(s.get("category", "melody")),
            intensity_min=s.get("intensity_min", 0.0),
            intensity_max=s.get("intensity_max", 1.0),
            base_volume=s.get("volume", 1.0),
            volume_curve=VolumeCurve(s.get("volume_curve", "equal_power")),
        )
        stem_objects.append(stem)

    # Build stingers
    stinger_objects = []
    for st in (stingers or []):
        stinger = Stinger(
            id=st.get("id", f"stinger_{len(stinger_objects)}"),
            audio_path=Path(st.get("audio_path", "/tmp/placeholder.wav")),
            sync_to_beat=st.get("sync_to_beat", True),
            sync_to_bar=st.get("sync_to_bar", False),
            duck_music=st.get("duck_music", True),
            duck_db=st.get("duck_db", -6.0),
        )
        stinger_objects.append(stinger)

    cue = AdaptiveMusicCue(
        id=cue_id,
        name=name,
        stems=stem_objects,
        bpm=bpm,
        time_signature=time_sig,
        key_root=key_root,
        key_mode=key_mode,
        stingers=stinger_objects,
    )

    session.store_cue(cue)
    session.orchestrator.load_cue(cue)

    return {
        "success": True,
        "cue_id": cue_id,
        "name": name,
        "bpm": bpm,
        "stems": len(stem_objects),
        "stingers": len(stinger_objects),
        "bar_duration_seconds": cue.bar_duration_seconds,
    }


async def orchestrator_set_intensity(intensity: float) -> dict[str, Any]:
    """
    Set the music intensity level (0.0 to 1.0).

    This controls vertical layering - higher intensity brings in more stems.

    Args:
        intensity: Intensity value from 0.0 (minimal) to 1.0 (full)

    Returns:
        Current orchestrator status
    """
    session = get_session()
    session.orchestrator.set_intensity(intensity)

    return {
        "success": True,
        "intensity": intensity,
        "status": session.orchestrator.get_status(),
    }


async def orchestrator_set_state(
    state: str,
    force: bool = False,
) -> dict[str, Any]:
    """
    Set the music state (affects which cues/segments play).

    Valid states: silent, ambient, exploration, tension, combat, boss, victory, defeat, cutscene, menu

    Args:
        state: Target music state
        force: Force transition even if not normally allowed

    Returns:
        Whether transition succeeded
    """
    session = get_session()

    try:
        music_state = MusicState(state)
    except ValueError:
        return {
            "success": False,
            "error": f"Invalid state: {state}. Valid states: {[s.value for s in MusicState]}",
        }

    success = session.orchestrator.set_music_state(music_state, force=force)

    return {
        "success": success,
        "current_state": session.orchestrator.get_music_state().value,
        "previous_state": session.orchestrator.state_machine.previous_state.value,
    }


async def orchestrator_trigger_stinger(
    stinger_id: str,
    immediate: bool = False,
) -> dict[str, Any]:
    """
    Trigger a musical stinger/accent.

    Args:
        stinger_id: ID of the stinger to trigger
        immediate: Play immediately or wait for beat/bar sync

    Returns:
        Trigger status
    """
    session = get_session()
    session.orchestrator.trigger_stinger(stinger_id, immediate=immediate)

    return {
        "success": True,
        "stinger_id": stinger_id,
        "immediate": immediate,
        "active_stingers": len(session.orchestrator.stinger_system.active_stingers),
    }


async def orchestrator_get_status() -> dict[str, Any]:
    """
    Get current orchestrator status.

    Returns:
        Full status including state, intensity, timing, stem volumes
    """
    session = get_session()
    return session.orchestrator.get_status()


# =============================================================================
# Tool Handlers - Spatial Audio
# =============================================================================


async def spatial_add_source(
    source_id: str,
    position: list[float],
    volume: float = 1.0,
    spatialization_mode: str = "hrtf",
    distance_model: str = "inverse_clamped",
    min_distance: float = 1.0,
    max_distance: float = 100.0,
) -> dict[str, Any]:
    """
    Add a 3D audio source to the spatial mix.

    Args:
        source_id: Unique identifier for the source
        position: [x, y, z] position in meters
        volume: Source volume (0.0 to 1.0)
        spatialization_mode: "hrtf", "stereo_pan", or "ambisonics_foa"
        distance_model: "inverse", "inverse_clamped", "linear", "exponential", "none"
        min_distance: Distance where attenuation starts
        max_distance: Distance where attenuation reaches maximum

    Returns:
        Source info
    """
    session = get_session()

    source = AudioSource(
        id=source_id,
        position=Vector3(position[0], position[1], position[2]),
        volume=volume,
        spatialization_mode=SpatializationMode(spatialization_mode),
        distance_model=DistanceModel(distance_model),
        min_distance=min_distance,
        max_distance=max_distance,
    )

    session.spatial_mix.add_source(source)

    return {
        "success": True,
        "source_id": source_id,
        "position": position,
        "mode": spatialization_mode,
    }


async def spatial_update_source(
    source_id: str,
    position: list[float] | None = None,
    volume: float | None = None,
    occlusion: float | None = None,
) -> dict[str, Any]:
    """
    Update an existing audio source.

    Args:
        source_id: ID of source to update
        position: New [x, y, z] position
        volume: New volume
        occlusion: Occlusion amount (0.0 = none, 1.0 = fully occluded)

    Returns:
        Updated source info
    """
    session = get_session()

    source = session.spatial_mix.get_source(source_id)
    if not source:
        return {"success": False, "error": f"Source not found: {source_id}"}

    if position:
        session.spatial_mix.update_source_position(source_id, Vector3(*position))
    if volume is not None:
        source.volume = volume
    if occlusion is not None:
        source.occlusion = occlusion

    return {
        "success": True,
        "source_id": source_id,
        "position": source.position.to_tuple(),
        "volume": source.volume,
        "occlusion": source.occlusion,
    }


async def spatial_set_listener(
    position: list[float],
    forward: list[float] | None = None,
    up: list[float] | None = None,
) -> dict[str, Any]:
    """
    Set the listener (camera/player) position and orientation.

    Args:
        position: [x, y, z] position in meters
        forward: Forward direction vector [x, y, z]
        up: Up direction vector [x, y, z]

    Returns:
        Listener info
    """
    session = get_session()

    pos = Vector3(*position)

    if forward:
        fwd = Vector3(*forward)
        up_vec = Vector3(*(up or [0, 1, 0]))
        session.spatial_mix.set_listener_transform(pos, fwd, up_vec)
    else:
        session.spatial_mix.set_listener_position(pos)

    return {
        "success": True,
        "position": position,
        "forward": forward,
    }


async def spatial_set_room(
    room_id: str,
    shape: str = "rectangular",
    width: float = 10.0,
    height: float = 3.0,
    depth: float = 10.0,
    reverb_time: float = 1.0,
    wall_material: str = "concrete",
) -> dict[str, Any]:
    """
    Set room acoustics for reverb processing.

    Args:
        room_id: Unique room identifier
        shape: "rectangular", "cube", "cathedral", "outdoor"
        width: Room width in meters
        height: Room height in meters
        depth: Room depth in meters
        reverb_time: RT60 reverb time in seconds
        wall_material: "concrete", "wood", "carpet", "glass", "brick", "fabric"

    Returns:
        Room info
    """
    session = get_session()

    room = RoomAcoustics(
        id=room_id,
        shape=RoomShape(shape),
        width=width,
        height=height,
        depth=depth,
        reverb_time=reverb_time,
        wall_material=SurfaceMaterial(wall_material),
    )

    session.spatial_mix.set_room(room)

    return {
        "success": True,
        "room_id": room_id,
        "shape": shape,
        "volume": room.volume,
        "reverb_time": reverb_time,
    }


async def spatial_get_status() -> dict[str, Any]:
    """
    Get current spatial mix status.

    Returns:
        Source positions, listener info, room settings
    """
    session = get_session()
    return session.spatial_mix.get_status()


# =============================================================================
# Tool Handlers - Loudness & Mastering
# =============================================================================


async def master_measure_loudness(
    buffer_name: str,
) -> dict[str, Any]:
    """
    Measure loudness of an audio buffer.

    Args:
        buffer_name: Name of stored audio buffer to measure

    Returns:
        LUFS measurements (integrated, short-term, momentary), peaks, LRA
    """
    session = get_session()

    audio = session.get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    result = session.master.measure(audio)

    return {
        "success": True,
        "buffer_name": buffer_name,
        "integrated_lufs": result.integrated_lufs,
        "short_term_lufs": result.short_term_lufs,
        "momentary_lufs": result.momentary_lufs,
        "loudness_range": result.loudness_range,
        "true_peak_dbtp": result.true_peak_dbtp,
        "sample_peak_db": result.sample_peak_db,
    }


async def master_normalize(
    buffer_name: str,
    output_buffer: str,
    standard: str = "streaming",
    target_lufs: float | None = None,
    apply_limiter: bool = True,
    ceiling_db: float = -1.0,
) -> dict[str, Any]:
    """
    Normalize audio to a loudness standard.

    Args:
        buffer_name: Source buffer name
        output_buffer: Output buffer name
        standard: "streaming" (-14 LUFS), "podcast" (-16), "ebu_r128" (-23), "film" (-27)
        target_lufs: Custom target (overrides standard)
        apply_limiter: Apply true peak limiter after normalization
        ceiling_db: Limiter ceiling in dBFS

    Returns:
        Normalization results with before/after measurements
    """
    session = get_session()

    audio = session.get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    # Configure normalizer
    normalizer = LoudnessNormalizer(
        session.sample_rate,
        LoudnessStandard(standard),
    )
    if target_lufs is not None:
        normalizer.set_target(target_lufs)

    # Normalize
    normalized = normalizer.normalize(audio, apply_limiter=apply_limiter, ceiling_db=ceiling_db)

    if normalized is None:
        return {"success": False, "error": "Normalization failed"}

    # Measure results
    before = measure_loudness(audio, session.sample_rate)
    after = measure_loudness(normalized, session.sample_rate)

    # Store result
    session.store_buffer(output_buffer, normalized)

    return {
        "success": True,
        "output_buffer": output_buffer,
        "standard": standard,
        "target_lufs": target_lufs or normalizer.target_lufs,
        "before_lufs": before.integrated_lufs,
        "after_lufs": after.integrated_lufs,
        "gain_applied_db": after.integrated_lufs - before.integrated_lufs,
    }


async def master_limit_peaks(
    buffer_name: str,
    output_buffer: str,
    ceiling_db: float = -1.0,
    mode: str = "lookahead",
) -> dict[str, Any]:
    """
    Apply true peak limiting to audio.

    Args:
        buffer_name: Source buffer name
        output_buffer: Output buffer name
        ceiling_db: Maximum peak level in dBFS
        mode: "brickwall", "soft_knee", or "lookahead"

    Returns:
        Limiting results
    """
    session = get_session()

    audio = session.get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    limiter = TruePeakLimiter(
        ceiling_db=ceiling_db,
        mode=LimiterMode(mode),
        sample_rate=session.sample_rate,
    )

    limited = limiter.process(audio)
    if limited is None:
        return {"success": False, "error": "Limiting failed"}

    session.store_buffer(output_buffer, limited)

    # Calculate peak reduction
    before_peak = float(np.max(np.abs(audio))) if NUMPY_AVAILABLE else 0
    after_peak = float(np.max(np.abs(limited))) if NUMPY_AVAILABLE else 0

    return {
        "success": True,
        "output_buffer": output_buffer,
        "ceiling_db": ceiling_db,
        "mode": mode,
        "before_peak": before_peak,
        "after_peak": after_peak,
    }


async def master_compress(
    buffer_name: str,
    output_buffer: str,
    threshold_db: float = -20.0,
    ratio: float = 4.0,
    attack_ms: float = 10.0,
    release_ms: float = 100.0,
    makeup_gain_db: float = 0.0,
) -> dict[str, Any]:
    """
    Apply dynamic range compression.

    Args:
        buffer_name: Source buffer name
        output_buffer: Output buffer name
        threshold_db: Compression threshold
        ratio: Compression ratio (e.g., 4.0 = 4:1)
        attack_ms: Attack time in milliseconds
        release_ms: Release time in milliseconds
        makeup_gain_db: Output gain to compensate for compression

    Returns:
        Compression results
    """
    session = get_session()

    audio = session.get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    settings = CompressorSettings(
        threshold_db=threshold_db,
        ratio=ratio,
        attack_ms=attack_ms,
        release_ms=release_ms,
        makeup_gain_db=makeup_gain_db,
    )

    compressor = DynamicCompressor(settings, session.sample_rate)
    compressed = compressor.process(audio)

    if compressed is None:
        return {"success": False, "error": "Compression failed"}

    session.store_buffer(output_buffer, compressed)

    return {
        "success": True,
        "output_buffer": output_buffer,
        "threshold_db": threshold_db,
        "ratio": ratio,
    }


async def master_get_status() -> dict[str, Any]:
    """
    Get current mastering chain status.

    Returns:
        Mastering settings and configuration
    """
    session = get_session()
    return session.master.get_status()


# =============================================================================
# Tool Handlers - Music Theory
# =============================================================================


async def theory_create_chord(
    root: str,
    quality: str = "major",
    octave: int = 4,
    inversion: int = 0,
) -> dict[str, Any]:
    """
    Create a chord from root note and quality.

    Args:
        root: Root note (e.g., "C", "F#", "Bb")
        quality: "major", "minor", "diminished", "augmented", "dominant7", "major7", "minor7"
        octave: Octave number (default 4)
        inversion: Chord inversion (0=root, 1=first, 2=second)

    Returns:
        Chord notes and MIDI values
    """
    # Map user-friendly names to ChordQuality enum values
    quality_map = {
        "major": "maj", "minor": "min", "diminished": "dim", "augmented": "aug",
        "dominant7": "7", "major7": "maj7", "minor7": "min7",
        "sus2": "sus2", "sus4": "sus4", "power": "5",
        "maj": "maj", "min": "min", "dim": "dim", "aug": "aug",
    }

    try:
        # Parse root pitch class
        pitch_class = PITCH_NAME_TO_SEMITONE.get(root)
        if pitch_class is None:
            return {"success": False, "error": f"Invalid root note: {root}"}

        quality_value = quality_map.get(quality.lower(), quality)
        chord_quality = ChordQuality(quality_value)
        chord = Chord(root=pitch_class, quality=chord_quality)

        if inversion > 0:
            chord = chord.invert(inversion)

        chord_notes = chord.notes(octave)
        return {
            "success": True,
            "root": root,
            "quality": quality,
            "notes": [n.name() for n in chord_notes],
            "midi_notes": [n.midi for n in chord_notes],
            "intervals": list(chord.intervals),
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


async def theory_create_progression(
    key_root: str,
    mode: str = "major",
    numerals: list[str] | None = None,
    style: str | None = None,
) -> dict[str, Any]:
    """
    Create a chord progression.

    Args:
        key_root: Key root note (e.g., "C", "G")
        mode: "major" or "minor"
        numerals: Roman numerals (e.g., ["I", "V", "vi", "IV"])
        style: Preset style: "pop_major", "pop_minor", "jazz_major", "epic", "dark", etc.

    Returns:
        Progression with chords and analysis
    """
    from cyntra.eval.universe.music_theory import ProgressionGenerator

    try:
        # Parse root pitch class
        root_pitch = PITCH_NAME_TO_SEMITONE.get(key_root)
        if root_pitch is None:
            return {"success": False, "error": f"Invalid key root: {key_root}"}

        scale_type = ScaleType.MAJOR if mode == "major" else ScaleType.NATURAL_MINOR
        scale = Scale(root=root_pitch, scale_type=scale_type)

        if style:
            # Use preset progression template
            generator = ProgressionGenerator(scale)
            progression = generator.generate_from_template(style)
        elif numerals:
            # Build from roman numerals using ChordProgression.from_numerals
            progression = ChordProgression.from_numerals(numerals, scale)
        else:
            return {"success": False, "error": "Provide either numerals or style"}

        from cyntra.eval.universe.music_theory import PITCH_NAMES_SHARP

        return {
            "success": True,
            "key": f"{key_root} {mode}",
            "chords": [
                {
                    "root": PITCH_NAMES_SHARP[c.root],
                    "quality": c.quality.value,
                    "notes": [n.name() for n in c.notes()],
                }
                for c in progression.chords
            ],
            "numerals": numerals or [],
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


async def theory_suggest_chord(
    current_root: str,
    current_quality: str,
    key_root: str,
    key_mode: str = "major",
) -> dict[str, Any]:
    """
    Suggest next chord based on music theory.

    Args:
        current_root: Current chord root
        current_quality: Current chord quality
        key_root: Key context
        key_mode: "major" or "minor"

    Returns:
        Suggested chords with voice leading quality
    """
    # Map user-friendly names to ChordQuality enum values
    quality_map = {
        "major": "maj", "minor": "min", "diminished": "dim", "augmented": "aug",
        "dominant7": "7", "major7": "maj7", "minor7": "min7",
        "maj": "maj", "min": "min", "dim": "dim", "aug": "aug",
    }

    try:
        # Parse pitch classes
        current_pitch = PITCH_NAME_TO_SEMITONE.get(current_root)
        key_pitch = PITCH_NAME_TO_SEMITONE.get(key_root)

        if current_pitch is None:
            return {"success": False, "error": f"Invalid chord root: {current_root}"}
        if key_pitch is None:
            return {"success": False, "error": f"Invalid key root: {key_root}"}

        quality_value = quality_map.get(current_quality.lower(), current_quality)
        current = Chord(root=current_pitch, quality=ChordQuality(quality_value))
        key = Scale(
            root=key_pitch,
            scale_type=ScaleType.MAJOR if key_mode == "major" else ScaleType.NATURAL_MINOR,
        )

        from cyntra.eval.universe.music_theory import PITCH_NAMES_SHARP

        # Get suggestions with different tension targets
        suggestions = []
        for tension in [0.3, 0.5, 0.7, 0.9]:
            suggestion = suggest_next_chord(current, key, tension_target=tension)
            suggestions.append({
                "root": PITCH_NAMES_SHARP[suggestion.root],
                "quality": suggestion.quality.value,
                "tension": tension,
            })

        return {
            "success": True,
            "current": f"{current_root} {current_quality}",
            "suggestions": suggestions,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


async def theory_create_tension_curve(
    points: list[dict[str, float]],
) -> dict[str, Any]:
    """
    Create a tension curve for emotional arc.

    Args:
        points: List of {time: float, tension: float} where time is 0-1 normalized

    Returns:
        Tension curve that can be applied to music
    """
    session = get_session()

    try:
        tension_points = [
            TensionPoint(time=p["time"], tension=p["tension"])
            for p in points
        ]

        curve = TensionCurve(tension_points)

        # Sample curve at regular intervals
        samples = [curve.tension_at(t / 10) for t in range(11)]

        return {
            "success": True,
            "points": len(tension_points),
            "samples": samples,
            "peak_tension": max(samples),
            "average_tension": sum(samples) / len(samples),
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


async def theory_create_leitmotif(
    name: str,
    character_or_theme: str,
    root_notes: list[str],
    rhythm: list[float] | None = None,
) -> dict[str, Any]:
    """
    Create a leitmotif (recurring musical theme).

    Args:
        name: Leitmotif identifier
        character_or_theme: What/who the motif represents
        root_notes: Melodic notes (e.g., ["C4", "E4", "G4"])
        rhythm: Note durations in beats (optional)

    Returns:
        Leitmotif that can be transformed and layered
    """
    session = get_session()

    try:
        notes = [Note.from_name(n) for n in root_notes]
        durations = rhythm or [1.0] * len(notes)

        # Create the melodic fragment (theme)
        theme = MelodicFragment(
            notes=notes,
            durations=durations,
            name=f"{name}_theme",
        )

        # Create the leitmotif with proper structure
        leitmotif = Leitmotif(
            id=name,
            name=name,
            description=f"Theme for {character_or_theme}",
            theme=theme,
            character_id=character_or_theme,
        )

        session.leitmotif_manager.add_leitmotif(leitmotif)

        return {
            "success": True,
            "name": name,
            "entity": character_or_theme,
            "notes": root_notes,
            "durations": durations,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


# =============================================================================
# Tool Handlers - Audio Buffers
# =============================================================================


async def buffer_load_wav(
    file_path: str,
    buffer_name: str,
) -> dict[str, Any]:
    """
    Load a WAV file into a buffer.

    Args:
        file_path: Path to WAV file
        buffer_name: Name for the buffer

    Returns:
        Buffer info (sample rate, channels, duration)
    """
    if not SCIPY_AVAILABLE:
        return {"success": False, "error": "scipy not available for WAV loading"}

    session = get_session()

    try:
        path = Path(file_path).expanduser()
        if not path.exists():
            return {"success": False, "error": f"File not found: {file_path}"}

        sr, audio = wavfile.read(str(path))

        # Convert to float32
        if audio.dtype == np.int16:
            audio = audio.astype(np.float32) / 32768.0
        elif audio.dtype == np.int32:
            audio = audio.astype(np.float32) / 2147483648.0

        # Handle stereo
        if audio.ndim == 2:
            audio = audio.T  # [channels, samples]

        session.store_buffer(buffer_name, audio)

        channels = audio.shape[0] if audio.ndim == 2 else 1
        samples = audio.shape[-1]
        duration = samples / sr

        return {
            "success": True,
            "buffer_name": buffer_name,
            "sample_rate": sr,
            "channels": channels,
            "samples": samples,
            "duration_seconds": duration,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


async def buffer_save_wav(
    buffer_name: str,
    file_path: str,
    sample_rate: int | None = None,
) -> dict[str, Any]:
    """
    Save a buffer to WAV file.

    Args:
        buffer_name: Name of buffer to save
        file_path: Output file path
        sample_rate: Sample rate (uses session default if not specified)

    Returns:
        File info
    """
    if not SCIPY_AVAILABLE:
        return {"success": False, "error": "scipy not available for WAV saving"}

    session = get_session()

    audio = session.get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    sr = sample_rate or session.sample_rate

    try:
        path = Path(file_path).expanduser()
        path.parent.mkdir(parents=True, exist_ok=True)

        # Convert to int16 for WAV
        audio_int = (audio * 32767).astype(np.int16)

        # Handle stereo
        if audio_int.ndim == 2:
            audio_int = audio_int.T  # [samples, channels]

        wavfile.write(str(path), sr, audio_int)

        return {
            "success": True,
            "file_path": str(path),
            "sample_rate": sr,
            "size_bytes": path.stat().st_size,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


async def buffer_list() -> dict[str, Any]:
    """
    List all audio buffers.

    Returns:
        Buffer names and info
    """
    session = get_session()

    buffers = []
    for name in session.list_buffers():
        audio = session.get_buffer(name)
        if audio is not None:
            channels = audio.shape[0] if audio.ndim == 2 else 1
            samples = audio.shape[-1]
            buffers.append({
                "name": name,
                "channels": channels,
                "samples": samples,
                "duration_seconds": samples / session.sample_rate,
            })

    return {
        "success": True,
        "buffers": buffers,
        "count": len(buffers),
    }


# =============================================================================
# Tool Provider Class
# =============================================================================


class AudioToolProvider:
    """
    Provider for Audio MCP tools.

    Exposes all audio engine capabilities as MCP-compatible tools.
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate
        self._tools: dict[str, dict[str, Any]] | None = None

    @property
    def tools(self) -> dict[str, dict[str, Any]]:
        """Get all tool definitions."""
        if self._tools is None:
            self._tools = self._create_tools()
        return self._tools

    def _create_tools(self) -> dict[str, dict[str, Any]]:
        """Create all audio tool definitions."""
        tools = {}

        # Orchestrator tools
        tools["audio_orchestrator_load_cue"] = {
            "name": "audio_orchestrator_load_cue",
            "description": "Load an adaptive music cue with stems and stingers for dynamic music playback.",
            "handler": orchestrator_load_cue,
        }
        tools["audio_orchestrator_set_intensity"] = {
            "name": "audio_orchestrator_set_intensity",
            "description": "Set music intensity (0.0-1.0) to control vertical stem layering.",
            "handler": orchestrator_set_intensity,
        }
        tools["audio_orchestrator_set_state"] = {
            "name": "audio_orchestrator_set_state",
            "description": "Set music state (ambient, combat, boss, victory, etc.) for horizontal resequencing.",
            "handler": orchestrator_set_state,
        }
        tools["audio_orchestrator_trigger_stinger"] = {
            "name": "audio_orchestrator_trigger_stinger",
            "description": "Trigger a musical stinger/accent synchronized to beat or bar.",
            "handler": orchestrator_trigger_stinger,
        }
        tools["audio_orchestrator_status"] = {
            "name": "audio_orchestrator_status",
            "description": "Get current orchestrator status including state, intensity, and timing.",
            "handler": orchestrator_get_status,
        }

        # Spatial audio tools
        tools["audio_spatial_add_source"] = {
            "name": "audio_spatial_add_source",
            "description": "Add a 3D positioned audio source with HRTF or ambisonics spatialization.",
            "handler": spatial_add_source,
        }
        tools["audio_spatial_update_source"] = {
            "name": "audio_spatial_update_source",
            "description": "Update position, volume, or occlusion of an existing audio source.",
            "handler": spatial_update_source,
        }
        tools["audio_spatial_set_listener"] = {
            "name": "audio_spatial_set_listener",
            "description": "Set listener (player/camera) position and orientation for 3D audio.",
            "handler": spatial_set_listener,
        }
        tools["audio_spatial_set_room"] = {
            "name": "audio_spatial_set_room",
            "description": "Configure room acoustics for reverb processing.",
            "handler": spatial_set_room,
        }
        tools["audio_spatial_status"] = {
            "name": "audio_spatial_status",
            "description": "Get current spatial mix status with all sources and listener info.",
            "handler": spatial_get_status,
        }

        # Mastering tools
        tools["audio_master_measure"] = {
            "name": "audio_master_measure",
            "description": "Measure loudness of audio buffer (LUFS, peaks, LRA) per EBU R128.",
            "handler": master_measure_loudness,
        }
        tools["audio_master_normalize"] = {
            "name": "audio_master_normalize",
            "description": "Normalize audio to target loudness (streaming -14 LUFS, broadcast -23 LUFS).",
            "handler": master_normalize,
        }
        tools["audio_master_limit"] = {
            "name": "audio_master_limit",
            "description": "Apply true peak limiting to prevent clipping.",
            "handler": master_limit_peaks,
        }
        tools["audio_master_compress"] = {
            "name": "audio_master_compress",
            "description": "Apply dynamic range compression.",
            "handler": master_compress,
        }
        tools["audio_master_status"] = {
            "name": "audio_master_status",
            "description": "Get current mastering chain configuration.",
            "handler": master_get_status,
        }

        # Music theory tools
        tools["audio_theory_chord"] = {
            "name": "audio_theory_chord",
            "description": "Create a chord from root note and quality (major, minor, 7th, etc.).",
            "handler": theory_create_chord,
        }
        tools["audio_theory_progression"] = {
            "name": "audio_theory_progression",
            "description": "Create chord progression from roman numerals or style preset.",
            "handler": theory_create_progression,
        }
        tools["audio_theory_suggest"] = {
            "name": "audio_theory_suggest",
            "description": "Get AI suggestions for next chord based on music theory.",
            "handler": theory_suggest_chord,
        }
        tools["audio_theory_tension"] = {
            "name": "audio_theory_tension",
            "description": "Create tension curve for emotional arc in music.",
            "handler": theory_create_tension_curve,
        }
        tools["audio_theory_leitmotif"] = {
            "name": "audio_theory_leitmotif",
            "description": "Create leitmotif (recurring theme) for character or concept.",
            "handler": theory_create_leitmotif,
        }

        # Buffer tools
        tools["audio_buffer_load"] = {
            "name": "audio_buffer_load",
            "description": "Load WAV file into audio buffer for processing.",
            "handler": buffer_load_wav,
        }
        tools["audio_buffer_save"] = {
            "name": "audio_buffer_save",
            "description": "Save audio buffer to WAV file.",
            "handler": buffer_save_wav,
        }
        tools["audio_buffer_list"] = {
            "name": "audio_buffer_list",
            "description": "List all audio buffers with their properties.",
            "handler": buffer_list,
        }

        return tools

    def get_tool(self, name: str) -> dict[str, Any] | None:
        """Get a specific tool by name."""
        return self.tools.get(name)

    async def execute_tool(self, name: str, params: dict[str, Any]) -> dict[str, Any]:
        """Execute a tool by name with parameters."""
        tool = self.get_tool(name)
        if not tool:
            return {"success": False, "error": f"Unknown tool: {name}"}

        handler = tool["handler"]
        return await handler(**params)

    def get_tool_names(self) -> list[str]:
        """Get list of all tool names."""
        return list(self.tools.keys())

    @property
    def available(self) -> bool:
        """Check if audio tools are available."""
        return NUMPY_AVAILABLE
