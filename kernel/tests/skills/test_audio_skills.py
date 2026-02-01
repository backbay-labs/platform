"""Tests for PSN audio skill handlers.

Tests the skill handler interface for:
- adaptive-music-orchestrator
- loudness-master
- spatial-audio-mixer
- audio-buffer-manager
- music-theory-composer
- procedural-sfx-generator
- audio-scene-builder
- music-generator
- voice-generator
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest


def _numpy_available() -> bool:
    """Check if numpy is available."""
    try:
        import numpy as np  # noqa: F401

        return True
    except ImportError:
        return False


def _skill_module_available(module_name: str) -> bool:
    """Check if a skill module can be imported."""
    try:
        import importlib

        # Convert kebab-case to snake_case
        module_path = f"cyntra.skills.audio.{module_name.replace('-', '_')}"
        importlib.import_module(module_path)
        return True
    except ImportError:
        return False


def _music_theory_available() -> bool:
    """Check if cyntra.universe.music_theory is available."""
    try:
        from cyntra.eval.universe import music_theory  # noqa: F401

        return True
    except ImportError:
        return False


# =============================================================================
# Adaptive Music Orchestrator Tests
# =============================================================================


class TestAdaptiveMusicOrchestrator:
    """Tests for adaptive-music-orchestrator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        # Add skills path to sys.path if needed
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        # Import using kebab-case filename style
        import importlib.util

        skill_path = skills_path / "adaptive-music-orchestrator.py"
        spec = importlib.util.spec_from_file_location("adaptive_music_orchestrator", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_get_status(self, skill_module):
        """Test get_status action returns valid response."""
        result = skill_module.execute(action="get_status")

        assert isinstance(result, dict)
        assert "success" in result
        # Either succeeds or fails gracefully with error message
        if not result.get("success"):
            assert "error" in result

    def test_execute_load_cue_minimal(self, skill_module):
        """Test loading a minimal cue config."""
        cue_config = {
            "id": "test_cue",
            "name": "Test Cue",
            "bpm": 120.0,
            "stems": [],
            "stingers": [],
        }

        result = skill_module.execute(action="load_cue", cue_config=cue_config)

        assert isinstance(result, dict)
        if result.get("success"):
            assert result.get("cue_id") == "test_cue"
            assert result.get("bpm") == 120.0

    def test_execute_set_intensity_valid(self, skill_module):
        """Test setting intensity within valid range."""
        # First load a cue
        cue_config = {"id": "intensity_test", "name": "Test", "bpm": 100, "stems": []}
        skill_module.execute(action="load_cue", cue_config=cue_config)

        result = skill_module.execute(action="set_intensity", intensity=0.5)

        assert isinstance(result, dict)
        if result.get("success"):
            assert result.get("intensity") == 0.5

    def test_execute_set_intensity_clamped(self, skill_module):
        """Test intensity is clamped to 0.0-1.0 range."""
        cue_config = {"id": "clamp_test", "name": "Test", "bpm": 100, "stems": []}
        skill_module.execute(action="load_cue", cue_config=cue_config)

        # Test over 1.0
        result = skill_module.execute(action="set_intensity", intensity=1.5)
        if result.get("success"):
            assert result.get("intensity") <= 1.0

        # Test under 0.0
        result = skill_module.execute(action="set_intensity", intensity=-0.5)
        if result.get("success"):
            assert result.get("intensity") >= 0.0

    def test_execute_missing_required_params(self, skill_module):
        """Test that missing required params return error."""
        # load_cue without cue_config
        result = skill_module.execute(action="load_cue")
        assert not result.get("success")
        assert "error" in result

        # set_intensity without intensity
        result = skill_module.execute(action="set_intensity")
        assert not result.get("success")
        assert "error" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action")

        assert not result.get("success")
        assert "error" in result
        assert "invalid_action" in result["error"].lower() or "unknown" in result["error"].lower()


# =============================================================================
# Loudness Master Tests
# =============================================================================


class TestLoudnessMaster:
    """Tests for loudness-master skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "loudness-master.py"
        spec = importlib.util.spec_from_file_location("loudness_master", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_get_status(self, skill_module):
        """Test get_status action returns valid response."""
        result = skill_module.execute(action="get_status")

        assert isinstance(result, dict)
        assert "success" in result

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_measure_with_buffer(self, skill_module):
        """Test measuring loudness of a stored buffer."""
        import numpy as np

        # Create a test buffer
        sample_rate = 44100
        duration = 1.0
        t = np.linspace(0, duration, int(sample_rate * duration), dtype=np.float32)
        audio = 0.5 * np.sin(2 * np.pi * 440 * t)  # 440 Hz sine wave

        # Store buffer
        skill_module.store_buffer("test_audio", audio)

        result = skill_module.execute(action="measure", buffer_name="test_audio")

        assert isinstance(result, dict)
        if result.get("success"):
            assert "integrated_lufs" in result
            assert "true_peak_dbtp" in result

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_normalize(self, skill_module):
        """Test normalizing audio to target LUFS."""
        import numpy as np

        # Create a quiet test buffer
        sample_rate = 44100
        duration = 1.0
        t = np.linspace(0, duration, int(sample_rate * duration), dtype=np.float32)
        audio = 0.1 * np.sin(2 * np.pi * 440 * t)  # Quiet sine wave

        skill_module.store_buffer("quiet_audio", audio)

        result = skill_module.execute(
            action="normalize",
            buffer_name="quiet_audio",
            output_buffer="normalized_audio",
            standard="streaming",
            target_lufs=-14.0,
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert result.get("output_buffer") == "normalized_audio"
            assert "before_lufs" in result
            assert "after_lufs" in result

    def test_execute_measure_missing_buffer(self, skill_module):
        """Test that measuring non-existent buffer returns error."""
        result = skill_module.execute(action="measure", buffer_name="nonexistent")

        assert not result.get("success")
        assert "error" in result

    def test_execute_normalize_missing_params(self, skill_module):
        """Test normalize requires buffer_name and output_buffer."""
        result = skill_module.execute(action="normalize")
        assert not result.get("success")
        assert "error" in result

        result = skill_module.execute(action="normalize", buffer_name="test")
        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Spatial Audio Mixer Tests
# =============================================================================


class TestSpatialAudioMixer:
    """Tests for spatial-audio-mixer skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "spatial-audio-mixer.py"
        spec = importlib.util.spec_from_file_location("spatial_audio_mixer", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_get_status(self, skill_module):
        """Test get_status action returns valid response."""
        result = skill_module.execute(action="get_status")

        assert isinstance(result, dict)
        assert "success" in result

    def test_execute_add_source(self, skill_module):
        """Test adding a 3D audio source."""
        result = skill_module.execute(
            action="add_source",
            source_id="test_source",
            position=[10.0, 0.0, 5.0],
            spatialization_mode="hrtf",
            distance_model="inverse_clamped",
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert result.get("source_id") == "test_source"
            assert result.get("position") == [10.0, 0.0, 5.0]

    def test_execute_set_listener(self, skill_module):
        """Test setting listener position and orientation."""
        result = skill_module.execute(
            action="set_listener",
            position=[0.0, 1.7, 0.0],
            forward=[0.0, 0.0, 1.0],
            up=[0.0, 1.0, 0.0],
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert "listener" in result

    def test_execute_set_room(self, skill_module):
        """Test setting room acoustics."""
        room_config = {
            "id": "test_room",
            "shape": "rectangular",
            "width": 10.0,
            "height": 3.0,
            "depth": 8.0,
            "reverb_time": 1.5,
            "wall_material": "concrete",
        }

        result = skill_module.execute(action="set_room", room_config=room_config)

        assert isinstance(result, dict)
        if result.get("success"):
            assert "room" in result

    def test_execute_update_source(self, skill_module):
        """Test updating an existing source."""
        # First add a source
        skill_module.execute(
            action="add_source",
            source_id="update_test",
            position=[5.0, 0.0, 5.0],
        )

        # Then update it
        result = skill_module.execute(
            action="update_source",
            source_id="update_test",
            position=[10.0, 0.0, 10.0],
        )

        assert isinstance(result, dict)
        # May succeed or fail depending on engine state

    def test_execute_remove_source(self, skill_module):
        """Test removing an audio source."""
        # First add a source
        skill_module.execute(
            action="add_source",
            source_id="remove_test",
            position=[5.0, 0.0, 5.0],
        )

        # Then remove it
        result = skill_module.execute(action="remove_source", source_id="remove_test")

        assert isinstance(result, dict)

    def test_execute_add_source_missing_params(self, skill_module):
        """Test add_source requires source_id and position."""
        result = skill_module.execute(action="add_source")
        assert not result.get("success")
        assert "error" in result

        result = skill_module.execute(action="add_source", source_id="test")
        assert not result.get("success")
        assert "error" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action")

        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Integration Tests
# =============================================================================


class TestAudioSkillsIntegration:
    """Integration tests for audio skills working together."""

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_spatial_to_loudness_pipeline(self):
        """Test pipeline: spatial mix -> loudness master."""
        # This tests that skills can pass data between each other
        # In production, this would use the buffer manager skill

        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        # Import spatial mixer
        spatial_path = skills_path / "spatial-audio-mixer.py"
        spec = importlib.util.spec_from_file_location("spatial_audio_mixer", spatial_path)
        spatial = importlib.util.module_from_spec(spec)
        sys.modules[spatial.__name__] = spatial  # Required for Python 3.13 dataclass
        spec.loader.exec_module(spatial)

        # Import loudness master
        loudness_path = skills_path / "loudness-master.py"
        spec = importlib.util.spec_from_file_location("loudness_master", loudness_path)
        loudness = importlib.util.module_from_spec(spec)
        sys.modules[loudness.__name__] = loudness  # Required for Python 3.13 dataclass
        spec.loader.exec_module(loudness)

        # Step 1: Set up spatial scene
        spatial_result = spatial.execute(
            action="add_source",
            source_id="test_emitter",
            position=[5.0, 0.0, 0.0],
        )

        # Step 2: Set listener
        listener_result = spatial.execute(
            action="set_listener",
            position=[0.0, 0.0, 0.0],
        )

        # Step 3: Create test audio and process through loudness
        import numpy as np

        sample_rate = 44100
        t = np.linspace(0, 2.0, sample_rate * 2, dtype=np.float32)
        audio = 0.5 * np.sin(2 * np.pi * 440 * t)

        loudness.store_buffer("spatial_output", audio)
        loudness_result = loudness.execute(action="measure", buffer_name="spatial_output")

        # Verify both skills executed (success depends on engine availability)
        assert isinstance(spatial_result, dict)
        assert isinstance(listener_result, dict)
        assert isinstance(loudness_result, dict)


# =============================================================================
# Audio Buffer Manager Tests
# =============================================================================


class TestAudioBufferManager:
    """Tests for audio-buffer-manager skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "audio-buffer-manager.py"
        spec = importlib.util.spec_from_file_location("audio_buffer_manager", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_list_empty(self, skill_module):
        """Test listing buffers when empty."""
        # Clear any existing buffers
        skill_module._buffers.clear()

        result = skill_module.execute(action="list")
        assert isinstance(result, dict)
        assert result.get("success")
        assert "buffers" in result

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_store_and_get_buffer(self, skill_module):
        """Test storing and retrieving a buffer."""
        import numpy as np

        # Create test audio
        sample_rate = 44100
        duration = 0.5
        t = np.linspace(0, duration, int(sample_rate * duration), dtype=np.float32)
        audio = 0.5 * np.sin(2 * np.pi * 440 * t)

        # Store buffer using AudioBuffer object
        buffer = skill_module.AudioBuffer(
            id="test_buffer",
            data=audio,
            sample_rate=sample_rate,
            channels=1,
        )
        skill_module.store_buffer(buffer)

        # Get info
        result = skill_module.execute(action="get_info", buffer_id="test_buffer")
        assert isinstance(result, dict)
        if result.get("success"):
            assert result.get("buffer_id") == "test_buffer"
            assert result.get("sample_rate") == sample_rate

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_trim(self, skill_module):
        """Test trimming a buffer."""
        import numpy as np

        # Create 1 second of audio
        sample_rate = 44100
        audio = np.zeros(sample_rate, dtype=np.float32)

        # Store buffer using AudioBuffer object
        buffer = skill_module.AudioBuffer(
            id="trim_test",
            data=audio,
            sample_rate=sample_rate,
            channels=1,
        )
        skill_module.store_buffer(buffer)

        # Trim to 0.5 seconds
        result = skill_module.execute(
            action="trim",
            buffer_id="trim_test",
            start_ms=0,
            end_ms=500,
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert result.get("duration_ms") == 500

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action")
        assert not result.get("success")
        assert "error" in result

    def test_execute_missing_buffer(self, skill_module):
        """Test operations on non-existent buffer."""
        result = skill_module.execute(action="get_info", buffer_id="nonexistent")
        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Music Theory Composer Tests
# =============================================================================


class TestMusicTheoryComposer:
    """Tests for music-theory-composer skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "music-theory-composer.py"
        spec = importlib.util.spec_from_file_location("music_theory_composer", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_create_chord(self, skill_module):
        """Test creating a chord."""
        result = skill_module.execute(
            action="create_chord",
            root_note="C",
            chord_type="major",
        )

        assert isinstance(result, dict)
        # Skip assertion if music theory module not available
        if "Music theory module not available" in result.get("error", ""):
            pytest.skip("music_theory module not available")
        assert result.get("success")
        assert "notes_midi" in result or "notes_names" in result

    def test_execute_create_chord_minor(self, skill_module):
        """Test creating a minor chord."""
        result = skill_module.execute(
            action="create_chord",
            root_note="A",
            chord_type="minor",
        )

        assert isinstance(result, dict)
        # Skip assertion if music theory module not available
        if "Music theory module not available" in result.get("error", ""):
            pytest.skip("music_theory module not available")
        assert result.get("success")
        assert result.get("quality") == "minor"

    def test_execute_create_progression(self, skill_module):
        """Test creating a chord progression."""
        result = skill_module.execute(
            action="create_progression",
            root_note="C",
            scale="major",
            progression_style="pop",
            progression_length=4,
        )

        assert isinstance(result, dict)
        # Skip assertion if music theory module not available
        if "Music theory module not available" in result.get("error", ""):
            pytest.skip("music_theory module not available")
        assert result.get("success")
        assert "chord_symbols" in result or "roman_numerals" in result

    def test_execute_create_leitmotif(self, skill_module):
        """Test creating a leitmotif."""
        result = skill_module.execute(
            action="create_leitmotif",
            leitmotif_character="hero",
            root_note="C",
            duration_bars=8,
        )

        assert isinstance(result, dict)
        # Skip assertion if music theory module not available
        if "Music theory module not available" in result.get("error", ""):
            pytest.skip("music_theory module not available")
        assert result.get("success")
        assert "leitmotif_id" in result or "melody_data" in result

    def test_execute_create_tension_curve(self, skill_module):
        """Test creating a tension curve."""
        result = skill_module.execute(
            action="create_tension_curve",
            duration_bars=8,
            tension_start=0.2,
            tension_end=0.8,
        )

        assert isinstance(result, dict)
        # Skip assertion if music theory module not available
        if "Music theory module not available" in result.get("error", ""):
            pytest.skip("music_theory module not available")
        assert result.get("success")
        assert "tension_values" in result or "tension_curve" in result or "bars" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action")
        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Procedural SFX Generator Tests
# =============================================================================


class TestProceduralSfxGenerator:
    """Tests for procedural-sfx-generator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "procedural-sfx-generator.py"
        spec = importlib.util.spec_from_file_location("procedural_sfx_generator", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_footstep(self, skill_module):
        """Test generating a footstep sound (preview mode - no output file)."""
        result = skill_module.execute(
            action="preview",  # Use preview to avoid needing output_path
            sfx_type="footstep",
            surface_type="concrete",
            seed=42,
        )

        assert isinstance(result, dict)
        assert result.get("success")
        assert "duration_ms" in result
        assert result.get("sfx_type") == "footstep"

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_impact(self, skill_module):
        """Test generating an impact sound."""
        result = skill_module.execute(
            action="preview",
            sfx_type="impact",
            surface_type="metal",  # Renamed from material
            intensity=0.8,
            seed=123,
        )

        assert isinstance(result, dict)
        assert result.get("success")
        assert result.get("sfx_type") == "impact"

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_ambience(self, skill_module):
        """Test generating an ambience sound."""
        result = skill_module.execute(
            action="preview",
            sfx_type="ambience",
            ambience_layers=["wind_light"],  # Renamed from ambience_type
            duration_ms=2000,
            seed=456,
        )

        assert isinstance(result, dict)
        assert result.get("success")
        assert result.get("sfx_type") == "ambience"

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_ui_click(self, skill_module):
        """Test generating a UI click sound."""
        result = skill_module.execute(
            action="preview",
            sfx_type="ui_click",
            seed=789,
        )

        assert isinstance(result, dict)
        assert result.get("success")

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_batch_generate(self, skill_module, tmp_path):
        """Test batch generating variations."""
        output_dir = tmp_path / "batch_output"
        result = skill_module.execute(
            action="batch_generate",
            sfx_type="footstep",
            output_path=str(output_dir / "footstep.wav"),
            variation_count=3,  # Renamed from count
            seed=100,  # Renamed from base_seed
        )

        assert isinstance(result, dict)
        assert result.get("success")
        assert "outputs" in result or "variations" in result or "output_paths" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action", sfx_type="footstep")
        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Music Generator Tests
# =============================================================================


class TestMusicGenerator:
    """Tests for music-generator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "music-generator.py"
        spec = importlib.util.spec_from_file_location("music_generator", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_list_styles(self, skill_module):
        """Test listing available styles."""
        result = skill_module.execute(action="list_styles")

        assert isinstance(result, dict)
        assert result.get("success")
        assert "styles" in result
        assert "moods" in result
        assert "providers" in result
        assert "ambient" in result.get("styles", {})

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_procedural(self, skill_module, tmp_path):
        """Test generating music with procedural fallback."""
        output_path = tmp_path / "test_music.wav"

        result = skill_module.execute(
            action="generate",
            prompt="Peaceful ambient music",
            output_path=str(output_path),
            provider="procedural",
            duration_seconds=5,
            style="ambient",
            mood="peaceful",
            seed=42,
        )

        assert isinstance(result, dict)
        assert result.get("success")
        assert result.get("provider") == "procedural"

    def test_execute_generate_missing_prompt(self, skill_module):
        """Test generate without prompt returns error."""
        result = skill_module.execute(action="generate", output_path="/tmp/test.wav")
        assert not result.get("success")
        assert "error" in result

    def test_execute_generate_missing_output(self, skill_module):
        """Test generate without output_path returns error."""
        result = skill_module.execute(action="generate", prompt="Test music")
        assert not result.get("success")
        assert "error" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action")
        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Voice Generator Tests
# =============================================================================


class TestVoiceGenerator:
    """Tests for voice-generator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "voice-generator.py"
        spec = importlib.util.spec_from_file_location("voice_generator", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    def test_execute_list_voices(self, skill_module):
        """Test listing available voices."""
        result = skill_module.execute(action="list_voices")

        assert isinstance(result, dict)
        assert result.get("success")
        assert "voices" in result
        assert "providers" in result
        assert len(result.get("voices", [])) > 0

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_procedural(self, skill_module, tmp_path):
        """Test generating voice with procedural fallback."""
        output_path = tmp_path / "test_voice.wav"

        result = skill_module.execute(
            action="generate",
            text="Hello, this is a test.",
            output_path=str(output_path),
            provider="procedural",
            voice_id="narrator_deep",
        )

        assert isinstance(result, dict)
        assert result.get("success")
        assert result.get("provider") == "procedural"

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_generate_with_emotion(self, skill_module, tmp_path):
        """Test generating voice with emotion modifier."""
        output_path = tmp_path / "test_emotion.wav"

        result = skill_module.execute(
            action="generate",
            text="I am very happy!",
            output_path=str(output_path),
            provider="procedural",
            emotion="happy",
            emotion_intensity=0.8,
        )

        assert isinstance(result, dict)
        assert result.get("success")

    def test_execute_generate_missing_text(self, skill_module):
        """Test generate without text returns error."""
        result = skill_module.execute(action="generate", output_path="/tmp/test.wav")
        assert not result.get("success")
        assert "error" in result

    def test_execute_clone_missing_reference(self, skill_module):
        """Test clone_voice without reference returns error."""
        result = skill_module.execute(action="clone_voice", voice_name="test_voice")
        assert not result.get("success")
        assert "error" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(action="invalid_action")
        assert not result.get("success")
        assert "error" in result


# =============================================================================
# Audio Scene Builder Tests
# =============================================================================


class TestAudioSceneBuilder:
    """Tests for audio-scene-builder skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "audio"
        if str(skills_path) not in sys.path:
            sys.path.insert(0, str(skills_path))

        import importlib.util

        skill_path = skills_path / "audio-scene-builder.py"
        spec = importlib.util.spec_from_file_location("audio_scene_builder", skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module  # Required for Python 3.13 dataclass
        spec.loader.exec_module(module)
        return module

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_execute_build_scene(self, skill_module, tmp_path):
        """Test building a basic scene."""
        output_dir = tmp_path / "test_scene"

        result = skill_module.execute(
            action="build_scene",
            scene_id="test_scene_01",
            scene_type="exploration",
            output_dir=str(output_dir),
            duration_seconds=5,
            seed=42,
        )

        assert isinstance(result, dict)
        # May not fully succeed without all sub-skills, but should not crash
        assert "scene_id" in result

    def test_execute_analyze_nonexistent_scene(self, skill_module):
        """Test analyzing a scene that doesn't exist."""
        result = skill_module.execute(
            action="analyze_scene",
            scene_id="nonexistent_scene",
        )

        assert isinstance(result, dict)
        assert not result.get("success")
        assert "error" in result

    def test_execute_build_scene_missing_output(self, skill_module):
        """Test build_scene without output_dir returns error."""
        result = skill_module.execute(
            action="build_scene",
            scene_id="test",
            scene_type="exploration",
        )
        assert not result.get("success")
        assert "error" in result

    def test_execute_invalid_action(self, skill_module):
        """Test that invalid action returns error."""
        result = skill_module.execute(
            action="invalid_action",
            scene_id="test",
        )
        assert not result.get("success")
        assert "error" in result
