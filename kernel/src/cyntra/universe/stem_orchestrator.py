"""
StemOrchestrator - Adaptive music playback with vertical layering and horizontal resequencing.

Provides:
1. Vertical layering (intensity-based stem mixing)
2. Horizontal resequencing (segment-based transitions)
3. Musical stingers and accents
4. Leitmotif integration
5. State machine for music progression

Based on AAA game audio techniques from Halo, Witcher 3, and Red Dead Redemption 2.
"""

from __future__ import annotations

import math
import random
import threading
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum, auto
from pathlib import Path
from typing import Any, Callable

import structlog

logger = structlog.get_logger()

# Try to import audio libraries
try:
    import numpy as np
    from scipy.io import wavfile
    SCIPY_AVAILABLE = True
except ImportError:
    SCIPY_AVAILABLE = False
    np = None

try:
    from pydub import AudioSegment
    from pydub.playback import play as pydub_play
    PYDUB_AVAILABLE = True
except ImportError:
    PYDUB_AVAILABLE = False
    AudioSegment = None


# =============================================================================
# Enums and Constants
# =============================================================================


class MusicState(str, Enum):
    """High-level music states for game context."""
    SILENT = "silent"
    AMBIENT = "ambient"
    EXPLORATION = "exploration"
    TENSION = "tension"
    COMBAT = "combat"
    BOSS = "boss"
    VICTORY = "victory"
    DEFEAT = "defeat"
    CUTSCENE = "cutscene"
    MENU = "menu"


class TransitionType(str, Enum):
    """Types of transitions between music segments."""
    IMMEDIATE = "immediate"  # Hard cut
    CROSSFADE = "crossfade"  # Linear crossfade
    MUSICAL = "musical"  # Wait for phrase boundary then crossfade
    STINGER = "stinger"  # Play transition stinger
    FADEOUT_IN = "fadeout_in"  # Fade out, then fade in new


class StemCategory(str, Enum):
    """Categories of music stems."""
    DRUMS = "drums"
    BASS = "bass"
    STRINGS = "strings"
    BRASS = "brass"
    WOODWINDS = "woodwinds"
    SYNTH = "synth"
    PIANO = "piano"
    GUITAR = "guitar"
    CHOIR = "choir"
    MELODY = "melody"
    PAD = "pad"
    PERCUSSION = "percussion"
    AMBIENT = "ambient"


class VolumeCurve(str, Enum):
    """Volume envelope curves for stem fading."""
    LINEAR = "linear"
    EXPONENTIAL = "exponential"
    LOGARITHMIC = "logarithmic"
    EQUAL_POWER = "equal_power"
    S_CURVE = "s_curve"


# =============================================================================
# Data Classes
# =============================================================================


@dataclass
class MusicStem:
    """A single instrument/layer of a piece."""

    id: str
    audio_path: Path
    category: StemCategory

    # Intensity thresholds (0.0-1.0)
    intensity_min: float = 0.0  # Start fading in at this intensity
    intensity_max: float = 1.0  # Fully on at this intensity

    # Volume
    base_volume: float = 1.0  # Base volume multiplier
    volume_curve: VolumeCurve = VolumeCurve.EQUAL_POWER

    # Behavior
    loop: bool = True
    sync_to_beat: bool = True

    # Optional variation
    variations: list[Path] = field(default_factory=list)

    def get_audio_path(self) -> Path:
        """Get audio path, potentially selecting a variation."""
        if self.variations:
            return random.choice([self.audio_path] + self.variations)
        return self.audio_path

    def calculate_volume(self, intensity: float) -> float:
        """Calculate stem volume based on intensity."""
        if intensity <= self.intensity_min:
            return 0.0
        if intensity >= self.intensity_max:
            return self.base_volume

        # Normalize intensity to 0-1 range within thresholds
        normalized = (intensity - self.intensity_min) / (self.intensity_max - self.intensity_min)

        # Apply curve
        if self.volume_curve == VolumeCurve.LINEAR:
            return normalized * self.base_volume
        elif self.volume_curve == VolumeCurve.EXPONENTIAL:
            return (normalized ** 2) * self.base_volume
        elif self.volume_curve == VolumeCurve.LOGARITHMIC:
            return math.sqrt(normalized) * self.base_volume
        elif self.volume_curve == VolumeCurve.EQUAL_POWER:
            # Constant power crossfade
            return math.sin(normalized * math.pi / 2) * self.base_volume
        elif self.volume_curve == VolumeCurve.S_CURVE:
            # Smooth S-curve
            return (3 * normalized ** 2 - 2 * normalized ** 3) * self.base_volume

        return normalized * self.base_volume


@dataclass
class Stinger:
    """A one-shot musical accent triggered by events."""

    id: str
    audio_path: Path

    # Timing
    sync_to_beat: bool = True
    sync_to_bar: bool = False

    # Mixing
    duck_music: bool = True
    duck_db: float = -6.0
    duck_attack_ms: float = 50.0
    duck_release_ms: float = 300.0

    # Priority
    priority: int = 0  # Higher priority interrupts lower


@dataclass
class AdaptiveMusicCue:
    """A complete adaptive music piece with stems."""

    id: str
    name: str
    stems: list[MusicStem]

    # Timing
    bpm: float = 120.0
    time_signature: tuple[int, int] = (4, 4)
    duration_bars: int = 32

    # Key (for leitmotif integration)
    key_root: int = 0  # Pitch class (0=C, 1=C#, etc.)
    key_mode: str = "major"  # major, minor

    # Transition info
    intro_bars: int = 0
    outro_bars: int = 0
    transition_points: list[int] = field(default_factory=list)  # Safe bar numbers

    # Associated stingers
    stingers: list[Stinger] = field(default_factory=list)

    @property
    def bar_duration_seconds(self) -> float:
        """Duration of one bar in seconds."""
        beats_per_bar = self.time_signature[0]
        return (60.0 / self.bpm) * beats_per_bar

    @property
    def beat_duration_seconds(self) -> float:
        """Duration of one beat in seconds."""
        return 60.0 / self.bpm

    @property
    def total_duration_seconds(self) -> float:
        """Total duration in seconds."""
        return self.bar_duration_seconds * self.duration_bars

    def get_stems_for_category(self, category: StemCategory) -> list[MusicStem]:
        """Get all stems of a specific category."""
        return [s for s in self.stems if s.category == category]


@dataclass
class MusicSegment:
    """A horizontal segment of music for resequencing."""

    id: str
    cue: AdaptiveMusicCue
    start_bar: int = 0
    end_bar: int | None = None  # None = end of cue

    # Transition rules
    can_transition_to: list[str] = field(default_factory=list)  # Segment IDs
    default_transition: TransitionType = TransitionType.CROSSFADE
    transition_duration_bars: int = 2

    # Playback rules
    min_plays: int = 1  # Minimum times to play before transitioning
    max_plays: int | None = None  # None = unlimited

    @property
    def duration_bars(self) -> int:
        """Duration of this segment in bars."""
        end = self.end_bar or self.cue.duration_bars
        return end - self.start_bar


@dataclass
class TransitionRule:
    """Rule for automatic transitions between segments."""

    from_segment: str | None  # None = any segment
    to_segment: str
    condition: Callable[[dict[str, Any]], bool]  # Takes game state dict
    priority: int = 0
    transition_type: TransitionType = TransitionType.MUSICAL


@dataclass
class OrchestratorConfig:
    """Configuration for the StemOrchestrator."""

    sample_rate: int = 44100
    buffer_size: int = 512

    # Crossfade defaults
    default_crossfade_bars: int = 2
    default_crossfade_curve: VolumeCurve = VolumeCurve.EQUAL_POWER

    # Stinger defaults
    default_duck_db: float = -6.0
    stinger_priority_threshold: int = 5

    # State machine
    intensity_smoothing: float = 0.1  # 0-1, lower = smoother
    min_segment_plays: int = 1


# =============================================================================
# State Machine
# =============================================================================


class MusicStateMachine:
    """State machine for managing music states and transitions."""

    # Default state transition map
    ALLOWED_TRANSITIONS: dict[MusicState, list[MusicState]] = {
        MusicState.SILENT: [MusicState.AMBIENT, MusicState.MENU, MusicState.CUTSCENE],
        MusicState.AMBIENT: [MusicState.EXPLORATION, MusicState.TENSION, MusicState.CUTSCENE, MusicState.SILENT],
        MusicState.EXPLORATION: [MusicState.AMBIENT, MusicState.TENSION, MusicState.COMBAT, MusicState.CUTSCENE],
        MusicState.TENSION: [MusicState.EXPLORATION, MusicState.COMBAT, MusicState.AMBIENT],
        MusicState.COMBAT: [MusicState.TENSION, MusicState.BOSS, MusicState.VICTORY, MusicState.DEFEAT],
        MusicState.BOSS: [MusicState.VICTORY, MusicState.DEFEAT, MusicState.COMBAT],
        MusicState.VICTORY: [MusicState.EXPLORATION, MusicState.AMBIENT, MusicState.CUTSCENE],
        MusicState.DEFEAT: [MusicState.AMBIENT, MusicState.MENU, MusicState.CUTSCENE],
        MusicState.CUTSCENE: [MusicState.AMBIENT, MusicState.EXPLORATION, MusicState.COMBAT, MusicState.SILENT],
        MusicState.MENU: [MusicState.SILENT, MusicState.AMBIENT, MusicState.CUTSCENE],
    }

    def __init__(self, initial_state: MusicState = MusicState.SILENT):
        self.current_state = initial_state
        self.previous_state = initial_state
        self.state_listeners: list[Callable[[MusicState, MusicState], None]] = []

    def can_transition_to(self, target: MusicState) -> bool:
        """Check if transition to target state is allowed."""
        allowed = self.ALLOWED_TRANSITIONS.get(self.current_state, [])
        return target in allowed

    def transition_to(self, target: MusicState, force: bool = False) -> bool:
        """Attempt to transition to a new state."""
        if not force and not self.can_transition_to(target):
            logger.warning(
                "Invalid state transition",
                current=self.current_state.value,
                target=target.value,
            )
            return False

        self.previous_state = self.current_state
        self.current_state = target

        # Notify listeners
        for listener in self.state_listeners:
            try:
                listener(self.previous_state, self.current_state)
            except Exception as e:
                logger.error("State listener error", error=str(e))

        logger.info(
            "Music state transition",
            from_state=self.previous_state.value,
            to_state=self.current_state.value,
        )
        return True

    def add_listener(self, listener: Callable[[MusicState, MusicState], None]) -> None:
        """Add a state change listener."""
        self.state_listeners.append(listener)


# =============================================================================
# Stem Mixer
# =============================================================================


class StemMixer:
    """Mixes multiple stems based on intensity."""

    def __init__(self, config: OrchestratorConfig):
        self.config = config
        self.current_intensity: float = 0.0
        self.target_intensity: float = 0.0
        self.stem_volumes: dict[str, float] = {}
        self._lock = threading.Lock()

    def set_intensity(self, value: float) -> None:
        """Set target intensity (0.0-1.0)."""
        self.target_intensity = max(0.0, min(1.0, value))

    def update(self, delta_time: float = 0.016) -> None:
        """Update intensity with smoothing."""
        with self._lock:
            # Smooth intensity changes
            diff = self.target_intensity - self.current_intensity
            self.current_intensity += diff * self.config.intensity_smoothing

    def calculate_stem_volumes(self, stems: list[MusicStem]) -> dict[str, float]:
        """Calculate volumes for all stems based on current intensity."""
        with self._lock:
            volumes = {}
            for stem in stems:
                volumes[stem.id] = stem.calculate_volume(self.current_intensity)
            self.stem_volumes = volumes
            return volumes

    def mix_stems(
        self,
        stem_audios: dict[str, Any],  # stem_id -> audio data
        stems: list[MusicStem],
    ) -> Any:
        """Mix stems according to current intensity."""
        if not PYDUB_AVAILABLE:
            logger.warning("PyDub not available for stem mixing")
            return None

        volumes = self.calculate_stem_volumes(stems)

        # Start with silence
        mixed = None

        for stem in stems:
            if stem.id not in stem_audios:
                continue

            audio = stem_audios[stem.id]
            volume = volumes.get(stem.id, 0.0)

            if volume <= 0.0:
                continue

            # Apply volume (convert to dB)
            volume_db = 20 * math.log10(max(0.001, volume))
            adjusted = audio + volume_db

            if mixed is None:
                mixed = adjusted
            else:
                mixed = mixed.overlay(adjusted)

        return mixed


# =============================================================================
# Transition Manager
# =============================================================================


class TransitionManager:
    """Manages transitions between music segments."""

    def __init__(self, config: OrchestratorConfig):
        self.config = config
        self.pending_transition: dict | None = None
        self.transition_progress: float = 0.0
        self.is_transitioning: bool = False

    def start_transition(
        self,
        from_segment: MusicSegment,
        to_segment: MusicSegment,
        transition_type: TransitionType,
        duration_bars: int | None = None,
    ) -> None:
        """Start a transition between segments."""
        duration = duration_bars or self.config.default_crossfade_bars

        self.pending_transition = {
            "from": from_segment,
            "to": to_segment,
            "type": transition_type,
            "duration_bars": duration,
            "started_at": time.time(),
        }
        self.transition_progress = 0.0
        self.is_transitioning = True

        logger.info(
            "Starting music transition",
            from_segment=from_segment.id,
            to_segment=to_segment.id,
            type=transition_type.value,
        )

    def update(
        self,
        current_bar: int,
        current_beat: float,
    ) -> tuple[float, float]:
        """
        Update transition progress.

        Returns (from_volume, to_volume) multipliers.
        """
        if not self.is_transitioning or not self.pending_transition:
            return (1.0, 0.0)

        trans = self.pending_transition
        trans_type = trans["type"]
        duration_bars = trans["duration_bars"]

        # For immediate transition
        if trans_type == TransitionType.IMMEDIATE:
            self.is_transitioning = False
            self.pending_transition = None
            return (0.0, 1.0)

        # Calculate progress based on bars elapsed
        elapsed_time = time.time() - trans["started_at"]
        bar_duration = trans["from"].cue.bar_duration_seconds
        elapsed_bars = elapsed_time / bar_duration

        self.transition_progress = min(1.0, elapsed_bars / duration_bars)

        if self.transition_progress >= 1.0:
            self.is_transitioning = False
            self.pending_transition = None
            return (0.0, 1.0)

        # Calculate crossfade volumes
        if trans_type == TransitionType.CROSSFADE:
            # Equal power crossfade
            from_vol = math.cos(self.transition_progress * math.pi / 2)
            to_vol = math.sin(self.transition_progress * math.pi / 2)
            return (from_vol, to_vol)

        elif trans_type == TransitionType.MUSICAL:
            # Wait for safe transition point
            to_cue = trans["to"].cue
            if current_bar in to_cue.transition_points or self.transition_progress > 0.5:
                from_vol = math.cos(self.transition_progress * math.pi / 2)
                to_vol = math.sin(self.transition_progress * math.pi / 2)
                return (from_vol, to_vol)
            return (1.0, 0.0)  # Keep waiting

        elif trans_type == TransitionType.FADEOUT_IN:
            # Fade out first, then fade in
            if self.transition_progress < 0.5:
                from_vol = 1.0 - (self.transition_progress * 2)
                return (from_vol, 0.0)
            else:
                to_vol = (self.transition_progress - 0.5) * 2
                return (0.0, to_vol)

        return (1.0 - self.transition_progress, self.transition_progress)


# =============================================================================
# Stinger System
# =============================================================================


class StingerSystem:
    """Manages one-shot musical stingers."""

    def __init__(self, config: OrchestratorConfig):
        self.config = config
        self.active_stingers: list[dict] = []
        self.queued_stingers: list[Stinger] = []

    def trigger(
        self,
        stinger: Stinger,
        immediate: bool = False,
    ) -> None:
        """Trigger a stinger, optionally waiting for beat/bar."""
        if immediate or (not stinger.sync_to_beat and not stinger.sync_to_bar):
            self._play_stinger(stinger)
        else:
            self.queued_stingers.append(stinger)

    def update(
        self,
        current_bar: int,
        current_beat: float,
        is_on_beat: bool,
        is_on_bar: bool,
    ) -> None:
        """Check for queued stingers that should play."""
        to_play = []
        remaining = []

        for stinger in self.queued_stingers:
            should_play = False

            if stinger.sync_to_bar and is_on_bar:
                should_play = True
            elif stinger.sync_to_beat and is_on_beat:
                should_play = True

            if should_play:
                to_play.append(stinger)
            else:
                remaining.append(stinger)

        self.queued_stingers = remaining

        for stinger in to_play:
            self._play_stinger(stinger)

    def _play_stinger(self, stinger: Stinger) -> None:
        """Play a stinger immediately."""
        self.active_stingers.append({
            "stinger": stinger,
            "started_at": time.time(),
        })
        logger.info("Playing stinger", stinger_id=stinger.id)

    def get_duck_amount(self) -> float:
        """Get current ducking amount in dB."""
        if not self.active_stingers:
            return 0.0

        # Return the maximum duck amount of all active stingers
        max_duck = 0.0
        for active in self.active_stingers:
            stinger = active["stinger"]
            if stinger.duck_music:
                max_duck = min(max_duck, stinger.duck_db)

        return max_duck


# =============================================================================
# Main Orchestrator
# =============================================================================


class StemOrchestrator:
    """
    Main orchestrator for adaptive music playback.

    Manages:
    - Vertical layering (intensity-based stem mixing)
    - Horizontal resequencing (segment-based transitions)
    - Stingers and musical accents
    - State machine for game context
    """

    def __init__(self, config: OrchestratorConfig | None = None):
        self.config = config or OrchestratorConfig()

        # Components
        self.state_machine = MusicStateMachine()
        self.stem_mixer = StemMixer(self.config)
        self.transition_manager = TransitionManager(self.config)
        self.stinger_system = StingerSystem(self.config)

        # Current playback state
        self.current_cue: AdaptiveMusicCue | None = None
        self.current_segment: MusicSegment | None = None
        self.segments: dict[str, MusicSegment] = {}
        self.transition_rules: list[TransitionRule] = []

        # Timing
        self.playback_position: float = 0.0  # In seconds
        self.current_bar: int = 0
        self.current_beat: float = 0.0

        # Threading
        self._running = False
        self._update_thread: threading.Thread | None = None
        self._lock = threading.Lock()

        # Listeners
        self._cue_listeners: list[Callable[[AdaptiveMusicCue | None], None]] = []
        self._segment_listeners: list[Callable[[MusicSegment | None], None]] = []

    # -------------------------------------------------------------------------
    # Intensity Control
    # -------------------------------------------------------------------------

    def set_intensity(self, value: float) -> None:
        """Set music intensity (0.0-1.0)."""
        self.stem_mixer.set_intensity(value)

    def get_intensity(self) -> float:
        """Get current intensity."""
        return self.stem_mixer.current_intensity

    # -------------------------------------------------------------------------
    # Cue Management
    # -------------------------------------------------------------------------

    def load_cue(self, cue: AdaptiveMusicCue) -> None:
        """Load a music cue for playback."""
        with self._lock:
            self.current_cue = cue
            self.playback_position = 0.0
            self.current_bar = 0
            self.current_beat = 0.0

            # Notify listeners
            for listener in self._cue_listeners:
                listener(cue)

            logger.info("Loaded music cue", cue_id=cue.id, cue_name=cue.name)

    def transition_to_cue(
        self,
        cue: AdaptiveMusicCue,
        transition_type: TransitionType = TransitionType.CROSSFADE,
        duration_bars: int | None = None,
    ) -> None:
        """Transition to a new music cue."""
        if self.current_cue is None:
            self.load_cue(cue)
            return

        # Create temporary segments for transition
        from_segment = MusicSegment(
            id="_from",
            cue=self.current_cue,
        )
        to_segment = MusicSegment(
            id="_to",
            cue=cue,
        )

        self.transition_manager.start_transition(
            from_segment,
            to_segment,
            transition_type,
            duration_bars,
        )

        # The new cue becomes current after transition completes
        self._pending_cue = cue

    # -------------------------------------------------------------------------
    # Segment Management
    # -------------------------------------------------------------------------

    def add_segment(self, segment: MusicSegment) -> None:
        """Register a segment for horizontal resequencing."""
        self.segments[segment.id] = segment

    def add_transition_rule(self, rule: TransitionRule) -> None:
        """Add a rule for automatic segment transitions."""
        self.transition_rules.append(rule)
        # Sort by priority (highest first)
        self.transition_rules.sort(key=lambda r: r.priority, reverse=True)

    def set_segment(
        self,
        segment_id: str,
        transition_type: TransitionType = TransitionType.MUSICAL,
    ) -> None:
        """Manually transition to a specific segment."""
        if segment_id not in self.segments:
            logger.error("Unknown segment", segment_id=segment_id)
            return

        new_segment = self.segments[segment_id]

        if self.current_segment is None:
            self.current_segment = new_segment
            self.load_cue(new_segment.cue)
        else:
            self.transition_manager.start_transition(
                self.current_segment,
                new_segment,
                transition_type,
            )

        # Notify listeners
        for listener in self._segment_listeners:
            listener(new_segment)

    def check_transition_rules(self, game_state: dict[str, Any]) -> None:
        """Check if any transition rules should fire."""
        if self.current_segment is None:
            return

        if self.transition_manager.is_transitioning:
            return  # Don't interrupt active transition

        for rule in self.transition_rules:
            # Check if rule applies to current segment
            if rule.from_segment is not None and rule.from_segment != self.current_segment.id:
                continue

            # Check if target segment is valid
            if rule.to_segment not in self.current_segment.can_transition_to:
                if self.current_segment.can_transition_to:  # Only if restrictions exist
                    continue

            # Check condition
            try:
                if rule.condition(game_state):
                    self.set_segment(rule.to_segment, rule.transition_type)
                    break  # Only one rule fires per update
            except Exception as e:
                logger.error("Transition rule error", error=str(e))

    # -------------------------------------------------------------------------
    # Stingers
    # -------------------------------------------------------------------------

    def trigger_stinger(
        self,
        stinger_id: str,
        immediate: bool = False,
    ) -> None:
        """Trigger a stinger by ID from current cue."""
        if self.current_cue is None:
            return

        for stinger in self.current_cue.stingers:
            if stinger.id == stinger_id:
                self.stinger_system.trigger(stinger, immediate)
                return

        logger.warning("Unknown stinger", stinger_id=stinger_id)

    def trigger_custom_stinger(
        self,
        stinger: Stinger,
        immediate: bool = False,
    ) -> None:
        """Trigger a custom stinger not in current cue."""
        self.stinger_system.trigger(stinger, immediate)

    # -------------------------------------------------------------------------
    # State Machine
    # -------------------------------------------------------------------------

    def set_music_state(self, state: MusicState, force: bool = False) -> bool:
        """Set the music state."""
        return self.state_machine.transition_to(state, force)

    def get_music_state(self) -> MusicState:
        """Get current music state."""
        return self.state_machine.current_state

    # -------------------------------------------------------------------------
    # Leitmotif Integration
    # -------------------------------------------------------------------------

    def apply_leitmotif(
        self,
        leitmotif_audio: Path,
        category: StemCategory = StemCategory.MELODY,
        intensity_min: float = 0.0,
        intensity_max: float = 1.0,
    ) -> str:
        """
        Overlay a leitmotif as an additional stem.

        Returns the stem ID for later removal.
        """
        if self.current_cue is None:
            logger.warning("No cue loaded for leitmotif")
            return ""

        stem_id = f"leitmotif_{time.time_ns()}"
        stem = MusicStem(
            id=stem_id,
            audio_path=leitmotif_audio,
            category=category,
            intensity_min=intensity_min,
            intensity_max=intensity_max,
            loop=False,
        )

        self.current_cue.stems.append(stem)
        logger.info("Applied leitmotif", stem_id=stem_id)
        return stem_id

    def remove_leitmotif(self, stem_id: str) -> None:
        """Remove a leitmotif stem."""
        if self.current_cue is None:
            return

        self.current_cue.stems = [s for s in self.current_cue.stems if s.id != stem_id]

    # -------------------------------------------------------------------------
    # Update Loop
    # -------------------------------------------------------------------------

    def update(self, delta_time: float = 0.016) -> None:
        """Main update loop (call every frame or ~60fps)."""
        with self._lock:
            if self.current_cue is None:
                return

            # Update timing
            self.playback_position += delta_time
            total_seconds = self.current_cue.bar_duration_seconds * self.current_cue.duration_bars

            # Loop if needed
            if self.playback_position >= total_seconds:
                self.playback_position = 0.0

            # Calculate bar and beat
            beat_duration = self.current_cue.beat_duration_seconds
            bar_duration = self.current_cue.bar_duration_seconds
            beats_per_bar = self.current_cue.time_signature[0]

            total_beats = self.playback_position / beat_duration
            self.current_bar = int(total_beats / beats_per_bar)
            self.current_beat = total_beats % beats_per_bar

            # Check for beat/bar boundaries
            prev_beat = int((self.playback_position - delta_time) / beat_duration)
            curr_beat = int(self.playback_position / beat_duration)
            is_on_beat = curr_beat != prev_beat

            prev_bar = int((self.playback_position - delta_time) / bar_duration)
            curr_bar = int(self.playback_position / bar_duration)
            is_on_bar = curr_bar != prev_bar

            # Update components
            self.stem_mixer.update(delta_time)
            self.stem_mixer.calculate_stem_volumes(self.current_cue.stems)
            self.stinger_system.update(
                self.current_bar,
                self.current_beat,
                is_on_beat,
                is_on_bar,
            )

            # Check if transition completed
            if self.transition_manager.is_transitioning:
                from_vol, to_vol = self.transition_manager.update(
                    self.current_bar,
                    self.current_beat,
                )

                if not self.transition_manager.is_transitioning:
                    # Transition completed
                    if hasattr(self, '_pending_cue') and self._pending_cue:
                        self.current_cue = self._pending_cue
                        self._pending_cue = None
                        self.playback_position = 0.0

    def start_update_thread(self, fps: int = 60) -> None:
        """Start background update thread."""
        if self._running:
            return

        self._running = True
        interval = 1.0 / fps

        def update_loop():
            while self._running:
                self.update(interval)
                time.sleep(interval)

        self._update_thread = threading.Thread(target=update_loop, daemon=True)
        self._update_thread.start()

    def stop_update_thread(self) -> None:
        """Stop background update thread."""
        self._running = False
        if self._update_thread:
            self._update_thread.join(timeout=1.0)
            self._update_thread = None

    # -------------------------------------------------------------------------
    # Listeners
    # -------------------------------------------------------------------------

    def add_cue_listener(self, listener: Callable[[AdaptiveMusicCue | None], None]) -> None:
        """Add listener for cue changes."""
        self._cue_listeners.append(listener)

    def add_segment_listener(self, listener: Callable[[MusicSegment | None], None]) -> None:
        """Add listener for segment changes."""
        self._segment_listeners.append(listener)

    # -------------------------------------------------------------------------
    # Export/Debug
    # -------------------------------------------------------------------------

    def get_status(self) -> dict[str, Any]:
        """Get current orchestrator status."""
        return {
            "music_state": self.state_machine.current_state.value,
            "intensity": self.stem_mixer.current_intensity,
            "current_cue": self.current_cue.id if self.current_cue else None,
            "current_segment": self.current_segment.id if self.current_segment else None,
            "bar": self.current_bar,
            "beat": self.current_beat,
            "is_transitioning": self.transition_manager.is_transitioning,
            "transition_progress": self.transition_manager.transition_progress,
            "stem_volumes": dict(self.stem_mixer.stem_volumes),
            "active_stingers": len(self.stinger_system.active_stingers),
        }

    def export_cue_definition(self, cue: AdaptiveMusicCue) -> dict:
        """Export cue definition as dict (for serialization)."""
        return {
            "id": cue.id,
            "name": cue.name,
            "bpm": cue.bpm,
            "time_signature": list(cue.time_signature),
            "duration_bars": cue.duration_bars,
            "key_root": cue.key_root,
            "key_mode": cue.key_mode,
            "intro_bars": cue.intro_bars,
            "outro_bars": cue.outro_bars,
            "transition_points": cue.transition_points,
            "stems": [
                {
                    "id": s.id,
                    "audio_path": str(s.audio_path),
                    "category": s.category.value,
                    "intensity_min": s.intensity_min,
                    "intensity_max": s.intensity_max,
                    "base_volume": s.base_volume,
                    "volume_curve": s.volume_curve.value,
                    "loop": s.loop,
                }
                for s in cue.stems
            ],
            "stingers": [
                {
                    "id": st.id,
                    "audio_path": str(st.audio_path),
                    "sync_to_beat": st.sync_to_beat,
                    "sync_to_bar": st.sync_to_bar,
                    "duck_music": st.duck_music,
                    "duck_db": st.duck_db,
                }
                for st in cue.stingers
            ],
        }


# =============================================================================
# Convenience Functions
# =============================================================================


def create_orchestrator(config: OrchestratorConfig | None = None) -> StemOrchestrator:
    """Create a configured StemOrchestrator."""
    return StemOrchestrator(config)


def load_cue_from_dict(data: dict) -> AdaptiveMusicCue:
    """Load a music cue from a dictionary."""
    stems = [
        MusicStem(
            id=s["id"],
            audio_path=Path(s["audio_path"]),
            category=StemCategory(s["category"]),
            intensity_min=s.get("intensity_min", 0.0),
            intensity_max=s.get("intensity_max", 1.0),
            base_volume=s.get("base_volume", 1.0),
            volume_curve=VolumeCurve(s.get("volume_curve", "equal_power")),
            loop=s.get("loop", True),
        )
        for s in data.get("stems", [])
    ]

    stingers = [
        Stinger(
            id=st["id"],
            audio_path=Path(st["audio_path"]),
            sync_to_beat=st.get("sync_to_beat", True),
            sync_to_bar=st.get("sync_to_bar", False),
            duck_music=st.get("duck_music", True),
            duck_db=st.get("duck_db", -6.0),
        )
        for st in data.get("stingers", [])
    ]

    return AdaptiveMusicCue(
        id=data["id"],
        name=data["name"],
        stems=stems,
        bpm=data.get("bpm", 120.0),
        time_signature=tuple(data.get("time_signature", [4, 4])),
        duration_bars=data.get("duration_bars", 32),
        key_root=data.get("key_root", 0),
        key_mode=data.get("key_mode", "major"),
        intro_bars=data.get("intro_bars", 0),
        outro_bars=data.get("outro_bars", 0),
        transition_points=data.get("transition_points", []),
        stingers=stingers,
    )
