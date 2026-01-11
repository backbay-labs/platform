"""
Tests for Moodboard Generator

Tests the orchestrator for generating moodboard reference images.
"""

import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np
import pytest
from PIL import Image


class MockTheme:
    """Mock theme for testing."""

    def __init__(self, theme_id: str = "test_theme"):
        self.theme_id = theme_id
        self.name = "Test Theme"
        self.tagline = "A test theme for unit tests"
        self.palette = MockPalette()
        self.shape_language = MockShapeLanguage()
        self.materials = [MockMaterial("metal"), MockMaterial("stone")]


class MockPalette:
    def __init__(self):
        self.dominant = MockColor("Midnight Blue")
        self.secondary = MockColor("Slate")
        self.accent = MockColor("Azure")
        self.temperature = "cool"


class MockColor:
    def __init__(self, name: str):
        self.name = name
        self.hex = "#2c3e50"


class MockShapeLanguage:
    def __init__(self):
        self.geometry_softness = 0.4
        self.ornamentation_level = 0.5
        self.symmetry_preference = 0.6


class MockMaterial:
    def __init__(self, category: str):
        self.category = category


class TestGenerationMode:
    """Test GenerationMode enum."""

    def test_mode_values(self):
        from cyntra.fab.moodboard_generator import GenerationMode

        assert GenerationMode.FROM_TEXT.value == "from_text"
        assert GenerationMode.SIMILAR.value == "similar"
        assert GenerationMode.CONTRAST.value == "contrast"
        assert GenerationMode.INTERPOLATE.value == "interpolate"


class TestGenerationRequest:
    """Test GenerationRequest dataclass."""

    def test_request_creation(self):
        from cyntra.fab.moodboard_generator import GenerationMode, GenerationRequest

        theme = MockTheme()
        request = GenerationRequest(
            mode=GenerationMode.FROM_TEXT,
            theme=theme,
            role="mood",
            count=4,
        )

        assert request.mode == GenerationMode.FROM_TEXT
        assert request.role == "mood"
        assert request.count == 4
        assert request.strength == 0.7  # default

    def test_request_with_references(self):
        from cyntra.fab.moodboard_generator import GenerationMode, GenerationRequest

        theme = MockTheme()
        refs = [Path("/fake/ref1.png"), Path("/fake/ref2.png")]

        request = GenerationRequest(
            mode=GenerationMode.SIMILAR,
            theme=theme,
            role="material",
            count=2,
            reference_images=refs,
            strength=0.8,
        )

        assert len(request.reference_images) == 2
        assert request.strength == 0.8


class TestGeneratedImage:
    """Test GeneratedImage dataclass."""

    def test_image_creation(self):
        from cyntra.fab.moodboard_generator import GeneratedImage

        img = GeneratedImage(
            path=Path("/output/test.png"),
            similarity_score=0.85,
            prompt="test prompt",
            seed=12345,
        )

        assert img.path == Path("/output/test.png")
        assert img.similarity_score == 0.85
        assert img.seed == 12345


class TestGenerationResult:
    """Test GenerationResult dataclass."""

    def test_result_paths(self):
        from cyntra.fab.moodboard_generator import GeneratedImage, GenerationResult

        images = [
            GeneratedImage(path=Path("/a.png"), similarity_score=0.5),
            GeneratedImage(path=Path("/b.png"), similarity_score=0.8),
            GeneratedImage(path=Path("/c.png"), similarity_score=0.6),
        ]

        result = GenerationResult(
            request_id="test123",
            images=images,
            total_time=5.0,
            metadata={"theme_id": "test"},
        )

        paths = result.paths
        assert len(paths) == 3
        assert Path("/a.png") in paths

    def test_result_top_image(self):
        from cyntra.fab.moodboard_generator import GeneratedImage, GenerationResult

        images = [
            GeneratedImage(path=Path("/a.png"), similarity_score=0.5),
            GeneratedImage(path=Path("/b.png"), similarity_score=0.9),
            GeneratedImage(path=Path("/c.png"), similarity_score=0.6),
        ]

        result = GenerationResult(
            request_id="test",
            images=images,
            total_time=1.0,
            metadata={},
        )

        top = result.top_image
        assert top is not None
        assert top.path == Path("/b.png")
        assert top.similarity_score == 0.9

    def test_result_empty_images(self):
        from cyntra.fab.moodboard_generator import GenerationResult

        result = GenerationResult(
            request_id="empty",
            images=[],
            total_time=0.0,
            metadata={},
        )

        assert result.top_image is None
        assert result.paths == []


class TestMoodboardGenerator:
    """Test MoodboardGenerator class."""

    @pytest.fixture
    def temp_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_generator_initialization(self, temp_dir):
        from cyntra.fab.moodboard_generator import MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)

        assert generator.output_dir == temp_dir
        assert generator.comfy_endpoint == "http://localhost:8188"
        assert generator.moodboard is None
        assert generator.clip is None

    def test_build_prompt_from_text(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.FROM_TEXT,
            theme=theme,
            role="mood",
            count=1,
        )

        prompt = generator._build_prompt(request)

        assert "Test Theme" in prompt
        assert "A test theme for unit tests" in prompt
        assert "concept art" in prompt.lower()

    def test_build_prompt_color_role(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.FROM_TEXT,
            theme=theme,
            role="color",
            count=1,
        )

        prompt = generator._build_prompt(request)

        assert "color palette" in prompt.lower()
        assert "cool" in prompt.lower()

    def test_build_prompt_material_role(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.FROM_TEXT,
            theme=theme,
            role="material",
            count=1,
        )

        prompt = generator._build_prompt(request)

        assert "material" in prompt.lower()
        assert "texture" in prompt.lower()

    def test_create_txt2img_workflow(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.FROM_TEXT,
            theme=theme,
            role="mood",
            count=1,
            width=512,
            height=512,
            steps=20,
        )

        workflow = generator._create_txt2img_workflow(request, "test prompt")

        assert workflow["workflow_type"] == "txt2img"
        assert workflow["prompt"] == "test prompt"
        assert workflow["width"] == 512
        assert workflow["height"] == 512
        assert workflow["steps"] == 20

    def test_create_ip_adapter_workflow(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.SIMILAR,
            theme=theme,
            role="mood",
            count=1,
            reference_images=[Path("/ref.png")],
            strength=0.6,
        )

        workflow = generator._create_ip_adapter_workflow(request, "test prompt")

        assert workflow["workflow_type"] == "ip_adapter"
        assert workflow["ip_adapter_strength"] == 0.6
        assert len(workflow["reference_images"]) == 1

    def test_create_ip_adapter_no_refs_fallback(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.SIMILAR,
            theme=theme,
            role="mood",
            count=1,
            reference_images=[],  # No references
        )

        workflow = generator._create_ip_adapter_workflow(request, "test prompt")

        # Should fall back to txt2img
        assert workflow["workflow_type"] == "txt2img"

    def test_generate_placeholder_image(self, temp_dir):
        from cyntra.fab.moodboard_generator import MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)

        workflow = {"width": 256, "height": 256}
        image_data = generator._generate_placeholder_image(workflow)

        # Should return valid PNG data
        assert len(image_data) > 0

        # Verify it's a valid image
        import io
        img = Image.open(io.BytesIO(image_data))
        assert img.size == (256, 256)

    def test_filter_by_similarity_keep_high(self, temp_dir):
        from cyntra.fab.moodboard_generator import GeneratedImage, MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)

        images = [
            GeneratedImage(path=Path("/low.png"), similarity_score=0.3),
            GeneratedImage(path=Path("/high.png"), similarity_score=0.9),
            GeneratedImage(path=Path("/mid.png"), similarity_score=0.6),
        ]

        filtered = generator._filter_by_similarity(images, keep_high=True, top_k=2)

        assert len(filtered) == 2
        assert filtered[0].similarity_score == 0.9
        assert filtered[1].similarity_score == 0.6

    def test_filter_by_similarity_keep_low(self, temp_dir):
        from cyntra.fab.moodboard_generator import GeneratedImage, MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)

        images = [
            GeneratedImage(path=Path("/low.png"), similarity_score=0.3),
            GeneratedImage(path=Path("/high.png"), similarity_score=0.9),
            GeneratedImage(path=Path("/mid.png"), similarity_score=0.6),
        ]

        filtered = generator._filter_by_similarity(images, keep_high=False, top_k=2)

        assert len(filtered) == 2
        assert filtered[0].similarity_score == 0.3
        assert filtered[1].similarity_score == 0.6

    def test_generate_with_mock_api(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationMode,
            GenerationRequest,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        request = GenerationRequest(
            mode=GenerationMode.FROM_TEXT,
            theme=theme,
            role="mood",
            count=2,
        )

        # Mock the API call to return placeholder
        with patch.object(generator, "_execute_workflow") as mock_exec:
            mock_exec.return_value = generator._generate_placeholder_image(
                {"width": 256, "height": 256}
            )

            result = generator.generate(request)

        assert result.request_id is not None
        assert len(result.images) == 2
        assert result.total_time > 0
        assert result.metadata["mode"] == "from_text"

    def test_generate_variations(self, temp_dir):
        from cyntra.fab.moodboard_generator import MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()
        source = Path("/source.png")

        with patch.object(generator, "generate") as mock_gen:
            mock_gen.return_value = MagicMock(images=[], total_time=1.0)

            generator.generate_variations(source, theme, count=4, strength=0.7)

            # Verify the request was created correctly
            call_args = mock_gen.call_args[0][0]
            assert call_args.mode.value == "similar"
            assert call_args.count == 4
            assert call_args.strength == 0.7
            assert source in call_args.reference_images

    def test_explore_contrasts(self, temp_dir):
        from cyntra.fab.moodboard_generator import MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)
        theme = MockTheme()

        with patch.object(generator, "generate") as mock_gen:
            mock_gen.return_value = MagicMock(images=[], total_time=1.0)

            generator.explore_contrasts(theme, count=4)

            call_args = mock_gen.call_args[0][0]
            # Without moodboard, should use FROM_TEXT mode
            assert call_args.mode.value == "from_text"
            assert call_args.count == 4

    def test_clear_cache(self, temp_dir):
        from cyntra.fab.moodboard_generator import MoodboardGenerator

        generator = MoodboardGenerator(output_dir=temp_dir)
        generator._moodboard_embeddings = [np.array([1, 2, 3])]

        generator.clear_cache()

        assert generator._moodboard_embeddings is None


class TestMoodboardGenerationPipeline:
    """Test MoodboardGenerationPipeline class."""

    @pytest.fixture
    def temp_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_explore_theme(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationResult,
            MoodboardGenerationPipeline,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        pipeline = MoodboardGenerationPipeline(generator)
        theme = MockTheme()

        with patch.object(generator, "generate") as mock_gen:
            mock_gen.return_value = GenerationResult(
                request_id="test",
                images=[],
                total_time=1.0,
                metadata={},
            )

            batch = pipeline.explore_theme(theme, images_per_role=2)

        # Should have generated for all roles
        assert len(batch.requests) == 5  # color, material, shape, lighting, mood
        assert len(batch.results) == 5

    def test_refine_with_references(self, temp_dir):
        from cyntra.fab.moodboard_generator import (
            GenerationResult,
            MoodboardGenerationPipeline,
            MoodboardGenerator,
        )

        generator = MoodboardGenerator(output_dir=temp_dir)
        pipeline = MoodboardGenerationPipeline(generator)
        theme = MockTheme()
        refs = [Path("/ref1.png"), Path("/ref2.png")]

        with patch.object(generator, "generate") as mock_gen:
            mock_gen.return_value = GenerationResult(
                request_id="refined",
                images=[],
                total_time=1.0,
                metadata={},
            )

            result = pipeline.refine_with_references(theme, refs, count=4)

            call_args = mock_gen.call_args[0][0]
            assert call_args.mode.value == "similar"
            assert len(call_args.reference_images) == 2


class TestMoodboardGenerationBatch:
    """Test MoodboardGenerationBatch dataclass."""

    def test_batch_total_images(self):
        from cyntra.fab.moodboard_generator import (
            GeneratedImage,
            GenerationResult,
            MoodboardGenerationBatch,
        )

        batch = MoodboardGenerationBatch(requests=[])
        batch.results = [
            GenerationResult(
                request_id="a",
                images=[GeneratedImage(path=Path("/1.png"))],
                total_time=1.0,
                metadata={},
            ),
            GenerationResult(
                request_id="b",
                images=[
                    GeneratedImage(path=Path("/2.png")),
                    GeneratedImage(path=Path("/3.png")),
                ],
                total_time=1.0,
                metadata={},
            ),
        ]

        assert batch.total_images == 3
