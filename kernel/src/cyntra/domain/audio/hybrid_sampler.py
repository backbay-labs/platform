"""
Hybrid Sampler - Combines real samples with procedural synthesis.

Features:
- Sample search with Freesound fallback
- Procedural synthesis fallback for missing samples
- Layer mixing for rich soundscapes
- Variation generation from base samples
"""

from __future__ import annotations

import asyncio
import hashlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from .freesound_client import FreesoundClient, FreesoundConfig, SearchFilters, SoundResult
from .sample_cache import SampleCache, CachedSample


# =============================================================================
# Data Structures
# =============================================================================


@dataclass
class SampleRequest:
    """Request for a sound sample."""

    category: str  # footstep, impact, ambient, etc.
    tags: list[str] = field(default_factory=list)
    min_duration_ms: int = 100
    max_duration_ms: int = 5000
    prefer_local: bool = True
    fallback_to_synth: bool = True


@dataclass
class SampleResult:
    """Result from sample acquisition."""

    success: bool
    path: Path | None = None
    source: str = ""  # cache, freesound, procedural
    sample_rate: int = 44100
    duration_ms: int = 0
    metadata: dict[str, Any] = field(default_factory=dict)
    error: str | None = None


# =============================================================================
# Category Configurations
# =============================================================================

CATEGORY_CONFIGS = {
    "footstep": {
        "search_query": "footstep",
        "tags": ["footstep", "step", "walk"],
        "max_duration": 2000,
        "synth_params": {"type": "impact", "attack": 5, "decay": 100},
    },
    "impact": {
        "search_query": "impact hit",
        "tags": ["impact", "hit", "punch", "thud"],
        "max_duration": 3000,
        "synth_params": {"type": "impact", "attack": 2, "decay": 200},
    },
    "whoosh": {
        "search_query": "whoosh swish",
        "tags": ["whoosh", "swish", "swing"],
        "max_duration": 2000,
        "synth_params": {"type": "whoosh", "duration": 500},
    },
    "ambient": {
        "search_query": "ambient atmosphere",
        "tags": ["ambient", "atmosphere", "background"],
        "max_duration": 60000,
        "synth_params": {"type": "ambient", "layers": 3},
    },
    "explosion": {
        "search_query": "explosion boom",
        "tags": ["explosion", "boom", "blast"],
        "max_duration": 5000,
        "synth_params": {"type": "explosion", "intensity": 0.8},
    },
    "ui_click": {
        "search_query": "click button ui",
        "tags": ["click", "button", "ui", "interface"],
        "max_duration": 500,
        "synth_params": {"type": "click", "frequency": 1000},
    },
    "door": {
        "search_query": "door open close",
        "tags": ["door", "open", "close", "creak"],
        "max_duration": 3000,
        "synth_params": {"type": "creak", "duration": 800},
    },
    "water": {
        "search_query": "water splash drip",
        "tags": ["water", "splash", "drip", "liquid"],
        "max_duration": 5000,
        "synth_params": {"type": "water", "droplets": True},
    },
    "fire": {
        "search_query": "fire burning flame",
        "tags": ["fire", "burning", "flame", "crackling"],
        "max_duration": 10000,
        "synth_params": {"type": "fire", "intensity": 0.5},
    },
    "wind": {
        "search_query": "wind howling breeze",
        "tags": ["wind", "howling", "breeze", "gust"],
        "max_duration": 30000,
        "synth_params": {"type": "wind", "intensity": 0.4},
    },
}


# =============================================================================
# Procedural Synthesis
# =============================================================================


def _synth_impact(
    duration_ms: int = 200,
    attack_ms: int = 2,
    decay_ms: int = 200,
    frequency: float = 100,
    noise_amount: float = 0.5,
    sample_rate: int = 44100,
    seed: int = 42,
) -> np.ndarray:
    """Synthesize an impact sound."""
    rng = np.random.default_rng(seed)

    num_samples = int(sample_rate * duration_ms / 1000)
    t = np.linspace(0, duration_ms / 1000, num_samples, dtype=np.float32)

    # Tone component
    tone = np.sin(2 * np.pi * frequency * t).astype(np.float32)

    # Noise component
    noise = rng.standard_normal(num_samples).astype(np.float32)
    noise = noise * noise_amount

    # Combine
    audio = tone * (1 - noise_amount) + noise

    # Attack/decay envelope
    attack_samples = int(sample_rate * attack_ms / 1000)
    decay_samples = int(sample_rate * decay_ms / 1000)

    envelope = np.ones(num_samples, dtype=np.float32)
    if attack_samples > 0:
        envelope[:attack_samples] = np.linspace(0, 1, attack_samples)
    if decay_samples > 0 and decay_samples < num_samples:
        envelope[-decay_samples:] = np.linspace(1, 0, decay_samples)

    audio *= envelope

    # Normalize
    max_val = np.abs(audio).max()
    if max_val > 0:
        audio = audio / max_val * 0.9

    return audio


def _synth_whoosh(
    duration_ms: int = 500,
    center_freq: float = 1000,
    bandwidth: float = 500,
    sample_rate: int = 44100,
    seed: int = 42,
) -> np.ndarray:
    """Synthesize a whoosh sound."""
    rng = np.random.default_rng(seed)

    num_samples = int(sample_rate * duration_ms / 1000)
    t = np.linspace(0, duration_ms / 1000, num_samples, dtype=np.float32)

    # Filtered noise
    noise = rng.standard_normal(num_samples).astype(np.float32)

    # Simple bandpass via frequency sweep
    freq_sweep = center_freq + bandwidth * np.sin(2 * np.pi * 2 * t)
    audio = noise * np.sin(2 * np.pi * freq_sweep * t / sample_rate).astype(np.float32)

    # Envelope
    envelope = np.sin(np.pi * t / (duration_ms / 1000)) ** 2
    audio *= envelope.astype(np.float32)

    # Normalize
    max_val = np.abs(audio).max()
    if max_val > 0:
        audio = audio / max_val * 0.9

    return audio


def _synth_ambient(
    duration_ms: int = 5000,
    layers: int = 3,
    base_freq: float = 100,
    sample_rate: int = 44100,
    seed: int = 42,
) -> np.ndarray:
    """Synthesize ambient pad."""
    rng = np.random.default_rng(seed)

    num_samples = int(sample_rate * duration_ms / 1000)
    t = np.linspace(0, duration_ms / 1000, num_samples, dtype=np.float32)

    audio = np.zeros(num_samples, dtype=np.float32)

    for i in range(layers):
        freq = base_freq * (i + 1) * (1 + 0.1 * rng.random())
        phase = rng.random() * 2 * np.pi
        lfo_rate = 0.05 + 0.1 * rng.random()
        lfo = 1 + 0.2 * np.sin(2 * np.pi * lfo_rate * t + phase)

        layer = np.sin(2 * np.pi * freq * t * lfo + phase).astype(np.float32)
        audio += layer / layers

    # Fade in/out
    fade_samples = int(sample_rate * 0.5)
    audio[:fade_samples] *= np.linspace(0, 1, fade_samples)
    audio[-fade_samples:] *= np.linspace(1, 0, fade_samples)

    # Normalize
    max_val = np.abs(audio).max()
    if max_val > 0:
        audio = audio / max_val * 0.8

    return audio


def _synth_click(
    frequency: float = 1000,
    duration_ms: int = 50,
    sample_rate: int = 44100,
) -> np.ndarray:
    """Synthesize a click sound."""
    num_samples = int(sample_rate * duration_ms / 1000)
    t = np.linspace(0, duration_ms / 1000, num_samples, dtype=np.float32)

    # Short tone burst
    audio = np.sin(2 * np.pi * frequency * t).astype(np.float32)

    # Sharp envelope
    envelope = np.exp(-t * 50).astype(np.float32)
    audio *= envelope

    return audio * 0.9


def synthesize_sound(
    synth_type: str,
    params: dict[str, Any] | None = None,
    duration_ms: int = 1000,
    sample_rate: int = 44100,
    seed: int = 42,
) -> np.ndarray:
    """
    Synthesize a sound procedurally.

    Args:
        synth_type: Type of sound (impact, whoosh, ambient, click, etc.)
        params: Synthesis parameters
        duration_ms: Duration in milliseconds
        sample_rate: Output sample rate
        seed: Random seed

    Returns:
        Audio data as numpy array
    """
    params = params or {}

    if synth_type == "impact":
        return _synth_impact(
            duration_ms=duration_ms,
            attack_ms=params.get("attack", 2),
            decay_ms=params.get("decay", 200),
            frequency=params.get("frequency", 100),
            noise_amount=params.get("noise", 0.5),
            sample_rate=sample_rate,
            seed=seed,
        )

    elif synth_type == "whoosh":
        return _synth_whoosh(
            duration_ms=duration_ms,
            center_freq=params.get("center_freq", 1000),
            bandwidth=params.get("bandwidth", 500),
            sample_rate=sample_rate,
            seed=seed,
        )

    elif synth_type == "ambient":
        return _synth_ambient(
            duration_ms=duration_ms,
            layers=params.get("layers", 3),
            base_freq=params.get("base_freq", 100),
            sample_rate=sample_rate,
            seed=seed,
        )

    elif synth_type == "click":
        return _synth_click(
            frequency=params.get("frequency", 1000),
            duration_ms=min(duration_ms, 100),
            sample_rate=sample_rate,
        )

    else:
        # Default to impact
        return _synth_impact(
            duration_ms=duration_ms,
            sample_rate=sample_rate,
            seed=seed,
        )


# =============================================================================
# Hybrid Sampler
# =============================================================================


class HybridSampler:
    """
    Combines sample libraries with procedural synthesis.

    Prioritizes:
    1. Local cache
    2. Freesound API
    3. Procedural synthesis

    Usage:
        sampler = HybridSampler(cache_dir=Path(".cyntra/audio_cache"))
        result = await sampler.get_sound(
            category="footstep",
            tags=["concrete", "hard"],
        )
    """

    def __init__(
        self,
        cache_dir: Path | str | None = None,
        freesound_config: FreesoundConfig | None = None,
        max_cache_size_mb: int = 500,
    ):
        self.cache_dir = Path(cache_dir) if cache_dir else Path(".cyntra/audio_cache")
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.cache = SampleCache(self.cache_dir, max_size_mb=max_cache_size_mb)
        self.freesound = FreesoundClient(freesound_config or FreesoundConfig())

    async def get_sound(
        self,
        category: str,
        tags: list[str] | None = None,
        prefer_local: bool = True,
        fallback_to_synth: bool = True,
        duration_ms: int | None = None,
        seed: int = 42,
    ) -> SampleResult:
        """
        Get a sound sample, checking cache, Freesound, and synthesis.

        Args:
            category: Sound category (footstep, impact, ambient, etc.)
            tags: Additional tags for searching
            prefer_local: Check local cache first
            fallback_to_synth: Fall back to synthesis if no sample found
            duration_ms: Target duration
            seed: Random seed for synthesis

        Returns:
            SampleResult with path to audio file
        """
        config = CATEGORY_CONFIGS.get(category, {})
        all_tags = list(set((tags or []) + config.get("tags", [])))
        max_duration = duration_ms or config.get("max_duration", 5000)

        # Step 1: Check local cache
        if prefer_local:
            cached = self.cache.search_local(
                tags=all_tags,
                max_duration_ms=max_duration,
                limit=1,
            )
            if cached:
                return SampleResult(
                    success=True,
                    path=cached[0].path,
                    source="cache",
                    sample_rate=cached[0].sample_rate,
                    duration_ms=cached[0].duration_ms,
                    metadata=cached[0].metadata,
                )

        # Step 2: Try Freesound
        if self.freesound.is_available():
            try:
                search_query = config.get("search_query", category)
                if tags:
                    search_query = f"{search_query} {' '.join(tags)}"

                results = await self.freesound.search(
                    query=search_query,
                    filters=SearchFilters(
                        max_duration=max_duration / 1000,
                        tags=all_tags[:3],  # Limit tags for better results
                    ),
                    page_size=5,
                )

                if results:
                    # Download the best match
                    sound = results[0]
                    path = await self.freesound.download(sound.id)

                    # Cache it
                    cache_key = f"freesound_{sound.id}"
                    self.cache.put(
                        key=cache_key,
                        audio_path=path,
                        tags=sound.tags[:10],
                        source="freesound",
                        duration_ms=int(sound.duration * 1000),
                        sample_rate=sound.sample_rate,
                        channels=sound.channels,
                        metadata={
                            "freesound_id": sound.id,
                            "name": sound.name,
                            "username": sound.username,
                            "license": sound.license,
                        },
                    )

                    return SampleResult(
                        success=True,
                        path=path,
                        source="freesound",
                        sample_rate=sound.sample_rate,
                        duration_ms=int(sound.duration * 1000),
                        metadata={
                            "freesound_id": sound.id,
                            "name": sound.name,
                        },
                    )
            except Exception as e:
                # Continue to synthesis fallback
                pass

        # Step 3: Procedural synthesis fallback
        if fallback_to_synth:
            synth_params = config.get("synth_params", {"type": "impact"})
            synth_type = synth_params.get("type", "impact")

            audio = synthesize_sound(
                synth_type=synth_type,
                params=synth_params,
                duration_ms=max_duration,
                seed=seed,
            )

            # Save to cache
            output_path = self.cache_dir / f"synth_{category}_{seed}.wav"

            try:
                import soundfile as sf

                sf.write(str(output_path), audio, 44100)
            except ImportError:
                # Fallback: save raw
                output_path = output_path.with_suffix(".raw")
                audio.tofile(str(output_path))

            # Cache the synthesized sound
            cache_key = f"synth_{category}_{seed}"
            self.cache.put(
                key=cache_key,
                audio_path=output_path,
                tags=all_tags + ["synthesized"],
                source="generated",
                duration_ms=max_duration,
                sample_rate=44100,
                channels=1,
                metadata={"synth_type": synth_type, "seed": seed},
            )

            return SampleResult(
                success=True,
                path=output_path,
                source="procedural",
                sample_rate=44100,
                duration_ms=max_duration,
                metadata={"synth_type": synth_type, "seed": seed},
            )

        return SampleResult(
            success=False,
            error="No sample found and synthesis fallback disabled",
        )

    def get_sound_sync(
        self,
        category: str,
        tags: list[str] | None = None,
        **kwargs,
    ) -> SampleResult:
        """Synchronous wrapper for get_sound."""
        return asyncio.run(self.get_sound(category, tags, **kwargs))

    async def get_variations(
        self,
        category: str,
        count: int = 4,
        tags: list[str] | None = None,
        base_seed: int = 42,
    ) -> list[SampleResult]:
        """
        Get multiple variations of a sound category.

        Args:
            category: Sound category
            count: Number of variations
            tags: Additional tags
            base_seed: Base random seed

        Returns:
            List of sample results
        """
        results = []

        # Generate variations with different seeds
        # Skip local cache to ensure unique variations
        for i in range(count):
            seed = base_seed + i * 1000

            result = await self.get_sound(
                category=category,
                tags=tags,
                seed=seed,
                prefer_local=False,  # Skip cache to get unique variations
            )

            if result.success:
                results.append(result)

        return results

    def get_cache_stats(self) -> dict[str, Any]:
        """Get cache statistics."""
        return self.cache.get_stats()

    def clear_cache(self) -> int:
        """Clear the sample cache."""
        return self.cache.clear()

    def close(self) -> None:
        """Close connections and clean up."""
        self.cache.close()
        # Freesound client doesn't need explicit close for sync operations
