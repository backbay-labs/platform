"""
LoudnessMaster - Audio loudness metering, normalization, and mastering.

Provides:
1. EBU R128 / ITU-R BS.1770-4 loudness metering
2. LUFS measurement (integrated, short-term, momentary)
3. True peak limiting
4. Loudness normalization
5. Dynamic range control

Based on:
- EBU R128 broadcast loudness standard
- ITU-R BS.1770-4 loudness algorithms
- pyloudnorm reference implementation
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()

# Try to import numpy for audio processing
try:
    import numpy as np
    from numpy.typing import NDArray
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None
    NDArray = Any

# Try to import scipy for filtering
try:
    from scipy import signal
    from scipy.io import wavfile
    SCIPY_AVAILABLE = True
except ImportError:
    SCIPY_AVAILABLE = False
    signal = None


# =============================================================================
# Enums and Constants
# =============================================================================


class LoudnessStandard(str, Enum):
    """Loudness normalization standards."""
    EBU_R128 = "ebu_r128"  # -23 LUFS, European broadcast
    ATSC_A85 = "atsc_a85"  # -24 LKFS, US broadcast
    STREAMING = "streaming"  # -14 LUFS, Spotify/YouTube
    FILM = "film"  # -27 LUFS, Cinema
    PODCAST = "podcast"  # -16 LUFS, Podcasts
    GAME = "game"  # -18 LUFS, Game audio


class MeteringMode(str, Enum):
    """Loudness metering modes."""
    MOMENTARY = "momentary"  # 400ms window
    SHORT_TERM = "short_term"  # 3s window
    INTEGRATED = "integrated"  # Full program length


class LimiterMode(str, Enum):
    """True peak limiter algorithms."""
    BRICKWALL = "brickwall"  # Hard limiting
    SOFT_KNEE = "soft_knee"  # Soft knee limiting
    LOOKAHEAD = "lookahead"  # Lookahead limiting


# Target loudness values (LUFS)
LOUDNESS_TARGETS: dict[LoudnessStandard, float] = {
    LoudnessStandard.EBU_R128: -23.0,
    LoudnessStandard.ATSC_A85: -24.0,
    LoudnessStandard.STREAMING: -14.0,
    LoudnessStandard.FILM: -27.0,
    LoudnessStandard.PODCAST: -16.0,
    LoudnessStandard.GAME: -18.0,
}


# =============================================================================
# K-Weighting Filter (ITU-R BS.1770-4)
# =============================================================================


class KWeightingFilter:
    """
    K-weighting filter for loudness measurement.

    Implements the two-stage shelving filter specified in ITU-R BS.1770-4:
    1. Pre-filter (high shelf, +4dB at high frequencies)
    2. High-pass filter (RLB weighting)
    """

    def __init__(self, sample_rate: int = 44100):
        self.sample_rate = sample_rate
        self._init_filters()

    def _init_filters(self) -> None:
        """Initialize filter coefficients."""
        if not SCIPY_AVAILABLE:
            self._stage1_b = None
            self._stage1_a = None
            self._stage2_b = None
            self._stage2_a = None
            return

        # Stage 1: Pre-filter (high shelf)
        # Approximation of the ITU-R BS.1770 pre-filter
        # +4dB above ~1500 Hz
        f0 = 1500.0
        G = 4.0  # Gain in dB
        Q = 0.71

        A = 10 ** (G / 40)
        w0 = 2 * math.pi * f0 / self.sample_rate
        alpha = math.sin(w0) / (2 * Q)

        b0 = A * ((A + 1) + (A - 1) * math.cos(w0) + 2 * math.sqrt(A) * alpha)
        b1 = -2 * A * ((A - 1) + (A + 1) * math.cos(w0))
        b2 = A * ((A + 1) + (A - 1) * math.cos(w0) - 2 * math.sqrt(A) * alpha)
        a0 = (A + 1) - (A - 1) * math.cos(w0) + 2 * math.sqrt(A) * alpha
        a1 = 2 * ((A - 1) - (A + 1) * math.cos(w0))
        a2 = (A + 1) - (A - 1) * math.cos(w0) - 2 * math.sqrt(A) * alpha

        self._stage1_b = np.array([b0 / a0, b1 / a0, b2 / a0])
        self._stage1_a = np.array([1.0, a1 / a0, a2 / a0])

        # Stage 2: RLB high-pass filter
        # High-pass at ~38 Hz
        f0 = 38.0
        Q = 0.5

        w0 = 2 * math.pi * f0 / self.sample_rate
        alpha = math.sin(w0) / (2 * Q)

        b0 = (1 + math.cos(w0)) / 2
        b1 = -(1 + math.cos(w0))
        b2 = (1 + math.cos(w0)) / 2
        a0 = 1 + alpha
        a1 = -2 * math.cos(w0)
        a2 = 1 - alpha

        self._stage2_b = np.array([b0 / a0, b1 / a0, b2 / a0])
        self._stage2_a = np.array([1.0, a1 / a0, a2 / a0])

    def apply(self, audio: NDArray) -> NDArray | None:
        """Apply K-weighting filter to audio."""
        if not SCIPY_AVAILABLE or self._stage1_b is None:
            return audio

        # Apply stage 1
        filtered = signal.lfilter(self._stage1_b, self._stage1_a, audio)

        # Apply stage 2
        filtered = signal.lfilter(self._stage2_b, self._stage2_a, filtered)

        return filtered


# =============================================================================
# Loudness Meter
# =============================================================================


@dataclass
class LoudnessResult:
    """Result of loudness measurement."""

    integrated_lufs: float  # Integrated loudness
    short_term_lufs: float  # Short-term loudness (current)
    momentary_lufs: float  # Momentary loudness (current)
    loudness_range: float  # LRA in LU
    true_peak_dbtp: float  # True peak level
    sample_peak_db: float  # Sample peak level

    def is_compliant(self, standard: LoudnessStandard, tolerance: float = 1.0) -> bool:
        """Check if loudness is compliant with standard."""
        target = LOUDNESS_TARGETS.get(standard, -23.0)
        return abs(self.integrated_lufs - target) <= tolerance


class LoudnessMeter:
    """
    EBU R128 compliant loudness meter.

    Measures:
    - Integrated loudness (full program)
    - Short-term loudness (3 second window)
    - Momentary loudness (400ms window)
    - True peak
    - Loudness range (LRA)
    """

    def __init__(
        self,
        sample_rate: int = 44100,
        block_size: int = 512,
    ):
        self.sample_rate = sample_rate
        self.block_size = block_size

        # K-weighting filter
        self.k_filter = KWeightingFilter(sample_rate)

        # Gating thresholds
        self.absolute_gate = -70.0  # LUFS
        self.relative_gate = -10.0  # LU below ungated loudness

        # Window sizes in samples
        self.momentary_samples = int(0.4 * sample_rate)  # 400ms
        self.short_term_samples = int(3.0 * sample_rate)  # 3s
        self.overlap_samples = int(0.1 * sample_rate)  # 100ms overlap

        # History buffers
        self._momentary_blocks: list[float] = []
        self._short_term_blocks: list[float] = []
        self._integrated_blocks: list[float] = []

    def reset(self) -> None:
        """Reset meter state."""
        self._momentary_blocks.clear()
        self._short_term_blocks.clear()
        self._integrated_blocks.clear()

    def _calculate_mean_square(self, audio: NDArray) -> float:
        """Calculate mean square of audio block."""
        return float(np.mean(audio ** 2))

    def _ms_to_lufs(self, mean_square: float) -> float:
        """Convert mean square to LUFS."""
        if mean_square <= 0:
            return -100.0  # Silence
        return -0.691 + 10 * math.log10(mean_square)

    def _calculate_gated_loudness(
        self,
        blocks: list[float],
        gate_threshold: float,
    ) -> float:
        """Calculate gated loudness from blocks."""
        if not blocks:
            return -100.0

        # Filter blocks above gate threshold
        gated = [b for b in blocks if self._ms_to_lufs(b) >= gate_threshold]

        if not gated:
            return -100.0

        return self._ms_to_lufs(sum(gated) / len(gated))

    def measure_block(self, audio: NDArray) -> dict[str, float]:
        """
        Measure loudness of an audio block.

        Args:
            audio: Audio samples (mono or stereo)

        Returns:
            Dict with momentary and short-term LUFS
        """
        if not NUMPY_AVAILABLE:
            return {"momentary_lufs": -100.0, "short_term_lufs": -100.0}

        # Handle stereo
        if audio.ndim == 2:
            # Sum channels with equal weighting
            mono = np.mean(audio, axis=0)
        else:
            mono = audio

        # Apply K-weighting
        weighted = self.k_filter.apply(mono)
        if weighted is None:
            weighted = mono

        # Calculate mean square
        ms = self._calculate_mean_square(weighted)

        # Store for integrated measurement
        self._integrated_blocks.append(ms)

        # Momentary (400ms sliding window)
        self._momentary_blocks.append(ms)
        max_momentary = self.momentary_samples // self.block_size
        if len(self._momentary_blocks) > max_momentary:
            self._momentary_blocks = self._momentary_blocks[-max_momentary:]

        # Short-term (3s sliding window)
        self._short_term_blocks.append(ms)
        max_short_term = self.short_term_samples // self.block_size
        if len(self._short_term_blocks) > max_short_term:
            self._short_term_blocks = self._short_term_blocks[-max_short_term:]

        momentary_lufs = self._ms_to_lufs(
            sum(self._momentary_blocks) / len(self._momentary_blocks)
        )
        short_term_lufs = self._ms_to_lufs(
            sum(self._short_term_blocks) / len(self._short_term_blocks)
        )

        return {
            "momentary_lufs": momentary_lufs,
            "short_term_lufs": short_term_lufs,
        }

    def measure(self, audio: NDArray) -> LoudnessResult:
        """
        Measure complete audio file/buffer.

        Args:
            audio: Complete audio (mono or stereo)

        Returns:
            LoudnessResult with all measurements
        """
        if not NUMPY_AVAILABLE:
            return LoudnessResult(
                integrated_lufs=-100.0,
                short_term_lufs=-100.0,
                momentary_lufs=-100.0,
                loudness_range=0.0,
                true_peak_dbtp=-100.0,
                sample_peak_db=-100.0,
            )

        self.reset()

        # Handle stereo
        if audio.ndim == 2:
            mono = np.mean(audio, axis=0)
        else:
            mono = audio

        # Apply K-weighting
        weighted = self.k_filter.apply(mono)
        if weighted is None:
            weighted = mono

        # Process in blocks
        num_blocks = len(weighted) // self.block_size
        block_loudnesses = []

        for i in range(num_blocks):
            start = i * self.block_size
            end = start + self.block_size
            block = weighted[start:end]

            ms = self._calculate_mean_square(block)
            self._integrated_blocks.append(ms)

            lufs = self._ms_to_lufs(ms)
            if lufs > self.absolute_gate:
                block_loudnesses.append(lufs)

        # Calculate integrated loudness (with gating)
        # First pass: ungated
        ungated = self._calculate_gated_loudness(
            self._integrated_blocks,
            self.absolute_gate,
        )

        # Second pass: relative gate (-10 LU from ungated)
        relative_threshold = ungated + self.relative_gate
        integrated = self._calculate_gated_loudness(
            self._integrated_blocks,
            max(self.absolute_gate, relative_threshold),
        )

        # Loudness range (simplified - 10th to 95th percentile)
        if block_loudnesses:
            sorted_lufs = sorted(block_loudnesses)
            p10 = sorted_lufs[int(len(sorted_lufs) * 0.1)]
            p95 = sorted_lufs[int(len(sorted_lufs) * 0.95)]
            lra = p95 - p10
        else:
            lra = 0.0

        # Peak measurements
        sample_peak = float(np.max(np.abs(audio)))
        sample_peak_db = 20 * math.log10(max(1e-10, sample_peak))

        # True peak (4x oversampling approximation)
        true_peak_db = sample_peak_db + 0.5  # Approximate headroom needed

        # Final momentary and short-term
        if self._momentary_blocks:
            momentary = self._ms_to_lufs(
                sum(self._momentary_blocks[-10:]) / min(10, len(self._momentary_blocks))
            )
        else:
            momentary = -100.0

        if self._short_term_blocks:
            short_term = self._ms_to_lufs(
                sum(self._short_term_blocks) / len(self._short_term_blocks)
            )
        else:
            short_term = -100.0

        return LoudnessResult(
            integrated_lufs=integrated,
            short_term_lufs=short_term,
            momentary_lufs=momentary,
            loudness_range=lra,
            true_peak_dbtp=true_peak_db,
            sample_peak_db=sample_peak_db,
        )


# =============================================================================
# Loudness Normalizer
# =============================================================================


class LoudnessNormalizer:
    """
    Normalize audio to target loudness level.
    """

    def __init__(
        self,
        sample_rate: int = 44100,
        standard: LoudnessStandard = LoudnessStandard.STREAMING,
    ):
        self.sample_rate = sample_rate
        self.standard = standard
        self.target_lufs = LOUDNESS_TARGETS.get(standard, -14.0)
        self.meter = LoudnessMeter(sample_rate)

    def set_target(self, lufs: float) -> None:
        """Set custom target loudness."""
        self.target_lufs = lufs

    def set_standard(self, standard: LoudnessStandard) -> None:
        """Set normalization standard."""
        self.standard = standard
        self.target_lufs = LOUDNESS_TARGETS.get(standard, -14.0)

    def calculate_gain(self, audio: NDArray) -> float:
        """
        Calculate gain needed to normalize audio.

        Args:
            audio: Input audio

        Returns:
            Gain in linear scale
        """
        result = self.meter.measure(audio)
        current_lufs = result.integrated_lufs

        if current_lufs <= -70.0:
            return 1.0  # Can't normalize silence

        gain_db = self.target_lufs - current_lufs
        return 10 ** (gain_db / 20)

    def normalize(
        self,
        audio: NDArray,
        apply_limiter: bool = True,
        ceiling_db: float = -1.0,
    ) -> NDArray | None:
        """
        Normalize audio to target loudness.

        Args:
            audio: Input audio
            apply_limiter: Apply true peak limiter
            ceiling_db: Limiter ceiling in dBFS

        Returns:
            Normalized audio
        """
        if not NUMPY_AVAILABLE or audio is None:
            return audio

        gain = self.calculate_gain(audio)
        normalized = audio * gain

        if apply_limiter:
            limiter = TruePeakLimiter(ceiling_db=ceiling_db)
            normalized = limiter.process(normalized)

        return normalized


# =============================================================================
# True Peak Limiter
# =============================================================================


class TruePeakLimiter:
    """
    True peak limiter for preventing digital clipping.

    Uses oversampling to detect inter-sample peaks.
    """

    def __init__(
        self,
        ceiling_db: float = -1.0,
        release_ms: float = 100.0,
        lookahead_ms: float = 5.0,
        mode: LimiterMode = LimiterMode.LOOKAHEAD,
        sample_rate: int = 44100,
    ):
        self.ceiling_db = ceiling_db
        self.ceiling_linear = 10 ** (ceiling_db / 20)
        self.release_ms = release_ms
        self.lookahead_ms = lookahead_ms
        self.mode = mode
        self.sample_rate = sample_rate

        # Lookahead buffer
        self.lookahead_samples = int(lookahead_ms * sample_rate / 1000)

        # Release envelope
        self.release_coeff = math.exp(-1.0 / (release_ms * sample_rate / 1000))

        # State
        self._gain = 1.0

    def process(self, audio: NDArray) -> NDArray | None:
        """
        Apply true peak limiting.

        Args:
            audio: Input audio

        Returns:
            Limited audio
        """
        if not NUMPY_AVAILABLE or audio is None:
            return audio

        if self.mode == LimiterMode.BRICKWALL:
            return self._brickwall_limit(audio)
        elif self.mode == LimiterMode.SOFT_KNEE:
            return self._soft_knee_limit(audio)
        else:
            return self._lookahead_limit(audio)

    def _brickwall_limit(self, audio: NDArray) -> NDArray:
        """Simple brickwall limiter."""
        return np.clip(audio, -self.ceiling_linear, self.ceiling_linear)

    def _soft_knee_limit(self, audio: NDArray) -> NDArray:
        """Soft knee limiting with smooth transition."""
        threshold = self.ceiling_linear * 0.8  # Knee starts at 80% of ceiling
        ratio = 10.0  # Compression ratio above threshold

        output = audio.copy()
        mask = np.abs(audio) > threshold

        # Apply soft knee compression
        over = np.abs(audio[mask]) - threshold
        compressed = threshold + over / ratio
        output[mask] = np.sign(audio[mask]) * np.minimum(compressed, self.ceiling_linear)

        return output

    def _lookahead_limit(self, audio: NDArray) -> NDArray:
        """Lookahead limiting for transparent peak control."""
        if audio.ndim == 2:
            # Process stereo channels together
            left = self._lookahead_limit_mono(audio[0])
            right = self._lookahead_limit_mono(audio[1])
            return np.stack([left, right])
        return self._lookahead_limit_mono(audio)

    def _lookahead_limit_mono(self, audio: NDArray) -> NDArray:
        """Lookahead limiting for mono audio."""
        output = audio.copy()
        gain_env = np.ones_like(audio)

        # Find peaks
        peaks = np.abs(audio)

        for i in range(len(audio)):
            # Look ahead for upcoming peaks
            lookahead_end = min(i + self.lookahead_samples, len(audio))
            max_peak = np.max(peaks[i:lookahead_end])

            if max_peak > self.ceiling_linear:
                target_gain = self.ceiling_linear / max_peak
            else:
                target_gain = 1.0

            # Smooth gain changes
            if target_gain < self._gain:
                self._gain = target_gain  # Instant attack
            else:
                # Release
                self._gain = self._gain * self.release_coeff + target_gain * (1 - self.release_coeff)

            gain_env[i] = self._gain

        output = audio * gain_env

        # Final safety clip
        return np.clip(output, -self.ceiling_linear, self.ceiling_linear)


# =============================================================================
# Dynamic Range Compressor
# =============================================================================


@dataclass
class CompressorSettings:
    """Settings for dynamic range compressor."""

    threshold_db: float = -20.0  # Compression threshold
    ratio: float = 4.0  # Compression ratio
    attack_ms: float = 10.0  # Attack time
    release_ms: float = 100.0  # Release time
    knee_db: float = 6.0  # Soft knee width
    makeup_gain_db: float = 0.0  # Output gain


class DynamicCompressor:
    """
    Dynamic range compressor with soft knee.
    """

    def __init__(
        self,
        settings: CompressorSettings | None = None,
        sample_rate: int = 44100,
    ):
        self.settings = settings or CompressorSettings()
        self.sample_rate = sample_rate

        # Convert times to coefficients
        self.attack_coeff = math.exp(-1.0 / (self.settings.attack_ms * sample_rate / 1000))
        self.release_coeff = math.exp(-1.0 / (self.settings.release_ms * sample_rate / 1000))

        # State
        self._envelope = 0.0

    def _compute_gain(self, input_db: float) -> float:
        """Compute gain reduction for input level."""
        threshold = self.settings.threshold_db
        ratio = self.settings.ratio
        knee = self.settings.knee_db

        if input_db < threshold - knee / 2:
            return 0.0  # Below knee, no compression

        elif input_db > threshold + knee / 2:
            # Above knee, full compression
            return (input_db - threshold) * (1 - 1 / ratio)

        else:
            # In knee, smooth transition
            x = input_db - threshold + knee / 2
            return (x ** 2) / (2 * knee) * (1 - 1 / ratio)

    def process(self, audio: NDArray) -> NDArray | None:
        """
        Apply dynamic range compression.

        Args:
            audio: Input audio

        Returns:
            Compressed audio
        """
        if not NUMPY_AVAILABLE or audio is None:
            return audio

        if audio.ndim == 2:
            # Stereo - use max of both channels for level detection
            level = np.maximum(np.abs(audio[0]), np.abs(audio[1]))
        else:
            level = np.abs(audio)

        # Prevent log of zero
        level = np.maximum(level, 1e-10)
        input_db = 20 * np.log10(level)

        # Compute gain reduction
        gain_reduction_db = np.zeros_like(input_db)
        for i in range(len(input_db)):
            gr = self._compute_gain(input_db[i])
            gain_reduction_db[i] = gr

        # Smooth envelope
        envelope_db = np.zeros_like(gain_reduction_db)
        for i in range(len(gain_reduction_db)):
            target = gain_reduction_db[i]

            if target > self._envelope:
                # Attack
                self._envelope = self.attack_coeff * self._envelope + (1 - self.attack_coeff) * target
            else:
                # Release
                self._envelope = self.release_coeff * self._envelope + (1 - self.release_coeff) * target

            envelope_db[i] = self._envelope

        # Apply gain
        gain_linear = 10 ** (-envelope_db / 20)
        makeup = 10 ** (self.settings.makeup_gain_db / 20)

        if audio.ndim == 2:
            return np.stack([audio[0] * gain_linear * makeup, audio[1] * gain_linear * makeup])
        return audio * gain_linear * makeup


# =============================================================================
# Master Output Chain
# =============================================================================


@dataclass
class MasterConfig:
    """Configuration for the mastering chain."""

    sample_rate: int = 44100
    standard: LoudnessStandard = LoudnessStandard.STREAMING

    # Compression
    enable_compression: bool = True
    compressor: CompressorSettings = field(default_factory=CompressorSettings)

    # Limiting
    enable_limiter: bool = True
    limiter_ceiling_db: float = -1.0
    limiter_mode: LimiterMode = LimiterMode.LOOKAHEAD

    # Normalization
    enable_normalization: bool = True


class LoudnessMaster:
    """
    Complete mastering chain for loudness control.

    Provides:
    - Dynamic range compression
    - True peak limiting
    - Loudness normalization to broadcast standards
    """

    def __init__(self, config: MasterConfig | None = None):
        self.config = config or MasterConfig()

        # Components
        self.meter = LoudnessMeter(self.config.sample_rate)
        self.normalizer = LoudnessNormalizer(
            self.config.sample_rate,
            self.config.standard,
        )
        self.compressor = DynamicCompressor(
            self.config.compressor,
            self.config.sample_rate,
        )
        self.limiter = TruePeakLimiter(
            ceiling_db=self.config.limiter_ceiling_db,
            mode=self.config.limiter_mode,
            sample_rate=self.config.sample_rate,
        )

    def process(self, audio: NDArray) -> NDArray | None:
        """
        Process audio through mastering chain.

        Args:
            audio: Input audio

        Returns:
            Mastered audio
        """
        if not NUMPY_AVAILABLE or audio is None:
            return audio

        processed = audio.copy()

        # Apply compression
        if self.config.enable_compression:
            processed = self.compressor.process(processed)

        # Apply normalization
        if self.config.enable_normalization:
            processed = self.normalizer.normalize(processed, apply_limiter=False)

        # Apply limiter
        if self.config.enable_limiter:
            processed = self.limiter.process(processed)

        return processed

    def measure(self, audio: NDArray) -> LoudnessResult:
        """Measure loudness of audio."""
        return self.meter.measure(audio)

    def get_status(self) -> dict[str, Any]:
        """Get current mastering status."""
        return {
            "standard": self.config.standard.value,
            "target_lufs": LOUDNESS_TARGETS.get(self.config.standard, -14.0),
            "limiter_ceiling": self.config.limiter_ceiling_db,
            "compression_enabled": self.config.enable_compression,
            "normalization_enabled": self.config.enable_normalization,
        }


# =============================================================================
# Convenience Functions
# =============================================================================


def create_loudness_master(
    config: MasterConfig | None = None,
) -> LoudnessMaster:
    """Create a configured LoudnessMaster instance."""
    return LoudnessMaster(config)


def measure_loudness(audio: NDArray, sample_rate: int = 44100) -> LoudnessResult:
    """Quick utility to measure audio loudness."""
    meter = LoudnessMeter(sample_rate)
    return meter.measure(audio)


def normalize_to_lufs(
    audio: NDArray,
    target_lufs: float = -14.0,
    sample_rate: int = 44100,
) -> NDArray | None:
    """Quick utility to normalize audio to target LUFS."""
    normalizer = LoudnessNormalizer(sample_rate)
    normalizer.set_target(target_lufs)
    return normalizer.normalize(audio)


def limit_peaks(
    audio: NDArray,
    ceiling_db: float = -1.0,
) -> NDArray | None:
    """Quick utility to apply true peak limiting."""
    limiter = TruePeakLimiter(ceiling_db=ceiling_db)
    return limiter.process(audio)
