#!/usr/bin/env python3
"""
Audio Buffer Manager Skill - Core audio file I/O and buffer management.

Provides:
- Audio file loading/saving with format conversion
- In-memory buffer management
- Resampling, trimming, concatenation
- Buffer mixing with weights
- Metadata extraction
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

# Check for numpy
try:
    import numpy as np

    NUMPY_AVAILABLE = True
except ImportError:
    NUMPY_AVAILABLE = False
    np = None

# Check for soundfile
try:
    import soundfile as sf

    SOUNDFILE_AVAILABLE = True
except ImportError:
    SOUNDFILE_AVAILABLE = False
    sf = None

# Check for scipy for resampling
try:
    from scipy import signal

    SCIPY_AVAILABLE = True
except ImportError:
    SCIPY_AVAILABLE = False
    signal = None


@dataclass
class AudioBuffer:
    """Audio buffer with metadata."""

    id: str
    data: Any  # np.ndarray
    sample_rate: int
    channels: int
    source_path: Path | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    @property
    def duration_ms(self) -> int:
        """Duration in milliseconds."""
        if self.data is None:
            return 0
        return int(len(self.data) / self.sample_rate * 1000)

    @property
    def peak_amplitude(self) -> float:
        """Peak amplitude (0.0-1.0)."""
        if self.data is None or not NUMPY_AVAILABLE:
            return 0.0
        return float(np.max(np.abs(self.data)))

    @property
    def rms_amplitude(self) -> float:
        """RMS amplitude."""
        if self.data is None or not NUMPY_AVAILABLE:
            return 0.0
        return float(np.sqrt(np.mean(self.data**2)))

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            "buffer_id": self.id,
            "duration_ms": self.duration_ms,
            "sample_rate": self.sample_rate,
            "channels": self.channels,
            "peak_amplitude": self.peak_amplitude,
            "rms_amplitude": self.rms_amplitude,
            "source_path": str(self.source_path) if self.source_path else None,
            "metadata": self.metadata,
        }


# Global buffer storage
_buffers: dict[str, AudioBuffer] = {}


def get_buffer(buffer_id: str) -> AudioBuffer | None:
    """Get a buffer by ID."""
    return _buffers.get(buffer_id)


def store_buffer(buffer: AudioBuffer) -> None:
    """Store a buffer."""
    _buffers[buffer.id] = buffer


def remove_buffer(buffer_id: str) -> bool:
    """Remove a buffer."""
    if buffer_id in _buffers:
        del _buffers[buffer_id]
        return True
    return False


def _load(
    file_path: str,
    buffer_id: str | None = None,
    normalize: bool = False,
) -> dict[str, Any]:
    """Load an audio file into a buffer."""
    if not SOUNDFILE_AVAILABLE:
        return {"success": False, "error": "soundfile not installed. pip install soundfile"}

    path = Path(file_path)
    if not path.exists():
        return {"success": False, "error": f"File not found: {file_path}"}

    try:
        # Read audio file
        data, sample_rate = sf.read(str(path), dtype="float32")

        # Ensure 1D for mono
        if len(data.shape) == 1:
            channels = 1
        else:
            channels = data.shape[1]
            # Convert stereo to mono if needed (average channels)
            if channels > 1:
                data = np.mean(data, axis=1)
                channels = 1

        # Normalize if requested
        if normalize and NUMPY_AVAILABLE:
            peak = np.max(np.abs(data))
            if peak > 0:
                data = data / peak

        # Generate buffer ID if not provided
        if buffer_id is None:
            buffer_id = f"buffer_{path.stem}_{uuid.uuid4().hex[:8]}"

        # Extract metadata
        info = sf.info(str(path))
        metadata = {
            "format": info.format,
            "subtype": info.subtype,
            "frames": info.frames,
            "duration": info.duration,
        }

        # Create and store buffer
        buffer = AudioBuffer(
            id=buffer_id,
            data=data,
            sample_rate=sample_rate,
            channels=channels,
            source_path=path,
            metadata=metadata,
        )
        store_buffer(buffer)

        result = buffer.to_dict()
        result["success"] = True
        return result

    except Exception as e:
        return {"success": False, "error": f"Failed to load audio: {str(e)}"}


def _save(
    buffer_id: str,
    file_path: str,
    format: str = "wav",
    bit_depth: int = 24,
) -> dict[str, Any]:
    """Save a buffer to a file."""
    if not SOUNDFILE_AVAILABLE:
        return {"success": False, "error": "soundfile not installed. pip install soundfile"}

    buffer = get_buffer(buffer_id)
    if buffer is None:
        return {"success": False, "error": f"Buffer not found: {buffer_id}"}

    try:
        path = Path(file_path)
        path.parent.mkdir(parents=True, exist_ok=True)

        # Determine subtype based on bit depth
        subtypes = {
            16: "PCM_16",
            24: "PCM_24",
            32: "FLOAT",
        }
        subtype = subtypes.get(bit_depth, "PCM_24")

        sf.write(str(path), buffer.data, buffer.sample_rate, subtype=subtype)

        return {
            "success": True,
            "buffer_id": buffer_id,
            "output_path": str(path),
            "format": format,
            "bit_depth": bit_depth,
            "file_size_bytes": path.stat().st_size,
        }

    except Exception as e:
        return {"success": False, "error": f"Failed to save audio: {str(e)}"}


def _unload(buffer_id: str) -> dict[str, Any]:
    """Unload a buffer from memory."""
    if remove_buffer(buffer_id):
        return {"success": True, "buffer_id": buffer_id}
    return {"success": False, "error": f"Buffer not found: {buffer_id}"}


def _list() -> dict[str, Any]:
    """List all loaded buffers."""
    buffer_ids = list(_buffers.keys())
    buffer_info = [b.to_dict() for b in _buffers.values()]

    return {
        "success": True,
        "buffer_ids": buffer_ids,
        "buffer_count": len(buffer_ids),
        "buffers": buffer_info,
    }


def _get_info(buffer_id: str) -> dict[str, Any]:
    """Get detailed info about a buffer."""
    buffer = get_buffer(buffer_id)
    if buffer is None:
        return {"success": False, "error": f"Buffer not found: {buffer_id}"}

    result = buffer.to_dict()
    result["success"] = True
    return result


def _convert(
    file_path: str,
    output_path: str | None = None,
    format: str = "wav",
    bit_depth: int = 24,
    sample_rate: int | None = None,
) -> dict[str, Any]:
    """Convert audio file to different format/settings."""
    if not SOUNDFILE_AVAILABLE:
        return {"success": False, "error": "soundfile not installed. pip install soundfile"}

    path = Path(file_path)
    if not path.exists():
        return {"success": False, "error": f"File not found: {file_path}"}

    try:
        # Read source
        data, sr = sf.read(str(path), dtype="float32")

        # Resample if needed
        if sample_rate is not None and sample_rate != sr:
            if SCIPY_AVAILABLE:
                num_samples = int(len(data) * sample_rate / sr)
                data = signal.resample(data, num_samples)
                sr = sample_rate
            else:
                return {"success": False, "error": "scipy required for resampling"}

        # Determine output path
        if output_path is None:
            output_path = str(path.with_suffix(f".{format}"))

        out_path = Path(output_path)
        out_path.parent.mkdir(parents=True, exist_ok=True)

        # Save with new settings
        subtypes = {16: "PCM_16", 24: "PCM_24", 32: "FLOAT"}
        subtype = subtypes.get(bit_depth, "PCM_24")

        sf.write(str(out_path), data, sr, subtype=subtype)

        return {
            "success": True,
            "output_path": str(out_path),
            "format": format,
            "bit_depth": bit_depth,
            "sample_rate": sr,
            "file_size_bytes": out_path.stat().st_size,
        }

    except Exception as e:
        return {"success": False, "error": f"Conversion failed: {str(e)}"}


def _resample(
    buffer_id: str,
    sample_rate: int,
    output_buffer_id: str | None = None,
) -> dict[str, Any]:
    """Resample a buffer to a different sample rate."""
    if not SCIPY_AVAILABLE:
        return {"success": False, "error": "scipy required for resampling. pip install scipy"}

    buffer = get_buffer(buffer_id)
    if buffer is None:
        return {"success": False, "error": f"Buffer not found: {buffer_id}"}

    if sample_rate == buffer.sample_rate:
        return {
            "success": True,
            "buffer_id": buffer_id,
            "sample_rate": sample_rate,
            "message": "Sample rate unchanged",
        }

    try:
        # Calculate new number of samples
        num_samples = int(len(buffer.data) * sample_rate / buffer.sample_rate)
        resampled = signal.resample(buffer.data, num_samples)

        # Create new buffer or update existing
        out_id = output_buffer_id or f"{buffer_id}_resampled"
        new_buffer = AudioBuffer(
            id=out_id,
            data=resampled.astype(np.float32),
            sample_rate=sample_rate,
            channels=buffer.channels,
            source_path=buffer.source_path,
            metadata={**buffer.metadata, "original_sample_rate": buffer.sample_rate},
        )
        store_buffer(new_buffer)

        result = new_buffer.to_dict()
        result["success"] = True
        result["original_sample_rate"] = buffer.sample_rate
        return result

    except Exception as e:
        return {"success": False, "error": f"Resampling failed: {str(e)}"}


def _trim(
    buffer_id: str,
    start_ms: int | None = None,
    end_ms: int | None = None,
    output_buffer_id: str | None = None,
) -> dict[str, Any]:
    """Trim a buffer to specified time range."""
    buffer = get_buffer(buffer_id)
    if buffer is None:
        return {"success": False, "error": f"Buffer not found: {buffer_id}"}

    if not NUMPY_AVAILABLE:
        return {"success": False, "error": "numpy required for trimming"}

    try:
        # Calculate sample indices
        start_sample = 0
        if start_ms is not None:
            start_sample = int(start_ms * buffer.sample_rate / 1000)

        end_sample = len(buffer.data)
        if end_ms is not None:
            end_sample = int(end_ms * buffer.sample_rate / 1000)

        # Validate range
        if start_sample >= end_sample:
            return {"success": False, "error": "Invalid time range: start must be before end"}

        start_sample = max(0, start_sample)
        end_sample = min(len(buffer.data), end_sample)

        # Trim
        trimmed = buffer.data[start_sample:end_sample]

        # Create new buffer
        out_id = output_buffer_id or f"{buffer_id}_trimmed"
        new_buffer = AudioBuffer(
            id=out_id,
            data=trimmed,
            sample_rate=buffer.sample_rate,
            channels=buffer.channels,
            source_path=buffer.source_path,
            metadata={
                **buffer.metadata,
                "trim_start_ms": start_ms,
                "trim_end_ms": end_ms,
            },
        )
        store_buffer(new_buffer)

        result = new_buffer.to_dict()
        result["success"] = True
        return result

    except Exception as e:
        return {"success": False, "error": f"Trimming failed: {str(e)}"}


def _concatenate(
    buffer_ids: list[str],
    output_buffer_id: str | None = None,
) -> dict[str, Any]:
    """Concatenate multiple buffers sequentially."""
    if not buffer_ids:
        return {"success": False, "error": "buffer_ids required for concatenate"}

    if not NUMPY_AVAILABLE:
        return {"success": False, "error": "numpy required for concatenation"}

    try:
        buffers = []
        sample_rate = None

        for bid in buffer_ids:
            buf = get_buffer(bid)
            if buf is None:
                return {"success": False, "error": f"Buffer not found: {bid}"}

            # Check sample rate consistency
            if sample_rate is None:
                sample_rate = buf.sample_rate
            elif buf.sample_rate != sample_rate:
                return {
                    "success": False,
                    "error": f"Sample rate mismatch: {buf.sample_rate} vs {sample_rate}. Resample first.",
                }

            buffers.append(buf)

        # Concatenate
        concatenated = np.concatenate([b.data for b in buffers])

        # Create new buffer
        out_id = output_buffer_id or f"concat_{uuid.uuid4().hex[:8]}"
        new_buffer = AudioBuffer(
            id=out_id,
            data=concatenated,
            sample_rate=sample_rate,
            channels=buffers[0].channels,
            metadata={"source_buffers": buffer_ids},
        )
        store_buffer(new_buffer)

        result = new_buffer.to_dict()
        result["success"] = True
        return result

    except Exception as e:
        return {"success": False, "error": f"Concatenation failed: {str(e)}"}


def _mix(
    buffer_ids: list[str],
    mix_weights: list[float] | None = None,
    output_buffer_id: str | None = None,
    normalize: bool = True,
) -> dict[str, Any]:
    """Mix multiple buffers together with optional weights."""
    if not buffer_ids:
        return {"success": False, "error": "buffer_ids required for mix"}

    if not NUMPY_AVAILABLE:
        return {"success": False, "error": "numpy required for mixing"}

    try:
        buffers = []
        sample_rate = None

        for bid in buffer_ids:
            buf = get_buffer(bid)
            if buf is None:
                return {"success": False, "error": f"Buffer not found: {bid}"}

            if sample_rate is None:
                sample_rate = buf.sample_rate
            elif buf.sample_rate != sample_rate:
                return {
                    "success": False,
                    "error": f"Sample rate mismatch. Resample first.",
                }

            buffers.append(buf)

        # Default weights to 1.0
        if mix_weights is None:
            mix_weights = [1.0] * len(buffers)
        elif len(mix_weights) != len(buffers):
            return {"success": False, "error": "mix_weights length must match buffer_ids"}

        # Find max length and pad shorter buffers
        max_length = max(len(b.data) for b in buffers)
        padded = []
        for buf in buffers:
            if len(buf.data) < max_length:
                padding = np.zeros(max_length - len(buf.data), dtype=np.float32)
                padded.append(np.concatenate([buf.data, padding]))
            else:
                padded.append(buf.data)

        # Mix with weights
        mixed = np.zeros(max_length, dtype=np.float32)
        for data, weight in zip(padded, mix_weights):
            mixed += data * weight

        # Normalize if requested
        if normalize:
            peak = np.max(np.abs(mixed))
            if peak > 1.0:
                mixed = mixed / peak

        # Create new buffer
        out_id = output_buffer_id or f"mix_{uuid.uuid4().hex[:8]}"
        new_buffer = AudioBuffer(
            id=out_id,
            data=mixed,
            sample_rate=sample_rate,
            channels=1,  # Mix is mono
            metadata={
                "source_buffers": buffer_ids,
                "mix_weights": mix_weights,
                "normalized": normalize,
            },
        )
        store_buffer(new_buffer)

        result = new_buffer.to_dict()
        result["success"] = True
        return result

    except Exception as e:
        return {"success": False, "error": f"Mixing failed: {str(e)}"}


def execute(
    action: str,
    buffer_id: str | None = None,
    file_path: str | None = None,
    format: str = "wav",
    sample_rate: int = 48000,
    channels: int | None = None,
    bit_depth: int = 24,
    start_ms: int | None = None,
    end_ms: int | None = None,
    buffer_ids: list[str] | None = None,
    mix_weights: list[float] | None = None,
    normalize: bool = False,
    streaming: bool = False,
    output_path: str | None = None,
    output_buffer_id: str | None = None,
) -> dict[str, Any]:
    """
    Execute audio buffer manager actions.

    Args:
        action: Action to perform
        buffer_id: Buffer identifier
        file_path: Path to audio file
        format: Audio format (wav, flac, mp3, ogg, aiff)
        sample_rate: Target sample rate
        channels: Number of channels
        bit_depth: Bit depth (16, 24, 32)
        start_ms: Start time for trim
        end_ms: End time for trim
        buffer_ids: Buffer IDs for concatenate/mix
        mix_weights: Volume weights for mix
        normalize: Normalize audio
        streaming: Use streaming mode (not implemented)
        output_path: Output file path
        output_buffer_id: ID for output buffer

    Returns:
        Result with success status and buffer info
    """
    if not NUMPY_AVAILABLE:
        return {"success": False, "error": "numpy not available. pip install numpy"}

    if action == "load":
        if file_path is None:
            return {"success": False, "error": "file_path required for load action"}
        return _load(file_path, buffer_id, normalize)

    elif action == "save":
        if buffer_id is None:
            return {"success": False, "error": "buffer_id required for save action"}
        if file_path is None and output_path is None:
            return {"success": False, "error": "file_path or output_path required for save action"}
        return _save(buffer_id, output_path or file_path, format, bit_depth)

    elif action == "unload":
        if buffer_id is None:
            return {"success": False, "error": "buffer_id required for unload action"}
        return _unload(buffer_id)

    elif action == "list":
        return _list()

    elif action == "get_info":
        if buffer_id is None:
            return {"success": False, "error": "buffer_id required for get_info action"}
        return _get_info(buffer_id)

    elif action == "convert":
        if file_path is None:
            return {"success": False, "error": "file_path required for convert action"}
        return _convert(file_path, output_path, format, bit_depth, sample_rate)

    elif action == "resample":
        if buffer_id is None:
            return {"success": False, "error": "buffer_id required for resample action"}
        return _resample(buffer_id, sample_rate, output_buffer_id)

    elif action == "trim":
        if buffer_id is None:
            return {"success": False, "error": "buffer_id required for trim action"}
        return _trim(buffer_id, start_ms, end_ms, output_buffer_id)

    elif action == "concatenate":
        if buffer_ids is None:
            return {"success": False, "error": "buffer_ids required for concatenate action"}
        return _concatenate(buffer_ids, output_buffer_id or buffer_id)

    elif action == "mix":
        if buffer_ids is None:
            return {"success": False, "error": "buffer_ids required for mix action"}
        return _mix(buffer_ids, mix_weights, output_buffer_id or buffer_id, normalize)

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: load, save, unload, list, get_info, convert, resample, trim, concatenate, mix",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Audio buffer manager")
    parser.add_argument(
        "action",
        choices=["load", "save", "unload", "list", "get_info", "convert", "resample", "trim", "concatenate", "mix"],
        help="Action to perform",
    )
    parser.add_argument("--buffer-id", help="Buffer identifier")
    parser.add_argument("--file-path", help="Path to audio file")
    parser.add_argument("--output-path", help="Output file path")
    parser.add_argument("--output-buffer-id", help="Output buffer ID")
    parser.add_argument("--format", default="wav", help="Audio format")
    parser.add_argument("--sample-rate", type=int, default=48000, help="Sample rate")
    parser.add_argument("--bit-depth", type=int, default=24, help="Bit depth")
    parser.add_argument("--start-ms", type=int, help="Start time (ms)")
    parser.add_argument("--end-ms", type=int, help="End time (ms)")
    parser.add_argument("--buffer-ids", help="Buffer IDs as JSON array")
    parser.add_argument("--mix-weights", help="Mix weights as JSON array")
    parser.add_argument("--normalize", action="store_true", help="Normalize audio")
    parser.add_argument("--output", "-o", help="Output file (default: stdout)")

    args = parser.parse_args()

    buffer_ids = json.loads(args.buffer_ids) if args.buffer_ids else None
    mix_weights = json.loads(args.mix_weights) if args.mix_weights else None

    result = execute(
        action=args.action,
        buffer_id=args.buffer_id,
        file_path=args.file_path,
        output_path=args.output_path,
        output_buffer_id=args.output_buffer_id,
        format=args.format,
        sample_rate=args.sample_rate,
        bit_depth=args.bit_depth,
        start_ms=args.start_ms,
        end_ms=args.end_ms,
        buffer_ids=buffer_ids,
        mix_weights=mix_weights,
        normalize=args.normalize,
    )

    output = json.dumps(result, indent=2, default=str)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)

    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
