"""Tests for cyntra.audio library modules.

Tests for:
- FreesoundClient
- SampleCache
- HybridSampler
"""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


def _numpy_available() -> bool:
    """Check if numpy is available."""
    try:
        import numpy as np
        return True
    except ImportError:
        return False


# =============================================================================
# FreesoundClient Tests
# =============================================================================


class TestFreesoundConfig:
    """Tests for FreesoundConfig dataclass."""

    def test_default_config(self):
        """Test default configuration values."""
        from cyntra.domain.audio.freesound_client import FreesoundConfig

        config = FreesoundConfig()
        assert config.max_cache_size_mb == 500
        assert config.rate_limit_requests_per_minute == 60
        assert isinstance(config.cache_dir, Path)

    def test_config_with_string_cache_dir(self):
        """Test that string cache_dir is converted to Path."""
        from cyntra.domain.audio.freesound_client import FreesoundConfig

        config = FreesoundConfig(cache_dir="/tmp/test_cache")
        assert isinstance(config.cache_dir, Path)
        assert str(config.cache_dir) == "/tmp/test_cache"

    def test_config_api_key_from_env(self):
        """Test API key is read from environment."""
        from cyntra.domain.audio.freesound_client import FreesoundConfig

        with patch.dict(os.environ, {"FREESOUND_API_KEY": "test_key_123"}):
            config = FreesoundConfig()
            assert config.api_key == "test_key_123"


class TestSoundResult:
    """Tests for SoundResult dataclass."""

    def test_from_api_response(self):
        """Test creating SoundResult from API response."""
        from cyntra.domain.audio.freesound_client import SoundResult

        api_data = {
            "id": 12345,
            "name": "test_sound.wav",
            "description": "A test sound",
            "duration": 2.5,
            "samplerate": 44100,
            "channels": 2,
            "bitrate": 16,
            "filesize": 220500,
            "previews": {"preview-hq-mp3": "https://example.com/preview.mp3"},
            "download": "https://example.com/download",
            "tags": ["test", "sound", "example"],
            "license": "Attribution",
            "username": "testuser",
            "avg_rating": 4.5,
            "num_downloads": 100,
            "created": "2024-01-01",
        }

        result = SoundResult.from_api_response(api_data)

        assert result.id == 12345
        assert result.name == "test_sound.wav"
        assert result.duration == 2.5
        assert result.sample_rate == 44100
        assert "test" in result.tags
        assert result.license == "Attribution"


class TestSearchFilters:
    """Tests for SearchFilters."""

    def test_to_filter_string(self):
        """Test converting filters to query string."""
        from cyntra.domain.audio.freesound_client import SearchFilters

        filters = SearchFilters(
            min_duration=1.0,
            max_duration=10.0,
            tags=["footstep", "concrete"],
        )

        filter_str = filters.to_filter_string()
        assert "duration:[1.0 TO *]" in filter_str
        assert "duration:[* TO 10.0]" in filter_str
        assert 'tag:"footstep"' in filter_str
        assert 'tag:"concrete"' in filter_str

    def test_empty_filters(self):
        """Test empty filters produce empty string."""
        from cyntra.domain.audio.freesound_client import SearchFilters

        filters = SearchFilters()
        assert filters.to_filter_string() == ""


class TestFreesoundClient:
    """Tests for FreesoundClient."""

    def test_is_available_without_key(self):
        """Test availability check without API key."""
        from cyntra.domain.audio.freesound_client import FreesoundClient, FreesoundConfig

        with patch.dict(os.environ, {}, clear=True):
            # Remove FREESOUND_API_KEY if it exists
            os.environ.pop("FREESOUND_API_KEY", None)
            config = FreesoundConfig(api_key=None)
            client = FreesoundClient(config)
            assert not client.is_available()

    def test_is_available_with_key(self, tmp_path):
        """Test availability check with API key."""
        from cyntra.domain.audio.freesound_client import FreesoundClient, FreesoundConfig

        config = FreesoundConfig(api_key="test_key", cache_dir=tmp_path)
        client = FreesoundClient(config)
        # Will be True if httpx is available
        # Just test it doesn't crash
        _ = client.is_available()

    def test_get_cached_nonexistent(self, tmp_path):
        """Test getting non-existent cached sound."""
        from cyntra.domain.audio.freesound_client import FreesoundClient, FreesoundConfig

        config = FreesoundConfig(cache_dir=tmp_path)
        client = FreesoundClient(config)

        result = client.get_cached(99999)
        assert result is None

    def test_get_cached_exists(self, tmp_path):
        """Test getting existing cached sound."""
        from cyntra.domain.audio.freesound_client import FreesoundClient, FreesoundConfig

        # Create a cached file
        cached_file = tmp_path / "12345.wav"
        cached_file.write_text("fake audio data")

        config = FreesoundConfig(cache_dir=tmp_path)
        client = FreesoundClient(config)

        result = client.get_cached(12345)
        assert result == cached_file


class TestRateLimiter:
    """Tests for RateLimiter."""

    def test_acquire_under_limit(self):
        """Test acquiring when under rate limit."""
        from cyntra.domain.audio.freesound_client import RateLimiter

        limiter = RateLimiter(max_requests=10, time_window=60.0)

        # Should return 0 (no wait) for first request
        wait_time = limiter.acquire()
        assert wait_time == 0.0

    def test_acquire_at_limit(self):
        """Test acquiring when at rate limit."""
        from cyntra.domain.audio.freesound_client import RateLimiter

        limiter = RateLimiter(max_requests=2, time_window=60.0)

        # Make requests up to limit
        limiter.acquire()
        limiter.acquire()

        # Third request should require waiting
        wait_time = limiter.acquire()
        assert wait_time > 0


# =============================================================================
# SampleCache Tests
# =============================================================================


class TestSampleCache:
    """Tests for SampleCache."""

    def test_init_creates_db(self, tmp_path):
        """Test that initialization creates database."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path, max_size_mb=100)

        db_path = tmp_path / "index.db"
        assert db_path.exists()

        cache.close()

    def test_get_nonexistent(self, tmp_path):
        """Test getting non-existent sample."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path)

        result = cache.get("nonexistent_key")
        assert result is None

        cache.close()

    def test_put_and_get(self, tmp_path):
        """Test storing and retrieving a sample."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path)

        # Create a test audio file
        audio_file = tmp_path / "test_audio.wav"
        audio_file.write_bytes(b"fake audio data")

        # Store it
        sample = cache.put(
            key="test_sample",
            audio_path=audio_file,
            tags=["test", "audio"],
            source="local",
            duration_ms=1000,
            sample_rate=44100,
            channels=1,
        )

        assert sample.id == "test_sample"
        assert "test" in sample.tags

        # Retrieve it
        retrieved = cache.get("test_sample")
        assert retrieved is not None
        assert retrieved.id == "test_sample"
        assert retrieved.duration_ms == 1000

        cache.close()

    def test_search_local_by_tags(self, tmp_path):
        """Test searching by tags."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path)

        # Create and store test files
        for i, tags in enumerate([
            ["footstep", "concrete"],
            ["footstep", "grass"],
            ["impact", "metal"],
        ]):
            audio_file = tmp_path / f"test_{i}.wav"
            audio_file.write_bytes(b"fake audio")
            cache.put(
                key=f"sample_{i}",
                audio_path=audio_file,
                tags=tags,
            )

        # Search for footstep sounds
        results = cache.search_local(tags=["footstep"])
        assert len(results) == 2

        # Search for metal sounds
        results = cache.search_local(tags=["metal"])
        assert len(results) == 1

        cache.close()

    def test_remove(self, tmp_path):
        """Test removing a sample."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path)

        # Store a sample
        audio_file = tmp_path / "to_remove.wav"
        audio_file.write_bytes(b"fake audio")
        cache.put(key="to_remove", audio_path=audio_file)

        # Verify it exists
        assert cache.get("to_remove") is not None

        # Remove it
        result = cache.remove("to_remove")
        assert result is True

        # Verify it's gone
        assert cache.get("to_remove") is None

        cache.close()

    def test_get_stats(self, tmp_path):
        """Test getting cache statistics."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path, max_size_mb=100)

        stats = cache.get_stats()
        assert "total_samples" in stats
        assert "total_size_bytes" in stats
        assert "max_size_mb" in stats
        assert stats["max_size_mb"] == 100

        cache.close()

    def test_evict_lru(self, tmp_path):
        """Test LRU eviction."""
        from cyntra.domain.audio.sample_cache import SampleCache
        import time

        cache = SampleCache(tmp_path, max_size_mb=1)  # Small cache

        # Add samples
        for i in range(3):
            audio_file = tmp_path / f"evict_{i}.wav"
            audio_file.write_bytes(b"x" * 100000)  # 100KB each
            cache.put(key=f"evict_{i}", audio_path=audio_file)
            time.sleep(0.01)  # Ensure different access times

        # Access first sample to update its timestamp
        cache.get("evict_0")

        # Evict to smaller size - should remove least recently used
        evicted = cache.evict_lru(target_size_bytes=200000)

        assert evicted > 0

        cache.close()

    def test_vacuum(self, tmp_path):
        """Test vacuuming orphaned entries."""
        from cyntra.domain.audio.sample_cache import SampleCache

        cache = SampleCache(tmp_path)

        # Store a sample
        audio_file = tmp_path / "orphan.wav"
        audio_file.write_bytes(b"fake audio")
        cache.put(key="orphan", audio_path=audio_file)

        # Delete the file directly (creating orphan entry)
        (tmp_path / "orphan.wav").unlink()

        # Vacuum should clean up
        orphaned = cache.vacuum()
        assert orphaned == 1

        cache.close()


class TestCachedSample:
    """Tests for CachedSample dataclass."""

    def test_to_dict_and_back(self):
        """Test serialization round-trip."""
        from cyntra.domain.audio.sample_cache import CachedSample

        sample = CachedSample(
            id="test_id",
            source="local",
            path=Path("/tmp/test.wav"),
            tags=["test", "audio"],
            duration_ms=1000,
            sample_rate=44100,
            channels=2,
            size_bytes=88200,
            last_accessed=1234567890.0,
            created_at=1234567800.0,
            metadata={"key": "value"},
        )

        # Convert to dict
        d = sample.to_dict()
        assert d["id"] == "test_id"
        assert d["tags"] == ["test", "audio"]

        # Convert back
        restored = CachedSample.from_dict(d)
        assert restored.id == sample.id
        assert restored.tags == sample.tags
        assert restored.metadata == sample.metadata


# =============================================================================
# HybridSampler Tests
# =============================================================================


class TestHybridSampler:
    """Tests for HybridSampler."""

    def test_init(self, tmp_path):
        """Test initialization creates cache directory."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)
        assert tmp_path.exists()
        sampler.close()

    def test_get_cache_stats(self, tmp_path):
        """Test getting cache statistics."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)
        stats = sampler.get_cache_stats()

        assert "total_samples" in stats
        assert "total_size_bytes" in stats

        sampler.close()

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_get_sound_procedural_fallback(self, tmp_path):
        """Test procedural synthesis fallback."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)

        # Without Freesound configured, should fall back to procedural
        result = sampler.get_sound_sync(
            category="footstep",
            tags=["concrete"],
            fallback_to_synth=True,
            seed=42,
        )

        assert result.success
        assert result.source == "procedural"
        assert result.path is not None

        sampler.close()

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_get_sound_different_categories(self, tmp_path):
        """Test getting sounds from different categories."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)

        categories = ["footstep", "impact", "whoosh", "ambient", "ui_click"]

        for category in categories:
            result = sampler.get_sound_sync(
                category=category,
                fallback_to_synth=True,
                seed=42,
            )
            assert result.success, f"Failed for category: {category}"

        sampler.close()

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_get_sound_cached(self, tmp_path):
        """Test that sounds are cached after generation."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)

        # First request - generates
        result1 = sampler.get_sound_sync(
            category="footstep",
            fallback_to_synth=True,
            seed=100,
        )
        assert result1.success
        assert result1.source == "procedural"

        # Second request with same seed - should come from cache
        result2 = sampler.get_sound_sync(
            category="footstep",
            fallback_to_synth=True,
            seed=100,
            prefer_local=True,
        )
        assert result2.success
        assert result2.source == "cache"

        sampler.close()

    def test_get_sound_no_fallback(self, tmp_path):
        """Test failure when no sample found and fallback disabled."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)

        result = sampler.get_sound_sync(
            category="nonexistent_category",
            fallback_to_synth=False,
        )

        assert not result.success
        assert result.error is not None

        sampler.close()

    def test_clear_cache(self, tmp_path):
        """Test clearing the cache."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler

        sampler = HybridSampler(cache_dir=tmp_path)

        # Add some samples
        if _numpy_available():
            sampler.get_sound_sync("footstep", fallback_to_synth=True)
            sampler.get_sound_sync("impact", fallback_to_synth=True)

        # Clear
        cleared = sampler.clear_cache()

        # Verify empty
        stats = sampler.get_cache_stats()
        assert stats["total_samples"] == 0

        sampler.close()


class TestSynthesizeSound:
    """Tests for synthesize_sound function."""

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_synth_impact(self):
        """Test impact sound synthesis."""
        from cyntra.domain.audio.hybrid_sampler import synthesize_sound
        import numpy as np

        audio = synthesize_sound(
            synth_type="impact",
            duration_ms=500,
            seed=42,
        )

        assert isinstance(audio, np.ndarray)
        assert len(audio) > 0
        assert audio.dtype == np.float32

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_synth_whoosh(self):
        """Test whoosh sound synthesis."""
        from cyntra.domain.audio.hybrid_sampler import synthesize_sound
        import numpy as np

        audio = synthesize_sound(
            synth_type="whoosh",
            duration_ms=300,
            seed=42,
        )

        assert isinstance(audio, np.ndarray)
        assert len(audio) > 0

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_synth_ambient(self):
        """Test ambient sound synthesis."""
        from cyntra.domain.audio.hybrid_sampler import synthesize_sound
        import numpy as np

        audio = synthesize_sound(
            synth_type="ambient",
            params={"layers": 3},
            duration_ms=2000,
            seed=42,
        )

        assert isinstance(audio, np.ndarray)
        assert len(audio) > 0

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_synth_click(self):
        """Test click sound synthesis."""
        from cyntra.domain.audio.hybrid_sampler import synthesize_sound
        import numpy as np

        audio = synthesize_sound(
            synth_type="click",
            duration_ms=50,
        )

        assert isinstance(audio, np.ndarray)
        assert len(audio) > 0

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_synth_deterministic(self):
        """Test that synthesis is deterministic with same seed."""
        from cyntra.domain.audio.hybrid_sampler import synthesize_sound
        import numpy as np

        audio1 = synthesize_sound(synth_type="impact", seed=42)
        audio2 = synthesize_sound(synth_type="impact", seed=42)

        np.testing.assert_array_equal(audio1, audio2)

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_synth_different_seeds(self):
        """Test that different seeds produce different audio."""
        from cyntra.domain.audio.hybrid_sampler import synthesize_sound
        import numpy as np

        audio1 = synthesize_sound(synth_type="impact", seed=42)
        audio2 = synthesize_sound(synth_type="impact", seed=123)

        # Arrays should be different
        assert not np.array_equal(audio1, audio2)


# =============================================================================
# Integration Tests
# =============================================================================


class TestAudioLibraryIntegration:
    """Integration tests for audio library modules."""

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_full_workflow(self, tmp_path):
        """Test complete workflow: cache -> sampler -> generate."""
        from cyntra.domain.audio.sample_cache import SampleCache
        from cyntra.domain.audio.hybrid_sampler import HybridSampler, synthesize_sound

        # Set up cache
        cache = SampleCache(tmp_path / "cache", max_size_mb=50)

        # Set up sampler
        sampler = HybridSampler(cache_dir=tmp_path / "sampler")

        # Generate some sounds
        categories = ["footstep", "impact", "ambient"]
        results = []

        for cat in categories:
            result = sampler.get_sound_sync(cat, fallback_to_synth=True, seed=42)
            results.append(result)

        # All should succeed
        assert all(r.success for r in results)

        # Check cache has entries
        stats = sampler.get_cache_stats()
        assert stats["total_samples"] == 3

        # Clean up
        cache.close()
        sampler.close()

    @pytest.mark.skipif(not _numpy_available(), reason="numpy not available")
    def test_sample_variations(self, tmp_path):
        """Test generating multiple variations."""
        from cyntra.domain.audio.hybrid_sampler import HybridSampler
        import asyncio

        sampler = HybridSampler(cache_dir=tmp_path)

        # Get variations
        variations = asyncio.run(
            sampler.get_variations(
                category="footstep",
                count=4,
                tags=["concrete"],
                base_seed=42,
            )
        )

        assert len(variations) == 4
        assert all(v.success for v in variations)

        # All paths should be different
        paths = [v.path for v in variations]
        assert len(set(paths)) == 4

        sampler.close()
