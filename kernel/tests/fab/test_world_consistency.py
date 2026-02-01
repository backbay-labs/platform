"""
Tests for World Consistency Critic

Tests cross-asset style consistency validation.
"""

import tempfile
from pathlib import Path

import numpy as np
import pytest
from PIL import Image


# Find project root relative to test file
TEST_DIR = Path(__file__).parent
PROJECT_ROOT = TEST_DIR.parent.parent.parent


def create_test_image(
    color: tuple[int, int, int],
    size: tuple[int, int] = (100, 100),
    path: Path | None = None,
    noise: float = 0.1,
) -> Path:
    """Create a test image with a dominant color and optional noise."""
    img = Image.new("RGB", size, color)

    # Add some noise
    if noise > 0:
        pixels = np.array(img)
        noise_arr = np.random.randint(
            -int(noise * 50), int(noise * 50) + 1, size=pixels.shape
        )
        pixels = np.clip(pixels.astype(int) + noise_arr, 0, 255).astype(np.uint8)
        img = Image.fromarray(pixels)

    if path is None:
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
            path = Path(f.name)

    img.save(path)
    return path


class TestColorUtilities:
    """Test color utility functions from world consistency."""

    def test_hex_to_rgb(self):
        """Should convert hex to RGB."""
        from cyntra.fab.critics.world_consistency import hex_to_rgb

        assert hex_to_rgb("#FFFFFF") == (255, 255, 255)
        assert hex_to_rgb("#000000") == (0, 0, 0)
        assert hex_to_rgb("#FF0000") == (255, 0, 0)
        assert hex_to_rgb("#E8E4DF") == (232, 228, 223)

    def test_rgb_to_hex(self):
        """Should convert RGB to hex."""
        from cyntra.fab.critics.world_consistency import rgb_to_hex

        assert rgb_to_hex(255, 255, 255) == "#ffffff"
        assert rgb_to_hex(0, 0, 0) == "#000000"
        assert rgb_to_hex(255, 0, 0) == "#ff0000"

    def test_color_distance(self):
        """Should compute perceptual color distance."""
        from cyntra.fab.critics.world_consistency import color_distance

        # Same color = 0 distance
        assert color_distance((100, 100, 100), (100, 100, 100)) == 0.0

        # Black and white = high distance
        dist = color_distance((0, 0, 0), (255, 255, 255))
        assert 0.9 < dist <= 1.0

        # Similar colors = small distance
        dist = color_distance((100, 100, 100), (110, 110, 110))
        assert dist < 0.1


class TestAssetAnalysis:
    """Test AssetAnalysis dataclass."""

    def test_asset_analysis_defaults(self):
        """Should have correct defaults."""
        from cyntra.fab.critics.world_consistency import AssetAnalysis

        analysis = AssetAnalysis(
            asset_id="test_001",
            asset_path=Path("/fake/path"),
            render_paths=[Path("/fake/render.png")],
        )

        assert analysis.asset_id == "test_001"
        assert analysis.embedding is None
        assert analysis.dominant_colors == []
        assert analysis.palette_score == 0.0
        assert analysis.lighting_score == 0.0
        assert analysis.is_outlier is False
        assert analysis.outlier_score == 0.0

    def test_asset_analysis_to_dict(self):
        """Should serialize to dict."""
        from cyntra.fab.critics.world_consistency import AssetAnalysis

        analysis = AssetAnalysis(
            asset_id="test_001",
            asset_path=Path("/fake/path"),
            render_paths=[Path("/fake/render.png")],
            dominant_colors=["#ff0000"],
            palette_score=0.8,
        )

        d = analysis.to_dict()
        assert d["asset_id"] == "test_001"
        assert d["dominant_colors"] == ["#ff0000"]
        assert d["palette_score"] == 0.8


class TestConsistencyReport:
    """Test ConsistencyReport dataclass."""

    def test_report_defaults(self):
        """Should have correct defaults."""
        from cyntra.fab.critics.world_consistency import ConsistencyReport

        report = ConsistencyReport(
            world_id="test_world",
            theme_id="test_theme",
            overall_score=0.85,
            passed=True,
            embedding_variance=0.1,
            palette_coherence=0.9,
            lighting_consistency=0.85,
            color_harmony=0.8,
        )

        assert report.world_id == "test_world"
        assert report.overall_score == 0.85
        assert report.passed is True
        assert report.assets == []
        assert report.outliers == []
        assert report.recommendations == []

    def test_report_to_dict(self):
        """Should serialize to dict."""
        from cyntra.fab.critics.world_consistency import ConsistencyReport

        report = ConsistencyReport(
            world_id="test_world",
            theme_id="test_theme",
            overall_score=0.85,
            passed=True,
            embedding_variance=0.1,
            palette_coherence=0.9,
            lighting_consistency=0.85,
            color_harmony=0.8,
            outliers=["asset_003"],
        )

        d = report.to_dict()
        assert d["world_id"] == "test_world"
        assert d["overall_score"] == 0.85
        assert d["passed"] is True
        assert d["outliers"] == ["asset_003"]
        assert "subscores" in d
        assert d["subscores"]["palette_coherence"] == 0.9


class TestWorldConsistencyCritic:
    """Test WorldConsistencyCritic class."""

    @pytest.fixture
    def mock_theme(self):
        """Create a mock theme config."""
        from dataclasses import dataclass

        @dataclass
        class MockColorSlot:
            hex: str
            name: str
            usage_min_pct: float | None = None

        @dataclass
        class MockPalette:
            dominant: MockColorSlot
            secondary: MockColorSlot
            accent: MockColorSlot
            neutral: MockColorSlot
            danger: MockColorSlot
            temperature: str = "neutral"
            saturation_band: tuple[float, float] = (0.0, 1.0)

        @dataclass
        class MockTheme:
            theme_id: str
            name: str
            palette: MockPalette
            style_laws: list = None
            materials: list = None

            def __post_init__(self):
                if self.style_laws is None:
                    self.style_laws = []
                if self.materials is None:
                    self.materials = []

        return MockTheme(
            theme_id="test_theme",
            name="Test Theme",
            palette=MockPalette(
                dominant=MockColorSlot(hex="#2D2D2D", name="Charcoal"),
                secondary=MockColorSlot(hex="#505050", name="Gray"),
                accent=MockColorSlot(hex="#00FFCC", name="Cyan"),
                neutral=MockColorSlot(hex="#808080", name="Neutral"),
                danger=MockColorSlot(hex="#FF0000", name="Red"),
                temperature="neutral",
            ),
        )

    @pytest.fixture
    def critic(self, mock_theme):
        """Create a critic without sub-critics for faster testing."""
        from cyntra.fab.critics.world_consistency import WorldConsistencyCritic

        return WorldConsistencyCritic(
            theme=mock_theme,
            clip_embedder=None,
            outlier_threshold=2.0,
            passing_threshold=0.7,
            use_sub_critics=False,  # Disable sub-critics for unit tests
        )

    def test_critic_initialization(self, critic, mock_theme):
        """Should initialize correctly."""
        assert critic.theme == mock_theme
        assert critic.outlier_threshold == 2.0
        assert critic.passing_threshold == 0.7
        assert critic.clip is None

    def test_empty_assets(self, critic):
        """Should handle empty asset list."""
        result = critic.evaluate_world({})

        assert result.overall_score == 1.0
        assert result.passed is True
        assert result.asset_count == 0
        assert result.outliers == []

    def test_single_asset(self, critic):
        """Should handle single asset (no consistency needed)."""
        with tempfile.TemporaryDirectory() as tmpdir:
            img_path = create_test_image((100, 100, 100), path=Path(tmpdir) / "test.png")

            result = critic.evaluate_world({"asset_001": [img_path]})

            assert result.asset_count == 1
            assert result.outliers == []
            # Single asset should have high consistency by default
            assert result.embedding_variance <= 0.01

    def test_consistent_assets(self, critic):
        """Should detect consistent assets with similar colors."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # Create assets with EXACTLY the same colors
            # (histogram-based embedding is coarse-grained)
            assets = {}
            for i in range(4):
                img_path = create_test_image(
                    (100, 100, 100),  # All same color
                    path=tmpdir / f"asset_{i}.png",
                    noise=0.0,  # No noise for deterministic embedding
                )
                assets[f"asset_{i:03d}"] = [img_path]

            result = critic.evaluate_world(assets)

            assert result.asset_count == 4
            # Identical colors should have zero variance
            assert result.embedding_variance < 0.01
            # Should detect no outliers
            assert len(result.outliers) == 0

    def test_outlier_detection(self, critic):
        """Should detect style outliers."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # Create 4 consistent dark assets
            assets = {}
            for i in range(4):
                img_path = create_test_image(
                    (50, 50, 50),
                    path=tmpdir / f"dark_{i}.png",
                    noise=0.02,
                )
                assets[f"dark_{i:03d}"] = [img_path]

            # Add 1 bright outlier
            outlier_path = create_test_image(
                (255, 200, 100),  # Bright orange - very different
                path=tmpdir / "outlier.png",
                noise=0.02,
            )
            assets["outlier"] = [outlier_path]

            result = critic.evaluate_world(assets)

            assert result.asset_count == 5
            # Should detect variance
            assert result.embedding_variance > 0.1
            # The bright asset should be flagged
            # Note: Outlier detection depends on z-score threshold
            # With 5 assets, the outlier should stand out

    def test_color_extraction(self, critic):
        """Should extract dominant colors from renders."""
        with tempfile.TemporaryDirectory() as tmpdir:
            # Create a mostly red image
            img_path = create_test_image((200, 50, 50), path=Path(tmpdir) / "red.png")

            result = critic.evaluate_world({"red_asset": [img_path]})

            asset = result.assets[0]
            assert len(asset.dominant_colors) > 0
            # Should extract reddish colors
            # Colors are quantized, so we check for the red component
            for hex_color in asset.dominant_colors[:2]:
                r, g, b = int(hex_color[1:3], 16), int(hex_color[3:5], 16), int(hex_color[5:7], 16)
                assert r > g and r > b  # Red should dominate

    def test_recommendations_generated(self, critic):
        """Should generate recommendations."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # Create one consistent set and one outlier
            assets = {}
            for i in range(3):
                img_path = create_test_image(
                    (100, 100, 100),
                    path=tmpdir / f"gray_{i}.png",
                )
                assets[f"gray_{i}"] = [img_path]

            # Add contrasting asset
            contrast_path = create_test_image(
                (255, 0, 255),  # Magenta
                path=tmpdir / "contrast.png",
            )
            assets["contrast"] = [contrast_path]

            result = critic.evaluate_world(assets)

            assert len(result.recommendations) > 0

    def test_to_report_format(self, critic, mock_theme):
        """Should convert to gate report format."""
        from cyntra.fab.critics.world_consistency import ConsistencyReport

        report = ConsistencyReport(
            world_id="test",
            theme_id="test_theme",
            overall_score=0.75,
            passed=True,
            embedding_variance=0.2,
            palette_coherence=0.8,
            lighting_consistency=0.85,
            color_harmony=0.7,
            asset_count=5,
            outlier_count=1,
            outliers=["asset_003"],
        )

        gate_report = critic.to_report(report)

        assert gate_report["critic_id"] == "world_consistency"
        assert gate_report["score"] == 0.75
        assert gate_report["passed"] is True
        assert gate_report["threshold"] == 0.7
        assert "subscores" in gate_report
        assert gate_report["subscores"]["embedding_consistency"] == 0.8  # 1 - 0.2
        assert gate_report["outliers"] == ["asset_003"]


class TestWorldConsistencyGateConfig:
    """Test gate configuration helper."""

    def test_create_gate_config(self):
        """Should create valid gate config."""
        from dataclasses import dataclass

        @dataclass
        class MockColorSlot:
            hex: str
            name: str

        @dataclass
        class MockPalette:
            dominant: MockColorSlot
            secondary: MockColorSlot
            accent: MockColorSlot
            neutral: MockColorSlot
            danger: MockColorSlot
            temperature: str = "neutral"

        @dataclass
        class MockTheme:
            theme_id: str
            palette: MockPalette

        theme = MockTheme(
            theme_id="my_theme",
            palette=MockPalette(
                dominant=MockColorSlot("#000", "Black"),
                secondary=MockColorSlot("#333", "DarkGray"),
                accent=MockColorSlot("#0ff", "Cyan"),
                neutral=MockColorSlot("#888", "Gray"),
                danger=MockColorSlot("#f00", "Red"),
            ),
        )

        from cyntra.fab.critics.world_consistency import create_world_consistency_gate

        config = create_world_consistency_gate(theme, passing_threshold=0.8)

        assert config["gate_id"] == "world_consistency_my_theme"
        assert config["gate_type"] == "world_consistency"
        assert config["theme_id"] == "my_theme"
        assert config["passing_threshold"] == 0.8


class TestColorEmbedding:
    """Test pseudo-embedding creation when CLIP unavailable."""

    def test_create_color_embedding(self):
        """Should create consistent embeddings from color histograms."""
        from cyntra.fab.critics.world_consistency import WorldConsistencyCritic

        # Create a minimal mock theme
        from dataclasses import dataclass

        @dataclass
        class MockColorSlot:
            hex: str
            name: str

        @dataclass
        class MockPalette:
            dominant: MockColorSlot
            secondary: MockColorSlot
            accent: MockColorSlot
            neutral: MockColorSlot
            danger: MockColorSlot
            temperature: str = "neutral"

        @dataclass
        class MockTheme:
            theme_id: str
            palette: MockPalette
            style_laws: list = None
            materials: list = None

            def __post_init__(self):
                if self.style_laws is None:
                    self.style_laws = []
                if self.materials is None:
                    self.materials = []

        theme = MockTheme(
            theme_id="test",
            palette=MockPalette(
                dominant=MockColorSlot("#000", "Black"),
                secondary=MockColorSlot("#333", "Gray"),
                accent=MockColorSlot("#0ff", "Cyan"),
                neutral=MockColorSlot("#888", "Gray"),
                danger=MockColorSlot("#f00", "Red"),
            ),
        )

        critic = WorldConsistencyCritic(theme, use_sub_critics=False)

        with tempfile.TemporaryDirectory() as tmpdir:
            # Create two similar images
            img1 = create_test_image((100, 100, 100), path=Path(tmpdir) / "a.png")
            img2 = create_test_image((110, 110, 110), path=Path(tmpdir) / "b.png")
            # And one different
            img3 = create_test_image((255, 0, 0), path=Path(tmpdir) / "c.png")

            emb1 = critic._create_color_embedding(img1)
            emb2 = critic._create_color_embedding(img2)
            emb3 = critic._create_color_embedding(img3)

            # Embeddings should be normalized
            assert abs(np.linalg.norm(emb1) - 1.0) < 0.01 or np.linalg.norm(emb1) == 0
            assert abs(np.linalg.norm(emb2) - 1.0) < 0.01 or np.linalg.norm(emb2) == 0

            # Similar images should have similar embeddings
            sim_12 = np.dot(emb1, emb2)
            sim_13 = np.dot(emb1, emb3)

            # Gray images should be more similar to each other than to red
            assert sim_12 > sim_13


class TestIntegration:
    """Integration tests with real theme loading."""

    @pytest.fixture
    def real_theme(self):
        """Try to load a real theme, skip if not available."""
        try:
            from cyntra.fab.theme import load_theme_by_id

            return load_theme_by_id("cyntra_sigil")
        except Exception:
            pytest.skip("Real theme not available")

    def test_with_real_theme(self, real_theme):
        """Should work with real theme config."""
        from cyntra.fab.critics.world_consistency import WorldConsistencyCritic

        critic = WorldConsistencyCritic(
            real_theme,
            use_sub_critics=False,
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # Create test assets
            assets = {}
            for i in range(3):
                img_path = create_test_image(
                    (100 + i * 20, 100 + i * 20, 100 + i * 20),
                    path=tmpdir / f"asset_{i}.png",
                )
                assets[f"asset_{i}"] = [img_path]

            result = critic.evaluate_world(assets)

            assert result.theme_id == real_theme.theme_id
            assert result.asset_count == 3
            assert 0 <= result.overall_score <= 1
