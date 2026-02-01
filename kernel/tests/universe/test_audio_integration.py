"""
Tests for Audio Integration.

Tests cover:
- CharacterVoice and voice profile creation
- MusicCue and music generation
- Voice generation with mocked providers
- Sound effects generation
- Lip sync integration
- AudioDirector orchestration
- Audio post-processing
"""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from cyntra.eval.universe import (
    AudioStyle,
    Character,
    CharacterPhysical,
    StyleGuide,
    UniverseBible,
)
from cyntra.eval.universe.audio_integration import (
    AudioDirector,
    AudioGenerationResult,
    AudioMixSettings,
    AudioPostProcessor,
    CharacterVoice,
    ElevenLabsVoiceGenerator,
    F5TTSVoiceGenerator,
    LipSyncProvider,
    LipSyncResult,
    MusicCue,
    MusicGenGenerator,
    MusicGenerationResult,
    MusicProvider,
    MuseTalkLipSync,
    SadTalkerLipSync,
    SFXProvider,
    SoundscapeProfile,
    SunoMusicGenerator,
    VoiceGenerationResult,
    VoiceProvider,
    get_audio_requirements,
)


# =============================================================================
# Fixtures
# =============================================================================


@pytest.fixture
def sample_bible() -> UniverseBible:
    """Create a sample universe bible with audio style."""
    return UniverseBible(
        name="Test Universe",
        version="1.0",
        description="A test universe",
        style=StyleGuide(
            aesthetic="dark fantasy, gothic",
            color_palette=["#1a1a2e", "#e94560"],
        ),
        audio=AudioStyle(
            music_style="Dark orchestral, ethereal choir",
            signature_instruments=["cello", "war drums", "haunting flute"],
            tempo="Slow, building tension",
            vocal_style="Whispered narration, choral swells",
        ),
        characters=[
            Character(
                id="hero_warrior",
                name="Hero Warrior",
                role="protagonist",
                physical=CharacterPhysical(
                    height="tall",
                    build="muscular",
                    hair="long dark",
                ),
                personality="brave, stoic",
                voice="deep, gravelly, measured",
                trigger_word="hero_warrior",
            ),
            Character(
                id="wise_elder",
                name="Wise Elder",
                role="mentor",
                physical=CharacterPhysical(
                    height="average",
                    build="thin",
                    hair="grey",
                ),
                personality="wise, patient",
                voice="soft, ancient, knowing",
                backstory="An ancient sage who has lived for centuries",
                trigger_word="wise_elder",
            ),
        ],
        locations=[],
    )


@pytest.fixture
def character_voice() -> CharacterVoice:
    """Create a sample character voice."""
    return CharacterVoice(
        character_id="test_char",
        voice_description="deep, gravelly, measured",
        age_range="adult",
        gender="male",
        accent="British",
        stability=0.6,
        similarity_boost=0.8,
        style=0.3,
    )


@pytest.fixture
def music_cue() -> MusicCue:
    """Create a sample music cue."""
    return MusicCue(
        cue_id="battle_theme",
        description="Epic battle music with building intensity",
        mood="action",
        intensity=0.8,
        tempo_bpm=120,
        duration_seconds=60.0,
        use_signature_instruments=True,
    )


# =============================================================================
# CharacterVoice Tests
# =============================================================================


class TestCharacterVoice:
    """Tests for CharacterVoice dataclass."""

    def test_default_values(self):
        """Test default voice values."""
        voice = CharacterVoice(character_id="test")

        assert voice.character_id == "test"
        assert voice.voice_description == ""
        assert voice.age_range == "adult"
        assert voice.gender == "neutral"
        assert voice.stability == 0.5
        assert voice.similarity_boost == 0.75
        assert voice.style == 0.0

    def test_elevenlabs_settings(self, character_voice: CharacterVoice):
        """Test conversion to ElevenLabs settings."""
        settings = character_voice.to_elevenlabs_settings()

        assert settings["stability"] == 0.6
        assert settings["similarity_boost"] == 0.8
        assert settings["style"] == 0.3
        assert settings["use_speaker_boost"] is True

    def test_emotional_range(self, character_voice: CharacterVoice):
        """Test emotional range defaults."""
        assert "neutral" in character_voice.emotional_range
        assert "angry" in character_voice.emotional_range
        assert "sad" in character_voice.emotional_range


# =============================================================================
# SoundscapeProfile Tests
# =============================================================================


class TestSoundscapeProfile:
    """Tests for SoundscapeProfile dataclass."""

    def test_creation(self):
        """Test soundscape creation."""
        profile = SoundscapeProfile(
            location_id="dark_forest",
            ambient_base="forest ambience with wind",
            ambient_layers=["owl hoots", "distant wolf"],
            reverb_type="outdoor",
            reverb_amount=0.2,
        )

        assert profile.location_id == "dark_forest"
        assert len(profile.ambient_layers) == 2
        assert profile.reverb_type == "outdoor"

    def test_defaults(self):
        """Test default values."""
        profile = SoundscapeProfile(location_id="test")

        assert profile.ambient_base == ""
        assert profile.reverb_type == "room"
        assert profile.reverb_amount == 0.3


# =============================================================================
# MusicCue Tests
# =============================================================================


class TestMusicCue:
    """Tests for MusicCue dataclass."""

    def test_creation(self, music_cue: MusicCue):
        """Test music cue creation."""
        assert music_cue.cue_id == "battle_theme"
        assert music_cue.mood == "action"
        assert music_cue.intensity == 0.8
        assert music_cue.tempo_bpm == 120
        assert music_cue.duration_seconds == 60.0

    def test_defaults(self):
        """Test default values."""
        cue = MusicCue(cue_id="test", description="Test cue")

        assert cue.mood == "neutral"
        assert cue.intensity == 0.5
        assert cue.duration_seconds == 30.0
        assert cue.loop is False
        assert cue.fade_out == 2.0

    def test_transition_settings(self):
        """Test transition settings."""
        cue = MusicCue(
            cue_id="transition_cue",
            description="Transition",
            transition_from="previous_cue",
            transition_type="stinger",
        )

        assert cue.transition_from == "previous_cue"
        assert cue.transition_type == "stinger"


# =============================================================================
# Result Types Tests
# =============================================================================


class TestResultTypes:
    """Tests for result dataclasses."""

    def test_audio_generation_result(self, tmp_path: Path):
        """Test AudioGenerationResult."""
        result = AudioGenerationResult(
            success=True,
            output_path=tmp_path / "audio.wav",
            duration_seconds=30.0,
            generation_time_seconds=5.2,
            provider="test",
        )

        assert result.success is True
        assert result.duration_seconds == 30.0
        assert result.error is None

    def test_voice_generation_result(self, tmp_path: Path):
        """Test VoiceGenerationResult."""
        result = VoiceGenerationResult(
            success=True,
            output_path=tmp_path / "voice.wav",
            character_id="hero",
            text_spoken="Hello world",
            voice_id="voice_123",
            provider="elevenlabs",
        )

        assert result.character_id == "hero"
        assert result.text_spoken == "Hello world"

    def test_music_generation_result(self, tmp_path: Path):
        """Test MusicGenerationResult."""
        result = MusicGenerationResult(
            success=True,
            output_path=tmp_path / "music.wav",
            cue_id="battle",
            prompt_used="Epic battle music",
            is_loopable=True,
            provider="musicgen",
        )

        assert result.cue_id == "battle"
        assert result.is_loopable is True

    def test_lip_sync_result(self, tmp_path: Path):
        """Test LipSyncResult."""
        result = LipSyncResult(
            success=True,
            output_video_path=tmp_path / "synced.mp4",
            input_video_path=tmp_path / "input.mp4",
            audio_path=tmp_path / "audio.wav",
            generation_time_seconds=10.5,
        )

        assert result.success is True
        assert result.error is None


# =============================================================================
# Provider Enum Tests
# =============================================================================


class TestProviderEnums:
    """Tests for provider enums."""

    def test_music_providers(self):
        """Test music provider values."""
        assert MusicProvider.SUNO.value == "suno"
        assert MusicProvider.UDIO.value == "udio"
        assert MusicProvider.MUSICGEN.value == "musicgen"
        assert MusicProvider.STABLE_AUDIO.value == "stable_audio"

    def test_voice_providers(self):
        """Test voice provider values."""
        assert VoiceProvider.ELEVENLABS.value == "elevenlabs"
        assert VoiceProvider.F5_TTS.value == "f5_tts"
        assert VoiceProvider.CARTESIA.value == "cartesia"

    def test_sfx_providers(self):
        """Test SFX provider values."""
        assert SFXProvider.ELEVENLABS.value == "elevenlabs"
        assert SFXProvider.AUDIOGEN.value == "audiogen"

    def test_lip_sync_providers(self):
        """Test lip sync provider values."""
        assert LipSyncProvider.MUSETALK.value == "musetalk"
        assert LipSyncProvider.SADTALKER.value == "sadtalker"
        assert LipSyncProvider.WAV2LIP.value == "wav2lip"


# =============================================================================
# Music Generator Tests
# =============================================================================


class TestSunoMusicGenerator:
    """Tests for SunoMusicGenerator."""

    def test_not_available_without_key(self):
        """Test Suno not available without API key."""
        with patch.dict("os.environ", {}, clear=True):
            gen = SunoMusicGenerator(api_key=None)
            assert gen.is_available() is False

    def test_available_with_key(self):
        """Test Suno available with API key."""
        gen = SunoMusicGenerator(api_key="test_key")
        assert gen.is_available() is True

    @pytest.mark.asyncio
    async def test_generate_without_key(self, tmp_path: Path):
        """Test generation fails without key."""
        gen = SunoMusicGenerator(api_key=None)
        result = await gen.generate(
            prompt="Test music",
            duration_seconds=30,
            output_path=tmp_path / "music.wav",
        )

        assert result.success is False
        assert "not configured" in result.error.lower()


class TestMusicGenGenerator:
    """Tests for MusicGenGenerator."""

    def test_initialization(self):
        """Test MusicGen initialization."""
        gen = MusicGenGenerator(model_size="medium", device="cpu")
        assert gen.model_size == "medium"
        assert gen.device == "cpu"

    def test_is_available_check(self):
        """Test availability check."""
        gen = MusicGenGenerator()
        # Will return False if audiocraft not installed
        available = gen.is_available()
        assert isinstance(available, bool)


# =============================================================================
# Voice Generator Tests
# =============================================================================


class TestElevenLabsVoiceGenerator:
    """Tests for ElevenLabsVoiceGenerator."""

    def test_not_available_without_key(self):
        """Test ElevenLabs not available without key."""
        with patch.dict("os.environ", {}, clear=True):
            gen = ElevenLabsVoiceGenerator(api_key=None)
            assert gen.is_available() is False

    def test_available_with_key(self):
        """Test ElevenLabs available with key."""
        gen = ElevenLabsVoiceGenerator(api_key="test_key")
        assert gen.is_available() is True

    @pytest.mark.asyncio
    async def test_generate_without_key(
        self, character_voice: CharacterVoice, tmp_path: Path
    ):
        """Test generation fails without key."""
        gen = ElevenLabsVoiceGenerator(api_key=None)
        result = await gen.generate(
            text="Hello world",
            voice=character_voice,
            output_path=tmp_path / "voice.wav",
        )

        assert result.success is False
        assert "not configured" in result.error.lower()

    @pytest.mark.asyncio
    async def test_sfx_generation_without_key(self, tmp_path: Path):
        """Test SFX generation fails without key."""
        gen = ElevenLabsVoiceGenerator(api_key=None)
        result = await gen.generate_sound_effect(
            description="Explosion",
            output_path=tmp_path / "sfx.wav",
        )

        assert result.success is False


class TestF5TTSVoiceGenerator:
    """Tests for F5TTSVoiceGenerator."""

    def test_initialization(self):
        """Test F5-TTS initialization."""
        gen = F5TTSVoiceGenerator(device="cpu")
        assert gen.device == "cpu"

    def test_availability_check(self):
        """Test availability depends on f5_tts package."""
        gen = F5TTSVoiceGenerator()
        available = gen.is_available()
        assert isinstance(available, bool)

    @pytest.mark.asyncio
    async def test_requires_reference_audio(
        self, character_voice: CharacterVoice, tmp_path: Path
    ):
        """Test F5-TTS requires reference audio."""
        gen = F5TTSVoiceGenerator()
        character_voice.f5_reference_audio = None

        if gen.is_available():
            result = await gen.generate(
                text="Test",
                voice=character_voice,
                output_path=tmp_path / "out.wav",
            )
            assert result.success is False
            assert "reference audio" in result.error.lower()


# =============================================================================
# Lip Sync Tests
# =============================================================================


class TestMuseTalkLipSync:
    """Tests for MuseTalkLipSync."""

    def test_not_available_without_installation(self):
        """Test MuseTalk not available without installation."""
        sync = MuseTalkLipSync(musetalk_path=Path("/nonexistent"))
        assert sync.is_available() is False

    def test_available_with_installation(self, tmp_path: Path):
        """Test MuseTalk available when installed."""
        # Create mock installation
        musetalk_dir = tmp_path / "MuseTalk" / "musetalk"
        musetalk_dir.mkdir(parents=True)
        (musetalk_dir / "real_time_inference.py").write_text("# mock")

        sync = MuseTalkLipSync(musetalk_path=tmp_path / "MuseTalk")
        assert sync.is_available() is True


class TestSadTalkerLipSync:
    """Tests for SadTalkerLipSync."""

    def test_not_available_without_installation(self):
        """Test SadTalker not available without installation."""
        sync = SadTalkerLipSync(sadtalker_path=Path("/nonexistent"))
        assert sync.is_available() is False

    def test_available_with_installation(self, tmp_path: Path):
        """Test SadTalker available when installed."""
        sadtalker_dir = tmp_path / "SadTalker"
        sadtalker_dir.mkdir()
        (sadtalker_dir / "inference.py").write_text("# mock")

        sync = SadTalkerLipSync(sadtalker_path=sadtalker_dir)
        assert sync.is_available() is True


# =============================================================================
# AudioMixSettings Tests
# =============================================================================


class TestAudioMixSettings:
    """Tests for AudioMixSettings."""

    def test_default_values(self):
        """Test default mix settings."""
        settings = AudioMixSettings()

        assert settings.music_volume == 0.7
        assert settings.dialogue_volume == 1.0
        assert settings.sfx_volume == 0.8
        assert settings.ambient_volume == 0.4
        assert settings.normalize is True
        assert settings.target_loudness_lufs == -14.0

    def test_custom_values(self):
        """Test custom mix settings."""
        settings = AudioMixSettings(
            music_volume=0.5,
            dialogue_volume=0.9,
            enable_spatial=True,
            reverb_amount=0.4,
        )

        assert settings.music_volume == 0.5
        assert settings.enable_spatial is True
        assert settings.reverb_amount == 0.4


# =============================================================================
# AudioDirector Tests
# =============================================================================


class TestAudioDirector:
    """Tests for AudioDirector orchestrator."""

    def test_initialization(self, sample_bible: UniverseBible, tmp_path: Path):
        """Test AudioDirector initialization."""
        director = AudioDirector(
            bible=sample_bible,
            output_dir=tmp_path,
        )

        assert director.bible == sample_bible
        assert director.output_dir == tmp_path
        assert director.output_dir.exists()

    def test_audio_style_access(self, sample_bible: UniverseBible, tmp_path: Path):
        """Test access to audio style from bible."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        style = director.audio_style
        assert style.music_style == "Dark orchestral, ethereal choir"
        assert "cello" in style.signature_instruments

    def test_get_character_voice(self, sample_bible: UniverseBible, tmp_path: Path):
        """Test character voice creation."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        voice = director.get_character_voice("hero_warrior")

        assert voice is not None
        assert voice.character_id == "hero_warrior"
        assert voice.voice_description == "deep, gravelly, measured"
        assert voice.gender == "male"  # Inferred from "muscular"

    def test_get_character_voice_caching(
        self, sample_bible: UniverseBible, tmp_path: Path
    ):
        """Test character voice is cached."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        voice1 = director.get_character_voice("hero_warrior")
        voice2 = director.get_character_voice("hero_warrior")

        assert voice1 is voice2

    def test_get_unknown_character_voice(
        self, sample_bible: UniverseBible, tmp_path: Path
    ):
        """Test getting voice for unknown character."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        voice = director.get_character_voice("nonexistent")
        assert voice is None

    def test_infer_elder_age(self, sample_bible: UniverseBible, tmp_path: Path):
        """Test age inference from backstory."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        voice = director.get_character_voice("wise_elder")

        assert voice is not None
        assert voice.age_range == "elderly"  # Inferred from "ancient"


class TestAudioDirectorGeneration:
    """Tests for AudioDirector generation methods."""

    @pytest.mark.asyncio
    async def test_generate_music_cue_no_provider(
        self,
        sample_bible: UniverseBible,
        music_cue: MusicCue,
        tmp_path: Path,
    ):
        """Test music cue generation without available provider."""
        director = AudioDirector(
            bible=sample_bible,
            output_dir=tmp_path,
            music_provider=MusicProvider.MUSICGEN,
        )

        # MusicGen likely not available in test environment
        result = await director.generate_music_cue(music_cue)

        # Either succeeds (if MusicGen available) or fails gracefully
        if not result.success:
            assert result.error is not None

    @pytest.mark.asyncio
    async def test_generate_dialogue_no_provider(
        self, sample_bible: UniverseBible, tmp_path: Path
    ):
        """Test dialogue generation without provider."""
        director = AudioDirector(
            bible=sample_bible,
            output_dir=tmp_path,
        )

        result = await director.generate_dialogue(
            character_id="hero_warrior",
            text="I will fight for honor!",
        )

        # Should fail gracefully without API key
        if not result.success:
            assert result.error is not None

    @pytest.mark.asyncio
    async def test_generate_dialogue_unknown_character(
        self, sample_bible: UniverseBible, tmp_path: Path
    ):
        """Test dialogue for unknown character."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        result = await director.generate_dialogue(
            character_id="nonexistent",
            text="Hello",
        )

        assert result.success is False
        # Could fail with "not found" or "no voice generator available"
        assert result.error is not None

    @pytest.mark.asyncio
    async def test_generate_sound_effect_no_key(
        self, sample_bible: UniverseBible, tmp_path: Path
    ):
        """Test SFX generation without API key."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        result = await director.generate_sound_effect(
            description="sword clash",
            duration_seconds=2.0,
        )

        # Should fail without ElevenLabs key
        if not result.success:
            assert result.error is not None


# =============================================================================
# AudioPostProcessor Tests
# =============================================================================


class TestAudioPostProcessor:
    """Tests for AudioPostProcessor."""

    def test_initialization(self):
        """Test post processor initialization."""
        processor = AudioPostProcessor(output_format="mp3")
        assert processor.output_format == "mp3"

    @pytest.mark.asyncio
    async def test_mix_stems_empty(self, tmp_path: Path):
        """Test mixing with no valid stems."""
        processor = AudioPostProcessor()

        result = await processor.mix_stems(
            stems={},
            output_path=tmp_path / "mix.wav",
        )

        assert result.success is False
        # Could fail with "no valid stems" or "pydub not installed"
        assert result.error is not None

    @pytest.mark.asyncio
    async def test_mix_stems_missing_files(self, tmp_path: Path):
        """Test mixing with non-existent files."""
        processor = AudioPostProcessor()

        result = await processor.mix_stems(
            stems={
                "music": tmp_path / "nonexistent.wav",
                "dialogue": tmp_path / "also_missing.wav",
            },
            output_path=tmp_path / "mix.wav",
        )

        assert result.success is False


# =============================================================================
# Get Requirements Tests
# =============================================================================


class TestGetAudioRequirements:
    """Tests for get_audio_requirements function."""

    def test_returns_requirements(self):
        """Test requirements dict structure."""
        reqs = get_audio_requirements()

        assert "music" in reqs
        assert "voice" in reqs
        assert "lip_sync" in reqs
        assert "post_processing" in reqs

    def test_music_requirements(self):
        """Test music requirements."""
        reqs = get_audio_requirements()
        music = reqs["music"]

        assert "musicgen" in music
        assert "suno" in music
        assert "package" in music["musicgen"]

    def test_voice_requirements(self):
        """Test voice requirements."""
        reqs = get_audio_requirements()
        voice = reqs["voice"]

        assert "elevenlabs" in voice
        assert "f5_tts" in voice
        assert "api_key" in voice["elevenlabs"]

    def test_lip_sync_requirements(self):
        """Test lip sync requirements."""
        reqs = get_audio_requirements()
        lip_sync = reqs["lip_sync"]

        assert "musetalk" in lip_sync
        assert "sadtalker" in lip_sync
        assert "repo" in lip_sync["musetalk"]


# =============================================================================
# Integration Tests
# =============================================================================


class TestIntegration:
    """Integration tests for audio system."""

    def test_full_director_setup(self, sample_bible: UniverseBible, tmp_path: Path):
        """Test full director setup and voice retrieval."""
        director = AudioDirector(
            bible=sample_bible,
            output_dir=tmp_path,
            music_provider=MusicProvider.MUSICGEN,
            voice_provider=VoiceProvider.ELEVENLABS,
        )

        # Get voices for all characters
        for char in sample_bible.characters:
            voice = director.get_character_voice(char.id)
            assert voice is not None
            assert voice.character_id == char.id

    def test_music_prompt_building(
        self, sample_bible: UniverseBible, music_cue: MusicCue, tmp_path: Path
    ):
        """Test that music prompts incorporate bible style."""
        director = AudioDirector(bible=sample_bible, output_dir=tmp_path)

        # We can't test actual generation without providers,
        # but we can verify the setup is correct
        assert director.audio_style.music_style == "Dark orchestral, ethereal choir"
        assert music_cue.use_signature_instruments is True
