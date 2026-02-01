#!/usr/bin/env python3
"""
Procedural SFX Generator Skill - Real-time procedural sound synthesis.

Provides:
- Footsteps, impacts, whooshes
- Ambient soundscapes
- UI sounds
- Magic spells, explosions
- Creature vocalizations
- Environmental sounds (water, fire, wind)
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import uuid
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

# Check for Pyo synthesis
try:
    from cyntra.eval.universe.pyo_synthesis import (
        SynthesizerPatch,
        render_sfx,
    )

    PYO_SYNTHESIS_AVAILABLE = True
except ImportError:
    PYO_SYNTHESIS_AVAILABLE = False


# =============================================================================
# SFX Synthesis Implementations (Fallback without Pyo)
# =============================================================================


def _generate_noise(duration_samples: int, seed: int | None = None) -> np.ndarray:
    """Generate white noise."""
    rng = np.random.default_rng(seed)
    return rng.uniform(-1, 1, duration_samples).astype(np.float32)


def _apply_envelope(audio: np.ndarray, attack_ms: float, decay_ms: float, sample_rate: int) -> np.ndarray:
    """Apply attack-decay envelope."""
    attack_samples = int(attack_ms * sample_rate / 1000)
    decay_samples = int(decay_ms * sample_rate / 1000)

    envelope = np.ones(len(audio), dtype=np.float32)

    # Attack
    if attack_samples > 0:
        envelope[:attack_samples] = np.linspace(0, 1, attack_samples)

    # Decay
    if decay_samples > 0 and decay_samples < len(audio):
        decay_start = len(audio) - decay_samples
        envelope[decay_start:] = np.linspace(1, 0, decay_samples)

    return audio * envelope


def _lowpass_filter(audio: np.ndarray, cutoff: float, sample_rate: int) -> np.ndarray:
    """Simple IIR lowpass filter."""
    rc = 1.0 / (2 * np.pi * cutoff)
    dt = 1.0 / sample_rate
    alpha = dt / (rc + dt)

    filtered = np.zeros_like(audio)
    filtered[0] = audio[0]
    for i in range(1, len(audio)):
        filtered[i] = filtered[i - 1] + alpha * (audio[i] - filtered[i - 1])

    return filtered


def _highpass_filter(audio: np.ndarray, cutoff: float, sample_rate: int) -> np.ndarray:
    """Simple IIR highpass filter."""
    rc = 1.0 / (2 * np.pi * cutoff)
    dt = 1.0 / sample_rate
    alpha = rc / (rc + dt)

    filtered = np.zeros_like(audio)
    filtered[0] = audio[0]
    for i in range(1, len(audio)):
        filtered[i] = alpha * (filtered[i - 1] + audio[i] - audio[i - 1])

    return filtered


def _generate_footstep(
    surface_type: str,
    intensity: float,
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate footstep sound based on surface type."""
    rng = np.random.default_rng(seed)
    duration_samples = int(duration_ms * sample_rate / 1000)

    # Surface parameters
    surface_params = {
        "concrete": {"cutoff": 3000, "attack": 2, "decay": 50, "crunch": 0.2},
        "grass": {"cutoff": 1500, "attack": 5, "decay": 80, "crunch": 0.5},
        "gravel": {"cutoff": 5000, "attack": 1, "decay": 40, "crunch": 0.8},
        "wood": {"cutoff": 2000, "attack": 3, "decay": 60, "crunch": 0.3},
        "metal": {"cutoff": 6000, "attack": 1, "decay": 100, "crunch": 0.1},
        "carpet": {"cutoff": 1000, "attack": 10, "decay": 100, "crunch": 0.1},
        "sand": {"cutoff": 800, "attack": 15, "decay": 120, "crunch": 0.6},
        "snow": {"cutoff": 600, "attack": 20, "decay": 150, "crunch": 0.7},
        "water": {"cutoff": 2500, "attack": 5, "decay": 60, "crunch": 0.4},
        "mud": {"cutoff": 1200, "attack": 10, "decay": 100, "crunch": 0.5},
    }

    params = surface_params.get(surface_type, surface_params["concrete"])

    # Generate noise burst
    noise = _generate_noise(duration_samples, seed)

    # Add crunch (randomized bursts)
    if params["crunch"] > 0:
        crunch_count = int(50 * params["crunch"])
        for _ in range(crunch_count):
            pos = rng.integers(0, duration_samples // 2)
            burst_len = rng.integers(10, 50)
            if pos + burst_len < duration_samples:
                noise[pos : pos + burst_len] *= 1 + rng.uniform(0.5, 2)

    # Filter
    audio = _lowpass_filter(noise, params["cutoff"], sample_rate)

    # Apply envelope
    audio = _apply_envelope(audio, params["attack"], params["decay"], sample_rate)

    # Apply intensity
    audio *= intensity * 0.8

    # Normalize
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.9

    return audio.astype(np.float32)


def _generate_impact(
    surface_type: str,
    intensity: float,
    size: float,
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate impact/hit sound."""
    rng = np.random.default_rng(seed)
    duration_samples = int(duration_ms * sample_rate / 1000)

    # Base frequency based on size (larger = lower)
    base_freq = 50 + (1 - size) * 200

    # Generate pitched transient
    t = np.linspace(0, duration_ms / 1000, duration_samples, dtype=np.float32)
    transient = np.sin(2 * np.pi * base_freq * t * np.exp(-t * 20))

    # Add noise component
    noise = _generate_noise(duration_samples, seed)
    noise = _lowpass_filter(noise, 2000 + intensity * 4000, sample_rate)

    # Mix
    audio = transient * 0.6 + noise * 0.4 * intensity

    # Apply envelope
    audio = _apply_envelope(audio, 1, duration_ms * 0.5, sample_rate)

    # Normalize
    audio *= intensity * 0.9
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.9

    return audio.astype(np.float32)


def _generate_whoosh(
    intensity: float,
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate whoosh/swish sound."""
    rng = np.random.default_rng(seed)
    duration_samples = int(duration_ms * sample_rate / 1000)

    # Generate filtered noise
    noise = _generate_noise(duration_samples, seed)

    # Sweeping filter
    audio = np.zeros(duration_samples, dtype=np.float32)
    for i in range(duration_samples):
        # Sweep cutoff from low to high back to low
        t = i / duration_samples
        cutoff = 500 + 4000 * np.sin(np.pi * t) * intensity
        # Approximation: just modulate the noise
        audio[i] = noise[i] * np.sin(np.pi * t)

    # Bandpass effect
    audio = _highpass_filter(audio, 200, sample_rate)
    audio = _lowpass_filter(audio, 5000 * intensity + 1000, sample_rate)

    # Envelope
    audio = _apply_envelope(audio, 10, duration_ms * 0.3, sample_rate)

    # Normalize
    audio *= intensity * 0.9
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.9

    return audio.astype(np.float32)


def _generate_ui_click(
    intensity: float,
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate UI click sound."""
    duration_samples = int(duration_ms * sample_rate / 1000)

    # Short pitched click
    freq = 1200 + intensity * 800
    t = np.linspace(0, duration_ms / 1000, duration_samples, dtype=np.float32)

    audio = np.sin(2 * np.pi * freq * t) * 0.5
    audio += np.sin(2 * np.pi * freq * 2 * t) * 0.3  # Harmonic

    # Very fast envelope
    audio = _apply_envelope(audio, 0.5, duration_ms * 0.7, sample_rate)

    audio *= intensity * 0.8
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.8

    return audio.astype(np.float32)


def _generate_ambience(
    layers: list[str],
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate ambient soundscape."""
    rng = np.random.default_rng(seed)
    duration_samples = int(duration_ms * sample_rate / 1000)

    audio = np.zeros(duration_samples, dtype=np.float32)

    layer_generators = {
        "wind_light": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 300, sample_rate) * 0.1,
        "wind_strong": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 600, sample_rate) * 0.2,
        "birds": lambda: _generate_birds(duration_samples, sample_rate, rng),
        "birds_forest": lambda: _generate_birds(duration_samples, sample_rate, rng),
        "leaves_rustle": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 2000, sample_rate) * 0.05,
        "distant_stream": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 1500, sample_rate) * 0.08,
        "distant_water": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 1500, sample_rate) * 0.08,
        "insects": lambda: _generate_insects(duration_samples, sample_rate, rng),
        "drips": lambda: _generate_drips(duration_samples, sample_rate, rng),
        "echo": lambda: np.zeros(duration_samples, dtype=np.float32),  # Placeholder
        "chains": lambda: np.zeros(duration_samples, dtype=np.float32),  # Placeholder
        "distant_rumble": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 100, sample_rate) * 0.1,
        "torches": lambda: _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 500, sample_rate) * 0.05,
    }

    for layer in layers:
        if layer in layer_generators:
            audio += layer_generators[layer]()
        else:
            # Generic noise layer
            audio += _lowpass_filter(_generate_noise(duration_samples, rng.integers(0, 10000)), 500, sample_rate) * 0.05

    # Normalize
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.8

    return audio.astype(np.float32)


def _generate_birds(duration_samples: int, sample_rate: int, rng: Any) -> np.ndarray:
    """Generate bird sounds."""
    audio = np.zeros(duration_samples, dtype=np.float32)

    # Sparse chirps
    num_chirps = max(1, duration_samples // (sample_rate * 2))  # ~1 chirp every 2 seconds

    for _ in range(num_chirps):
        chirp_pos = rng.integers(0, duration_samples - sample_rate // 4)
        chirp_dur = rng.integers(sample_rate // 20, sample_rate // 5)

        freq = rng.uniform(2000, 4000)
        t = np.linspace(0, chirp_dur / sample_rate, chirp_dur)
        chirp = np.sin(2 * np.pi * freq * t * (1 + 0.5 * np.sin(50 * t)))  # Vibrato
        chirp *= np.exp(-t * 30)  # Decay

        end_pos = min(chirp_pos + chirp_dur, duration_samples)
        audio[chirp_pos:end_pos] += chirp[: end_pos - chirp_pos] * 0.3

    return audio


def _generate_insects(duration_samples: int, sample_rate: int, rng: Any) -> np.ndarray:
    """Generate insect sounds (crickets, cicadas)."""
    audio = np.zeros(duration_samples, dtype=np.float32)

    # Continuous chirping
    t = np.linspace(0, duration_samples / sample_rate, duration_samples)
    chirp_freq = rng.uniform(4000, 6000)

    # Amplitude modulation at chirp rate
    chirp_rate = rng.uniform(8, 15)  # Hz
    am = 0.5 + 0.5 * np.sin(2 * np.pi * chirp_rate * t)

    audio = np.sin(2 * np.pi * chirp_freq * t) * am * 0.05

    return audio.astype(np.float32)


def _generate_drips(duration_samples: int, sample_rate: int, rng: Any) -> np.ndarray:
    """Generate water drip sounds."""
    audio = np.zeros(duration_samples, dtype=np.float32)

    # Random drips
    num_drips = max(1, duration_samples // (sample_rate * 3))

    for _ in range(num_drips):
        drip_pos = rng.integers(0, duration_samples - sample_rate // 10)
        drip_dur = int(sample_rate * 0.05)

        freq = rng.uniform(800, 1500)
        t = np.linspace(0, drip_dur / sample_rate, drip_dur)
        drip = np.sin(2 * np.pi * freq * t) * np.exp(-t * 50)

        end_pos = min(drip_pos + drip_dur, duration_samples)
        audio[drip_pos:end_pos] += drip[: end_pos - drip_pos] * 0.2

    return audio


def _generate_magic_spell(
    magic_element: str,
    intensity: float,
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate magic spell sound."""
    rng = np.random.default_rng(seed)
    duration_samples = int(duration_ms * sample_rate / 1000)

    element_params = {
        "fire": {"base_freq": 150, "noise_mix": 0.7, "cutoff": 3000, "mod_freq": 8},
        "ice": {"base_freq": 800, "noise_mix": 0.4, "cutoff": 6000, "mod_freq": 20},
        "lightning": {"base_freq": 50, "noise_mix": 0.9, "cutoff": 8000, "mod_freq": 50},
        "arcane": {"base_freq": 400, "noise_mix": 0.3, "cutoff": 4000, "mod_freq": 5},
        "nature": {"base_freq": 200, "noise_mix": 0.5, "cutoff": 2000, "mod_freq": 3},
        "dark": {"base_freq": 80, "noise_mix": 0.6, "cutoff": 1000, "mod_freq": 2},
        "light": {"base_freq": 600, "noise_mix": 0.2, "cutoff": 8000, "mod_freq": 15},
    }

    params = element_params.get(magic_element, element_params["arcane"])

    t = np.linspace(0, duration_ms / 1000, duration_samples, dtype=np.float32)

    # Tonal component with frequency sweep
    freq_sweep = params["base_freq"] * (1 + 0.5 * t / (duration_ms / 1000))
    tonal = np.sin(2 * np.pi * freq_sweep * t)

    # Modulation
    mod = 1 + 0.5 * np.sin(2 * np.pi * params["mod_freq"] * t)
    tonal *= mod

    # Noise component
    noise = _generate_noise(duration_samples, seed)
    noise = _lowpass_filter(noise, params["cutoff"], sample_rate)

    # Mix
    audio = tonal * (1 - params["noise_mix"]) + noise * params["noise_mix"]

    # Envelope with buildup
    env = np.ones(duration_samples, dtype=np.float32)
    attack = duration_samples // 4
    decay = duration_samples // 2
    env[:attack] = np.linspace(0, 1, attack) ** 2  # Smooth attack
    env[-decay:] = np.linspace(1, 0, decay)

    audio *= env * intensity * 0.9

    # Normalize
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.9

    return audio.astype(np.float32)


def _generate_explosion(
    intensity: float,
    size: float,
    duration_ms: int,
    sample_rate: int,
    seed: int | None = None,
) -> np.ndarray:
    """Generate explosion sound."""
    rng = np.random.default_rng(seed)
    duration_samples = int(duration_ms * sample_rate / 1000)

    # Low boom
    base_freq = 30 + (1 - size) * 50
    t = np.linspace(0, duration_ms / 1000, duration_samples, dtype=np.float32)

    boom = np.sin(2 * np.pi * base_freq * t) * np.exp(-t * 5)

    # Noise burst
    noise = _generate_noise(duration_samples, seed)
    noise = _lowpass_filter(noise, 500 + 3000 * intensity, sample_rate)
    noise *= np.exp(-t * 8)

    # Crackle (high frequency)
    crackle = _generate_noise(duration_samples, seed + 1 if seed else None)
    crackle = _highpass_filter(crackle, 2000, sample_rate)
    crackle *= np.exp(-t * 15)

    # Mix
    audio = boom * 0.5 + noise * 0.4 + crackle * 0.2 * intensity

    # Envelope
    audio = _apply_envelope(audio, 2, duration_ms * 0.6, sample_rate)

    audio *= intensity * 0.9
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.9

    return audio.astype(np.float32)


# =============================================================================
# Main Functions
# =============================================================================


def _generate_sfx(
    sfx_type: str,
    output_path: str | None = None,
    surface_type: str = "concrete",
    intensity: float = 0.5,
    size: float = 0.5,
    duration_ms: int = 500,
    pitch_variation: float = 2.0,
    seed: int | None = None,
    sample_rate: int = 48000,
    ambience_layers: list[str] | None = None,
    magic_element: str = "arcane",
    reverb_amount: float = 0.0,
) -> dict[str, Any]:
    """Generate a single sound effect."""
    if not NUMPY_AVAILABLE:
        return {"success": False, "error": "numpy not available. pip install numpy"}

    # Apply pitch variation to seed for variation
    if seed is not None:
        effective_seed = seed
    else:
        effective_seed = random.randint(0, 2**31)

    try:
        # Generate based on type
        if sfx_type == "footstep":
            audio = _generate_footstep(surface_type, intensity, duration_ms, sample_rate, effective_seed)
        elif sfx_type == "impact":
            audio = _generate_impact(surface_type, intensity, size, duration_ms, sample_rate, effective_seed)
        elif sfx_type == "whoosh":
            audio = _generate_whoosh(intensity, duration_ms, sample_rate, effective_seed)
        elif sfx_type == "ambience":
            layers = ambience_layers or ["wind_light"]
            audio = _generate_ambience(layers, duration_ms, sample_rate, effective_seed)
        elif sfx_type in ["ui_click", "ui_hover"]:
            audio = _generate_ui_click(intensity, duration_ms, sample_rate, effective_seed)
        elif sfx_type == "explosion":
            audio = _generate_explosion(intensity, size, duration_ms, sample_rate, effective_seed)
        elif sfx_type == "magic_spell":
            audio = _generate_magic_spell(magic_element, intensity, duration_ms, sample_rate, effective_seed)
        elif sfx_type in ["water", "fire", "wind", "electric"]:
            # Use ambience generator with single layer
            audio = _generate_ambience([sfx_type], duration_ms, sample_rate, effective_seed)
        elif sfx_type in ["creature_vocalization", "mechanical"]:
            # Generic noise-based
            audio = _generate_noise(int(duration_ms * sample_rate / 1000), effective_seed)
            audio = _lowpass_filter(audio, 2000, sample_rate)
            audio = _apply_envelope(audio, 20, duration_ms * 0.5, sample_rate)
        else:
            return {"success": False, "error": f"Unknown SFX type: {sfx_type}"}

        # Calculate stats
        peak_amplitude = float(np.max(np.abs(audio)))
        actual_duration_ms = int(len(audio) / sample_rate * 1000)

        # Save if output path provided
        if output_path and SOUNDFILE_AVAILABLE:
            path = Path(output_path)
            path.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(path), audio, sample_rate)

        result = {
            "success": True,
            "sfx_type": sfx_type,
            "duration_ms": actual_duration_ms,
            "peak_amplitude": round(peak_amplitude, 4),
            "sample_rate": sample_rate,
            "synthesis_params": {
                "surface_type": surface_type if sfx_type in ["footstep", "impact"] else None,
                "intensity": intensity,
                "size": size,
                "seed": effective_seed,
                "magic_element": magic_element if sfx_type == "magic_spell" else None,
            },
        }

        if output_path:
            result["output_path"] = str(output_path)

        return result

    except Exception as e:
        return {"success": False, "error": f"SFX generation failed: {str(e)}"}


def _batch_generate(
    sfx_type: str,
    output_path: str,
    variation_count: int = 5,
    **kwargs: Any,
) -> dict[str, Any]:
    """Generate multiple variations of a sound effect."""
    output_dir = Path(output_path)
    output_dir.mkdir(parents=True, exist_ok=True)

    output_paths = []
    base_seed = kwargs.get("seed", random.randint(0, 2**31))

    for i in range(variation_count):
        variation_path = output_dir / f"{sfx_type}_{i + 1:03d}.wav"
        kwargs["seed"] = base_seed + i
        kwargs["output_path"] = str(variation_path)

        result = _generate_sfx(sfx_type=sfx_type, **kwargs)
        if result.get("success"):
            output_paths.append(str(variation_path))

    return {
        "success": True,
        "sfx_type": sfx_type,
        "variation_count": len(output_paths),
        "output_paths": output_paths,
        "output_dir": str(output_dir),
    }


def execute(
    action: str,
    sfx_type: str,
    output_path: str | None = None,
    surface_type: str = "concrete",
    intensity: float = 0.5,
    size: float = 0.5,
    duration_ms: int = 500,
    pitch_variation: float = 2.0,
    seed: int | None = None,
    sample_rate: int = 48000,
    bit_depth: int = 24,
    variation_count: int = 5,
    ambience_layers: list[str] | None = None,
    reverb_amount: float = 0.0,
    magic_element: str = "arcane",
) -> dict[str, Any]:
    """
    Execute procedural SFX generator actions.

    Args:
        action: Action to perform (generate, preview, batch_generate, create_variation)
        sfx_type: Type of sound effect
        output_path: Path for output WAV file
        surface_type: Surface material (for footsteps/impacts)
        intensity: Effect intensity 0.0-1.0
        size: Perceived object size 0.0-1.0
        duration_ms: Target duration in milliseconds
        pitch_variation: Pitch randomization range in semitones
        seed: Random seed for reproducibility
        sample_rate: Output sample rate
        bit_depth: Output bit depth
        variation_count: Number of variations (for batch_generate)
        ambience_layers: Layers for ambience
        reverb_amount: Reverb wet/dry mix 0.0-1.0
        magic_element: Element type for magic spells

    Returns:
        Result with success status and generated audio info
    """
    if not NUMPY_AVAILABLE:
        return {"success": False, "error": "numpy not available. pip install numpy"}

    if action in ["generate", "preview"]:
        return _generate_sfx(
            sfx_type=sfx_type,
            output_path=output_path if action == "generate" else None,
            surface_type=surface_type,
            intensity=intensity,
            size=size,
            duration_ms=duration_ms,
            pitch_variation=pitch_variation,
            seed=seed,
            sample_rate=sample_rate,
            ambience_layers=ambience_layers,
            magic_element=magic_element,
            reverb_amount=reverb_amount,
        )

    elif action == "batch_generate":
        if output_path is None:
            return {"success": False, "error": "output_path required for batch_generate action"}
        return _batch_generate(
            sfx_type=sfx_type,
            output_path=output_path,
            variation_count=variation_count,
            surface_type=surface_type,
            intensity=intensity,
            size=size,
            duration_ms=duration_ms,
            pitch_variation=pitch_variation,
            seed=seed,
            sample_rate=sample_rate,
            ambience_layers=ambience_layers,
            magic_element=magic_element,
            reverb_amount=reverb_amount,
        )

    elif action == "create_variation":
        # Similar to generate but with random seed offset
        base_seed = seed or random.randint(0, 2**31)
        return _generate_sfx(
            sfx_type=sfx_type,
            output_path=output_path,
            surface_type=surface_type,
            intensity=intensity,
            size=size,
            duration_ms=duration_ms,
            pitch_variation=pitch_variation,
            seed=base_seed + random.randint(1, 1000),
            sample_rate=sample_rate,
            ambience_layers=ambience_layers,
            magic_element=magic_element,
            reverb_amount=reverb_amount,
        )

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: generate, preview, batch_generate, create_variation",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Procedural SFX generator")
    parser.add_argument(
        "action",
        choices=["generate", "preview", "batch_generate", "create_variation"],
        help="Action to perform",
    )
    parser.add_argument("--sfx-type", required=True, help="SFX type")
    parser.add_argument("--output-path", help="Output file path")
    parser.add_argument("--surface-type", default="concrete", help="Surface type")
    parser.add_argument("--intensity", type=float, default=0.5, help="Intensity")
    parser.add_argument("--size", type=float, default=0.5, help="Size")
    parser.add_argument("--duration-ms", type=int, default=500, help="Duration ms")
    parser.add_argument("--seed", type=int, help="Random seed")
    parser.add_argument("--sample-rate", type=int, default=48000, help="Sample rate")
    parser.add_argument("--variation-count", type=int, default=5, help="Variations")
    parser.add_argument("--ambience-layers", help="Ambience layers as JSON array")
    parser.add_argument("--magic-element", default="arcane", help="Magic element")
    parser.add_argument("--output", "-o", help="Output file (default: stdout)")

    args = parser.parse_args()

    ambience_layers = json.loads(args.ambience_layers) if args.ambience_layers else None

    result = execute(
        action=args.action,
        sfx_type=args.sfx_type,
        output_path=args.output_path,
        surface_type=args.surface_type,
        intensity=args.intensity,
        size=args.size,
        duration_ms=args.duration_ms,
        seed=args.seed,
        sample_rate=args.sample_rate,
        variation_count=args.variation_count,
        ambience_layers=ambience_layers,
        magic_element=args.magic_element,
    )

    output = json.dumps(result, indent=2, default=str)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)

    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
