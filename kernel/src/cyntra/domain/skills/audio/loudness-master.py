#!/usr/bin/env python3
"""
Loudness Master Skill - Wraps LoudnessMaster for broadcast-compliant mastering.

Provides:
- EBU R128 / ITU-R BS.1770 loudness measurement
- Loudness normalization to target LUFS
- Dynamic range compression
- True peak limiting
- Full mastering chain
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

# Check for numpy
try:
    import numpy as np
    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None

# Import audio engine components
try:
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
    LOUDNESS_AVAILABLE = True
except ImportError:
    LOUDNESS_AVAILABLE = False


# Global state
_master: LoudnessMaster | None = None
_buffers: dict[str, Any] = {}  # np.ndarray storage
_sample_rate: int = 44100


def get_master() -> LoudnessMaster:
    """Get or create the global loudness master instance."""
    global _master
    if _master is None:
        _master = create_loudness_master(MasterConfig(sample_rate=_sample_rate))
    return _master


def store_buffer(name: str, audio: Any) -> None:
    """Store an audio buffer."""
    _buffers[name] = audio


def get_buffer(name: str) -> Any:
    """Get a stored audio buffer."""
    return _buffers.get(name)


def _measure(buffer_name: str) -> dict[str, Any]:
    """Measure loudness of an audio buffer."""
    audio = get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    master = get_master()

    try:
        result = master.measure(audio)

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
    except Exception as e:
        return {
            "success": False,
            "error": f"Measurement failed: {str(e)}",
        }


def _normalize(
    buffer_name: str,
    output_buffer: str,
    standard: str = "streaming",
    target_lufs: float | None = None,
    apply_limiter: bool = True,
    ceiling_db: float = -1.0,
) -> dict[str, Any]:
    """Normalize audio to a loudness standard."""
    audio = get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    try:
        # Configure normalizer
        normalizer = LoudnessNormalizer(
            _sample_rate,
            LoudnessStandard(standard),
        )
        if target_lufs is not None:
            normalizer.set_target(target_lufs)

        # Measure before
        before = measure_loudness(audio, _sample_rate)

        # Normalize
        normalized = normalizer.normalize(audio, apply_limiter=apply_limiter, ceiling_db=ceiling_db)

        if normalized is None:
            return {"success": False, "error": "Normalization failed"}

        # Measure after
        after = measure_loudness(normalized, _sample_rate)

        # Store result
        store_buffer(output_buffer, normalized)

        return {
            "success": True,
            "output_buffer": output_buffer,
            "standard": standard,
            "target_lufs": target_lufs or normalizer.target_lufs,
            "before_lufs": before.integrated_lufs,
            "after_lufs": after.integrated_lufs,
            "gain_applied_db": after.integrated_lufs - before.integrated_lufs,
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Normalization failed: {str(e)}",
        }


def _limit(
    buffer_name: str,
    output_buffer: str,
    ceiling_db: float = -1.0,
    mode: str = "lookahead",
) -> dict[str, Any]:
    """Apply true peak limiting to audio."""
    audio = get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    try:
        limiter = TruePeakLimiter(
            ceiling_db=ceiling_db,
            mode=LimiterMode(mode),
            sample_rate=_sample_rate,
        )

        limited = limiter.process(audio)
        if limited is None:
            return {"success": False, "error": "Limiting failed"}

        store_buffer(output_buffer, limited)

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
    except Exception as e:
        return {
            "success": False,
            "error": f"Limiting failed: {str(e)}",
        }


def _compress(
    buffer_name: str,
    output_buffer: str,
    threshold_db: float = -20.0,
    ratio: float = 4.0,
    attack_ms: float = 10.0,
    release_ms: float = 100.0,
    makeup_gain_db: float = 0.0,
) -> dict[str, Any]:
    """Apply dynamic range compression."""
    audio = get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    try:
        settings = CompressorSettings(
            threshold_db=threshold_db,
            ratio=ratio,
            attack_ms=attack_ms,
            release_ms=release_ms,
            makeup_gain_db=makeup_gain_db,
        )

        compressor = DynamicCompressor(settings, _sample_rate)
        compressed = compressor.process(audio)

        if compressed is None:
            return {"success": False, "error": "Compression failed"}

        store_buffer(output_buffer, compressed)

        return {
            "success": True,
            "output_buffer": output_buffer,
            "threshold_db": threshold_db,
            "ratio": ratio,
            "attack_ms": attack_ms,
            "release_ms": release_ms,
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Compression failed: {str(e)}",
        }


def _full_master(
    buffer_name: str,
    output_buffer: str,
    standard: str = "streaming",
    target_lufs: float | None = None,
    ceiling_db: float = -1.0,
    threshold_db: float = -20.0,
    ratio: float = 4.0,
) -> dict[str, Any]:
    """Apply full mastering chain: compress -> normalize -> limit."""
    audio = get_buffer(buffer_name)
    if audio is None:
        return {"success": False, "error": f"Buffer not found: {buffer_name}"}

    try:
        # Step 1: Measure input
        before = measure_loudness(audio, _sample_rate)

        # Step 2: Compress
        settings = CompressorSettings(
            threshold_db=threshold_db,
            ratio=ratio,
            attack_ms=10.0,
            release_ms=100.0,
        )
        compressor = DynamicCompressor(settings, _sample_rate)
        compressed = compressor.process(audio)

        if compressed is None:
            return {"success": False, "error": "Compression step failed"}

        # Step 3: Normalize
        normalizer = LoudnessNormalizer(_sample_rate, LoudnessStandard(standard))
        if target_lufs is not None:
            normalizer.set_target(target_lufs)

        normalized = normalizer.normalize(compressed, apply_limiter=True, ceiling_db=ceiling_db)

        if normalized is None:
            return {"success": False, "error": "Normalization step failed"}

        # Measure output
        after = measure_loudness(normalized, _sample_rate)

        # Store result
        store_buffer(output_buffer, normalized)

        return {
            "success": True,
            "output_buffer": output_buffer,
            "standard": standard,
            "target_lufs": target_lufs or normalizer.target_lufs,
            "before_lufs": before.integrated_lufs,
            "after_lufs": after.integrated_lufs,
            "before_peak_dbtp": before.true_peak_dbtp,
            "after_peak_dbtp": after.true_peak_dbtp,
            "compression_applied": True,
            "limiting_applied": True,
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Mastering failed: {str(e)}",
        }


def _get_status() -> dict[str, Any]:
    """Get current mastering chain status."""
    master = get_master()

    return {
        "success": True,
        "status": master.get_status(),
        "buffers": list(_buffers.keys()),
        "sample_rate": _sample_rate,
    }


def execute(
    action: str,
    buffer_name: str | None = None,
    output_buffer: str | None = None,
    standard: str = "streaming",
    target_lufs: float | None = None,
    ceiling_db: float = -1.0,
    limiter_mode: str = "lookahead",
    threshold_db: float = -20.0,
    ratio: float = 4.0,
    attack_ms: float = 10.0,
    release_ms: float = 100.0,
    makeup_gain_db: float = 0.0,
    apply_limiter: bool = True,
) -> dict[str, Any]:
    """
    Execute loudness mastering actions.

    Args:
        action: Action to perform (measure, normalize, limit, compress, full_master, get_status)
        buffer_name: Source audio buffer name
        output_buffer: Output buffer name for processed audio
        standard: Loudness standard (streaming, podcast, ebu_r128, film)
        target_lufs: Custom target LUFS value
        ceiling_db: Limiter ceiling in dBFS
        limiter_mode: Limiter mode (brickwall, soft_knee, lookahead)
        threshold_db: Compressor threshold
        ratio: Compression ratio
        attack_ms: Compressor attack time
        release_ms: Compressor release time
        makeup_gain_db: Makeup gain after compression
        apply_limiter: Apply limiter after normalization

    Returns:
        Result with success status and loudness measurements
    """
    if not LOUDNESS_AVAILABLE:
        return {
            "success": False,
            "error": "LoudnessMaster not available. Ensure cyntra.universe.loudness_master is importable.",
        }

    if not NUMPY_AVAILABLE:
        return {
            "success": False,
            "error": "NumPy not available. Install with: pip install numpy",
        }

    if action == "measure":
        if buffer_name is None:
            return {"success": False, "error": "buffer_name required for measure action"}
        return _measure(buffer_name)

    elif action == "normalize":
        if buffer_name is None:
            return {"success": False, "error": "buffer_name required for normalize action"}
        if output_buffer is None:
            return {"success": False, "error": "output_buffer required for normalize action"}
        return _normalize(
            buffer_name=buffer_name,
            output_buffer=output_buffer,
            standard=standard,
            target_lufs=target_lufs,
            apply_limiter=apply_limiter,
            ceiling_db=ceiling_db,
        )

    elif action == "limit":
        if buffer_name is None:
            return {"success": False, "error": "buffer_name required for limit action"}
        if output_buffer is None:
            return {"success": False, "error": "output_buffer required for limit action"}
        return _limit(
            buffer_name=buffer_name,
            output_buffer=output_buffer,
            ceiling_db=ceiling_db,
            mode=limiter_mode,
        )

    elif action == "compress":
        if buffer_name is None:
            return {"success": False, "error": "buffer_name required for compress action"}
        if output_buffer is None:
            return {"success": False, "error": "output_buffer required for compress action"}
        return _compress(
            buffer_name=buffer_name,
            output_buffer=output_buffer,
            threshold_db=threshold_db,
            ratio=ratio,
            attack_ms=attack_ms,
            release_ms=release_ms,
            makeup_gain_db=makeup_gain_db,
        )

    elif action == "full_master":
        if buffer_name is None:
            return {"success": False, "error": "buffer_name required for full_master action"}
        if output_buffer is None:
            return {"success": False, "error": "output_buffer required for full_master action"}
        return _full_master(
            buffer_name=buffer_name,
            output_buffer=output_buffer,
            standard=standard,
            target_lufs=target_lufs,
            ceiling_db=ceiling_db,
            threshold_db=threshold_db,
            ratio=ratio,
        )

    elif action == "get_status":
        return _get_status()

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: measure, normalize, limit, compress, full_master, get_status",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Loudness mastering")
    parser.add_argument(
        "action",
        choices=["measure", "normalize", "limit", "compress", "full_master", "get_status"],
        help="Action to perform",
    )
    parser.add_argument("--buffer-name", help="Source buffer name")
    parser.add_argument("--output-buffer", help="Output buffer name")
    parser.add_argument("--standard", default="streaming", help="Loudness standard")
    parser.add_argument("--target-lufs", type=float, help="Target LUFS")
    parser.add_argument("--ceiling-db", type=float, default=-1.0, help="Limiter ceiling")
    parser.add_argument("--limiter-mode", default="lookahead", help="Limiter mode")
    parser.add_argument("--threshold-db", type=float, default=-20.0, help="Compressor threshold")
    parser.add_argument("--ratio", type=float, default=4.0, help="Compression ratio")
    parser.add_argument("--attack-ms", type=float, default=10.0, help="Attack time")
    parser.add_argument("--release-ms", type=float, default=100.0, help="Release time")
    parser.add_argument("--output", "-o", help="Output file (default: stdout)")

    args = parser.parse_args()

    result = execute(
        action=args.action,
        buffer_name=args.buffer_name,
        output_buffer=args.output_buffer,
        standard=args.standard,
        target_lufs=args.target_lufs,
        ceiling_db=args.ceiling_db,
        limiter_mode=args.limiter_mode,
        threshold_db=args.threshold_db,
        ratio=args.ratio,
        attack_ms=args.attack_ms,
        release_ms=args.release_ms,
    )

    output = json.dumps(result, indent=2, default=str)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)

    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
