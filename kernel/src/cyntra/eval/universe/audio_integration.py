"""
Audio Integration - Hyperrealistic audio generation for universe content.

Provides unified interface for:
1. Music Generation - Suno AI, Udio, MusicGen (AudioCraft)
2. Voice/Dialogue - ElevenLabs, F5-TTS, character voice consistency
3. Sound Effects - ElevenLabs SFX, AudioGen
4. Lip Sync - MuseTalk, SadTalker for video-audio sync
5. Audio Post-Processing - Mixing, spatial audio, mastering

Architecture:
┌─────────────────────────────────────────────────────────────────────────────┐
│                           AudioDirector                                      │
│  Orchestrates all audio generation based on UniverseBible.AudioStyle        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │ MusicEngine  │  │ VoiceEngine  │  │  SFXEngine   │  │ LipSyncEngine│    │
│  │              │  │              │  │              │  │              │    │
│  │ - Suno API   │  │ - ElevenLabs │  │ - ElevenLabs │  │ - MuseTalk   │    │
│  │ - Udio API   │  │ - F5-TTS     │  │ - AudioGen   │  │ - SadTalker  │    │
│  │ - MusicGen   │  │ - Cartesia   │  │ - Stable     │  │ - Wav2Lip    │    │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘    │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      AudioPostProcessor                              │   │
│  │  - Mixing & Stems  - Spatial Audio  - Loudness  - Format Export     │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import subprocess
import tempfile
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Protocol

import httpx
import structlog

from .bible import UniverseBible, Character, AudioStyle

logger = structlog.get_logger()


# =============================================================================
# Extended Audio Types for Bible
# =============================================================================


@dataclass
class CharacterVoice:
    """Voice profile for a character."""

    character_id: str

    # Voice characteristics
    voice_description: str = ""  # e.g., "deep, gravelly, measured"
    age_range: str = "adult"  # child, teen, adult, elderly
    gender: str = "neutral"  # male, female, neutral
    accent: str = ""  # e.g., "British", "Scottish", "American Southern"

    # Provider-specific IDs
    elevenlabs_voice_id: str | None = None  # Pre-trained or cloned voice
    f5_reference_audio: Path | None = None  # Reference for F5-TTS cloning

    # Voice characteristics for generation
    stability: float = 0.5  # 0-1, higher = more consistent
    similarity_boost: float = 0.75  # 0-1, for voice cloning
    style: float = 0.0  # 0-1, expressiveness

    # Emotional presets
    emotional_range: list[str] = field(default_factory=lambda: [
        "neutral", "angry", "sad", "happy", "fearful", "surprised"
    ])

    def to_elevenlabs_settings(self) -> dict[str, Any]:
        """Convert to ElevenLabs voice settings."""
        return {
            "stability": self.stability,
            "similarity_boost": self.similarity_boost,
            "style": self.style,
            "use_speaker_boost": True,
        }


@dataclass
class SoundscapeProfile:
    """Ambient soundscape for a location."""

    location_id: str

    # Ambient layers
    ambient_base: str = ""  # e.g., "forest ambience", "dungeon drips"
    ambient_layers: list[str] = field(default_factory=list)  # Additional layers

    # Weather/time variations
    weather_variants: dict[str, str] = field(default_factory=dict)  # rain, wind, etc.
    time_variants: dict[str, str] = field(default_factory=dict)  # day, night, dawn

    # Reverb/space
    reverb_type: str = "room"  # room, hall, cave, outdoor
    reverb_amount: float = 0.3  # 0-1

    # Dynamic elements
    random_events: list[str] = field(default_factory=list)  # bird call, distant thunder


@dataclass
class MusicCue:
    """Music cue for a scene or shot."""

    cue_id: str
    description: str  # e.g., "Tense exploration, building dread"

    # Musical parameters
    mood: str = "neutral"  # tense, heroic, sad, mysterious, action
    intensity: float = 0.5  # 0-1
    tempo_bpm: int | None = None  # Optional specific tempo

    # Instrumentation from bible
    use_signature_instruments: bool = True
    additional_instruments: list[str] = field(default_factory=list)

    # Duration and structure
    duration_seconds: float = 30.0
    loop: bool = False
    fade_in: float = 0.0
    fade_out: float = 2.0

    # Transition hints
    transition_from: str | None = None  # Previous cue to transition from
    transition_type: str = "crossfade"  # crossfade, cut, stinger


# =============================================================================
# Provider Enums
# =============================================================================


class MusicProvider(str, Enum):
    """Available music generation providers."""

    SUNO = "suno"  # Best for full songs with vocals
    UDIO = "udio"  # High quality instrumental/vocal
    MUSICGEN = "musicgen"  # Open source (Meta AudioCraft)
    STABLE_AUDIO = "stable_audio"  # Stability AI


class VoiceProvider(str, Enum):
    """Available voice generation providers."""

    ELEVENLABS = "elevenlabs"  # Industry leader, best quality
    F5_TTS = "f5_tts"  # Open source, good quality
    CARTESIA = "cartesia"  # Low latency
    XTTS = "xtts"  # Coqui, open source


class SFXProvider(str, Enum):
    """Available sound effects providers."""

    ELEVENLABS = "elevenlabs"  # Text-to-SFX
    AUDIOGEN = "audiogen"  # Meta AudioCraft
    STABLE_AUDIO = "stable_audio"  # Stability AI


class LipSyncProvider(str, Enum):
    """Available lip sync providers."""

    MUSETALK = "musetalk"  # Real-time, high quality
    SADTALKER = "sadtalker"  # Works on single images
    WAV2LIP = "wav2lip"  # Classic, reliable


# =============================================================================
# Result Types
# =============================================================================


@dataclass
class AudioGenerationResult:
    """Result from audio generation."""

    success: bool
    output_path: Path | None = None
    duration_seconds: float = 0.0
    generation_time_seconds: float = 0.0
    provider: str = ""
    error: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class VoiceGenerationResult(AudioGenerationResult):
    """Result from voice generation."""

    character_id: str | None = None
    text_spoken: str = ""
    voice_id: str | None = None


@dataclass
class MusicGenerationResult(AudioGenerationResult):
    """Result from music generation."""

    cue_id: str | None = None
    prompt_used: str = ""
    is_loopable: bool = False


@dataclass
class LipSyncResult:
    """Result from lip sync generation."""

    success: bool
    output_video_path: Path | None = None
    input_video_path: Path | None = None
    audio_path: Path | None = None
    generation_time_seconds: float = 0.0
    error: str | None = None


# =============================================================================
# Provider Interfaces
# =============================================================================


class MusicGeneratorProtocol(Protocol):
    """Protocol for music generators."""

    async def generate(
        self,
        prompt: str,
        duration_seconds: float,
        output_path: Path,
        **kwargs: Any,
    ) -> MusicGenerationResult:
        ...

    def is_available(self) -> bool:
        ...


class VoiceGeneratorProtocol(Protocol):
    """Protocol for voice generators."""

    async def generate(
        self,
        text: str,
        voice: CharacterVoice,
        output_path: Path,
        **kwargs: Any,
    ) -> VoiceGenerationResult:
        ...

    async def clone_voice(
        self,
        reference_audio: Path,
        voice_name: str,
    ) -> str:  # Returns voice ID
        ...

    def is_available(self) -> bool:
        ...


# =============================================================================
# Music Generators
# =============================================================================


class SunoMusicGenerator:
    """
    Suno AI music generation.

    Best for: Full songs with lyrics, coherent musical structure.
    API: https://suno.com (unofficial API or web automation)
    """

    def __init__(
        self,
        api_key: str | None = None,
        api_endpoint: str = "https://api.suno.ai",
    ):
        self.api_key = api_key or os.getenv("SUNO_API_KEY")
        self.api_endpoint = api_endpoint
        self._client: httpx.AsyncClient | None = None

    def is_available(self) -> bool:
        """Check if Suno is available."""
        return self.api_key is not None

    async def generate(
        self,
        prompt: str,
        duration_seconds: float,
        output_path: Path,
        style: str = "",
        with_vocals: bool = False,
        **kwargs: Any,
    ) -> MusicGenerationResult:
        """Generate music with Suno."""
        import time
        start = time.time()

        if not self.is_available():
            return MusicGenerationResult(
                success=False,
                error="Suno API key not configured",
                provider="suno",
            )

        try:
            # Build enhanced prompt
            full_prompt = prompt
            if style:
                full_prompt = f"{style} style. {prompt}"

            # Note: Suno's actual API may differ
            # This is a placeholder for the API structure
            async with httpx.AsyncClient(timeout=300) as client:
                response = await client.post(
                    f"{self.api_endpoint}/v1/generate",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    json={
                        "prompt": full_prompt,
                        "duration": min(duration_seconds, 240),  # Max 4 min
                        "with_vocals": with_vocals,
                    },
                )

                if response.status_code == 200:
                    data = response.json()
                    audio_url = data.get("audio_url")

                    # Download audio
                    audio_response = await client.get(audio_url)
                    output_path.parent.mkdir(parents=True, exist_ok=True)
                    output_path.write_bytes(audio_response.content)

                    return MusicGenerationResult(
                        success=True,
                        output_path=output_path,
                        duration_seconds=duration_seconds,
                        generation_time_seconds=time.time() - start,
                        provider="suno",
                        prompt_used=full_prompt,
                    )
                else:
                    return MusicGenerationResult(
                        success=False,
                        error=f"Suno API error: {response.status_code}",
                        provider="suno",
                    )

        except Exception as e:
            return MusicGenerationResult(
                success=False,
                error=f"Suno generation failed: {str(e)}",
                provider="suno",
            )


class MusicGenGenerator:
    """
    Meta MusicGen (AudioCraft) music generation.

    Best for: Open source, self-hosted, instrumental music.
    GitHub: https://github.com/facebookresearch/audiocraft
    """

    def __init__(
        self,
        model_size: str = "medium",  # small, medium, large, melody
        device: str = "cuda",
    ):
        self.model_size = model_size
        self.device = device
        self._model = None

    def is_available(self) -> bool:
        """Check if MusicGen is available."""
        try:
            import audiocraft
            return True
        except ImportError:
            return False

    def _load_model(self):
        """Lazy load the model."""
        if self._model is None:
            from audiocraft.models import MusicGen
            self._model = MusicGen.get_pretrained(f"facebook/musicgen-{self.model_size}")
            self._model.set_generation_params(duration=30)
        return self._model

    async def generate(
        self,
        prompt: str,
        duration_seconds: float,
        output_path: Path,
        melody_audio: Path | None = None,
        **kwargs: Any,
    ) -> MusicGenerationResult:
        """Generate music with MusicGen."""
        import time
        start = time.time()

        if not self.is_available():
            return MusicGenerationResult(
                success=False,
                error="MusicGen (audiocraft) not installed",
                provider="musicgen",
            )

        try:
            import torch
            import torchaudio
            from audiocraft.models import MusicGen
            from audiocraft.data.audio import audio_write

            model = self._load_model()
            model.set_generation_params(duration=duration_seconds)

            # Generate
            if melody_audio and melody_audio.exists():
                # Melody-conditioned generation
                melody, sr = torchaudio.load(str(melody_audio))
                wav = model.generate_with_chroma(
                    descriptions=[prompt],
                    melody_wavs=melody,
                    melody_sample_rate=sr,
                    progress=True,
                )
            else:
                wav = model.generate(descriptions=[prompt], progress=True)

            # Save
            output_path.parent.mkdir(parents=True, exist_ok=True)
            audio_write(
                str(output_path.with_suffix("")),
                wav[0].cpu(),
                model.sample_rate,
                strategy="loudness",
            )

            # Rename to expected path
            generated_path = output_path.with_suffix(".wav")
            if generated_path != output_path:
                generated_path.rename(output_path)

            return MusicGenerationResult(
                success=True,
                output_path=output_path,
                duration_seconds=duration_seconds,
                generation_time_seconds=time.time() - start,
                provider="musicgen",
                prompt_used=prompt,
            )

        except Exception as e:
            return MusicGenerationResult(
                success=False,
                error=f"MusicGen generation failed: {str(e)}",
                provider="musicgen",
            )


# =============================================================================
# Voice Generators
# =============================================================================


class ElevenLabsVoiceGenerator:
    """
    ElevenLabs voice generation.

    Best for: Highest quality, voice cloning, emotional range.
    API: https://elevenlabs.io/docs/api-reference
    """

    def __init__(
        self,
        api_key: str | None = None,
        model_id: str = "eleven_multilingual_v2",
    ):
        self.api_key = api_key or os.getenv("ELEVENLABS_API_KEY")
        self.model_id = model_id
        self.base_url = "https://api.elevenlabs.io/v1"

    def is_available(self) -> bool:
        """Check if ElevenLabs is available."""
        return self.api_key is not None

    async def generate(
        self,
        text: str,
        voice: CharacterVoice,
        output_path: Path,
        emotion: str | None = None,
        **kwargs: Any,
    ) -> VoiceGenerationResult:
        """Generate speech with ElevenLabs."""
        import time
        start = time.time()

        if not self.is_available():
            return VoiceGenerationResult(
                success=False,
                error="ElevenLabs API key not configured",
                provider="elevenlabs",
            )

        voice_id = voice.elevenlabs_voice_id
        if not voice_id:
            # Use a default voice based on description
            voice_id = await self._get_or_create_voice(voice)

        if not voice_id:
            return VoiceGenerationResult(
                success=False,
                error="No voice ID available",
                provider="elevenlabs",
            )

        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    f"{self.base_url}/text-to-speech/{voice_id}",
                    headers={
                        "xi-api-key": self.api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "text": text,
                        "model_id": self.model_id,
                        "voice_settings": voice.to_elevenlabs_settings(),
                    },
                )

                if response.status_code == 200:
                    output_path.parent.mkdir(parents=True, exist_ok=True)
                    output_path.write_bytes(response.content)

                    return VoiceGenerationResult(
                        success=True,
                        output_path=output_path,
                        generation_time_seconds=time.time() - start,
                        provider="elevenlabs",
                        character_id=voice.character_id,
                        text_spoken=text,
                        voice_id=voice_id,
                    )
                else:
                    return VoiceGenerationResult(
                        success=False,
                        error=f"ElevenLabs API error: {response.status_code} - {response.text}",
                        provider="elevenlabs",
                    )

        except Exception as e:
            return VoiceGenerationResult(
                success=False,
                error=f"ElevenLabs generation failed: {str(e)}",
                provider="elevenlabs",
            )

    async def _get_or_create_voice(self, voice: CharacterVoice) -> str | None:
        """Get a suitable voice ID or create one via voice design."""
        # Try to find a matching pre-made voice
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.get(
                    f"{self.base_url}/voices",
                    headers={"xi-api-key": self.api_key},
                )

                if response.status_code == 200:
                    voices = response.json().get("voices", [])

                    # Simple matching based on gender/age
                    for v in voices:
                        labels = v.get("labels", {})
                        if (
                            labels.get("gender", "").lower() == voice.gender.lower()
                            and labels.get("age", "").lower() in voice.age_range.lower()
                        ):
                            return v["voice_id"]

                    # Return first available if no match
                    if voices:
                        return voices[0]["voice_id"]

        except Exception as e:
            logger.warning("Failed to get voices", error=str(e))

        return None

    async def clone_voice(
        self,
        reference_audio: Path,
        voice_name: str,
        description: str = "",
    ) -> str | None:
        """Clone a voice from reference audio."""
        if not self.is_available():
            return None

        try:
            async with httpx.AsyncClient(timeout=120) as client:
                files = {
                    "files": (reference_audio.name, reference_audio.read_bytes()),
                }
                data = {
                    "name": voice_name,
                    "description": description,
                }

                response = await client.post(
                    f"{self.base_url}/voices/add",
                    headers={"xi-api-key": self.api_key},
                    files=files,
                    data=data,
                )

                if response.status_code == 200:
                    return response.json().get("voice_id")

        except Exception as e:
            logger.error("Voice cloning failed", error=str(e))

        return None

    async def generate_sound_effect(
        self,
        description: str,
        output_path: Path,
        duration_seconds: float = 5.0,
    ) -> AudioGenerationResult:
        """Generate sound effect with ElevenLabs."""
        import time
        start = time.time()

        if not self.is_available():
            return AudioGenerationResult(
                success=False,
                error="ElevenLabs API key not configured",
                provider="elevenlabs",
            )

        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    f"{self.base_url}/sound-generation",
                    headers={
                        "xi-api-key": self.api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "text": description,
                        "duration_seconds": duration_seconds,
                    },
                )

                if response.status_code == 200:
                    output_path.parent.mkdir(parents=True, exist_ok=True)
                    output_path.write_bytes(response.content)

                    return AudioGenerationResult(
                        success=True,
                        output_path=output_path,
                        duration_seconds=duration_seconds,
                        generation_time_seconds=time.time() - start,
                        provider="elevenlabs",
                    )
                else:
                    return AudioGenerationResult(
                        success=False,
                        error=f"ElevenLabs SFX error: {response.status_code}",
                        provider="elevenlabs",
                    )

        except Exception as e:
            return AudioGenerationResult(
                success=False,
                error=f"ElevenLabs SFX failed: {str(e)}",
                provider="elevenlabs",
            )


class F5TTSVoiceGenerator:
    """
    F5-TTS open source voice generation.

    Best for: Self-hosted, zero-shot voice cloning, good quality.
    GitHub: https://github.com/SWivid/F5-TTS
    """

    def __init__(
        self,
        model_path: Path | None = None,
        device: str = "cuda",
    ):
        self.model_path = model_path
        self.device = device
        self._model = None

    def is_available(self) -> bool:
        """Check if F5-TTS is available."""
        try:
            # Check if f5_tts is installed
            import importlib.util
            return importlib.util.find_spec("f5_tts") is not None
        except ImportError:
            return False

    async def generate(
        self,
        text: str,
        voice: CharacterVoice,
        output_path: Path,
        **kwargs: Any,
    ) -> VoiceGenerationResult:
        """Generate speech with F5-TTS."""
        import time
        start = time.time()

        if not self.is_available():
            return VoiceGenerationResult(
                success=False,
                error="F5-TTS not installed. pip install f5-tts",
                provider="f5_tts",
            )

        reference_audio = voice.f5_reference_audio
        if not reference_audio or not reference_audio.exists():
            return VoiceGenerationResult(
                success=False,
                error="F5-TTS requires reference audio for voice cloning",
                provider="f5_tts",
            )

        try:
            # F5-TTS inference
            from f5_tts.api import F5TTS

            if self._model is None:
                self._model = F5TTS()

            output_path.parent.mkdir(parents=True, exist_ok=True)

            # Generate with voice cloning
            self._model.infer(
                ref_audio=str(reference_audio),
                ref_text="",  # Auto-transcribe
                gen_text=text,
                file_wave=str(output_path),
            )

            return VoiceGenerationResult(
                success=True,
                output_path=output_path,
                generation_time_seconds=time.time() - start,
                provider="f5_tts",
                character_id=voice.character_id,
                text_spoken=text,
            )

        except Exception as e:
            return VoiceGenerationResult(
                success=False,
                error=f"F5-TTS generation failed: {str(e)}",
                provider="f5_tts",
            )

    async def clone_voice(
        self,
        reference_audio: Path,
        voice_name: str,
    ) -> str:
        """F5-TTS uses reference audio directly, no separate cloning step."""
        # Return the path as the "voice ID"
        return str(reference_audio)


# =============================================================================
# Lip Sync Generators
# =============================================================================


class MuseTalkLipSync:
    """
    MuseTalk real-time lip sync.

    Best for: Real-time (30fps+), high quality.
    GitHub: https://github.com/TMElyralab/MuseTalk
    """

    def __init__(
        self,
        musetalk_path: Path | None = None,
        device: str = "cuda",
    ):
        self.musetalk_path = musetalk_path or Path("MuseTalk")
        self.device = device

    def is_available(self) -> bool:
        """Check if MuseTalk is available."""
        inference_script = self.musetalk_path / "musetalk" / "real_time_inference.py"
        return inference_script.exists()

    async def generate(
        self,
        video_path: Path,
        audio_path: Path,
        output_path: Path,
    ) -> LipSyncResult:
        """Generate lip-synced video."""
        import time
        start = time.time()

        if not self.is_available():
            return LipSyncResult(
                success=False,
                error="MuseTalk not available",
            )

        try:
            cmd = [
                "python",
                str(self.musetalk_path / "musetalk" / "real_time_inference.py"),
                "--video_path", str(video_path),
                "--audio_path", str(audio_path),
                "--output_path", str(output_path),
            ]

            result = subprocess.run(
                cmd,
                capture_output=True,
                timeout=600,
                cwd=str(self.musetalk_path),
            )

            if result.returncode == 0:
                return LipSyncResult(
                    success=True,
                    output_video_path=output_path,
                    input_video_path=video_path,
                    audio_path=audio_path,
                    generation_time_seconds=time.time() - start,
                )
            else:
                return LipSyncResult(
                    success=False,
                    error=f"MuseTalk failed: {result.stderr.decode()[:500]}",
                )

        except Exception as e:
            return LipSyncResult(
                success=False,
                error=f"MuseTalk error: {str(e)}",
            )


class SadTalkerLipSync:
    """
    SadTalker lip sync from single image.

    Best for: Working with static images, facial animation.
    GitHub: https://github.com/OpenTalker/SadTalker
    """

    def __init__(
        self,
        sadtalker_path: Path | None = None,
        device: str = "cuda",
    ):
        self.sadtalker_path = sadtalker_path or Path("SadTalker")
        self.device = device

    def is_available(self) -> bool:
        """Check if SadTalker is available."""
        inference_script = self.sadtalker_path / "inference.py"
        return inference_script.exists()

    async def generate_from_image(
        self,
        image_path: Path,
        audio_path: Path,
        output_path: Path,
        preprocess: str = "crop",  # crop, resize, full
        still: bool = False,  # Use still mode for less motion
    ) -> LipSyncResult:
        """Generate talking head video from single image."""
        import time
        start = time.time()

        if not self.is_available():
            return LipSyncResult(
                success=False,
                error="SadTalker not available",
            )

        try:
            cmd = [
                "python",
                str(self.sadtalker_path / "inference.py"),
                "--source_image", str(image_path),
                "--driven_audio", str(audio_path),
                "--result_dir", str(output_path.parent),
                "--preprocess", preprocess,
            ]

            if still:
                cmd.append("--still")

            result = subprocess.run(
                cmd,
                capture_output=True,
                timeout=600,
                cwd=str(self.sadtalker_path),
            )

            if result.returncode == 0:
                # Find the generated video
                generated_videos = list(output_path.parent.glob("*.mp4"))
                if generated_videos:
                    # Rename to expected output
                    generated_videos[0].rename(output_path)

                    return LipSyncResult(
                        success=True,
                        output_video_path=output_path,
                        audio_path=audio_path,
                        generation_time_seconds=time.time() - start,
                    )

            return LipSyncResult(
                success=False,
                error=f"SadTalker failed: {result.stderr.decode()[:500]}",
            )

        except Exception as e:
            return LipSyncResult(
                success=False,
                error=f"SadTalker error: {str(e)}",
            )


# =============================================================================
# Audio Post-Processing
# =============================================================================


@dataclass
class AudioMixSettings:
    """Settings for audio mixing."""

    music_volume: float = 0.7  # 0-1
    dialogue_volume: float = 1.0
    sfx_volume: float = 0.8
    ambient_volume: float = 0.4

    # Spatial
    enable_spatial: bool = False
    reverb_amount: float = 0.2

    # Mastering
    normalize: bool = True
    target_loudness_lufs: float = -14.0  # Streaming standard
    limiter: bool = True


class AudioPostProcessor:
    """Post-processing for audio mixing and mastering."""

    def __init__(self, output_format: str = "wav"):
        self.output_format = output_format

    async def mix_stems(
        self,
        stems: dict[str, Path],  # {"music": path, "dialogue": path, "sfx": path}
        output_path: Path,
        settings: AudioMixSettings | None = None,
    ) -> AudioGenerationResult:
        """Mix multiple audio stems into final mix."""
        import time
        start = time.time()

        settings = settings or AudioMixSettings()

        try:
            from pydub import AudioSegment

            # Load stems
            mixed = None
            durations = []

            for stem_name, stem_path in stems.items():
                if not stem_path.exists():
                    continue

                audio = AudioSegment.from_file(str(stem_path))
                durations.append(len(audio))

                # Apply volume
                volume_db = {
                    "music": 20 * (settings.music_volume - 1) if settings.music_volume > 0 else -60,
                    "dialogue": 20 * (settings.dialogue_volume - 1) if settings.dialogue_volume > 0 else -60,
                    "sfx": 20 * (settings.sfx_volume - 1) if settings.sfx_volume > 0 else -60,
                    "ambient": 20 * (settings.ambient_volume - 1) if settings.ambient_volume > 0 else -60,
                }.get(stem_name, 0)

                audio = audio + volume_db

                if mixed is None:
                    mixed = audio
                else:
                    # Pad shorter audio
                    if len(audio) < len(mixed):
                        audio = audio + AudioSegment.silent(duration=len(mixed) - len(audio))
                    elif len(audio) > len(mixed):
                        mixed = mixed + AudioSegment.silent(duration=len(audio) - len(mixed))
                    mixed = mixed.overlay(audio)

            if mixed is None:
                return AudioGenerationResult(
                    success=False,
                    error="No valid audio stems to mix",
                )

            # Normalize if requested
            if settings.normalize:
                mixed = mixed.normalize()

            # Export
            output_path.parent.mkdir(parents=True, exist_ok=True)
            mixed.export(str(output_path), format=self.output_format)

            return AudioGenerationResult(
                success=True,
                output_path=output_path,
                duration_seconds=len(mixed) / 1000.0,
                generation_time_seconds=time.time() - start,
                provider="pydub",
            )

        except ImportError:
            return AudioGenerationResult(
                success=False,
                error="pydub not installed. pip install pydub",
            )
        except Exception as e:
            return AudioGenerationResult(
                success=False,
                error=f"Audio mixing failed: {str(e)}",
            )


# =============================================================================
# Audio Director (Main Orchestrator)
# =============================================================================


class AudioDirector:
    """
    Main orchestrator for all audio generation.

    Coordinates music, voice, SFX, and lip sync generation
    based on the UniverseBible's audio style.
    """

    def __init__(
        self,
        bible: UniverseBible,
        output_dir: Path | None = None,
        music_provider: MusicProvider = MusicProvider.MUSICGEN,
        voice_provider: VoiceProvider = VoiceProvider.ELEVENLABS,
        sfx_provider: SFXProvider = SFXProvider.ELEVENLABS,
    ):
        self.bible = bible
        self.output_dir = output_dir or Path("output/audio")
        self.output_dir.mkdir(parents=True, exist_ok=True)

        # Provider preferences
        self.music_provider = music_provider
        self.voice_provider = voice_provider
        self.sfx_provider = sfx_provider

        # Lazy-initialized generators
        self._music_gen: MusicGeneratorProtocol | None = None
        self._voice_gen: VoiceGeneratorProtocol | None = None
        self._elevenlabs: ElevenLabsVoiceGenerator | None = None
        self._lip_sync: MuseTalkLipSync | None = None
        self._post_processor = AudioPostProcessor()

        # Character voice cache
        self._character_voices: dict[str, CharacterVoice] = {}

    @property
    def audio_style(self) -> AudioStyle:
        """Get audio style from bible."""
        return self.bible.audio or AudioStyle()

    def _get_music_generator(self) -> MusicGeneratorProtocol | None:
        """Get music generator based on preference."""
        if self._music_gen is not None:
            return self._music_gen

        if self.music_provider == MusicProvider.SUNO:
            gen = SunoMusicGenerator()
            if gen.is_available():
                self._music_gen = gen
                return gen

        if self.music_provider == MusicProvider.MUSICGEN:
            gen = MusicGenGenerator()
            if gen.is_available():
                self._music_gen = gen
                return gen

        # Fallback to any available
        for provider in [MusicProvider.MUSICGEN, MusicProvider.SUNO]:
            if provider == MusicProvider.MUSICGEN:
                gen = MusicGenGenerator()
            else:
                gen = SunoMusicGenerator()

            if gen.is_available():
                self._music_gen = gen
                return gen

        return None

    def _get_voice_generator(self) -> VoiceGeneratorProtocol | None:
        """Get voice generator based on preference."""
        if self.voice_provider == VoiceProvider.ELEVENLABS:
            if self._elevenlabs is None:
                self._elevenlabs = ElevenLabsVoiceGenerator()
            if self._elevenlabs.is_available():
                return self._elevenlabs

        if self.voice_provider == VoiceProvider.F5_TTS:
            gen = F5TTSVoiceGenerator()
            if gen.is_available():
                return gen

        # Fallback
        if self._elevenlabs is None:
            self._elevenlabs = ElevenLabsVoiceGenerator()
        if self._elevenlabs.is_available():
            return self._elevenlabs

        gen = F5TTSVoiceGenerator()
        if gen.is_available():
            return gen

        return None

    def get_character_voice(self, character_id: str) -> CharacterVoice | None:
        """Get or create voice profile for a character."""
        if character_id in self._character_voices:
            return self._character_voices[character_id]

        character = self.bible.get_character(character_id)
        if not character:
            return None

        # Build voice from character description
        voice = CharacterVoice(
            character_id=character_id,
            voice_description=character.voice or "",
            # Infer from description
            gender=self._infer_gender(character),
            age_range=self._infer_age(character),
        )

        self._character_voices[character_id] = voice
        return voice

    def _infer_gender(self, character: Character) -> str:
        """Infer gender from character description."""
        if not character.physical:
            return "neutral"

        desc = f"{character.physical.build or ''} {character.physical.hair or ''}".lower()
        if any(w in desc for w in ["beard", "muscular", "broad"]):
            return "male"
        if any(w in desc for w in ["long hair", "slender", "graceful"]):
            return "female"
        return "neutral"

    def _infer_age(self, character: Character) -> str:
        """Infer age range from character."""
        desc = (character.backstory or "").lower()
        if any(w in desc for w in ["young", "youth", "child"]):
            return "teen"
        if any(w in desc for w in ["ancient", "old", "elder", "wise"]):
            return "elderly"
        return "adult"

    async def generate_music_cue(
        self,
        cue: MusicCue,
        output_path: Path | None = None,
    ) -> MusicGenerationResult:
        """Generate music for a cue based on universe style."""
        gen = self._get_music_generator()
        if not gen:
            return MusicGenerationResult(
                success=False,
                error="No music generator available",
            )

        # Build prompt from cue and bible style
        prompt_parts = [cue.description]

        if self.audio_style.music_style:
            prompt_parts.append(f"Style: {self.audio_style.music_style}")

        if cue.use_signature_instruments and self.audio_style.signature_instruments:
            instruments = ", ".join(self.audio_style.signature_instruments[:3])
            prompt_parts.append(f"Instruments: {instruments}")

        if self.audio_style.tempo:
            prompt_parts.append(f"Tempo: {self.audio_style.tempo}")

        prompt = ". ".join(prompt_parts)

        # Generate
        if output_path is None:
            output_path = self.output_dir / "music" / f"{cue.cue_id}.wav"

        result = await gen.generate(
            prompt=prompt,
            duration_seconds=cue.duration_seconds,
            output_path=output_path,
        )

        result.cue_id = cue.cue_id
        result.prompt_used = prompt

        return result

    async def generate_dialogue(
        self,
        character_id: str,
        text: str,
        output_path: Path | None = None,
        emotion: str | None = None,
    ) -> VoiceGenerationResult:
        """Generate character dialogue."""
        gen = self._get_voice_generator()
        if not gen:
            return VoiceGenerationResult(
                success=False,
                error="No voice generator available",
            )

        voice = self.get_character_voice(character_id)
        if not voice:
            return VoiceGenerationResult(
                success=False,
                error=f"Character not found: {character_id}",
            )

        if output_path is None:
            text_hash = hashlib.md5(text.encode()).hexdigest()[:8]
            output_path = self.output_dir / "dialogue" / f"{character_id}_{text_hash}.wav"

        return await gen.generate(
            text=text,
            voice=voice,
            output_path=output_path,
            emotion=emotion,
        )

    async def generate_sound_effect(
        self,
        description: str,
        output_path: Path | None = None,
        duration_seconds: float = 5.0,
    ) -> AudioGenerationResult:
        """Generate sound effect."""
        if self._elevenlabs is None:
            self._elevenlabs = ElevenLabsVoiceGenerator()

        if not self._elevenlabs.is_available():
            return AudioGenerationResult(
                success=False,
                error="No SFX generator available (ElevenLabs key required)",
            )

        if output_path is None:
            desc_hash = hashlib.md5(description.encode()).hexdigest()[:8]
            output_path = self.output_dir / "sfx" / f"sfx_{desc_hash}.wav"

        return await self._elevenlabs.generate_sound_effect(
            description=description,
            output_path=output_path,
            duration_seconds=duration_seconds,
        )

    async def generate_scene_audio(
        self,
        scene_id: str,
        dialogue_items: list[tuple[str, str]],  # [(character_id, text), ...]
        music_cue: MusicCue | None = None,
        sfx_items: list[str] | None = None,  # ["explosion", "footsteps", ...]
    ) -> dict[str, Path]:
        """
        Generate all audio for a scene.

        Returns dict of audio file paths keyed by type.
        """
        scene_dir = self.output_dir / "scenes" / scene_id
        scene_dir.mkdir(parents=True, exist_ok=True)

        results = {}

        # Generate music
        if music_cue:
            music_result = await self.generate_music_cue(
                cue=music_cue,
                output_path=scene_dir / "music.wav",
            )
            if music_result.success and music_result.output_path:
                results["music"] = music_result.output_path

        # Generate dialogue
        dialogue_paths = []
        for i, (char_id, text) in enumerate(dialogue_items):
            result = await self.generate_dialogue(
                character_id=char_id,
                text=text,
                output_path=scene_dir / f"dialogue_{i:03d}_{char_id}.wav",
            )
            if result.success and result.output_path:
                dialogue_paths.append(result.output_path)

        if dialogue_paths:
            results["dialogue"] = dialogue_paths[0]  # First for now
            results["all_dialogue"] = dialogue_paths

        # Generate SFX
        if sfx_items:
            sfx_paths = []
            for i, sfx_desc in enumerate(sfx_items):
                result = await self.generate_sound_effect(
                    description=sfx_desc,
                    output_path=scene_dir / f"sfx_{i:03d}.wav",
                )
                if result.success and result.output_path:
                    sfx_paths.append(result.output_path)

            if sfx_paths:
                results["sfx"] = sfx_paths

        return results

    async def apply_lip_sync(
        self,
        video_path: Path,
        audio_path: Path,
        output_path: Path | None = None,
    ) -> LipSyncResult:
        """Apply lip sync to video with audio."""
        if self._lip_sync is None:
            self._lip_sync = MuseTalkLipSync()

        if not self._lip_sync.is_available():
            # Try SadTalker
            sadtalker = SadTalkerLipSync()
            if sadtalker.is_available():
                if output_path is None:
                    output_path = video_path.with_name(f"{video_path.stem}_lipsync.mp4")
                return await sadtalker.generate_from_image(
                    image_path=video_path,  # Works if it's a single image
                    audio_path=audio_path,
                    output_path=output_path,
                )

            return LipSyncResult(
                success=False,
                error="No lip sync generator available",
            )

        if output_path is None:
            output_path = video_path.with_name(f"{video_path.stem}_lipsync.mp4")

        return await self._lip_sync.generate(
            video_path=video_path,
            audio_path=audio_path,
            output_path=output_path,
        )


# =============================================================================
# Convenience Functions
# =============================================================================


def get_audio_requirements() -> dict[str, Any]:
    """Get hardware/software requirements for audio generation."""
    return {
        "music": {
            "musicgen": {
                "gpu_memory_gb": 8,
                "package": "pip install audiocraft",
                "note": "Open source, runs locally",
            },
            "suno": {
                "api_key": "SUNO_API_KEY",
                "note": "Best for full songs with vocals",
            },
        },
        "voice": {
            "elevenlabs": {
                "api_key": "ELEVENLABS_API_KEY",
                "note": "Best quality, voice cloning, SFX",
            },
            "f5_tts": {
                "gpu_memory_gb": 4,
                "package": "pip install f5-tts",
                "note": "Open source, zero-shot cloning",
            },
        },
        "lip_sync": {
            "musetalk": {
                "gpu_memory_gb": 8,
                "repo": "https://github.com/TMElyralab/MuseTalk",
                "note": "Real-time 30fps+",
            },
            "sadtalker": {
                "gpu_memory_gb": 6,
                "repo": "https://github.com/OpenTalker/SadTalker",
                "note": "Works with single images",
            },
        },
        "post_processing": {
            "package": "pip install pydub",
            "system": "ffmpeg",
        },
    }


async def create_audio_director(
    bible_path: Path,
    output_dir: Path | None = None,
) -> AudioDirector:
    """Create AudioDirector from bible file."""
    from .bible import load_bible

    bible = load_bible(bible_path)
    return AudioDirector(bible=bible, output_dir=output_dir)
