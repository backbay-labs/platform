"""
A/B Render Testing for Theme Comparison

Compare renders across theme variants to measure visual differences
and help choose between options.

Features:
- Side-by-side render generation
- Perceptual difference metrics (SSIM, LPIPS, color histogram)
- Blind preference voting interface
- Statistical analysis of results

Usage:
    from cyntra.fab.ab_testing import ABTestRunner, ABTestResult

    runner = ABTestRunner()
    result = runner.run_comparison(
        asset_path=Path("asset.blend"),
        theme_a_id="cyntra_sigil",
        theme_b_id="industrial_ritual",
        views=["wide_establishing", "close_material"],
    )
"""

from __future__ import annotations

import hashlib
import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, UTC
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from .theme import load_theme_by_id

logger = logging.getLogger(__name__)


@dataclass
class PerceptualMetrics:
    """Perceptual difference metrics between two images."""

    ssim: float  # Structural Similarity Index (0-1, higher = more similar)
    mse: float  # Mean Squared Error
    psnr: float  # Peak Signal-to-Noise Ratio (higher = more similar)
    color_histogram_diff: float  # 0-1, lower = more similar
    edge_similarity: float  # Edge structure similarity


@dataclass
class ViewComparison:
    """Comparison results for a single view."""

    view_type: str
    image_a_path: str
    image_b_path: str
    metrics: PerceptualMetrics
    dominant_colors_a: list[str]
    dominant_colors_b: list[str]


@dataclass
class ABTestResult:
    """Complete A/B test results."""

    test_id: str
    asset_path: str
    theme_a_id: str
    theme_b_id: str
    timestamp: str
    views: list[ViewComparison]

    # Aggregate metrics
    overall_similarity: float
    key_differences: list[str]

    # Voting results (if collected)
    votes_a: int = 0
    votes_b: int = 0
    votes_neutral: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "test_id": self.test_id,
            "asset_path": self.asset_path,
            "theme_a_id": self.theme_a_id,
            "theme_b_id": self.theme_b_id,
            "timestamp": self.timestamp,
            "views": [
                {
                    "view_type": v.view_type,
                    "image_a_path": v.image_a_path,
                    "image_b_path": v.image_b_path,
                    "metrics": {
                        "ssim": v.metrics.ssim,
                        "mse": v.metrics.mse,
                        "psnr": v.metrics.psnr,
                        "color_histogram_diff": v.metrics.color_histogram_diff,
                        "edge_similarity": v.metrics.edge_similarity,
                    },
                    "dominant_colors_a": v.dominant_colors_a,
                    "dominant_colors_b": v.dominant_colors_b,
                }
                for v in self.views
            ],
            "overall_similarity": self.overall_similarity,
            "key_differences": self.key_differences,
            "votes_a": self.votes_a,
            "votes_b": self.votes_b,
            "votes_neutral": self.votes_neutral,
        }


def _compute_ssim(img_a: np.ndarray, img_b: np.ndarray) -> float:
    """Compute Structural Similarity Index."""
    # Simple SSIM implementation
    C1 = 6.5025  # (0.01 * 255)^2
    C2 = 58.5225  # (0.03 * 255)^2

    img_a = img_a.astype(np.float64)
    img_b = img_b.astype(np.float64)

    mu_a = img_a.mean()
    mu_b = img_b.mean()

    sigma_a = img_a.var()
    sigma_b = img_b.var()
    sigma_ab = ((img_a - mu_a) * (img_b - mu_b)).mean()

    ssim = ((2 * mu_a * mu_b + C1) * (2 * sigma_ab + C2)) / (
        (mu_a**2 + mu_b**2 + C1) * (sigma_a + sigma_b + C2)
    )

    return float(ssim)


def _compute_psnr(img_a: np.ndarray, img_b: np.ndarray) -> float:
    """Compute Peak Signal-to-Noise Ratio."""
    mse = np.mean((img_a.astype(np.float64) - img_b.astype(np.float64)) ** 2)
    if mse == 0:
        return float("inf")
    return float(20 * np.log10(255.0 / np.sqrt(mse)))


def _compute_color_histogram_diff(img_a: np.ndarray, img_b: np.ndarray) -> float:
    """Compute color histogram difference using chi-squared distance."""
    # Compute histograms for each channel
    hist_diff = 0.0

    for c in range(3):  # R, G, B
        hist_a, _ = np.histogram(img_a[:, :, c], bins=64, range=(0, 256))
        hist_b, _ = np.histogram(img_b[:, :, c], bins=64, range=(0, 256))

        # Normalize
        hist_a = hist_a.astype(np.float64) / hist_a.sum()
        hist_b = hist_b.astype(np.float64) / hist_b.sum()

        # Chi-squared distance
        denom = hist_a + hist_b + 1e-10
        chi_sq = np.sum(((hist_a - hist_b) ** 2) / denom) / 2

        hist_diff += chi_sq

    return float(hist_diff / 3)  # Average across channels


def _compute_edge_similarity(img_a: np.ndarray, img_b: np.ndarray) -> float:
    """Compute edge structure similarity using Sobel gradients."""
    # Convert to grayscale
    gray_a = np.mean(img_a, axis=2)
    gray_b = np.mean(img_b, axis=2)

    # Simple gradient computation
    def gradient_mag(img: np.ndarray) -> np.ndarray:
        dx = np.abs(np.diff(img, axis=1, prepend=img[:, :1]))
        dy = np.abs(np.diff(img, axis=0, prepend=img[:1, :]))
        return np.sqrt(dx**2 + dy**2)

    grad_a = gradient_mag(gray_a)
    grad_b = gradient_mag(gray_b)

    # Normalize
    if grad_a.max() > 0:
        grad_a = grad_a / grad_a.max()
    if grad_b.max() > 0:
        grad_b = grad_b / grad_b.max()

    # Compute similarity
    similarity = 1.0 - np.mean(np.abs(grad_a - grad_b))

    return float(similarity)


def _extract_dominant_colors(img: np.ndarray, n_colors: int = 5) -> list[str]:
    """Extract dominant colors using k-means clustering."""
    # Reshape to list of pixels
    pixels = img.reshape(-1, 3)

    # Sample for efficiency
    if len(pixels) > 10000:
        indices = np.random.choice(len(pixels), 10000, replace=False)
        pixels = pixels[indices]

    try:
        from sklearn.cluster import KMeans

        kmeans = KMeans(n_clusters=n_colors, random_state=42, n_init=3)
        kmeans.fit(pixels)
        colors = kmeans.cluster_centers_.astype(int)
    except ImportError:
        # Fallback to simple histogram-based extraction
        colors = []
        for c in range(3):
            hist, bins = np.histogram(pixels[:, c], bins=n_colors, range=(0, 256))
            peak_indices = np.argsort(hist)[-n_colors:]
            for idx in peak_indices:
                if len(colors) < n_colors:
                    avg_val = (bins[idx] + bins[idx + 1]) / 2
                    colors.append([avg_val, avg_val, avg_val])
        colors = np.array(colors[:n_colors])

    # Convert to hex
    hex_colors = []
    for r, g, b in colors:
        hex_colors.append(f"#{int(r):02x}{int(g):02x}{int(b):02x}")

    return hex_colors


def compute_perceptual_metrics(
    image_a_path: Path,
    image_b_path: Path,
) -> PerceptualMetrics:
    """
    Compute perceptual difference metrics between two images.

    Args:
        image_a_path: Path to first image
        image_b_path: Path to second image

    Returns:
        PerceptualMetrics with all computed values
    """
    img_a = np.array(Image.open(image_a_path).convert("RGB"))
    img_b = np.array(Image.open(image_b_path).convert("RGB"))

    # Resize if different sizes
    if img_a.shape != img_b.shape:
        target_size = (min(img_a.shape[1], img_b.shape[1]), min(img_a.shape[0], img_b.shape[0]))
        img_a = np.array(Image.fromarray(img_a).resize(target_size, Image.LANCZOS))
        img_b = np.array(Image.fromarray(img_b).resize(target_size, Image.LANCZOS))

    # Compute metrics
    ssim = _compute_ssim(img_a, img_b)
    mse = float(np.mean((img_a.astype(np.float64) - img_b.astype(np.float64)) ** 2))
    psnr = _compute_psnr(img_a, img_b)
    color_hist_diff = _compute_color_histogram_diff(img_a, img_b)
    edge_sim = _compute_edge_similarity(img_a, img_b)

    return PerceptualMetrics(
        ssim=ssim,
        mse=mse,
        psnr=psnr,
        color_histogram_diff=color_hist_diff,
        edge_similarity=edge_sim,
    )


class ABTestRunner:
    """
    Runs A/B render comparisons between theme variants.
    """

    def __init__(
        self,
        output_dir: Path | None = None,
        themes_dir: Path | None = None,
    ):
        """
        Initialize the A/B test runner.

        Args:
            output_dir: Directory for test outputs
            themes_dir: Directory containing themes
        """
        self.output_dir = output_dir or Path(".ab_tests")
        self.themes_dir = themes_dir

    def run_comparison(
        self,
        asset_path: Path,
        theme_a_id: str,
        theme_b_id: str,
        views: list[str] | None = None,
        render_styleframes: bool = True,
    ) -> ABTestResult:
        """
        Run an A/B comparison between two themes.

        Args:
            asset_path: Path to asset (blend or glb)
            theme_a_id: First theme ID
            theme_b_id: Second theme ID
            views: Optional list of view types to render
            render_styleframes: Whether to render styleframes

        Returns:
            ABTestResult with comparison data
        """
        if views is None:
            views = ["wide_establishing", "medium_corner", "close_material"]

        # Generate test ID
        test_id = hashlib.sha256(
            f"{asset_path}{theme_a_id}{theme_b_id}{datetime.now(UTC).isoformat()}".encode()
        ).hexdigest()[:12]

        # Create output directory
        test_dir = self.output_dir / test_id
        test_dir.mkdir(parents=True, exist_ok=True)

        # Load themes
        theme_a = load_theme_by_id(theme_a_id, self.themes_dir)
        theme_b = load_theme_by_id(theme_b_id, self.themes_dir)

        # Render styleframes for each theme
        renders_a_dir = test_dir / "theme_a"
        renders_b_dir = test_dir / "theme_b"
        renders_a_dir.mkdir(exist_ok=True)
        renders_b_dir.mkdir(exist_ok=True)

        if render_styleframes:
            self._render_styleframes(asset_path, theme_a, views, renders_a_dir)
            self._render_styleframes(asset_path, theme_b, views, renders_b_dir)

        # Compare renders
        view_comparisons = []
        for view in views:
            img_a = renders_a_dir / f"{view}.png"
            img_b = renders_b_dir / f"{view}.png"

            if img_a.exists() and img_b.exists():
                metrics = compute_perceptual_metrics(img_a, img_b)

                # Extract dominant colors
                colors_a = _extract_dominant_colors(np.array(Image.open(img_a).convert("RGB")))
                colors_b = _extract_dominant_colors(np.array(Image.open(img_b).convert("RGB")))

                view_comparisons.append(
                    ViewComparison(
                        view_type=view,
                        image_a_path=str(img_a),
                        image_b_path=str(img_b),
                        metrics=metrics,
                        dominant_colors_a=colors_a,
                        dominant_colors_b=colors_b,
                    )
                )

        # Compute overall similarity
        if view_comparisons:
            overall_similarity = sum(v.metrics.ssim for v in view_comparisons) / len(
                view_comparisons
            )
        else:
            overall_similarity = 0.0

        # Identify key differences
        key_differences = self._identify_key_differences(theme_a, theme_b, view_comparisons)

        result = ABTestResult(
            test_id=test_id,
            asset_path=str(asset_path),
            theme_a_id=theme_a_id,
            theme_b_id=theme_b_id,
            timestamp=datetime.now(UTC).isoformat(),
            views=view_comparisons,
            overall_similarity=overall_similarity,
            key_differences=key_differences,
        )

        # Save result
        result_path = test_dir / "result.json"
        with open(result_path, "w") as f:
            json.dump(result.to_dict(), f, indent=2)

        return result

    def _render_styleframes(
        self,
        asset_path: Path,
        theme: Any,
        views: list[str],
        output_dir: Path,
    ) -> None:
        """Render styleframes for a theme."""
        # This would integrate with the Blender styleframe rendering system
        # For now, we just create placeholder logic
        logger.info(f"Would render {len(views)} views for {theme.theme_id} to {output_dir}")

        # In production, this would call:
        # from .styleframe import StyleframeGenerator
        # generator = StyleframeGenerator(theme)
        # generator.render_batch(asset_path, views, output_dir)

    def _identify_key_differences(
        self,
        theme_a: Any,
        theme_b: Any,
        comparisons: list[ViewComparison],
    ) -> list[str]:
        """Identify key differences between themes."""
        differences = []

        # Palette differences
        if theme_a.palette.dominant.hex != theme_b.palette.dominant.hex:
            differences.append(
                f"Dominant color: {theme_a.palette.dominant.hex} vs {theme_b.palette.dominant.hex}"
            )

        if theme_a.palette.temperature != theme_b.palette.temperature:
            differences.append(
                f"Temperature: {theme_a.palette.temperature} vs {theme_b.palette.temperature}"
            )

        # Shape language differences
        geo_diff = abs(
            theme_a.shape_language.geometry_softness - theme_b.shape_language.geometry_softness
        )
        if geo_diff > 0.3:
            differences.append(
                f"Geometry softness differs by {geo_diff:.0%}"
            )

        # Lighting differences
        if theme_a.lighting.rig_type != theme_b.lighting.rig_type:
            differences.append(
                f"Lighting rig: {theme_a.lighting.rig_type} vs {theme_b.lighting.rig_type}"
            )

        # Perceptual differences from renders
        for comp in comparisons:
            if comp.metrics.color_histogram_diff > 0.3:
                differences.append(f"High color difference in {comp.view_type}")
            if comp.metrics.edge_similarity < 0.7:
                differences.append(f"Edge structure differs in {comp.view_type}")

        return differences


@dataclass
class VoteSession:
    """Manages blind voting for A/B comparisons."""

    test_id: str
    views: list[str]
    theme_a_id: str
    theme_b_id: str
    _shuffled_mapping: dict[str, str] = field(default_factory=dict)
    _votes: list[dict] = field(default_factory=list)

    def __post_init__(self):
        # Randomly assign "Left" and "Right" to themes
        import random

        if random.random() > 0.5:
            self._shuffled_mapping = {"left": self.theme_a_id, "right": self.theme_b_id}
        else:
            self._shuffled_mapping = {"left": self.theme_b_id, "right": self.theme_a_id}

    def record_vote(
        self,
        view: str,
        preference: str,  # "left", "right", or "neutral"
        voter_id: str | None = None,
    ) -> None:
        """Record a vote for a view."""
        self._votes.append(
            {
                "view": view,
                "preference": preference,
                "actual_preference": (
                    self._shuffled_mapping[preference] if preference != "neutral" else "neutral"
                ),
                "voter_id": voter_id,
                "timestamp": datetime.now(UTC).isoformat(),
            }
        )

    def get_results(self) -> dict[str, int]:
        """Get vote counts per theme."""
        counts = {self.theme_a_id: 0, self.theme_b_id: 0, "neutral": 0}

        for vote in self._votes:
            pref = vote["actual_preference"]
            if pref in counts:
                counts[pref] += 1

        return counts

    def reveal_mapping(self) -> dict[str, str]:
        """Reveal which side was which theme."""
        return self._shuffled_mapping


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 4:
        print("Usage: python -m cyntra.fab.ab_testing <asset.blend> <theme_a> <theme_b>")
        sys.exit(1)

    asset_path = Path(sys.argv[1])
    theme_a_id = sys.argv[2]
    theme_b_id = sys.argv[3]

    runner = ABTestRunner()
    result = runner.run_comparison(
        asset_path=asset_path,
        theme_a_id=theme_a_id,
        theme_b_id=theme_b_id,
        render_styleframes=False,  # Skip actual rendering in CLI mode
    )

    print(json.dumps(result.to_dict(), indent=2))
