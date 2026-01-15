#!/usr/bin/env python3
"""
Music Generator Skill - AI-powered music generation.

Supports multiple providers:
- MusicGen (Meta AudioCraft) - Local generation, open source
- Suno - Cloud API, high-quality full productions
- Replicate - Cloud fallback for GPU-limited environments
- Procedural - Fallback when no AI models available

Features:
- Full track generation from text prompts
- Stem separation for adaptive music
- Loop-compatible generation
- Track extension/continuation
- Style variations
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

# Try importing dependencies
try:
    import soundfile as sf

    SOUNDFILE_AVAILABLE = True
except ImportError:
    SOUNDFILE_AVAILABLE = False

try:
    from audiocraft.models import MusicGen
    from audiocraft.data.audio import audio_write

    MUSICGEN_AVAILABLE = True
except ImportError:
    MUSICGEN_AVAILABLE = False

try:
    import replicate

    REPLICATE_AVAILABLE = True
except ImportError:
    REPLICATE_AVAILABLE = False


# =============================================================================
# Data Structures
# =============================================================================


@dataclass
class MusicGenerationConfig:
    """Configuration for music generation."""

    prompt: str
    duration_seconds: float = 30.0
    style: str = "ambient"
    mood: str = "neutral"
    tempo_bpm: int | None = None
    key: str | None = None
    loop_compatible: bool = False
    guidance_scale: float = 3.0
    top_k: int = 250
    seed: int | None = None


@dataclass
class GenerationResult:
    """Result from music generation."""

    success: bool
    output_path: Path | None = None
    duration_seconds: float = 0.0
    provider: str = ""
    prompt_used: str = ""
    detected_bpm: float | None = None
    detected_key: str | None = None
    loop_point_ms: int | None = None
    credits_used: int = 0
    generation_params: dict[str, Any] = field(default_factory=dict)
    error: str | None = None


# =============================================================================
# Style Presets
# =============================================================================

STYLE_PRESETS = {
    "ambient": {
        "keywords": ["atmospheric", "pad", "texture", "slow", "evolving"],
        "instruments": ["synth pad", "strings", "piano", "choir"],
        "tempo_range": (60, 90),
        "characteristics": "Slow, evolving textures with subtle movement",
    },
    "orchestral": {
        "keywords": ["orchestra", "symphonic", "epic", "cinematic"],
        "instruments": ["strings", "brass", "woodwinds", "percussion", "choir"],
        "tempo_range": (80, 140),
        "characteristics": "Full orchestral sound with dynamic range",
    },
    "electronic": {
        "keywords": ["electronic", "synth", "beats", "bass", "modern"],
        "instruments": ["synthesizer", "drum machine", "bass synth"],
        "tempo_range": (100, 150),
        "characteristics": "Synthesized sounds with electronic beats",
    },
    "rock": {
        "keywords": ["rock", "guitar", "drums", "bass", "energy"],
        "instruments": ["electric guitar", "bass guitar", "drums"],
        "tempo_range": (100, 140),
        "characteristics": "Guitar-driven with driving rhythm section",
    },
    "jazz": {
        "keywords": ["jazz", "swing", "improvisation", "sophisticated"],
        "instruments": ["piano", "double bass", "drums", "saxophone", "trumpet"],
        "tempo_range": (80, 180),
        "characteristics": "Sophisticated harmonies with swing feel",
    },
    "folk": {
        "keywords": ["folk", "acoustic", "traditional", "organic"],
        "instruments": ["acoustic guitar", "violin", "flute", "mandolin"],
        "tempo_range": (80, 130),
        "characteristics": "Acoustic instruments with natural sound",
    },
    "cinematic": {
        "keywords": ["cinematic", "film score", "dramatic", "emotional"],
        "instruments": ["orchestra", "piano", "choir", "percussion"],
        "tempo_range": (60, 140),
        "characteristics": "Dramatic, emotional, supporting narrative",
    },
    "chiptune": {
        "keywords": ["8-bit", "chiptune", "retro", "videogame", "pixel"],
        "instruments": ["square wave", "triangle wave", "noise channel"],
        "tempo_range": (100, 160),
        "characteristics": "Retro 8-bit sound with limited channels",
    },
    "lo-fi": {
        "keywords": ["lo-fi", "chill", "relaxing", "hip-hop", "study"],
        "instruments": ["piano", "guitar", "drums", "vinyl crackle"],
        "tempo_range": (70, 95),
        "characteristics": "Relaxed beats with vinyl warmth",
    },
    "epic": {
        "keywords": ["epic", "heroic", "powerful", "triumphant", "massive"],
        "instruments": ["orchestra", "choir", "percussion", "brass"],
        "tempo_range": (100, 160),
        "characteristics": "Powerful, triumphant, larger-than-life",
    },
    "horror": {
        "keywords": ["horror", "scary", "tension", "dark", "unsettling"],
        "instruments": ["strings", "piano", "sound design", "drone"],
        "tempo_range": (40, 100),
        "characteristics": "Dark, unsettling atmosphere with tension",
    },
    "fantasy": {
        "keywords": ["fantasy", "magical", "mystical", "enchanted"],
        "instruments": ["harp", "flute", "strings", "bells", "choir"],
        "tempo_range": (70, 120),
        "characteristics": "Magical, otherworldly atmosphere",
    },
}

MOOD_MODIFIERS = {
    "happy": ["uplifting", "bright", "joyful", "major key"],
    "sad": ["melancholic", "somber", "minor key", "slow"],
    "tense": ["suspenseful", "building tension", "dissonant", "urgent"],
    "peaceful": ["calm", "serene", "gentle", "relaxing"],
    "energetic": ["high energy", "driving", "powerful", "fast"],
    "mysterious": ["enigmatic", "ethereal", "haunting", "ambient"],
    "triumphant": ["victorious", "heroic", "climactic", "fanfare"],
    "melancholic": ["bittersweet", "nostalgic", "wistful", "emotional"],
    "aggressive": ["intense", "heavy", "distorted", "powerful"],
    "dreamy": ["ethereal", "floating", "ambient", "reverb"],
}


# =============================================================================
# Provider Implementations
# =============================================================================

# Global model instance for MusicGen (lazy loaded)
_musicgen_model = None


def _get_musicgen_model(model_size: str = "medium"):
    """Get or create MusicGen model instance."""
    global _musicgen_model
    if _musicgen_model is None and MUSICGEN_AVAILABLE:
        _musicgen_model = MusicGen.get_pretrained(f"facebook/musicgen-{model_size}")
    return _musicgen_model


def _generate_with_musicgen(
    config: MusicGenerationConfig,
    output_path: Path,
    model_size: str = "medium",
) -> GenerationResult:
    """Generate music using local MusicGen model."""
    if not MUSICGEN_AVAILABLE:
        return GenerationResult(
            success=False,
            error="MusicGen not available. Install with: pip install audiocraft",
        )

    try:
        model = _get_musicgen_model(model_size)
        model.set_generation_params(
            duration=config.duration_seconds,
            top_k=config.top_k,
            cfg_coef=config.guidance_scale,
        )

        # Generate
        start_time = time.time()
        wav = model.generate(descriptions=[config.prompt], progress=True)
        generation_time = time.time() - start_time

        # Save
        output_path.parent.mkdir(parents=True, exist_ok=True)
        audio_write(
            str(output_path.with_suffix("")),
            wav[0].cpu(),
            model.sample_rate,
            strategy="loudness",
        )

        # Ensure correct extension
        generated = output_path.with_suffix(".wav")
        if generated != output_path and generated.exists():
            generated.rename(output_path)

        return GenerationResult(
            success=True,
            output_path=output_path,
            duration_seconds=config.duration_seconds,
            provider="musicgen",
            prompt_used=config.prompt,
            generation_params={
                "model_size": model_size,
                "guidance_scale": config.guidance_scale,
                "top_k": config.top_k,
                "generation_time_seconds": generation_time,
            },
        )

    except Exception as e:
        return GenerationResult(
            success=False,
            error=f"MusicGen generation failed: {str(e)}",
            provider="musicgen",
        )


def _generate_with_replicate(
    config: MusicGenerationConfig,
    output_path: Path,
    model_version: str = "large",
) -> GenerationResult:
    """Generate music using Replicate API (MusicGen in cloud)."""
    if not REPLICATE_AVAILABLE:
        return GenerationResult(
            success=False,
            error="Replicate not available. Install with: pip install replicate",
        )

    api_token = os.getenv("REPLICATE_API_TOKEN")
    if not api_token:
        return GenerationResult(
            success=False,
            error="REPLICATE_API_TOKEN environment variable not set",
        )

    try:
        import httpx

        start_time = time.time()

        # Run MusicGen on Replicate
        output = replicate.run(
            "meta/musicgen:b05b1dff1d8c6dc63d14b0cdb42135378dcb87f6373b0d3d341ede46e59e2b38",
            input={
                "prompt": config.prompt,
                "duration": int(config.duration_seconds),
                "model_version": model_version,
                "output_format": "wav",
                "normalization_strategy": "loudness",
            },
        )

        generation_time = time.time() - start_time

        # Download the output
        if output:
            output_url = output if isinstance(output, str) else str(output)
            response = httpx.get(output_url)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(response.content)

            return GenerationResult(
                success=True,
                output_path=output_path,
                duration_seconds=config.duration_seconds,
                provider="replicate",
                prompt_used=config.prompt,
                credits_used=1,  # Replicate charges per run
                generation_params={
                    "model_version": model_version,
                    "generation_time_seconds": generation_time,
                },
            )
        else:
            return GenerationResult(
                success=False,
                error="Replicate returned no output",
                provider="replicate",
            )

    except Exception as e:
        return GenerationResult(
            success=False,
            error=f"Replicate generation failed: {str(e)}",
            provider="replicate",
        )


def _generate_procedural(
    config: MusicGenerationConfig,
    output_path: Path,
    sample_rate: int = 44100,
) -> GenerationResult:
    """Generate simple procedural music as fallback."""
    rng = np.random.default_rng(config.seed or 42)

    # Determine parameters from style/mood
    style_preset = STYLE_PRESETS.get(config.style, STYLE_PRESETS["ambient"])
    tempo_range = style_preset["tempo_range"]
    tempo = config.tempo_bpm or rng.integers(tempo_range[0], tempo_range[1])

    # Generate simple ambient-style music
    duration = config.duration_seconds
    num_samples = int(sample_rate * duration)
    t = np.linspace(0, duration, num_samples, dtype=np.float32)

    # Base frequencies based on key
    key_frequencies = {
        "C": 261.63,
        "D": 293.66,
        "E": 329.63,
        "F": 349.23,
        "G": 392.00,
        "A": 440.00,
        "B": 493.88,
    }
    base_note = config.key[0].upper() if config.key else "A"
    base_freq = key_frequencies.get(base_note, 440.0)

    # Minor key adjustment
    is_minor = config.key and "m" in config.key.lower()

    # Create layered sound
    audio = np.zeros(num_samples, dtype=np.float32)

    # Layer 1: Bass drone
    bass_freq = base_freq / 2
    bass = 0.2 * np.sin(2 * np.pi * bass_freq * t)
    audio += bass

    # Layer 2: Pad chord
    if is_minor:
        chord_intervals = [1, 1.2, 1.5]  # Minor chord
    else:
        chord_intervals = [1, 1.25, 1.5]  # Major chord

    for interval in chord_intervals:
        pad_freq = base_freq * interval
        # Slow LFO for movement
        lfo = 1 + 0.1 * np.sin(2 * np.pi * 0.05 * t)
        pad = 0.1 * np.sin(2 * np.pi * pad_freq * lfo * t)
        audio += pad

    # Layer 3: High harmonics for texture
    for harmonic in [3, 5, 7]:
        harmonic_amp = 0.03 / harmonic
        harmonic_freq = base_freq * harmonic
        audio += harmonic_amp * np.sin(2 * np.pi * harmonic_freq * t)

    # Apply envelope
    attack_samples = int(sample_rate * 2)
    release_samples = int(sample_rate * 3)
    envelope = np.ones(num_samples, dtype=np.float32)
    envelope[:attack_samples] = np.linspace(0, 1, attack_samples)
    envelope[-release_samples:] = np.linspace(1, 0, release_samples)
    audio *= envelope

    # Normalize
    max_val = np.abs(audio).max()
    if max_val > 0:
        audio = audio / max_val * 0.8

    # Make loop-compatible if requested
    loop_point_ms = None
    if config.loop_compatible:
        # Crossfade end into beginning for seamless loop
        crossfade_samples = int(sample_rate * 0.5)
        fade_out = np.linspace(1, 0, crossfade_samples)
        fade_in = np.linspace(0, 1, crossfade_samples)
        audio[-crossfade_samples:] = (
            audio[-crossfade_samples:] * fade_out + audio[:crossfade_samples] * fade_in
        )
        loop_point_ms = int((duration - 0.5) * 1000)

    # Save
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if SOUNDFILE_AVAILABLE:
        sf.write(str(output_path), audio, sample_rate)
    else:
        # Fallback to raw numpy save
        output_path.with_suffix(".npy").write_bytes(audio.tobytes())

    return GenerationResult(
        success=True,
        output_path=output_path,
        duration_seconds=duration,
        provider="procedural",
        prompt_used=config.prompt,
        detected_bpm=float(tempo),
        detected_key=config.key,
        loop_point_ms=loop_point_ms,
        generation_params={
            "style": config.style,
            "mood": config.mood,
            "tempo_bpm": tempo,
            "is_minor": is_minor,
        },
    )


# =============================================================================
# Main Generation Functions
# =============================================================================


def _build_prompt(
    base_prompt: str,
    style: str = "ambient",
    mood: str = "neutral",
    tempo_bpm: int | None = None,
    key: str | None = None,
) -> str:
    """Build an enhanced prompt from components."""
    parts = []

    # Add style keywords
    style_preset = STYLE_PRESETS.get(style, {})
    if style_preset:
        parts.append(style_preset.get("characteristics", ""))
        parts.extend(style_preset.get("keywords", [])[:3])

    # Add mood modifiers
    mood_keywords = MOOD_MODIFIERS.get(mood, [])
    if mood_keywords:
        parts.extend(mood_keywords[:2])

    # Add tempo hint
    if tempo_bpm:
        if tempo_bpm < 80:
            parts.append("slow tempo")
        elif tempo_bpm > 140:
            parts.append("fast tempo")
        parts.append(f"{tempo_bpm} BPM")

    # Add key
    if key:
        parts.append(f"in {key}")

    # Combine with base prompt
    enhanced = ", ".join(parts)
    return f"{base_prompt}. {enhanced}" if enhanced else base_prompt


def _generate(
    prompt: str,
    output_path: str | Path,
    provider: str = "auto",
    duration_seconds: int = 30,
    style: str = "ambient",
    mood: str = "neutral",
    tempo_bpm: int | None = None,
    key: str | None = None,
    loop_compatible: bool = False,
    model_size: str = "medium",
    guidance_scale: float = 3.0,
    top_k: int = 250,
    seed: int | None = None,
    sample_rate: int = 44100,
) -> dict[str, Any]:
    """Generate music with the best available provider."""
    output_path = Path(output_path)

    # Build enhanced prompt
    enhanced_prompt = _build_prompt(prompt, style, mood, tempo_bpm, key)

    config = MusicGenerationConfig(
        prompt=enhanced_prompt,
        duration_seconds=float(duration_seconds),
        style=style,
        mood=mood,
        tempo_bpm=tempo_bpm,
        key=key,
        loop_compatible=loop_compatible,
        guidance_scale=guidance_scale,
        top_k=top_k,
        seed=seed,
    )

    # Select provider
    if provider == "auto":
        if MUSICGEN_AVAILABLE:
            provider = "musicgen"
        elif REPLICATE_AVAILABLE and os.getenv("REPLICATE_API_TOKEN"):
            provider = "replicate"
        else:
            provider = "procedural"

    # Generate with selected provider
    if provider == "musicgen":
        result = _generate_with_musicgen(config, output_path, model_size)
    elif provider == "replicate":
        result = _generate_with_replicate(config, output_path, model_size)
    elif provider == "suno":
        # Suno requires separate API integration
        result = GenerationResult(
            success=False,
            error="Suno provider not yet integrated. Use musicgen or replicate.",
        )
    elif provider == "local" or provider == "procedural":
        result = _generate_procedural(config, output_path, sample_rate)
    else:
        result = GenerationResult(
            success=False,
            error=f"Unknown provider: {provider}",
        )

    # Convert to dict
    return {
        "success": result.success,
        "output_path": str(result.output_path) if result.output_path else None,
        "duration_seconds": result.duration_seconds,
        "provider": result.provider,
        "prompt_used": result.prompt_used,
        "detected_bpm": result.detected_bpm,
        "detected_key": result.detected_key,
        "loop_point_ms": result.loop_point_ms,
        "credits_used": result.credits_used,
        "generation_params": result.generation_params,
        "error": result.error,
    }


def _generate_stems(
    prompt: str,
    output_path: str | Path,
    stem_types: list[str] | None = None,
    duration_seconds: int = 30,
    style: str = "ambient",
    mood: str = "neutral",
    **kwargs,
) -> dict[str, Any]:
    """Generate music stems for adaptive music."""
    output_dir = Path(output_path)
    output_dir.mkdir(parents=True, exist_ok=True)

    stem_types = stem_types or ["drums", "bass", "melody", "pads"]
    stem_paths = {}
    errors = []

    for stem_type in stem_types:
        # Modify prompt for each stem type
        stem_prompt = f"{prompt}, isolated {stem_type} track only, no other instruments"

        stem_file = output_dir / f"{stem_type}.wav"
        result = _generate(
            prompt=stem_prompt,
            output_path=stem_file,
            duration_seconds=duration_seconds,
            style=style,
            mood=mood,
            **kwargs,
        )

        if result.get("success"):
            stem_paths[stem_type] = str(stem_file)
        else:
            errors.append(f"{stem_type}: {result.get('error')}")

    return {
        "success": len(errors) == 0,
        "stem_paths": stem_paths,
        "output_dir": str(output_dir),
        "duration_seconds": duration_seconds,
        "stems_generated": list(stem_paths.keys()),
        "errors": errors if errors else None,
    }


def _extend(
    continuation_audio: str | Path,
    output_path: str | Path,
    duration_seconds: int = 30,
    prompt: str | None = None,
    **kwargs,
) -> dict[str, Any]:
    """Extend an existing music track."""
    continuation_path = Path(continuation_audio)
    output_path = Path(output_path)

    if not continuation_path.exists():
        return {
            "success": False,
            "error": f"Continuation audio not found: {continuation_path}",
        }

    # For now, use simple concatenation with crossfade
    # In production, this would use MusicGen continuation feature
    if not SOUNDFILE_AVAILABLE:
        return {
            "success": False,
            "error": "soundfile not available for audio extension",
        }

    try:
        # Load original
        original, sr = sf.read(str(continuation_path))
        if len(original.shape) > 1:
            original = original[:, 0]  # Convert to mono

        # Generate continuation
        base_prompt = prompt or "Continue the musical style and mood"
        result = _generate(
            prompt=base_prompt,
            output_path=output_path.with_suffix(".temp.wav"),
            duration_seconds=duration_seconds,
            **kwargs,
        )

        if not result.get("success"):
            return result

        # Load generated continuation
        continuation, _ = sf.read(result["output_path"])
        if len(continuation.shape) > 1:
            continuation = continuation[:, 0]

        # Crossfade
        crossfade_samples = int(sr * 0.5)
        fade_out = np.linspace(1, 0, crossfade_samples, dtype=np.float32)
        fade_in = np.linspace(0, 1, crossfade_samples, dtype=np.float32)

        # Apply crossfade
        original_end = original[-crossfade_samples:] * fade_out
        continuation_start = continuation[:crossfade_samples] * fade_in
        crossfaded = original_end + continuation_start

        # Combine
        extended = np.concatenate(
            [original[:-crossfade_samples], crossfaded, continuation[crossfade_samples:]]
        )

        # Save
        sf.write(str(output_path), extended, sr)

        # Clean up temp file
        Path(result["output_path"]).unlink(missing_ok=True)

        return {
            "success": True,
            "output_path": str(output_path),
            "original_duration": len(original) / sr,
            "extended_duration": len(extended) / sr,
            "continuation_prompt": base_prompt,
        }

    except Exception as e:
        return {
            "success": False,
            "error": f"Extension failed: {str(e)}",
        }


def _create_variation(
    reference_audio: str | Path,
    output_path: str | Path,
    variation_amount: float = 0.5,
    **kwargs,
) -> dict[str, Any]:
    """Create a variation of existing music."""
    reference_path = Path(reference_audio)

    if not reference_path.exists():
        return {
            "success": False,
            "error": f"Reference audio not found: {reference_path}",
        }

    # For now, this generates based on a prompt
    # In production, this would use melody conditioning or style transfer
    prompt = kwargs.get("prompt", "Create a variation with similar style and mood")

    return _generate(
        prompt=prompt,
        output_path=output_path,
        **kwargs,
    )


def _list_styles() -> dict[str, Any]:
    """List available music styles and moods."""
    return {
        "success": True,
        "styles": {
            name: {
                "keywords": preset["keywords"],
                "instruments": preset["instruments"],
                "tempo_range": preset["tempo_range"],
                "description": preset["characteristics"],
            }
            for name, preset in STYLE_PRESETS.items()
        },
        "moods": {name: keywords for name, keywords in MOOD_MODIFIERS.items()},
        "providers": {
            "musicgen": {
                "available": MUSICGEN_AVAILABLE,
                "description": "Local MusicGen (Meta AudioCraft)",
            },
            "replicate": {
                "available": REPLICATE_AVAILABLE
                and bool(os.getenv("REPLICATE_API_TOKEN")),
                "description": "MusicGen via Replicate API",
            },
            "procedural": {
                "available": True,
                "description": "Simple procedural fallback",
            },
        },
    }


# =============================================================================
# Main Execute Function
# =============================================================================


def execute(
    action: str,
    prompt: str | None = None,
    provider: str = "auto",
    output_path: str | None = None,
    duration_seconds: int = 30,
    style: str = "ambient",
    mood: str = "neutral",
    tempo_bpm: int | None = None,
    key: str | None = None,
    reference_audio: str | None = None,
    continuation_audio: str | None = None,
    stem_types: list[str] | None = None,
    loop_compatible: bool = False,
    model_size: str = "medium",
    seed: int | None = None,
    guidance_scale: float = 3.0,
    top_k: int = 250,
    sample_rate: int = 44100,
) -> dict[str, Any]:
    """
    Execute music generator actions.

    Args:
        action: Action to perform (generate, generate_stems, extend, etc.)
        prompt: Text description of desired music
        provider: Music generation provider (musicgen, replicate, suno, auto)
        output_path: Path for output audio file
        duration_seconds: Target duration
        style: Musical style/genre
        mood: Emotional mood
        tempo_bpm: Target tempo
        key: Musical key
        reference_audio: Path to reference audio for style matching
        continuation_audio: Path to audio to extend
        stem_types: Stem types to generate
        loop_compatible: Generate seamless loop
        model_size: Model size for local generation
        seed: Random seed
        guidance_scale: Prompt adherence strength
        top_k: Top-k sampling parameter
        sample_rate: Output sample rate

    Returns:
        Result with generated music paths and metadata
    """
    if action == "generate":
        if prompt is None:
            return {"success": False, "error": "prompt required for generate action"}
        if output_path is None:
            return {"success": False, "error": "output_path required for generate action"}
        return _generate(
            prompt=prompt,
            output_path=output_path,
            provider=provider,
            duration_seconds=duration_seconds,
            style=style,
            mood=mood,
            tempo_bpm=tempo_bpm,
            key=key,
            loop_compatible=loop_compatible,
            model_size=model_size,
            guidance_scale=guidance_scale,
            top_k=top_k,
            seed=seed,
            sample_rate=sample_rate,
        )

    elif action == "generate_stems":
        if prompt is None:
            return {
                "success": False,
                "error": "prompt required for generate_stems action",
            }
        if output_path is None:
            return {
                "success": False,
                "error": "output_path required for generate_stems action",
            }
        return _generate_stems(
            prompt=prompt,
            output_path=output_path,
            stem_types=stem_types,
            duration_seconds=duration_seconds,
            style=style,
            mood=mood,
            tempo_bpm=tempo_bpm,
            key=key,
            provider=provider,
            model_size=model_size,
            seed=seed,
        )

    elif action == "extend":
        if continuation_audio is None:
            return {
                "success": False,
                "error": "continuation_audio required for extend action",
            }
        if output_path is None:
            return {"success": False, "error": "output_path required for extend action"}
        return _extend(
            continuation_audio=continuation_audio,
            output_path=output_path,
            duration_seconds=duration_seconds,
            prompt=prompt,
            provider=provider,
            style=style,
            mood=mood,
        )

    elif action == "create_variation":
        if reference_audio is None:
            return {
                "success": False,
                "error": "reference_audio required for create_variation action",
            }
        if output_path is None:
            return {
                "success": False,
                "error": "output_path required for create_variation action",
            }
        return _create_variation(
            reference_audio=reference_audio,
            output_path=output_path,
            prompt=prompt,
            provider=provider,
            duration_seconds=duration_seconds,
            style=style,
            mood=mood,
        )

    elif action == "inpaint":
        # Not implemented yet
        return {
            "success": False,
            "error": "inpaint action not yet implemented",
        }

    elif action == "list_styles":
        return _list_styles()

    else:
        return {
            "success": False,
            "error": f"Unknown action: {action}. Valid actions: generate, generate_stems, extend, create_variation, inpaint, list_styles",
        }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Music generator")
    parser.add_argument(
        "action",
        choices=[
            "generate",
            "generate_stems",
            "extend",
            "create_variation",
            "inpaint",
            "list_styles",
        ],
        help="Action to perform",
    )
    parser.add_argument("--prompt", help="Music description prompt")
    parser.add_argument(
        "--provider",
        default="auto",
        choices=["auto", "musicgen", "replicate", "suno", "local"],
        help="Generation provider",
    )
    parser.add_argument("--output", "-o", help="Output path")
    parser.add_argument("--duration", type=int, default=30, help="Duration in seconds")
    parser.add_argument(
        "--style",
        default="ambient",
        choices=list(STYLE_PRESETS.keys()),
        help="Musical style",
    )
    parser.add_argument(
        "--mood",
        default="neutral",
        choices=list(MOOD_MODIFIERS.keys()),
        help="Emotional mood",
    )
    parser.add_argument("--tempo", type=int, help="Tempo in BPM")
    parser.add_argument("--key", help="Musical key (e.g., Am, C, F#m)")
    parser.add_argument("--reference-audio", help="Reference audio path")
    parser.add_argument("--continuation-audio", help="Audio to extend")
    parser.add_argument(
        "--stem-types", help="Comma-separated stem types (drums,bass,melody,pads)"
    )
    parser.add_argument("--loop", action="store_true", help="Generate loop")
    parser.add_argument(
        "--model-size",
        default="medium",
        choices=["small", "medium", "large"],
        help="Model size",
    )
    parser.add_argument("--seed", type=int, help="Random seed")

    args = parser.parse_args()

    stem_types = args.stem_types.split(",") if args.stem_types else None

    result = execute(
        action=args.action,
        prompt=args.prompt,
        provider=args.provider,
        output_path=args.output,
        duration_seconds=args.duration,
        style=args.style,
        mood=args.mood,
        tempo_bpm=args.tempo,
        key=args.key,
        reference_audio=args.reference_audio,
        continuation_audio=args.continuation_audio,
        stem_types=stem_types,
        loop_compatible=args.loop,
        model_size=args.model_size,
        seed=args.seed,
    )

    print(json.dumps(result, indent=2, default=str))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
