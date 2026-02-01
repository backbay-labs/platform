"""
Tests for UniVideo integration.

Tests cover:
- Configuration and enums
- UniVideoGenerator methods with mocked subprocess
- Bible integration for character reference gathering
- Error handling and edge cases
"""

from __future__ import annotations

import asyncio
import subprocess
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from cyntra.eval.universe import (
    Character,
    CharacterPhysical,
    StyleGuide,
    UniverseBible,
)
from cyntra.eval.universe.univideo_integration import (
    UniVideoConfig,
    UniVideoGenerator,
    UniVideoResult,
    UniVideoTask,
    UniVideoVariant,
    get_univideo_requirements,
)


# =============================================================================
# Fixtures
# =============================================================================


@pytest.fixture
def sample_bible() -> UniverseBible:
    """Create a sample universe bible for testing."""
    return UniverseBible(
        name="Test Universe",
        version="1.0",
        description="A test universe for UniVideo integration",
        style=StyleGuide(
            aesthetic="cinematic, dramatic lighting",
            color_palette=["#1a1a2e", "#e94560", "#ffd700"],
            lighting="volumetric, god rays",
        ),
        characters=[
            Character(
                id="hero_char",
                name="Hero Character",
                role="protagonist",
                physical=CharacterPhysical(
                    height="tall",
                    build="athletic",
                    hair="dark brown",
                    eyes="blue",
                ),
                personality="brave, determined",
                trigger_word="hero_char",
                reference_images=["references/hero_ref_001.png"],
            ),
            Character(
                id="sidekick_char",
                name="Sidekick Character",
                role="supporting",
                physical=CharacterPhysical(
                    height="average",
                    build="slim",
                    hair="blonde",
                    eyes="green",
                ),
                personality="witty, loyal",
                trigger_word="sidekick_char",
                reference_images=["references/sidekick_ref_001.png"],
            ),
            Character(
                id="no_ref_char",
                name="No Reference Character",
                role="supporting",
                physical=CharacterPhysical(
                    height="short",
                    build="stocky",
                ),
                personality="mysterious",
                trigger_word="no_ref_char",
                reference_images=[],  # No reference images
            ),
        ],
    )


@pytest.fixture
def univideo_config() -> UniVideoConfig:
    """Create a test UniVideo config."""
    return UniVideoConfig(
        checkpoint_dir=Path("ckpts/univideo"),
        variant=UniVideoVariant.HIDDEN,
        num_frames=49,
        height=480,
        width=720,
        fps=24,
        num_inference_steps=50,
        guidance_scale=7.5,
    )


@pytest.fixture
def temp_universe_dir(tmp_path: Path, sample_bible: UniverseBible) -> Path:
    """Create a temporary universe directory with reference images."""
    universe_dir = tmp_path / "test_universe"
    universe_dir.mkdir()

    # Create reference images directory
    refs_dir = universe_dir / "references"
    refs_dir.mkdir()

    # Create dummy reference images
    (refs_dir / "hero_ref_001.png").write_bytes(b"fake png data")
    (refs_dir / "sidekick_ref_001.png").write_bytes(b"fake png data")

    # Set universe_dir on bible
    sample_bible.universe_dir = universe_dir

    return universe_dir


# =============================================================================
# UniVideoTask Tests
# =============================================================================


class TestUniVideoTask:
    """Tests for UniVideoTask enum."""

    def test_task_values(self):
        """Test all task enum values."""
        assert UniVideoTask.UNDERSTANDING.value == "understanding"
        assert UniVideoTask.MULTI_ID.value == "multiid"
        assert UniVideoTask.TEXT_TO_VIDEO.value == "t2v"
        assert UniVideoTask.TEXT_TO_IMAGE.value == "t2i"
        assert UniVideoTask.IMAGE_TO_IMAGE_EDIT.value == "i2i_edit"
        assert UniVideoTask.IMAGE_TO_VIDEO.value == "i2v"
        assert UniVideoTask.VIDEO_TO_VIDEO_EDIT.value == "v2v_edit"
        assert UniVideoTask.IMAGE_VIDEO_TO_VIDEO_EDIT.value == "i+v2v_edit"

    def test_task_is_string_enum(self):
        """Test that tasks can be used as strings."""
        # Value comparison works with string
        assert UniVideoTask.MULTI_ID.value == "multiid"
        # Direct string comparison works due to str inheritance
        assert UniVideoTask.MULTI_ID == "multiid"


# =============================================================================
# UniVideoVariant Tests
# =============================================================================


class TestUniVideoVariant:
    """Tests for UniVideoVariant enum."""

    def test_variant_values(self):
        """Test variant enum values."""
        assert UniVideoVariant.HIDDEN.value == "univideo_qwen2p5vl7b_hidden_hunyuanvideo"
        assert UniVideoVariant.QUERIES.value == "univideo_qwen2p5vl7b_queries_hunyuanvideo"

    def test_variant_names_describe_architecture(self):
        """Test that variant names indicate the architecture."""
        # Hidden variant uses last layer hidden states
        assert "hidden" in UniVideoVariant.HIDDEN.value
        # Queries variant uses learned queries
        assert "queries" in UniVideoVariant.QUERIES.value


# =============================================================================
# UniVideoConfig Tests
# =============================================================================


class TestUniVideoConfig:
    """Tests for UniVideoConfig."""

    def test_default_config(self):
        """Test default configuration values."""
        config = UniVideoConfig()

        assert config.checkpoint_dir == Path("ckpts/univideo")
        assert config.variant == UniVideoVariant.HIDDEN
        assert config.num_frames == 49
        assert config.height == 480
        assert config.width == 720
        assert config.fps == 24
        assert config.num_inference_steps == 50
        assert config.guidance_scale == 7.5
        assert config.device == "cuda"
        assert config.dtype == "bfloat16"

    def test_custom_config(self):
        """Test custom configuration."""
        config = UniVideoConfig(
            num_frames=97,
            height=720,
            width=1280,
            variant=UniVideoVariant.QUERIES,
            num_inference_steps=30,
        )

        assert config.num_frames == 97
        assert config.height == 720
        assert config.width == 1280
        assert config.variant == UniVideoVariant.QUERIES
        assert config.num_inference_steps == 30

    def test_config_path(self):
        """Test config path generation."""
        config = UniVideoConfig(variant=UniVideoVariant.HIDDEN)
        assert config.config_path() == Path("configs/univideo_qwen2p5vl7b_hidden_hunyuanvideo.yaml")

        config = UniVideoConfig(variant=UniVideoVariant.QUERIES)
        assert config.config_path() == Path("configs/univideo_qwen2p5vl7b_queries_hunyuanvideo.yaml")


# =============================================================================
# UniVideoResult Tests
# =============================================================================


class TestUniVideoResult:
    """Tests for UniVideoResult dataclass."""

    def test_default_result(self):
        """Test default result values."""
        result = UniVideoResult(task=UniVideoTask.MULTI_ID)

        assert result.task == UniVideoTask.MULTI_ID
        assert result.output_path is None
        assert result.understanding_text is None
        assert result.success is False
        assert result.error is None
        assert result.generation_time_seconds == 0.0

    def test_successful_result(self):
        """Test successful generation result."""
        result = UniVideoResult(
            task=UniVideoTask.MULTI_ID,
            output_path=Path("/output/video.mp4"),
            success=True,
            generation_time_seconds=45.2,
        )

        assert result.success is True
        assert result.output_path == Path("/output/video.mp4")
        assert result.generation_time_seconds == 45.2

    def test_understanding_result(self):
        """Test understanding task result."""
        result = UniVideoResult(
            task=UniVideoTask.UNDERSTANDING,
            understanding_text="A person walking in a park.",
            success=True,
        )

        assert result.task == UniVideoTask.UNDERSTANDING
        assert result.understanding_text == "A person walking in a park."
        assert result.success is True

    def test_error_result(self):
        """Test error result."""
        result = UniVideoResult(
            task=UniVideoTask.TEXT_TO_VIDEO,
            error="CUDA out of memory",
            success=False,
        )

        assert result.success is False
        assert result.error == "CUDA out of memory"


# =============================================================================
# UniVideoGenerator Tests
# =============================================================================


class TestUniVideoGenerator:
    """Tests for UniVideoGenerator."""

    def test_generator_initialization(self, sample_bible: UniverseBible):
        """Test generator initialization."""
        generator = UniVideoGenerator(bible=sample_bible)

        assert generator.bible == sample_bible
        assert generator.config is not None
        assert generator.univideo_path == Path("UniVideo")

    def test_generator_with_custom_config(
        self,
        sample_bible: UniverseBible,
        univideo_config: UniVideoConfig,
    ):
        """Test generator with custom config."""
        generator = UniVideoGenerator(
            bible=sample_bible,
            config=univideo_config,
            univideo_path=Path("/custom/path"),
        )

        assert generator.config == univideo_config
        assert generator.univideo_path == Path("/custom/path")

    def test_is_available_when_not_installed(self, sample_bible: UniverseBible):
        """Test availability check when UniVideo not installed."""
        generator = UniVideoGenerator(
            bible=sample_bible,
            univideo_path=Path("/nonexistent/path"),
        )

        assert generator.is_available() is False

    def test_is_available_when_installed(
        self,
        sample_bible: UniverseBible,
        tmp_path: Path,
    ):
        """Test availability check when UniVideo is installed."""
        univideo_path = tmp_path / "UniVideo"
        univideo_path.mkdir()
        (univideo_path / "univideo_inference.py").write_text("# inference script")

        generator = UniVideoGenerator(
            bible=sample_bible,
            univideo_path=univideo_path,
        )

        assert generator.is_available() is True


class TestUniVideoGeneratorMethods:
    """Tests for UniVideoGenerator async methods with mocked subprocess."""

    @pytest.fixture
    def mock_generator(
        self,
        sample_bible: UniverseBible,
        tmp_path: Path,
    ) -> UniVideoGenerator:
        """Create a generator with mocked UniVideo installation."""
        univideo_path = tmp_path / "UniVideo"
        univideo_path.mkdir()
        (univideo_path / "univideo_inference.py").write_text("# mock script")
        (univideo_path / "configs").mkdir()

        return UniVideoGenerator(
            bible=sample_bible,
            univideo_path=univideo_path,
        )

    @pytest.mark.asyncio
    async def test_generate_multi_id_video_not_available(
        self,
        sample_bible: UniverseBible,
    ):
        """Test multi-ID generation when UniVideo not available."""
        generator = UniVideoGenerator(
            bible=sample_bible,
            univideo_path=Path("/nonexistent"),
        )

        result = await generator.generate_multi_id_video(
            prompt="Test prompt",
            reference_images=[Path("ref1.png")],
            output_path=Path("output.mp4"),
        )

        assert result.success is False
        assert "not available" in result.error.lower()

    @pytest.mark.asyncio
    async def test_generate_multi_id_video_success(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test successful multi-ID video generation."""
        output_path = tmp_path / "output" / "video.mp4"
        ref_images = [tmp_path / "ref1.png", tmp_path / "ref2.png"]

        # Create reference images
        for ref in ref_images:
            ref.write_bytes(b"fake image")

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""
        mock_result.stderr = b""

        with patch("subprocess.run", return_value=mock_result):
            result = await mock_generator.generate_multi_id_video(
                prompt="Two characters talking",
                reference_images=ref_images,
                output_path=output_path,
            )

        assert result.success is True
        assert result.task == UniVideoTask.MULTI_ID
        assert result.output_path == output_path
        assert result.generation_time_seconds > 0

    @pytest.mark.asyncio
    async def test_generate_multi_id_video_failure(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test multi-ID video generation failure."""
        mock_result = MagicMock()
        mock_result.returncode = 1
        mock_result.stderr = b"CUDA error: out of memory"

        with patch("subprocess.run", return_value=mock_result):
            result = await mock_generator.generate_multi_id_video(
                prompt="Test prompt",
                reference_images=[tmp_path / "ref.png"],
                output_path=tmp_path / "output.mp4",
            )

        assert result.success is False
        assert "CUDA" in result.error

    @pytest.mark.asyncio
    async def test_generate_multi_id_video_timeout(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test multi-ID video generation timeout."""
        with patch("subprocess.run", side_effect=subprocess.TimeoutExpired("cmd", 1200)):
            result = await mock_generator.generate_multi_id_video(
                prompt="Test prompt",
                reference_images=[tmp_path / "ref.png"],
                output_path=tmp_path / "output.mp4",
            )

        assert result.success is False
        assert "timed out" in result.error.lower()

    @pytest.mark.asyncio
    async def test_generate_from_image(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test image-to-video generation."""
        initial_image = tmp_path / "initial.png"
        initial_image.write_bytes(b"fake image")

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result):
            result = await mock_generator.generate_from_image(
                prompt="Animate this scene",
                initial_image=initial_image,
                output_path=tmp_path / "output.mp4",
            )

        assert result.success is True
        assert result.task == UniVideoTask.IMAGE_TO_VIDEO

    @pytest.mark.asyncio
    async def test_edit_video_without_references(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test video editing without reference images."""
        input_video = tmp_path / "input.mp4"
        input_video.write_bytes(b"fake video")

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result):
            result = await mock_generator.edit_video(
                prompt="Change background to forest",
                input_video=input_video,
                output_path=tmp_path / "output.mp4",
            )

        assert result.success is True
        assert result.task == UniVideoTask.VIDEO_TO_VIDEO_EDIT

    @pytest.mark.asyncio
    async def test_edit_video_with_references(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test video editing with reference images."""
        input_video = tmp_path / "input.mp4"
        input_video.write_bytes(b"fake video")
        ref_image = tmp_path / "style_ref.png"
        ref_image.write_bytes(b"fake image")

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result):
            result = await mock_generator.edit_video(
                prompt="Apply this style",
                input_video=input_video,
                output_path=tmp_path / "output.mp4",
                reference_images=[ref_image],
            )

        assert result.success is True
        assert result.task == UniVideoTask.IMAGE_VIDEO_TO_VIDEO_EDIT

    @pytest.mark.asyncio
    async def test_understand_video(
        self,
        mock_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test video understanding."""
        video_path = tmp_path / "input.mp4"
        video_path.write_bytes(b"fake video")

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b"A person walking through a sunlit forest."

        with patch("subprocess.run", return_value=mock_result):
            result = await mock_generator.understand_video(
                video_path=video_path,
                prompt="Describe what happens in this video.",
            )

        assert result.success is True
        assert result.task == UniVideoTask.UNDERSTANDING
        assert result.understanding_text == "A person walking through a sunlit forest."


class TestUniVideoGeneratorBibleIntegration:
    """Tests for UniVideoGenerator integration with UniverseBible."""

    @pytest.fixture
    def bible_generator(
        self,
        sample_bible: UniverseBible,
        temp_universe_dir: Path,
        tmp_path: Path,
    ) -> UniVideoGenerator:
        """Create generator with bible and reference images."""
        univideo_path = tmp_path / "UniVideo"
        univideo_path.mkdir()
        (univideo_path / "univideo_inference.py").write_text("# mock")

        return UniVideoGenerator(
            bible=sample_bible,
            univideo_path=univideo_path,
        )

    @pytest.mark.asyncio
    async def test_generate_shot_with_characters(
        self,
        bible_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test shot generation using character IDs from bible."""
        output_path = tmp_path / "shot.mp4"

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            result = await bible_generator.generate_shot_with_characters(
                prompt="Two characters having a conversation",
                character_ids=["hero_char", "sidekick_char"],
                output_path=output_path,
            )

        assert result.success is True

        # Verify command includes reference images
        call_args = mock_run.call_args[0][0]
        ref_count = sum(1 for arg in call_args if arg == "--reference_image")
        assert ref_count == 2  # Two characters with references

    @pytest.mark.asyncio
    async def test_generate_shot_with_enhanced_prompt(
        self,
        bible_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test that prompts are enhanced with character descriptions."""
        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            await bible_generator.generate_shot_with_characters(
                prompt="Walking through the forest",
                character_ids=["hero_char"],
                output_path=tmp_path / "shot.mp4",
            )

        # Check that prompt was enhanced
        call_args = mock_run.call_args[0][0]
        prompt_idx = call_args.index("--prompt") + 1
        enhanced_prompt = call_args[prompt_idx]

        # Should contain character description
        assert "Hero Character" in enhanced_prompt or "tall" in enhanced_prompt.lower()
        # Should contain original prompt
        assert "Walking through the forest" in enhanced_prompt
        # Should contain style suffix
        assert "cinematic" in enhanced_prompt.lower()

    @pytest.mark.asyncio
    async def test_generate_shot_no_reference_images_fallback(
        self,
        sample_bible: UniverseBible,
        tmp_path: Path,
    ):
        """Test fallback to text-to-video when no reference images exist."""
        univideo_path = tmp_path / "UniVideo"
        univideo_path.mkdir()
        (univideo_path / "univideo_inference.py").write_text("# mock")

        generator = UniVideoGenerator(
            bible=sample_bible,
            univideo_path=univideo_path,
        )

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            result = await generator.generate_shot_with_characters(
                prompt="A mysterious figure",
                character_ids=["no_ref_char"],  # Character with no references
                output_path=tmp_path / "shot.mp4",
            )

        # Should fall back to text-to-video
        call_args = mock_run.call_args[0][0]
        assert "--task" in call_args
        task_idx = call_args.index("--task") + 1
        assert call_args[task_idx] == "t2v"

    @pytest.mark.asyncio
    async def test_generate_shot_mixed_references(
        self,
        bible_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test shot with mix of characters with and without references."""
        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            await bible_generator.generate_shot_with_characters(
                prompt="Three characters meeting",
                character_ids=["hero_char", "no_ref_char", "sidekick_char"],
                output_path=tmp_path / "shot.mp4",
            )

        # Should still use multi-id since some characters have references
        call_args = mock_run.call_args[0][0]
        task_idx = call_args.index("--task") + 1
        assert call_args[task_idx] == "multiid"

    @pytest.mark.asyncio
    async def test_generate_shot_unknown_character(
        self,
        bible_generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test handling of unknown character IDs."""
        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            result = await bible_generator.generate_shot_with_characters(
                prompt="A scene",
                character_ids=["nonexistent_char"],
                output_path=tmp_path / "shot.mp4",
            )

        # Should fall back to t2v since no valid references
        call_args = mock_run.call_args[0][0]
        task_idx = call_args.index("--task") + 1
        assert call_args[task_idx] == "t2v"


# =============================================================================
# Requirements Tests
# =============================================================================


class TestGetUniVideoRequirements:
    """Tests for get_univideo_requirements function."""

    def test_returns_hardware_requirements(self):
        """Test that requirements dict contains expected keys."""
        reqs = get_univideo_requirements()

        assert "gpu_memory_gb" in reqs
        assert "recommended_gpu" in reqs
        assert "alternative_gpu" in reqs
        assert "storage_gb" in reqs
        assert "base_models" in reqs
        assert "python_version" in reqs
        assert "cuda_version" in reqs

    def test_gpu_requirements(self):
        """Test GPU memory requirements."""
        reqs = get_univideo_requirements()

        assert reqs["gpu_memory_gb"] >= 40  # At least 40GB needed
        assert "A100" in reqs["recommended_gpu"] or "H100" in reqs["recommended_gpu"]

    def test_base_models(self):
        """Test base model requirements."""
        reqs = get_univideo_requirements()

        models = reqs["base_models"]
        assert any("Qwen" in m for m in models)
        assert any("HunyuanVideo" in m for m in models)

    def test_python_version(self):
        """Test Python version requirement."""
        reqs = get_univideo_requirements()

        # Should require Python 3.11+
        assert "3.11" in reqs["python_version"] or "3.12" in reqs["python_version"]


# =============================================================================
# Command Building Tests
# =============================================================================


class TestCommandBuilding:
    """Tests for command building in _run_inference."""

    @pytest.fixture
    def generator(self, sample_bible: UniverseBible, tmp_path: Path) -> UniVideoGenerator:
        """Create generator for command testing."""
        univideo_path = tmp_path / "UniVideo"
        univideo_path.mkdir()
        (univideo_path / "univideo_inference.py").write_text("# mock")

        return UniVideoGenerator(
            bible=sample_bible,
            univideo_path=univideo_path,
            config=UniVideoConfig(
                num_frames=97,
                height=720,
                width=1280,
            ),
        )

    @pytest.mark.asyncio
    async def test_command_includes_config_params(
        self,
        generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test that command includes configuration parameters."""
        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            await generator.generate_multi_id_video(
                prompt="Test",
                reference_images=[tmp_path / "ref.png"],
                output_path=tmp_path / "out.mp4",
            )

        cmd = mock_run.call_args[0][0]

        # Check config values
        assert "--num_frames" in cmd
        assert "97" in cmd
        assert "--height" in cmd
        assert "720" in cmd
        assert "--width" in cmd
        assert "1280" in cmd

    @pytest.mark.asyncio
    async def test_command_override_num_frames(
        self,
        generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test that num_frames can be overridden per-call."""
        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result) as mock_run:
            await generator.generate_multi_id_video(
                prompt="Test",
                reference_images=[tmp_path / "ref.png"],
                output_path=tmp_path / "out.mp4",
                num_frames=49,  # Override
            )

        cmd = mock_run.call_args[0][0]
        frames_idx = cmd.index("--num_frames") + 1
        assert cmd[frames_idx] == "49"

    @pytest.mark.asyncio
    async def test_output_directory_created(
        self,
        generator: UniVideoGenerator,
        tmp_path: Path,
    ):
        """Test that output directory is created if it doesn't exist."""
        output_path = tmp_path / "deep" / "nested" / "dir" / "output.mp4"

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch("subprocess.run", return_value=mock_result):
            await generator.generate_multi_id_video(
                prompt="Test",
                reference_images=[tmp_path / "ref.png"],
                output_path=output_path,
            )

        assert output_path.parent.exists()
