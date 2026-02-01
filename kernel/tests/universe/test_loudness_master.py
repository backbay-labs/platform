"""
Tests for the LoudnessMaster module - loudness metering and mastering.

Tests cover:
- Enums (LoudnessStandard, MeteringMode, LimiterMode)
- K-weighting filter
- LoudnessMeter
- LoudnessNormalizer
- TruePeakLimiter
- DynamicCompressor
- LoudnessMaster full chain
"""

from __future__ import annotations

import math

import pytest

from cyntra.eval.universe.loudness_master import (
    CompressorSettings,
    DynamicCompressor,
    KWeightingFilter,
    LimiterMode,
    LoudnessMaster,
    LoudnessMeter,
    LoudnessNormalizer,
    LoudnessResult,
    LoudnessStandard,
    MasterConfig,
    MeteringMode,
    TruePeakLimiter,
    create_loudness_master,
    limit_peaks,
    measure_loudness,
    normalize_to_lufs,
    LOUDNESS_TARGETS,
)

# Check for numpy availability
try:
    import numpy as np
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None


# =============================================================================
# Enum Tests
# =============================================================================


class TestLoudnessStandard:
    """Tests for LoudnessStandard enum."""

    def test_all_standards_defined(self):
        """Test all expected standards are defined."""
        expected = {
            "EBU_R128", "ATSC_A85", "STREAMING",
            "FILM", "PODCAST", "GAME"
        }
        actual = {s.name for s in LoudnessStandard}
        assert actual == expected

    def test_standard_targets(self):
        """Test loudness targets are defined."""
        assert LOUDNESS_TARGETS[LoudnessStandard.EBU_R128] == -23.0
        assert LOUDNESS_TARGETS[LoudnessStandard.STREAMING] == -14.0
        assert LOUDNESS_TARGETS[LoudnessStandard.PODCAST] == -16.0


class TestMeteringMode:
    """Tests for MeteringMode enum."""

    def test_all_modes_defined(self):
        """Test all metering modes are defined."""
        expected = {"MOMENTARY", "SHORT_TERM", "INTEGRATED"}
        actual = {m.name for m in MeteringMode}
        assert actual == expected


class TestLimiterMode:
    """Tests for LimiterMode enum."""

    def test_all_modes_defined(self):
        """Test all limiter modes are defined."""
        expected = {"BRICKWALL", "SOFT_KNEE", "LOOKAHEAD"}
        actual = {m.name for m in LimiterMode}
        assert actual == expected


# =============================================================================
# K-Weighting Filter Tests
# =============================================================================


class TestKWeightingFilter:
    """Tests for K-weighting filter."""

    def test_create_filter(self):
        """Test creating K-weighting filter."""
        kw = KWeightingFilter(sample_rate=44100)
        assert kw.sample_rate == 44100

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_apply_filter(self):
        """Test applying filter to audio."""
        kw = KWeightingFilter()
        audio = np.random.randn(44100).astype(np.float32)

        filtered = kw.apply(audio)

        assert filtered is not None
        assert len(filtered) == len(audio)


# =============================================================================
# LoudnessResult Tests
# =============================================================================


class TestLoudnessResult:
    """Tests for LoudnessResult dataclass."""

    def test_create_result(self):
        """Test creating a loudness result."""
        result = LoudnessResult(
            integrated_lufs=-14.0,
            short_term_lufs=-12.0,
            momentary_lufs=-10.0,
            loudness_range=8.0,
            true_peak_dbtp=-1.0,
            sample_peak_db=-2.0,
        )

        assert result.integrated_lufs == -14.0
        assert result.loudness_range == 8.0

    def test_is_compliant_streaming(self):
        """Test compliance check for streaming."""
        # Exactly at target
        result = LoudnessResult(
            integrated_lufs=-14.0,
            short_term_lufs=-12.0,
            momentary_lufs=-10.0,
            loudness_range=8.0,
            true_peak_dbtp=-1.0,
            sample_peak_db=-2.0,
        )
        assert result.is_compliant(LoudnessStandard.STREAMING)

        # Within tolerance
        result.integrated_lufs = -13.5
        assert result.is_compliant(LoudnessStandard.STREAMING, tolerance=1.0)

        # Out of tolerance
        result.integrated_lufs = -10.0
        assert not result.is_compliant(LoudnessStandard.STREAMING, tolerance=1.0)

    def test_is_compliant_broadcast(self):
        """Test compliance check for broadcast (EBU R128)."""
        result = LoudnessResult(
            integrated_lufs=-23.0,
            short_term_lufs=-20.0,
            momentary_lufs=-18.0,
            loudness_range=10.0,
            true_peak_dbtp=-1.0,
            sample_peak_db=-2.0,
        )
        assert result.is_compliant(LoudnessStandard.EBU_R128)


# =============================================================================
# LoudnessMeter Tests
# =============================================================================


class TestLoudnessMeter:
    """Tests for LoudnessMeter."""

    def test_create_meter(self):
        """Test creating a loudness meter."""
        meter = LoudnessMeter(sample_rate=44100)
        assert meter.sample_rate == 44100
        assert meter.absolute_gate == -70.0

    def test_reset(self):
        """Test resetting meter state."""
        meter = LoudnessMeter()
        meter._integrated_blocks = [1, 2, 3]
        meter.reset()
        assert len(meter._integrated_blocks) == 0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_measure_silence(self):
        """Test measuring silence."""
        meter = LoudnessMeter()
        silence = np.zeros(44100, dtype=np.float32)

        result = meter.measure(silence)

        assert result.integrated_lufs < -60  # Very quiet

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_measure_full_scale_sine(self):
        """Test measuring full-scale sine wave."""
        meter = LoudnessMeter()

        # 1kHz full-scale sine
        t = np.arange(44100) / 44100
        sine = np.sin(2 * np.pi * 1000 * t).astype(np.float32)

        result = meter.measure(sine)

        # Full-scale sine should be around -3 LUFS
        assert -10 < result.integrated_lufs < 0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_measure_block(self):
        """Test measuring a single block."""
        meter = LoudnessMeter(block_size=512)

        block = np.random.randn(512).astype(np.float32) * 0.1
        result = meter.measure_block(block)

        assert "momentary_lufs" in result
        assert "short_term_lufs" in result

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_measure_stereo(self):
        """Test measuring stereo audio."""
        meter = LoudnessMeter()

        stereo = np.random.randn(2, 44100).astype(np.float32) * 0.1
        result = meter.measure(stereo)

        assert result.integrated_lufs < 0  # Should have some level

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_loudness_range(self):
        """Test loudness range calculation."""
        meter = LoudnessMeter()

        # Create audio with varying levels
        audio = np.concatenate([
            np.random.randn(22050).astype(np.float32) * 0.1,  # Quiet
            np.random.randn(22050).astype(np.float32) * 0.5,  # Loud
        ])

        result = meter.measure(audio)

        # Should have some dynamic range
        assert result.loudness_range >= 0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_peak_measurement(self):
        """Test peak measurement."""
        meter = LoudnessMeter()

        # Create audio with known peak
        audio = np.zeros(44100, dtype=np.float32)
        audio[1000] = 0.9  # Peak at sample 1000

        result = meter.measure(audio)

        assert result.sample_peak_db == pytest.approx(20 * math.log10(0.9), abs=0.1)


# =============================================================================
# LoudnessNormalizer Tests
# =============================================================================


class TestLoudnessNormalizer:
    """Tests for LoudnessNormalizer."""

    def test_create_normalizer(self):
        """Test creating a normalizer."""
        normalizer = LoudnessNormalizer(standard=LoudnessStandard.STREAMING)
        assert normalizer.target_lufs == -14.0

    def test_set_target(self):
        """Test setting custom target."""
        normalizer = LoudnessNormalizer()
        normalizer.set_target(-16.0)
        assert normalizer.target_lufs == -16.0

    def test_set_standard(self):
        """Test setting standard."""
        normalizer = LoudnessNormalizer()
        normalizer.set_standard(LoudnessStandard.EBU_R128)
        assert normalizer.target_lufs == -23.0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_calculate_gain(self):
        """Test gain calculation."""
        normalizer = LoudnessNormalizer(standard=LoudnessStandard.STREAMING)

        # Quiet audio needs gain boost
        quiet = np.random.randn(44100).astype(np.float32) * 0.01
        gain = normalizer.calculate_gain(quiet)

        assert gain > 1.0  # Should boost

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_normalize(self):
        """Test normalization."""
        normalizer = LoudnessNormalizer(standard=LoudnessStandard.STREAMING)

        audio = np.random.randn(44100).astype(np.float32) * 0.01
        normalized = normalizer.normalize(audio)

        assert normalized is not None
        # Normalized audio should be louder
        assert np.max(np.abs(normalized)) > np.max(np.abs(audio))


# =============================================================================
# TruePeakLimiter Tests
# =============================================================================


class TestTruePeakLimiter:
    """Tests for TruePeakLimiter."""

    def test_create_limiter(self):
        """Test creating a limiter."""
        limiter = TruePeakLimiter(ceiling_db=-1.0)
        assert limiter.ceiling_db == -1.0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_brickwall_limit(self):
        """Test brickwall limiting."""
        limiter = TruePeakLimiter(
            ceiling_db=-3.0,
            mode=LimiterMode.BRICKWALL,
        )

        # Audio with peaks above ceiling
        audio = np.array([0.0, 0.5, 1.0, -1.0, -0.5], dtype=np.float32)
        limited = limiter.process(audio)

        assert limited is not None
        ceiling_linear = 10 ** (-3.0 / 20)
        assert np.max(np.abs(limited)) <= ceiling_linear + 0.001

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_soft_knee_limit(self):
        """Test soft knee limiting."""
        limiter = TruePeakLimiter(
            ceiling_db=-3.0,
            mode=LimiterMode.SOFT_KNEE,
        )

        audio = np.random.randn(1000).astype(np.float32)
        limited = limiter.process(audio)

        assert limited is not None
        # Should reduce peaks
        assert np.max(np.abs(limited)) <= np.max(np.abs(audio))

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_lookahead_limit(self):
        """Test lookahead limiting."""
        limiter = TruePeakLimiter(
            ceiling_db=-1.0,
            mode=LimiterMode.LOOKAHEAD,
            lookahead_ms=5.0,
        )

        audio = np.random.randn(44100).astype(np.float32)
        limited = limiter.process(audio)

        assert limited is not None
        ceiling_linear = 10 ** (-1.0 / 20)
        assert np.max(np.abs(limited)) <= ceiling_linear + 0.01

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_limit_stereo(self):
        """Test limiting stereo audio."""
        limiter = TruePeakLimiter(ceiling_db=-1.0)

        stereo = np.random.randn(2, 1000).astype(np.float32)
        limited = limiter.process(stereo)

        assert limited is not None
        assert limited.shape == stereo.shape


# =============================================================================
# DynamicCompressor Tests
# =============================================================================


class TestDynamicCompressor:
    """Tests for DynamicCompressor."""

    def test_create_compressor(self):
        """Test creating a compressor."""
        settings = CompressorSettings(
            threshold_db=-20.0,
            ratio=4.0,
        )
        comp = DynamicCompressor(settings)
        assert comp.settings.threshold_db == -20.0

    def test_default_settings(self):
        """Test default compressor settings."""
        settings = CompressorSettings()
        assert settings.threshold_db == -20.0
        assert settings.ratio == 4.0
        assert settings.attack_ms == 10.0
        assert settings.release_ms == 100.0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_compress_loud_audio(self):
        """Test compressing loud audio."""
        settings = CompressorSettings(
            threshold_db=-20.0,
            ratio=4.0,
            makeup_gain_db=0.0,
        )
        comp = DynamicCompressor(settings)

        # Create audio with high peaks
        audio = np.random.randn(44100).astype(np.float32) * 0.5
        compressed = comp.process(audio)

        assert compressed is not None
        # Dynamic range should be reduced
        # (Peak-to-average ratio should decrease)

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_compress_stereo(self):
        """Test compressing stereo audio."""
        comp = DynamicCompressor()

        stereo = np.random.randn(2, 44100).astype(np.float32) * 0.3
        compressed = comp.process(stereo)

        assert compressed is not None
        assert compressed.shape == stereo.shape


# =============================================================================
# LoudnessMaster Tests
# =============================================================================


class TestLoudnessMaster:
    """Tests for LoudnessMaster."""

    def test_create_master(self):
        """Test creating a loudness master."""
        master = create_loudness_master()
        assert master is not None
        assert master.config.standard == LoudnessStandard.STREAMING

    def test_create_master_custom_config(self):
        """Test creating with custom config."""
        config = MasterConfig(
            standard=LoudnessStandard.EBU_R128,
            enable_compression=False,
        )
        master = LoudnessMaster(config)
        assert master.config.standard == LoudnessStandard.EBU_R128
        assert master.config.enable_compression is False

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_process(self):
        """Test full mastering chain."""
        master = create_loudness_master()

        audio = np.random.randn(44100).astype(np.float32) * 0.1
        processed = master.process(audio)

        assert processed is not None
        assert len(processed) == len(audio)

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_process_stereo(self):
        """Test processing stereo audio."""
        master = create_loudness_master()

        stereo = np.random.randn(2, 44100).astype(np.float32) * 0.1
        processed = master.process(stereo)

        assert processed is not None
        assert processed.shape == stereo.shape

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_measure(self):
        """Test measuring loudness."""
        master = create_loudness_master()

        audio = np.random.randn(44100).astype(np.float32) * 0.1
        result = master.measure(audio)

        assert isinstance(result, LoudnessResult)
        assert result.integrated_lufs < 0

    def test_get_status(self):
        """Test getting status."""
        config = MasterConfig(
            standard=LoudnessStandard.PODCAST,
            limiter_ceiling_db=-1.5,
        )
        master = LoudnessMaster(config)

        status = master.get_status()

        assert status["standard"] == "podcast"
        assert status["target_lufs"] == -16.0
        assert status["limiter_ceiling"] == -1.5


# =============================================================================
# Convenience Function Tests
# =============================================================================


class TestConvenienceFunctions:
    """Tests for convenience functions."""

    def test_create_loudness_master_default(self):
        """Test creating with default config."""
        master = create_loudness_master()
        assert master.config.sample_rate == 44100

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_measure_loudness_utility(self):
        """Test measure_loudness utility."""
        audio = np.random.randn(44100).astype(np.float32) * 0.1
        result = measure_loudness(audio)

        assert isinstance(result, LoudnessResult)

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_normalize_to_lufs_utility(self):
        """Test normalize_to_lufs utility."""
        audio = np.random.randn(44100).astype(np.float32) * 0.01
        normalized = normalize_to_lufs(audio, target_lufs=-14.0)

        assert normalized is not None
        assert np.max(np.abs(normalized)) > np.max(np.abs(audio))

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_limit_peaks_utility(self):
        """Test limit_peaks utility."""
        audio = np.random.randn(1000).astype(np.float32)
        limited = limit_peaks(audio, ceiling_db=-1.0)

        assert limited is not None
        ceiling_linear = 10 ** (-1.0 / 20)
        assert np.max(np.abs(limited)) <= ceiling_linear + 0.01


# =============================================================================
# Integration Tests
# =============================================================================


class TestLoudnessMasterIntegration:
    """Integration tests for loudness mastering."""

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_full_workflow(self):
        """Test complete mastering workflow."""
        # Create audio with varying dynamics
        t = np.arange(88200) / 44100
        audio = (
            np.sin(2 * np.pi * 440 * t) * 0.1 +  # Quiet tone
            np.random.randn(88200).astype(np.float32) * 0.02  # Noise
        ).astype(np.float32)

        # Add some peaks
        audio[10000:10100] *= 10  # Loud transient

        # Create master for streaming
        config = MasterConfig(
            standard=LoudnessStandard.STREAMING,
            enable_compression=True,
            enable_normalization=True,
            enable_limiter=True,
            limiter_ceiling_db=-1.0,
        )
        master = LoudnessMaster(config)

        # Measure before
        before = master.measure(audio)

        # Process
        processed = master.process(audio)

        # Measure after
        after = master.measure(processed)

        # Loudness should be closer to target
        target = LOUDNESS_TARGETS[LoudnessStandard.STREAMING]
        assert abs(after.integrated_lufs - target) < abs(before.integrated_lufs - target)

        # Peaks should be limited
        ceiling_linear = 10 ** (-1.0 / 20)
        assert np.max(np.abs(processed)) <= ceiling_linear + 0.01

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_broadcast_compliance(self):
        """Test processing for broadcast compliance."""
        config = MasterConfig(
            standard=LoudnessStandard.EBU_R128,
            enable_compression=True,
            enable_normalization=True,
            limiter_ceiling_db=-1.0,
        )
        master = LoudnessMaster(config)

        # Create test audio
        audio = np.random.randn(44100 * 2).astype(np.float32) * 0.1
        processed = master.process(audio)

        result = master.measure(processed)

        # Should be close to EBU R128 target
        assert abs(result.integrated_lufs - (-23.0)) < 3.0

    @pytest.mark.skipif(not NUMPY_AVAILABLE, reason="NumPy not available")
    def test_different_standards(self):
        """Test different loudness standards."""
        audio = np.random.randn(44100).astype(np.float32) * 0.05

        standards = [
            LoudnessStandard.STREAMING,
            LoudnessStandard.PODCAST,
            LoudnessStandard.EBU_R128,
        ]

        results = {}
        for standard in standards:
            config = MasterConfig(
                standard=standard,
                enable_compression=False,  # Only normalization
                enable_normalization=True,
                enable_limiter=True,
            )
            master = LoudnessMaster(config)
            processed = master.process(audio)
            result = master.measure(processed)
            results[standard] = result.integrated_lufs

        # Each standard should produce different loudness
        assert results[LoudnessStandard.STREAMING] > results[LoudnessStandard.PODCAST]
        assert results[LoudnessStandard.PODCAST] > results[LoudnessStandard.EBU_R128]
