"""
World Consistency Critic

Evaluates style consistency across multiple assets in a world.
Detects outliers and measures palette/material coherence.

This critic validates that a collection of assets forms a cohesive visual whole,
beyond individual asset quality. It catches style drift and outliers that would
clash when combined in a scene.

Usage:
    from cyntra.fab.critics.world_consistency import WorldConsistencyCritic
    from cyntra.fab.theme import load_theme

    theme = load_theme(Path("theme.yaml"))
    critic = WorldConsistencyCritic(theme)

    result = critic.evaluate_world({
        "asset_001": [Path("renders/asset_001_front.png"), Path("renders/asset_001_side.png")],
        "asset_002": [Path("renders/asset_002_front.png")],
        # ...
    })

    if result.outliers:
        print(f"Style outliers detected: {result.outliers}")
"""

from __future__ import annotations

import logging
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np
from PIL import Image

if TYPE_CHECKING:
    from ..theme import ThemeConfig

logger = logging.getLogger(__name__)


@dataclass
class AssetAnalysis:
    """Analysis results for a single asset."""

    asset_id: str
    asset_path: Path
    render_paths: list[Path]

    # Computed metrics
    embedding: np.ndarray | None = None
    dominant_colors: list[str] = field(default_factory=list)
    palette_score: float = 0.0
    lighting_score: float = 0.0
    material_keywords: list[str] = field(default_factory=list)

    # Consistency metrics (computed across assets)
    cluster_id: int = -1
    distance_to_centroid: float = 0.0
    outlier_score: float = 0.0  # Z-score
    is_outlier: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Convert to serializable dict."""
        return {
            "asset_id": self.asset_id,
            "asset_path": str(self.asset_path),
            "render_paths": [str(p) for p in self.render_paths],
            "dominant_colors": self.dominant_colors,
            "palette_score": self.palette_score,
            "lighting_score": self.lighting_score,
            "outlier_score": self.outlier_score,
            "is_outlier": self.is_outlier,
            "cluster_id": self.cluster_id,
        }


@dataclass
class ConsistencyReport:
    """Report on world-wide style consistency."""

    world_id: str
    theme_id: str
    overall_score: float  # 0-1, higher is more consistent
    passed: bool

    # Component scores
    embedding_variance: float  # Lower is more consistent
    palette_coherence: float  # Higher is more coherent
    lighting_consistency: float  # Higher is more consistent
    color_harmony: float  # How well colors work together

    # Per-asset details
    assets: list[AssetAnalysis] = field(default_factory=list)
    outliers: list[str] = field(default_factory=list)  # Asset IDs

    # Recommendations
    recommendations: list[str] = field(default_factory=list)

    # Statistics
    asset_count: int = 0
    outlier_count: int = 0
    avg_pairwise_similarity: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        """Convert to serializable dict."""
        return {
            "world_id": self.world_id,
            "theme_id": self.theme_id,
            "overall_score": self.overall_score,
            "passed": self.passed,
            "subscores": {
                "embedding_variance": self.embedding_variance,
                "palette_coherence": self.palette_coherence,
                "lighting_consistency": self.lighting_consistency,
                "color_harmony": self.color_harmony,
            },
            "statistics": {
                "asset_count": self.asset_count,
                "outlier_count": self.outlier_count,
                "avg_pairwise_similarity": self.avg_pairwise_similarity,
            },
            "outliers": self.outliers,
            "recommendations": self.recommendations,
            "assets": [a.to_dict() for a in self.assets],
        }


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    """Convert hex color to RGB tuple."""
    h = hex_color.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore


def rgb_to_hex(r: int, g: int, b: int) -> str:
    """Convert RGB tuple to hex color."""
    return f"#{r:02x}{g:02x}{b:02x}"


def color_distance(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> float:
    """Calculate perceptual color distance."""
    r_weight = 2.0 if (c1[0] + c2[0]) / 2 < 128 else 3.0
    g_weight = 4.0
    b_weight = 3.0 if (c1[0] + c2[0]) / 2 < 128 else 2.0

    dr = (c1[0] - c2[0]) / 255.0
    dg = (c1[1] - c2[1]) / 255.0
    db = (c1[2] - c2[2]) / 255.0

    dist = (r_weight * dr * dr + g_weight * dg * dg + b_weight * db * db) ** 0.5
    return min(1.0, dist / 3.0)


class WorldConsistencyCritic:
    """Evaluates style consistency across a world's assets."""

    def __init__(
        self,
        theme: ThemeConfig,
        clip_embedder: Any | None = None,
        outlier_threshold: float = 2.0,  # Standard deviations
        passing_threshold: float = 0.7,
        use_sub_critics: bool = True,
    ) -> None:
        """
        Initialize the world consistency critic.

        Args:
            theme: Theme configuration to validate against
            clip_embedder: Optional CLIPEmbedder instance for visual embeddings
            outlier_threshold: Z-score threshold for outlier detection
            passing_threshold: Minimum score to pass the gate
            use_sub_critics: Whether to use palette/lighting sub-critics
        """
        self.theme = theme
        self.clip = clip_embedder
        self.outlier_threshold = outlier_threshold
        self.passing_threshold = passing_threshold
        self.use_sub_critics = use_sub_critics

        # Lazy-load sub-critics
        self._palette_critic = None
        self._lighting_critic = None

    @property
    def palette_critic(self):
        """Lazy-load palette critic."""
        if self._palette_critic is None and self.use_sub_critics:
            try:
                from .palette import PaletteAdherenceCritic

                self._palette_critic = PaletteAdherenceCritic(theme_config=self.theme)
            except Exception as e:
                logger.warning(f"Could not load PaletteAdherenceCritic: {e}")
        return self._palette_critic

    @property
    def lighting_critic(self):
        """Lazy-load lighting mood critic."""
        if self._lighting_critic is None and self.use_sub_critics:
            try:
                from .lighting_mood import LightingMoodCritic

                self._lighting_critic = LightingMoodCritic(self.theme)
            except Exception as e:
                logger.warning(f"Could not load LightingMoodCritic: {e}")
        return self._lighting_critic

    def evaluate_world(
        self,
        asset_renders: dict[str, list[Path]],
        world_id: str | None = None,
    ) -> ConsistencyReport:
        """
        Evaluate consistency across all assets.

        Args:
            asset_renders: Dict mapping asset_id -> list of render paths
            world_id: Optional world identifier

        Returns:
            ConsistencyReport with per-asset and aggregate metrics
        """
        world_id = world_id or f"{self.theme.theme_id}_world"

        if not asset_renders:
            return ConsistencyReport(
                world_id=world_id,
                theme_id=self.theme.theme_id,
                overall_score=1.0,
                passed=True,
                embedding_variance=0.0,
                palette_coherence=1.0,
                lighting_consistency=1.0,
                color_harmony=1.0,
                asset_count=0,
            )

        # Analyze each asset
        analyses = []
        for asset_id, renders in asset_renders.items():
            if not renders:
                continue
            analysis = self._analyze_asset(asset_id, renders)
            analyses.append(analysis)

        if not analyses:
            return ConsistencyReport(
                world_id=world_id,
                theme_id=self.theme.theme_id,
                overall_score=1.0,
                passed=True,
                embedding_variance=0.0,
                palette_coherence=1.0,
                lighting_consistency=1.0,
                color_harmony=1.0,
                asset_count=0,
            )

        # Compute cross-asset metrics
        embedding_variance, avg_similarity = self._compute_embedding_variance(analyses)
        palette_coherence = self._compute_palette_coherence(analyses)
        lighting_consistency = self._compute_lighting_consistency(analyses)
        color_harmony = self._compute_color_harmony(analyses)

        # Detect outliers
        self._detect_outliers(analyses)
        outliers = [a.asset_id for a in analyses if a.is_outlier]

        # Compute overall score
        overall_score = self._compute_overall_score(
            embedding_variance,
            palette_coherence,
            lighting_consistency,
            color_harmony,
            len(outliers),
            len(analyses),
        )

        passed = overall_score >= self.passing_threshold

        # Generate recommendations
        recommendations = self._generate_recommendations(
            analyses,
            embedding_variance,
            palette_coherence,
            lighting_consistency,
            color_harmony,
        )

        return ConsistencyReport(
            world_id=world_id,
            theme_id=self.theme.theme_id,
            overall_score=overall_score,
            passed=passed,
            embedding_variance=embedding_variance,
            palette_coherence=palette_coherence,
            lighting_consistency=lighting_consistency,
            color_harmony=color_harmony,
            assets=analyses,
            outliers=outliers,
            recommendations=recommendations,
            asset_count=len(analyses),
            outlier_count=len(outliers),
            avg_pairwise_similarity=avg_similarity,
        )

    def _analyze_asset(
        self,
        asset_id: str,
        render_paths: list[Path],
    ) -> AssetAnalysis:
        """Analyze a single asset."""
        analysis = AssetAnalysis(
            asset_id=asset_id,
            asset_path=render_paths[0].parent if render_paths else Path("."),
            render_paths=render_paths,
        )

        # Get CLIP embedding (average across views)
        if self.clip and render_paths:
            try:
                embeddings = []
                for path in render_paths[:3]:  # Limit to 3 views
                    emb = self.clip.embed_image(path)
                    if emb is not None:
                        embeddings.append(emb)

                if embeddings:
                    analysis.embedding = np.mean(embeddings, axis=0)
            except Exception as e:
                logger.warning(f"CLIP embedding failed for {asset_id}: {e}")

        # If no CLIP, create pseudo-embedding from color histogram
        if analysis.embedding is None:
            analysis.embedding = self._create_color_embedding(render_paths[0])

        # Extract dominant colors
        for path in render_paths[:2]:  # Sample 2 views
            colors = self._extract_dominant_colors(path, n=5)
            analysis.dominant_colors.extend(colors)
        analysis.dominant_colors = list(set(analysis.dominant_colors))[:8]

        # Run palette critic on first render
        if self.palette_critic and render_paths:
            try:
                result = self.palette_critic.evaluate(render_paths[0])
                analysis.palette_score = result.score
            except Exception as e:
                logger.warning(f"Palette evaluation failed for {asset_id}: {e}")
                analysis.palette_score = 0.5

        # Run lighting critic
        if self.lighting_critic and render_paths:
            try:
                result = self.lighting_critic.evaluate(render_paths[0])
                analysis.lighting_score = result.score
            except Exception as e:
                logger.warning(f"Lighting evaluation failed for {asset_id}: {e}")
                analysis.lighting_score = 0.5

        return analysis

    def _create_color_embedding(self, image_path: Path, dims: int = 128) -> np.ndarray:
        """Create a pseudo-embedding from color histogram when CLIP unavailable."""
        try:
            img = Image.open(image_path).convert("RGB")
            img = img.resize((64, 64))

            pixels = np.array(img).reshape(-1, 3)

            # Create color histogram in LAB-like space
            # Quantize to bins
            bins_per_channel = int(dims ** (1 / 3)) + 1
            quantized = (pixels // (256 // bins_per_channel)).astype(int)

            # Create flattened histogram
            hist, _ = np.histogramdd(
                quantized,
                bins=[bins_per_channel] * 3,
                range=[(0, bins_per_channel)] * 3,
            )

            # Flatten and normalize
            embedding = hist.flatten()[:dims]
            if len(embedding) < dims:
                embedding = np.pad(embedding, (0, dims - len(embedding)))

            norm = np.linalg.norm(embedding)
            if norm > 0:
                embedding = embedding / norm

            return embedding

        except Exception as e:
            logger.warning(f"Color embedding failed: {e}")
            return np.zeros(dims)

    def _extract_dominant_colors(self, image_path: Path, n: int = 5) -> list[str]:
        """Extract dominant colors from image as hex strings."""
        try:
            img = Image.open(image_path).convert("RGB")
            img = img.resize((100, 100))

            pixels = np.array(img).reshape(-1, 3)

            # Quantize to reduce colors
            quantized = (pixels // 32) * 32 + 16
            color_counts = Counter(map(tuple, quantized))

            top_colors = color_counts.most_common(n)

            return [rgb_to_hex(r, g, b) for (r, g, b), _ in top_colors]

        except Exception as e:
            logger.warning(f"Color extraction failed: {e}")
            return []

    def _compute_embedding_variance(
        self,
        analyses: list[AssetAnalysis],
    ) -> tuple[float, float]:
        """
        Compute variance of embeddings across assets.

        Returns:
            Tuple of (variance, average_similarity)
        """
        if len(analyses) < 2:
            return 0.0, 1.0

        embeddings = []
        for a in analyses:
            if a.embedding is not None:
                embeddings.append(a.embedding)

        if len(embeddings) < 2:
            return 0.0, 1.0

        embeddings = np.array(embeddings)

        # Normalize embeddings
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        norms = np.where(norms == 0, 1, norms)
        normalized = embeddings / norms

        # Compute pairwise cosine similarities
        similarities = normalized @ normalized.T

        # Get off-diagonal elements (pairwise similarities)
        n = len(analyses)
        off_diag_mask = ~np.eye(n, dtype=bool)
        pairwise_sims = similarities[off_diag_mask]

        avg_similarity = float(np.mean(pairwise_sims))

        # Variance: 1 - avg_similarity (so higher variance = lower consistency)
        variance = 1.0 - avg_similarity

        return float(np.clip(variance, 0, 1)), float(np.clip(avg_similarity, 0, 1))

    def _compute_palette_coherence(
        self,
        analyses: list[AssetAnalysis],
    ) -> float:
        """Compute color palette coherence across assets."""
        if len(analyses) < 2:
            return 1.0

        # Collect all dominant colors
        all_colors = []
        for a in analyses:
            all_colors.extend(a.dominant_colors)

        if not all_colors:
            return 1.0

        # Convert to RGB
        rgbs = np.array([hex_to_rgb(c) for c in all_colors])

        # Get theme palette colors
        theme_colors = [
            self.theme.palette.dominant.hex,
            self.theme.palette.secondary.hex,
            self.theme.palette.accent.hex,
            self.theme.palette.neutral.hex,
        ]
        theme_rgbs = np.array([hex_to_rgb(c) for c in theme_colors])

        # For each asset color, find distance to nearest theme color
        distances = []
        for rgb in rgbs:
            dists = [color_distance(tuple(rgb), tuple(tr)) for tr in theme_rgbs]
            distances.append(min(dists))

        # Average distance (lower is better)
        avg_distance = np.mean(distances) if distances else 0.0

        # Convert to coherence score (higher is better)
        # Distance of 0.3 or more is considered low coherence
        coherence = 1.0 - min(avg_distance / 0.3, 1.0)

        return float(coherence)

    def _compute_lighting_consistency(
        self,
        analyses: list[AssetAnalysis],
    ) -> float:
        """Compute lighting score consistency across assets."""
        if len(analyses) < 2:
            return 1.0

        scores = [a.lighting_score for a in analyses if a.lighting_score > 0]

        if not scores:
            return 1.0

        # Low variance in lighting scores = consistent lighting
        variance = np.var(scores)

        # Map variance to 0-1 scale (assume max reasonable variance is 0.1)
        consistency = 1.0 - min(variance / 0.1, 1.0)

        return float(consistency)

    def _compute_color_harmony(
        self,
        analyses: list[AssetAnalysis],
    ) -> float:
        """Compute color harmony across all assets."""
        if len(analyses) < 2:
            return 1.0

        # Collect all dominant colors
        all_colors = []
        for a in analyses:
            all_colors.extend(a.dominant_colors[:3])  # Top 3 from each

        if len(all_colors) < 2:
            return 1.0

        # Convert to HSL for harmony analysis
        import colorsys

        hsls = []
        for hex_color in all_colors:
            rgb = hex_to_rgb(hex_color)
            r, g, b = rgb[0] / 255, rgb[1] / 255, rgb[2] / 255
            h, lightness, s = colorsys.rgb_to_hls(r, g, b)
            hsls.append((h * 360, s, lightness))

        hues = np.array([h for h, s, _ in hsls])

        # Compute hue variance (circular)
        # Colors with similar hues or complementary hues are more harmonious
        sin_hues = np.sin(np.radians(hues))
        cos_hues = np.cos(np.radians(hues))

        mean_sin = np.mean(sin_hues)
        mean_cos = np.mean(cos_hues)

        # Resultant length (1 = all same hue, 0 = evenly distributed)
        resultant = np.sqrt(mean_sin**2 + mean_cos**2)

        # Also check for complementary colors (180 degrees apart)
        # This is a simplification - true harmony is more complex
        harmony_score = (resultant + 0.3) / 1.3  # Boost base score

        return float(np.clip(harmony_score, 0, 1))

    def _detect_outliers(self, analyses: list[AssetAnalysis]) -> None:
        """Detect style outliers using embedding distance."""
        if len(analyses) < 3:
            return

        embeddings = []
        for a in analyses:
            if a.embedding is not None:
                embeddings.append(a.embedding)
            else:
                embeddings.append(np.zeros(128))

        embeddings = np.array(embeddings)

        # Compute centroid
        centroid = np.mean(embeddings, axis=0)

        # Compute distances to centroid
        distances = np.sqrt(np.sum((embeddings - centroid) ** 2, axis=1))

        # Store distance to centroid
        for i, analysis in enumerate(analyses):
            analysis.distance_to_centroid = float(distances[i])

        # Z-score for outlier detection
        mean_dist = np.mean(distances)
        std_dist = np.std(distances)

        if std_dist < 1e-6:
            return

        for i, analysis in enumerate(analyses):
            z_score = (distances[i] - mean_dist) / std_dist
            analysis.outlier_score = float(z_score)
            analysis.is_outlier = z_score > self.outlier_threshold

    def _compute_overall_score(
        self,
        embedding_variance: float,
        palette_coherence: float,
        lighting_consistency: float,
        color_harmony: float,
        num_outliers: int,
        num_assets: int,
    ) -> float:
        """Compute weighted overall consistency score."""
        # Weights for different factors
        weights = {
            "embedding": 0.30,
            "palette": 0.25,
            "lighting": 0.20,
            "harmony": 0.15,
            "outliers": 0.10,
        }

        # Convert variance to score (lower variance = higher score)
        embedding_score = 1.0 - embedding_variance

        # Outlier penalty
        outlier_score = 1.0 - (num_outliers / max(num_assets, 1))

        overall = (
            weights["embedding"] * embedding_score
            + weights["palette"] * palette_coherence
            + weights["lighting"] * lighting_consistency
            + weights["harmony"] * color_harmony
            + weights["outliers"] * outlier_score
        )

        return float(np.clip(overall, 0.0, 1.0))

    def _generate_recommendations(
        self,
        analyses: list[AssetAnalysis],
        embedding_variance: float,
        palette_coherence: float,
        lighting_consistency: float,
        color_harmony: float,
    ) -> list[str]:
        """Generate actionable recommendations."""
        recs = []

        if embedding_variance > 0.4:
            recs.append(
                "HIGH VARIANCE: Assets have significantly different visual styles. "
                "Review assets for stylistic consistency before combining in world."
            )

        if palette_coherence < 0.6:
            # Find worst offenders
            low_palette = [a for a in analyses if a.palette_score < 0.5]
            if low_palette:
                ids = ", ".join(a.asset_id for a in low_palette[:3])
                recs.append(
                    f"PALETTE DRIFT: Colors diverge from theme palette. "
                    f"Review color choices in: {ids}"
                )
            else:
                recs.append(
                    "PALETTE DRIFT: Asset colors don't align well with theme palette. "
                    "Consider adjusting material colors to match theme."
                )

        if lighting_consistency < 0.7:
            scores = [(a.asset_id, a.lighting_score) for a in analyses]
            scores.sort(key=lambda x: x[1])
            worst = scores[:2]
            recs.append(
                f"LIGHTING INCONSISTENCY: Lighting varies significantly across assets. "
                f"Assets with lowest lighting scores: {', '.join(a[0] for a in worst)}. "
                "Standardize light direction, intensity, and color temperature."
            )

        if color_harmony < 0.5:
            recs.append(
                "COLOR CLASH: Asset colors don't harmonize well together. "
                "Consider using a more unified color scheme based on the theme palette."
            )

        outliers = [a for a in analyses if a.is_outlier]
        if outliers:
            ids = ", ".join(a.asset_id for a in outliers)
            recs.append(
                f"STYLE OUTLIERS DETECTED: {ids}. "
                "These assets may clash with the overall aesthetic. "
                "Consider re-rendering with adjusted style parameters or replacing."
            )

        if not recs:
            recs.append(
                "CONSISTENT: All assets appear visually consistent with each other "
                "and the theme palette."
            )

        return recs

    def evaluate_batch(
        self,
        render_dir: Path,
        pattern: str = "*.png",
    ) -> ConsistencyReport:
        """
        Evaluate all assets in a render directory.

        Assumes directory structure: render_dir/asset_id/view_*.png

        Args:
            render_dir: Directory containing asset render subdirectories
            pattern: Glob pattern for image files

        Returns:
            ConsistencyReport
        """
        asset_renders = {}

        # Look for subdirectories as asset IDs
        for asset_dir in render_dir.iterdir():
            if asset_dir.is_dir():
                renders = list(asset_dir.glob(pattern))
                if renders:
                    asset_renders[asset_dir.name] = renders

        # If no subdirs, treat all images as individual assets
        if not asset_renders:
            for image_path in render_dir.glob(pattern):
                asset_id = image_path.stem
                asset_renders[asset_id] = [image_path]

        return self.evaluate_world(asset_renders, world_id=render_dir.name)

    def to_report(self, result: ConsistencyReport) -> dict[str, Any]:
        """Convert result to gate report format."""
        return {
            "critic_id": "world_consistency",
            "score": result.overall_score,
            "passed": result.passed,
            "threshold": self.passing_threshold,
            "subscores": {
                "embedding_consistency": 1.0 - result.embedding_variance,
                "palette_coherence": result.palette_coherence,
                "lighting_consistency": result.lighting_consistency,
                "color_harmony": result.color_harmony,
            },
            "statistics": {
                "asset_count": result.asset_count,
                "outlier_count": result.outlier_count,
                "avg_similarity": result.avg_pairwise_similarity,
            },
            "outliers": result.outliers,
            "recommendations": result.recommendations,
        }


def create_world_consistency_gate(
    theme: ThemeConfig,
    passing_threshold: float = 0.7,
    outlier_threshold: float = 2.0,
) -> dict[str, Any]:
    """Create gate configuration for world consistency check."""
    return {
        "gate_id": f"world_consistency_{theme.theme_id}",
        "gate_type": "world_consistency",
        "theme_id": theme.theme_id,
        "passing_threshold": passing_threshold,
        "outlier_threshold": outlier_threshold,
        "critics": [
            {"type": "world_consistency", "weight": 1.0},
        ],
    }


# CLI interface
if __name__ == "__main__":
    import json
    import sys

    if len(sys.argv) < 3:
        print("Usage: python -m cyntra.fab.critics.world_consistency <theme_yaml> <render_dir>")
        print("  render_dir should contain subdirectories for each asset with renders")
        sys.exit(1)

    from cyntra.fab.theme import load_theme

    theme = load_theme(Path(sys.argv[1]))
    render_dir = Path(sys.argv[2])

    critic = WorldConsistencyCritic(theme)
    result = critic.evaluate_batch(render_dir)

    print("\nWorld Consistency Report")
    print(f"{'=' * 50}")
    print(f"World: {result.world_id}")
    print(f"Theme: {result.theme_id}")
    print(f"Overall Score: {result.overall_score:.2f} ({'PASS' if result.passed else 'FAIL'})")
    print("\nSubscores:")
    print(f"  Embedding Consistency: {1.0 - result.embedding_variance:.2f}")
    print(f"  Palette Coherence: {result.palette_coherence:.2f}")
    print(f"  Lighting Consistency: {result.lighting_consistency:.2f}")
    print(f"  Color Harmony: {result.color_harmony:.2f}")
    print(f"\nAssets: {result.asset_count}")
    print(f"Outliers: {result.outlier_count}")

    if result.outliers:
        print(f"\nOutlier Assets: {', '.join(result.outliers)}")

    print("\nRecommendations:")
    for rec in result.recommendations:
        print(f"  - {rec}")

    # Output JSON for machine parsing
    if "--json" in sys.argv:
        print(f"\n{json.dumps(result.to_dict(), indent=2)}")
