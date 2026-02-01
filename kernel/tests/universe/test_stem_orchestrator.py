"""
Tests for the StemOrchestrator module - adaptive music playback.

Tests cover:
- Enums (MusicState, TransitionType, StemCategory, VolumeCurve)
- Data classes (MusicStem, Stinger, AdaptiveMusicCue, MusicSegment)
- MusicStateMachine - state transitions and listeners
- StemMixer - intensity control and volume calculations
- TransitionManager - crossfades and musical transitions
- StingerSystem - trigger, sync, and ducking
- StemOrchestrator - full orchestration
"""

from __future__ import annotations

import math
import tempfile
import time
from pathlib import Path
from unittest.mock import MagicMock

import pytest

from cyntra.eval.universe.stem_orchestrator import (
    AdaptiveMusicCue,
    MusicSegment,
    MusicState,
    MusicStateMachine,
    MusicStem,
    OrchestratorConfig,
    StemCategory,
    StemMixer,
    StemOrchestrator,
    Stinger,
    StingerSystem,
    TransitionManager,
    TransitionRule,
    TransitionType,
    VolumeCurve,
    create_orchestrator,
    load_cue_from_dict,
)


# =============================================================================
# Fixtures
# =============================================================================


@pytest.fixture
def temp_audio_path() -> Path:
    """Create a temporary audio path for testing."""
    return Path(tempfile.gettempdir()) / "test_stem.wav"


@pytest.fixture
def sample_stems(temp_audio_path: Path) -> list[MusicStem]:
    """Create sample stems for testing."""
    return [
        MusicStem(
            id="drums",
            audio_path=temp_audio_path,
            category=StemCategory.DRUMS,
            intensity_min=0.0,
            intensity_max=0.5,
        ),
        MusicStem(
            id="bass",
            audio_path=temp_audio_path,
            category=StemCategory.BASS,
            intensity_min=0.0,
            intensity_max=0.6,
        ),
        MusicStem(
            id="strings",
            audio_path=temp_audio_path,
            category=StemCategory.STRINGS,
            intensity_min=0.3,
            intensity_max=0.8,
        ),
        MusicStem(
            id="brass",
            audio_path=temp_audio_path,
            category=StemCategory.BRASS,
            intensity_min=0.6,
            intensity_max=1.0,
        ),
    ]


@pytest.fixture
def sample_stingers(temp_audio_path: Path) -> list[Stinger]:
    """Create sample stingers for testing."""
    return [
        Stinger(
            id="combat_hit",
            audio_path=temp_audio_path,
            sync_to_beat=True,
            sync_to_bar=False,
            duck_music=True,
            duck_db=-6.0,
        ),
        Stinger(
            id="victory",
            audio_path=temp_audio_path,
            sync_to_beat=False,  # Only sync to bar, not beat
            sync_to_bar=True,
            duck_music=True,
            duck_db=-12.0,
        ),
    ]


@pytest.fixture
def sample_cue(sample_stems: list[MusicStem], sample_stingers: list[Stinger]) -> AdaptiveMusicCue:
    """Create a sample adaptive music cue for testing."""
    return AdaptiveMusicCue(
        id="combat_music",
        name="Combat Theme",
        stems=sample_stems,
        bpm=140.0,
        time_signature=(4, 4),
        duration_bars=32,
        key_root=0,  # C
        key_mode="minor",
        intro_bars=4,
        outro_bars=4,
        transition_points=[8, 16, 24],
        stingers=sample_stingers,
    )


@pytest.fixture
def config() -> OrchestratorConfig:
    """Create a test configuration."""
    return OrchestratorConfig(
        sample_rate=44100,
        buffer_size=512,
        default_crossfade_bars=2,
        intensity_smoothing=0.5,  # Faster for testing
    )


@pytest.fixture
def orchestrator(config: OrchestratorConfig) -> StemOrchestrator:
    """Create a StemOrchestrator for testing."""
    return StemOrchestrator(config)


# =============================================================================
# Enum Tests
# =============================================================================


class TestMusicState:
    """Tests for MusicState enum."""

    def test_all_states_defined(self):
        """Test all expected states are defined."""
        expected = {
            "SILENT", "AMBIENT", "EXPLORATION", "TENSION",
            "COMBAT", "BOSS", "VICTORY", "DEFEAT", "CUTSCENE", "MENU"
        }
        actual = {s.name for s in MusicState}
        assert actual == expected

    def test_state_values(self):
        """Test state string values."""
        assert MusicState.COMBAT.value == "combat"
        assert MusicState.AMBIENT.value == "ambient"
        assert MusicState.EXPLORATION.value == "exploration"


class TestTransitionType:
    """Tests for TransitionType enum."""

    def test_all_transition_types_defined(self):
        """Test all transition types are defined."""
        expected = {"IMMEDIATE", "CROSSFADE", "MUSICAL", "STINGER", "FADEOUT_IN"}
        actual = {t.name for t in TransitionType}
        assert actual == expected


class TestStemCategory:
    """Tests for StemCategory enum."""

    def test_common_categories(self):
        """Test common stem categories exist."""
        assert StemCategory.DRUMS.value == "drums"
        assert StemCategory.BASS.value == "bass"
        assert StemCategory.STRINGS.value == "strings"
        assert StemCategory.BRASS.value == "brass"
        assert StemCategory.MELODY.value == "melody"


class TestVolumeCurve:
    """Tests for VolumeCurve enum."""

    def test_all_curves_defined(self):
        """Test all volume curves are defined."""
        expected = {"LINEAR", "EXPONENTIAL", "LOGARITHMIC", "EQUAL_POWER", "S_CURVE"}
        actual = {c.name for c in VolumeCurve}
        assert actual == expected


# =============================================================================
# Data Class Tests
# =============================================================================


class TestMusicStem:
    """Tests for MusicStem dataclass."""

    def test_create_stem(self, temp_audio_path: Path):
        """Test creating a music stem."""
        stem = MusicStem(
            id="test_drums",
            audio_path=temp_audio_path,
            category=StemCategory.DRUMS,
        )
        assert stem.id == "test_drums"
        assert stem.category == StemCategory.DRUMS
        assert stem.intensity_min == 0.0
        assert stem.intensity_max == 1.0
        assert stem.base_volume == 1.0

    def test_volume_calculation_linear(self, temp_audio_path: Path):
        """Test linear volume calculation."""
        stem = MusicStem(
            id="test",
            audio_path=temp_audio_path,
            category=StemCategory.DRUMS,
            intensity_min=0.0,
            intensity_max=1.0,
            volume_curve=VolumeCurve.LINEAR,
        )

        assert stem.calculate_volume(0.0) == 0.0
        assert stem.calculate_volume(0.5) == pytest.approx(0.5)
        assert stem.calculate_volume(1.0) == 1.0

    def test_volume_calculation_with_thresholds(self, temp_audio_path: Path):
        """Test volume calculation with intensity thresholds."""
        stem = MusicStem(
            id="test",
            audio_path=temp_audio_path,
            category=StemCategory.BRASS,
            intensity_min=0.5,
            intensity_max=1.0,
            volume_curve=VolumeCurve.LINEAR,
        )

        # Below threshold - silent
        assert stem.calculate_volume(0.0) == 0.0
        assert stem.calculate_volume(0.4) == 0.0
        assert stem.calculate_volume(0.5) == 0.0

        # Within threshold - ramps up
        assert stem.calculate_volume(0.75) == pytest.approx(0.5)
        assert stem.calculate_volume(1.0) == 1.0

    def test_volume_calculation_equal_power(self, temp_audio_path: Path):
        """Test equal power (constant power) volume curve."""
        stem = MusicStem(
            id="test",
            audio_path=temp_audio_path,
            category=StemCategory.DRUMS,
            intensity_min=0.0,
            intensity_max=1.0,
            volume_curve=VolumeCurve.EQUAL_POWER,
        )

        # Equal power: at 0.5, should be sin(0.5 * pi/2) = ~0.707
        assert stem.calculate_volume(0.5) == pytest.approx(math.sin(0.5 * math.pi / 2))

    def test_get_audio_path_with_variations(self, temp_audio_path: Path):
        """Test audio path selection with variations."""
        var1 = Path("/var1.wav")
        var2 = Path("/var2.wav")
        stem = MusicStem(
            id="test",
            audio_path=temp_audio_path,
            category=StemCategory.DRUMS,
            variations=[var1, var2],
        )

        # Should return one of the paths
        paths = {stem.get_audio_path() for _ in range(20)}
        assert len(paths) > 1  # Should have variation


class TestStinger:
    """Tests for Stinger dataclass."""

    def test_create_stinger(self, temp_audio_path: Path):
        """Test creating a stinger."""
        stinger = Stinger(
            id="hit",
            audio_path=temp_audio_path,
            sync_to_beat=True,
            duck_music=True,
            duck_db=-6.0,
        )
        assert stinger.id == "hit"
        assert stinger.sync_to_beat is True
        assert stinger.duck_db == -6.0


class TestAdaptiveMusicCue:
    """Tests for AdaptiveMusicCue dataclass."""

    def test_create_cue(self, sample_cue: AdaptiveMusicCue):
        """Test creating an adaptive music cue."""
        assert sample_cue.id == "combat_music"
        assert sample_cue.bpm == 140.0
        assert len(sample_cue.stems) == 4

    def test_bar_duration(self, sample_cue: AdaptiveMusicCue):
        """Test bar duration calculation."""
        # 140 BPM, 4/4 time: bar = 4 beats * (60/140) = ~1.714 seconds
        expected = (60.0 / 140.0) * 4
        assert sample_cue.bar_duration_seconds == pytest.approx(expected)

    def test_beat_duration(self, sample_cue: AdaptiveMusicCue):
        """Test beat duration calculation."""
        expected = 60.0 / 140.0
        assert sample_cue.beat_duration_seconds == pytest.approx(expected)

    def test_total_duration(self, sample_cue: AdaptiveMusicCue):
        """Test total duration calculation."""
        expected = sample_cue.bar_duration_seconds * 32
        assert sample_cue.total_duration_seconds == pytest.approx(expected)

    def test_get_stems_for_category(self, sample_cue: AdaptiveMusicCue):
        """Test filtering stems by category."""
        drums = sample_cue.get_stems_for_category(StemCategory.DRUMS)
        assert len(drums) == 1
        assert drums[0].id == "drums"

        brass = sample_cue.get_stems_for_category(StemCategory.BRASS)
        assert len(brass) == 1
        assert brass[0].id == "brass"


class TestMusicSegment:
    """Tests for MusicSegment dataclass."""

    def test_create_segment(self, sample_cue: AdaptiveMusicCue):
        """Test creating a music segment."""
        segment = MusicSegment(
            id="verse",
            cue=sample_cue,
            start_bar=0,
            end_bar=8,
        )
        assert segment.id == "verse"
        assert segment.duration_bars == 8

    def test_segment_duration(self, sample_cue: AdaptiveMusicCue):
        """Test segment duration when end_bar is None."""
        segment = MusicSegment(
            id="full",
            cue=sample_cue,
        )
        assert segment.duration_bars == sample_cue.duration_bars


# =============================================================================
# MusicStateMachine Tests
# =============================================================================


class TestMusicStateMachine:
    """Tests for MusicStateMachine."""

    def test_initial_state(self):
        """Test initial state is SILENT."""
        machine = MusicStateMachine()
        assert machine.current_state == MusicState.SILENT

    def test_custom_initial_state(self):
        """Test custom initial state."""
        machine = MusicStateMachine(initial_state=MusicState.MENU)
        assert machine.current_state == MusicState.MENU

    def test_valid_transition(self):
        """Test valid state transitions."""
        machine = MusicStateMachine()

        # SILENT -> AMBIENT is valid
        assert machine.can_transition_to(MusicState.AMBIENT)
        assert machine.transition_to(MusicState.AMBIENT)
        assert machine.current_state == MusicState.AMBIENT

        # AMBIENT -> EXPLORATION is valid
        assert machine.transition_to(MusicState.EXPLORATION)
        assert machine.current_state == MusicState.EXPLORATION

    def test_invalid_transition_blocked(self):
        """Test invalid state transitions are blocked."""
        machine = MusicStateMachine()

        # SILENT -> COMBAT is not valid
        assert not machine.can_transition_to(MusicState.COMBAT)
        assert not machine.transition_to(MusicState.COMBAT)
        assert machine.current_state == MusicState.SILENT

    def test_force_transition(self):
        """Test forced state transition."""
        machine = MusicStateMachine()

        # Force SILENT -> COMBAT even though invalid
        assert machine.transition_to(MusicState.COMBAT, force=True)
        assert machine.current_state == MusicState.COMBAT

    def test_previous_state_tracking(self):
        """Test previous state is tracked."""
        machine = MusicStateMachine()
        machine.transition_to(MusicState.AMBIENT)
        machine.transition_to(MusicState.EXPLORATION)

        assert machine.previous_state == MusicState.AMBIENT
        assert machine.current_state == MusicState.EXPLORATION

    def test_state_listener(self):
        """Test state change listeners are called."""
        machine = MusicStateMachine()
        transitions = []

        def listener(from_state: MusicState, to_state: MusicState):
            transitions.append((from_state, to_state))

        machine.add_listener(listener)
        machine.transition_to(MusicState.AMBIENT)

        assert len(transitions) == 1
        assert transitions[0] == (MusicState.SILENT, MusicState.AMBIENT)

    def test_combat_transitions(self):
        """Test combat-related state transitions."""
        machine = MusicStateMachine(initial_state=MusicState.COMBAT)

        # Valid combat transitions
        assert machine.can_transition_to(MusicState.VICTORY)
        assert machine.can_transition_to(MusicState.DEFEAT)
        assert machine.can_transition_to(MusicState.BOSS)
        assert machine.can_transition_to(MusicState.TENSION)

        # Invalid from combat
        assert not machine.can_transition_to(MusicState.AMBIENT)
        assert not machine.can_transition_to(MusicState.MENU)


# =============================================================================
# StemMixer Tests
# =============================================================================


class TestStemMixer:
    """Tests for StemMixer."""

    def test_set_intensity(self, config: OrchestratorConfig):
        """Test setting intensity."""
        mixer = StemMixer(config)

        mixer.set_intensity(0.5)
        assert mixer.target_intensity == 0.5

        # Clamp to valid range
        mixer.set_intensity(1.5)
        assert mixer.target_intensity == 1.0

        mixer.set_intensity(-0.5)
        assert mixer.target_intensity == 0.0

    def test_intensity_smoothing(self, config: OrchestratorConfig):
        """Test intensity smoothing over time."""
        config.intensity_smoothing = 0.5  # 50% per update
        mixer = StemMixer(config)

        mixer.set_intensity(1.0)
        assert mixer.current_intensity == 0.0

        mixer.update()
        assert 0.0 < mixer.current_intensity < 1.0

        # Multiple updates should approach target
        for _ in range(10):
            mixer.update()
        assert mixer.current_intensity > 0.9

    def test_calculate_stem_volumes(self, config: OrchestratorConfig, sample_stems: list[MusicStem]):
        """Test stem volume calculation."""
        mixer = StemMixer(config)
        mixer.current_intensity = 0.5

        volumes = mixer.calculate_stem_volumes(sample_stems)

        # Drums: 0.0-0.5, at 0.5 intensity -> max volume
        assert volumes["drums"] > 0.9

        # Strings: 0.3-0.8, at 0.5 intensity -> partial
        assert 0.0 < volumes["strings"] < 1.0

        # Brass: 0.6-1.0, at 0.5 intensity -> silent
        assert volumes["brass"] == 0.0


# =============================================================================
# TransitionManager Tests
# =============================================================================


class TestTransitionManager:
    """Tests for TransitionManager."""

    def test_immediate_transition(self, config: OrchestratorConfig, sample_cue: AdaptiveMusicCue):
        """Test immediate transition."""
        manager = TransitionManager(config)

        from_seg = MusicSegment(id="a", cue=sample_cue)
        to_seg = MusicSegment(id="b", cue=sample_cue)

        manager.start_transition(from_seg, to_seg, TransitionType.IMMEDIATE)
        from_vol, to_vol = manager.update(0, 0.0)

        assert from_vol == 0.0
        assert to_vol == 1.0
        assert not manager.is_transitioning

    def test_crossfade_transition(self, config: OrchestratorConfig, sample_cue: AdaptiveMusicCue):
        """Test crossfade transition."""
        manager = TransitionManager(config)

        from_seg = MusicSegment(id="a", cue=sample_cue)
        to_seg = MusicSegment(id="b", cue=sample_cue)

        manager.start_transition(from_seg, to_seg, TransitionType.CROSSFADE, duration_bars=2)

        assert manager.is_transitioning

        # Initial state
        from_vol, to_vol = manager.update(0, 0.0)
        assert manager.is_transitioning

    def test_transition_progress(self, config: OrchestratorConfig, sample_cue: AdaptiveMusicCue):
        """Test transition progress tracking."""
        manager = TransitionManager(config)

        from_seg = MusicSegment(id="a", cue=sample_cue)
        to_seg = MusicSegment(id="b", cue=sample_cue)

        manager.start_transition(from_seg, to_seg, TransitionType.CROSSFADE)

        assert manager.transition_progress == 0.0

        # Simulate time passing
        time.sleep(0.1)
        manager.update(0, 0.0)

        assert manager.transition_progress >= 0.0


# =============================================================================
# StingerSystem Tests
# =============================================================================


class TestStingerSystem:
    """Tests for StingerSystem."""

    def test_trigger_immediate(self, config: OrchestratorConfig, sample_stingers: list[Stinger]):
        """Test triggering stinger immediately."""
        system = StingerSystem(config)

        system.trigger(sample_stingers[0], immediate=True)

        assert len(system.active_stingers) == 1
        assert system.active_stingers[0]["stinger"].id == "combat_hit"

    def test_trigger_sync_to_beat(self, config: OrchestratorConfig, sample_stingers: list[Stinger]):
        """Test triggering stinger synced to beat."""
        system = StingerSystem(config)

        system.trigger(sample_stingers[0], immediate=False)

        # Should be queued, not playing
        assert len(system.active_stingers) == 0
        assert len(system.queued_stingers) == 1

        # On beat, should play
        system.update(0, 0.0, is_on_beat=True, is_on_bar=False)
        assert len(system.active_stingers) == 1
        assert len(system.queued_stingers) == 0

    def test_trigger_sync_to_bar(self, config: OrchestratorConfig, sample_stingers: list[Stinger]):
        """Test triggering stinger synced to bar."""
        system = StingerSystem(config)

        system.trigger(sample_stingers[1], immediate=False)  # victory stinger, sync_to_bar=True

        # On beat but not bar - should stay queued
        system.update(0, 0.0, is_on_beat=True, is_on_bar=False)
        assert len(system.queued_stingers) == 1
        assert len(system.active_stingers) == 0

        # On bar - should play
        system.update(1, 0.0, is_on_beat=True, is_on_bar=True)
        assert len(system.active_stingers) == 1
        assert len(system.queued_stingers) == 0

    def test_duck_amount(self, config: OrchestratorConfig, sample_stingers: list[Stinger]):
        """Test ducking amount calculation."""
        system = StingerSystem(config)

        # No stingers - no ducking
        assert system.get_duck_amount() == 0.0

        # With ducking stinger
        system.trigger(sample_stingers[0], immediate=True)  # duck_db=-6.0
        assert system.get_duck_amount() == -6.0

    def test_multiple_stingers(self, config: OrchestratorConfig, sample_stingers: list[Stinger]):
        """Test multiple active stingers."""
        system = StingerSystem(config)

        system.trigger(sample_stingers[0], immediate=True)  # duck_db=-6.0
        system.trigger(sample_stingers[1], immediate=True)  # duck_db=-12.0

        assert len(system.active_stingers) == 2
        # Should return maximum ducking
        assert system.get_duck_amount() == -12.0


# =============================================================================
# StemOrchestrator Tests
# =============================================================================


class TestStemOrchestrator:
    """Tests for StemOrchestrator."""

    def test_create_orchestrator(self, orchestrator: StemOrchestrator):
        """Test creating orchestrator."""
        assert orchestrator.current_cue is None
        assert orchestrator.get_music_state() == MusicState.SILENT

    def test_set_intensity(self, orchestrator: StemOrchestrator):
        """Test setting intensity."""
        orchestrator.set_intensity(0.7)
        assert orchestrator.stem_mixer.target_intensity == 0.7

    def test_load_cue(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test loading a music cue."""
        orchestrator.load_cue(sample_cue)

        assert orchestrator.current_cue == sample_cue
        assert orchestrator.playback_position == 0.0
        assert orchestrator.current_bar == 0

    def test_cue_listener(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test cue change listener."""
        cues_loaded = []

        def listener(cue):
            cues_loaded.append(cue)

        orchestrator.add_cue_listener(listener)
        orchestrator.load_cue(sample_cue)

        assert len(cues_loaded) == 1
        assert cues_loaded[0] == sample_cue

    def test_set_music_state(self, orchestrator: StemOrchestrator):
        """Test setting music state."""
        # Valid transition
        assert orchestrator.set_music_state(MusicState.AMBIENT)
        assert orchestrator.get_music_state() == MusicState.AMBIENT

        # Invalid transition (AMBIENT -> BOSS)
        assert not orchestrator.set_music_state(MusicState.BOSS)
        assert orchestrator.get_music_state() == MusicState.AMBIENT

    def test_trigger_stinger(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test triggering a stinger from cue."""
        orchestrator.load_cue(sample_cue)
        orchestrator.trigger_stinger("combat_hit", immediate=True)

        assert len(orchestrator.stinger_system.active_stingers) == 1

    def test_trigger_unknown_stinger(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test triggering unknown stinger is handled."""
        orchestrator.load_cue(sample_cue)
        orchestrator.trigger_stinger("nonexistent")
        # Should not crash, just log warning

    def test_add_segment(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test adding segments."""
        verse = MusicSegment(id="verse", cue=sample_cue, start_bar=0, end_bar=8)
        chorus = MusicSegment(id="chorus", cue=sample_cue, start_bar=8, end_bar=16)

        orchestrator.add_segment(verse)
        orchestrator.add_segment(chorus)

        assert "verse" in orchestrator.segments
        assert "chorus" in orchestrator.segments

    def test_set_segment(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test setting current segment."""
        verse = MusicSegment(id="verse", cue=sample_cue, start_bar=0, end_bar=8)
        orchestrator.add_segment(verse)
        orchestrator.set_segment("verse")

        assert orchestrator.current_segment == verse
        assert orchestrator.current_cue == sample_cue

    def test_update_loop(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test the update loop."""
        orchestrator.load_cue(sample_cue)

        initial_pos = orchestrator.playback_position
        orchestrator.update(delta_time=0.1)

        assert orchestrator.playback_position > initial_pos

    def test_update_calculates_bar_beat(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test update calculates bar and beat correctly."""
        orchestrator.load_cue(sample_cue)

        # Advance to middle of second bar
        beat_duration = sample_cue.beat_duration_seconds
        bar_duration = sample_cue.bar_duration_seconds
        target_time = bar_duration + (beat_duration * 2)  # Bar 1, beat 2

        orchestrator.playback_position = target_time
        orchestrator.update(delta_time=0.001)

        assert orchestrator.current_bar == 1
        assert orchestrator.current_beat == pytest.approx(2.0, abs=0.1)

    def test_get_status(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test getting orchestrator status."""
        orchestrator.load_cue(sample_cue)
        orchestrator.set_intensity(0.5)

        status = orchestrator.get_status()

        assert status["music_state"] == MusicState.SILENT.value
        assert status["current_cue"] == sample_cue.id
        assert status["bar"] == 0
        assert "intensity" in status
        assert "stem_volumes" in status

    def test_apply_leitmotif(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue, temp_audio_path: Path):
        """Test applying a leitmotif."""
        orchestrator.load_cue(sample_cue)
        initial_stems = len(sample_cue.stems)

        stem_id = orchestrator.apply_leitmotif(
            temp_audio_path,
            category=StemCategory.MELODY,
            intensity_min=0.0,
            intensity_max=0.5,
        )

        assert stem_id.startswith("leitmotif_")
        assert len(sample_cue.stems) == initial_stems + 1

    def test_remove_leitmotif(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue, temp_audio_path: Path):
        """Test removing a leitmotif."""
        orchestrator.load_cue(sample_cue)
        initial_stems = len(sample_cue.stems)

        stem_id = orchestrator.apply_leitmotif(temp_audio_path)
        assert len(sample_cue.stems) == initial_stems + 1

        orchestrator.remove_leitmotif(stem_id)
        assert len(sample_cue.stems) == initial_stems

    def test_export_cue_definition(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test exporting cue definition."""
        data = orchestrator.export_cue_definition(sample_cue)

        assert data["id"] == sample_cue.id
        assert data["name"] == sample_cue.name
        assert data["bpm"] == sample_cue.bpm
        assert len(data["stems"]) == len(sample_cue.stems)
        assert len(data["stingers"]) == len(sample_cue.stingers)

    def test_transition_to_cue(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue, temp_audio_path: Path):
        """Test transitioning to a new cue."""
        # Load initial cue
        orchestrator.load_cue(sample_cue)

        # Create a second cue
        second_cue = AdaptiveMusicCue(
            id="exploration",
            name="Exploration Theme",
            stems=[
                MusicStem(
                    id="ambient",
                    audio_path=temp_audio_path,
                    category=StemCategory.AMBIENT,
                )
            ],
            bpm=90.0,
        )

        orchestrator.transition_to_cue(second_cue, TransitionType.CROSSFADE)

        assert orchestrator.transition_manager.is_transitioning
        assert hasattr(orchestrator, "_pending_cue")
        assert orchestrator._pending_cue == second_cue

    def test_transition_rule(self, orchestrator: StemOrchestrator, sample_cue: AdaptiveMusicCue):
        """Test automatic transition rules."""
        verse = MusicSegment(id="verse", cue=sample_cue, can_transition_to=["chorus"])
        chorus = MusicSegment(id="chorus", cue=sample_cue)

        orchestrator.add_segment(verse)
        orchestrator.add_segment(chorus)

        rule = TransitionRule(
            from_segment="verse",
            to_segment="chorus",
            condition=lambda state: state.get("intensity", 0) > 0.7,
            priority=1,
        )
        orchestrator.add_transition_rule(rule)

        orchestrator.set_segment("verse")

        # Low intensity - no transition
        orchestrator.check_transition_rules({"intensity": 0.3})
        assert orchestrator.current_segment.id == "verse"

        # High intensity - should transition
        orchestrator.check_transition_rules({"intensity": 0.9})
        assert orchestrator.transition_manager.is_transitioning


# =============================================================================
# Convenience Function Tests
# =============================================================================


class TestConvenienceFunctions:
    """Tests for convenience functions."""

    def test_create_orchestrator_default(self):
        """Test create_orchestrator with default config."""
        orch = create_orchestrator()
        assert isinstance(orch, StemOrchestrator)
        assert orch.config.sample_rate == 44100

    def test_create_orchestrator_custom_config(self, config: OrchestratorConfig):
        """Test create_orchestrator with custom config."""
        orch = create_orchestrator(config)
        assert orch.config == config

    def test_load_cue_from_dict(self, temp_audio_path: Path):
        """Test loading cue from dictionary."""
        data = {
            "id": "test_cue",
            "name": "Test Cue",
            "bpm": 120.0,
            "time_signature": [4, 4],
            "duration_bars": 16,
            "key_root": 0,
            "key_mode": "major",
            "stems": [
                {
                    "id": "drums",
                    "audio_path": str(temp_audio_path),
                    "category": "drums",
                    "intensity_min": 0.0,
                    "intensity_max": 0.5,
                }
            ],
            "stingers": [
                {
                    "id": "hit",
                    "audio_path": str(temp_audio_path),
                    "sync_to_beat": True,
                }
            ],
        }

        cue = load_cue_from_dict(data)

        assert cue.id == "test_cue"
        assert cue.name == "Test Cue"
        assert cue.bpm == 120.0
        assert len(cue.stems) == 1
        assert cue.stems[0].id == "drums"
        assert len(cue.stingers) == 1
        assert cue.stingers[0].id == "hit"

    def test_load_cue_from_dict_minimal(self, temp_audio_path: Path):
        """Test loading cue with minimal data."""
        data = {
            "id": "minimal",
            "name": "Minimal",
        }

        cue = load_cue_from_dict(data)

        assert cue.id == "minimal"
        assert cue.bpm == 120.0  # default
        assert cue.stems == []
        assert cue.stingers == []


# =============================================================================
# Integration Tests
# =============================================================================


class TestOrchestratorIntegration:
    """Integration tests for full orchestrator workflow."""

    def test_full_workflow(self, temp_audio_path: Path):
        """Test complete orchestrator workflow."""
        # Create orchestrator
        orch = create_orchestrator()

        # Create cue with stems
        cue = AdaptiveMusicCue(
            id="full_test",
            name="Full Test",
            stems=[
                MusicStem(
                    id="layer1",
                    audio_path=temp_audio_path,
                    category=StemCategory.DRUMS,
                    intensity_min=0.0,
                    intensity_max=0.4,
                ),
                MusicStem(
                    id="layer2",
                    audio_path=temp_audio_path,
                    category=StemCategory.BASS,
                    intensity_min=0.2,
                    intensity_max=0.6,
                ),
                MusicStem(
                    id="layer3",
                    audio_path=temp_audio_path,
                    category=StemCategory.STRINGS,
                    intensity_min=0.5,
                    intensity_max=1.0,
                ),
            ],
            stingers=[
                Stinger(
                    id="accent",
                    audio_path=temp_audio_path,
                )
            ],
            bpm=120.0,
        )

        # Load cue
        orch.load_cue(cue)
        assert orch.current_cue == cue

        # Set intensity and update
        orch.set_intensity(0.5)
        orch.update(0.016)
        orch.update(0.016)
        orch.update(0.016)

        # Check stem volumes
        status = orch.get_status()
        volumes = status["stem_volumes"]
        assert "layer1" in volumes
        assert "layer2" in volumes
        assert "layer3" in volumes

        # Trigger stinger
        orch.trigger_stinger("accent", immediate=True)
        assert len(orch.stinger_system.active_stingers) == 1

        # Change state
        orch.set_music_state(MusicState.AMBIENT)
        assert orch.get_music_state() == MusicState.AMBIENT

    def test_segment_flow(self, sample_cue: AdaptiveMusicCue):
        """Test segment-based music flow."""
        orch = create_orchestrator()

        # Create segments
        intro = MusicSegment(id="intro", cue=sample_cue, start_bar=0, end_bar=4)
        verse = MusicSegment(id="verse", cue=sample_cue, start_bar=4, end_bar=12)
        chorus = MusicSegment(id="chorus", cue=sample_cue, start_bar=12, end_bar=20)

        orch.add_segment(intro)
        orch.add_segment(verse)
        orch.add_segment(chorus)

        # Start with intro
        orch.set_segment("intro")
        assert orch.current_segment.id == "intro"

        # Transition to verse
        orch.set_segment("verse", TransitionType.CROSSFADE)
        # Should start transition
        assert orch.transition_manager.is_transitioning or orch.current_segment.id == "verse"
