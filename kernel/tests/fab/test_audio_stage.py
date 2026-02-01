"""Tests for the audio stage executor."""

import json
import tempfile
from pathlib import Path

import pytest


def _numpy_available() -> bool:
    """Check if numpy is available."""
    try:
        import importlib.util

        return importlib.util.find_spec("numpy") is not None
    except ImportError:
        return False


class TestAudioStagePresets:
    """Test audio preset configuration."""

    def test_world_type_presets_exist(self):
        """Test that world type presets are defined."""
        from cyntra.fab.stage_executor import WORLD_TYPE_AUDIO_PRESETS

        expected_types = [
            "exterior_nature",
            "interior_underground",
            "interior_dungeon",
            "exterior_urban",
            "interior_scifi",
            "exterior_desert",
            "exterior_ocean",
        ]

        for world_type in expected_types:
            assert world_type in WORLD_TYPE_AUDIO_PRESETS
            preset = WORLD_TYPE_AUDIO_PRESETS[world_type]
            assert "scene_type" in preset
            assert "music_style" in preset
            assert "music_mood" in preset
            assert "reverb_preset" in preset
            assert "ambience_layers" in preset
            assert "tempo_bpm" in preset

    def test_preset_values_valid(self):
        """Test that preset values are reasonable."""
        from cyntra.fab.stage_executor import WORLD_TYPE_AUDIO_PRESETS

        for _world_type, preset in WORLD_TYPE_AUDIO_PRESETS.items():
            # Tempo should be reasonable
            assert 40 <= preset["tempo_bpm"] <= 200
            # Ambience layers should be a non-empty list
            assert isinstance(preset["ambience_layers"], list)
            assert len(preset["ambience_layers"]) > 0
            # Music style should be a string
            assert isinstance(preset["music_style"], str)


class TestAudioMetadataGeneration:
    """Test metadata-only fallback generation."""

    def test_metadata_only_output(self):
        """Test generating metadata when audio synthesis isn't available."""
        from cyntra.fab.stage_executor import (
            WORLD_TYPE_AUDIO_PRESETS,
            _generate_audio_metadata_only,
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            stage_dir = Path(tmpdir) / "stages" / "audio"
            audio_dir = stage_dir / "audio"
            audio_dir.mkdir(parents=True)

            config = WORLD_TYPE_AUDIO_PRESETS["exterior_nature"]
            result = _generate_audio_metadata_only(
                stage_id="audio",
                stage_dir=stage_dir,
                audio_dir=audio_dir,
                merged_config=config,
                duration_seconds=60,
                seed=42,
                world_type="exterior_nature",
                errors=["Test error"],
            )

            assert result["success"] is True
            assert len(result["outputs"]) == 1
            assert "metadata_only" in result["metadata"]["status"]

            # Check manifest was written
            manifest_path = audio_dir / "audio_manifest.json"
            assert manifest_path.exists()

            manifest = json.loads(manifest_path.read_text())
            assert manifest["world_type"] == "exterior_nature"
            assert manifest["duration_seconds"] == 60
            assert manifest["status"] == "metadata_only"
            assert "recommended_assets" in manifest


class TestRecommendedAssets:
    """Test recommended asset generation."""

    def test_recommended_assets_structure(self):
        """Test that recommended assets are properly formatted."""
        from cyntra.fab.stage_executor import (
            WORLD_TYPE_AUDIO_PRESETS,
            _get_recommended_audio_assets,
        )

        config = WORLD_TYPE_AUDIO_PRESETS["interior_underground"]
        assets = _get_recommended_audio_assets("interior_underground", config)

        assert "ambience" in assets
        assert "music" in assets
        assert "sfx" in assets

        # Ambience should reference layer files
        assert len(assets["ambience"]) == len(config["ambience_layers"])
        for asset_path in assets["ambience"]:
            assert asset_path.startswith("audio/ambience/")
            assert asset_path.endswith(".wav")


class TestAudioSynthesis:
    """Test procedural audio synthesis functions."""

    @pytest.mark.skipif(
        not _numpy_available(),
        reason="numpy not available",
    )
    def test_ambient_soundscape_generation(self):
        """Test ambient soundscape generation."""
        from cyntra.fab.stage_executor import _generate_ambient_soundscape

        audio = _generate_ambient_soundscape(
            layers=["wind_light", "birds"],
            duration_seconds=2,
            sample_rate=22050,
            seed=42,
            reverb_preset="outdoor",
        )

        assert audio.shape == (2 * 22050,)
        assert audio.dtype.name == "float32"
        # Check normalized
        assert audio.max() <= 1.0
        assert audio.min() >= -1.0

    @pytest.mark.skipif(
        not _numpy_available(),
        reason="numpy not available",
    )
    def test_background_music_generation(self):
        """Test background music generation."""
        from cyntra.fab.stage_executor import _generate_background_music

        audio = _generate_background_music(
            style="ambient",
            mood="peaceful",
            tempo_bpm=80,
            duration_seconds=2,
            sample_rate=22050,
            seed=42,
        )

        assert audio.shape == (2 * 22050,)
        assert audio.dtype.name == "float32"
        # Check normalized
        assert audio.max() <= 1.0
        assert audio.min() >= -1.0

    @pytest.mark.skipif(
        not _numpy_available(),
        reason="numpy not available",
    )
    def test_music_styles(self):
        """Test different music style generation."""
        from cyntra.fab.stage_executor import _generate_background_music

        styles = ["ambient", "dark_ambient", "orchestral", "electronic"]

        for style in styles:
            audio = _generate_background_music(
                style=style,
                mood="neutral",
                tempo_bpm=90,
                duration_seconds=1,
                sample_rate=22050,
                seed=42,
            )
            assert audio.shape == (22050,)
            assert audio.dtype.name == "float32"

    @pytest.mark.skipif(
        not _numpy_available(),
        reason="numpy not available",
    )
    def test_deterministic_generation(self):
        """Test that generation is deterministic with same seed."""
        from cyntra.fab.stage_executor import _generate_background_music

        audio1 = _generate_background_music(
            style="ambient",
            mood="peaceful",
            tempo_bpm=80,
            duration_seconds=2,
            sample_rate=22050,
            seed=42,
        )

        audio2 = _generate_background_music(
            style="ambient",
            mood="peaceful",
            tempo_bpm=80,
            duration_seconds=2,
            sample_rate=22050,
            seed=42,
        )

        import numpy as np

        np.testing.assert_array_equal(audio1, audio2)
