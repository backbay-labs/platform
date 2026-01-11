"""
Palette Adherence Critic

Evaluates rendered images for adherence to theme color palette constraints.
Part of the Art Direction quality gate system.

This critic provides:
1. Histogram-based palette coverage analysis
2. Dominant color extraction and comparison
3. Saturation band compliance checking
4. Color temperature analysis

Usage:
    from cyntra.fab.critics.palette import PaletteAdherenceCritic

    critic = PaletteAdherenceCritic(theme)
    result = critic.evaluate("path/to/render.png")
"""

import colorsys
import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class ColorMatch:
    """A match between a dominant color and a palette color."""

    palette_color_name: str
    palette_hex: str
    matched_hex: str
    distance: float  # 0-1, lower is better
    pixel_coverage: float  # % of image this color represents


@dataclass
class PaletteResult:
    """Result from palette adherence evaluation."""

    score: float  # 0-1 overall adherence score
    passed: bool  # Whether score meets threshold

    # Sub-scores
    palette_coverage: float  # How much of image uses palette colors
    color_distance: float  # Average distance to nearest palette color
    saturation_compliance: float  # Adherence to saturation band
    temperature_compliance: float  # Adherence to temperature setting

    # Details
    dominant_colors: list[str]  # Top N dominant colors found (hex)
    matches: list[ColorMatch]  # Palette color matches
    out_of_palette: list[str]  # Colors that don't match any palette color
    violations: list[str]  # Specific violations found

    # Metadata
    sample_count: int = 0
    analysis_method: str = "histogram"


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    """Convert hex color to RGB tuple."""
    h = hex_color.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore


def rgb_to_hex(r: int, g: int, b: int) -> str:
    """Convert RGB tuple to hex color."""
    return f"#{r:02x}{g:02x}{b:02x}"


def color_distance(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> float:
    """
    Calculate perceptual color distance (CIE76-inspired).

    Returns value between 0 (identical) and 1 (maximum difference).
    """
    # Convert to LAB-like space for better perceptual matching
    # Simplified: weighted Euclidean in RGB with perceptual weights
    r_weight = 2.0 if (c1[0] + c2[0]) / 2 < 128 else 3.0
    g_weight = 4.0
    b_weight = 3.0 if (c1[0] + c2[0]) / 2 < 128 else 2.0

    dr = (c1[0] - c2[0]) / 255.0
    dg = (c1[1] - c2[1]) / 255.0
    db = (c1[2] - c2[2]) / 255.0

    dist = (r_weight * dr * dr + g_weight * dg * dg + b_weight * db * db) ** 0.5
    # Normalize to 0-1 range (max possible is sqrt(9) ≈ 3)
    return min(1.0, dist / 3.0)


def get_color_temperature(rgb: tuple[int, int, int]) -> str:
    """Classify color temperature as cool, neutral, or warm."""
    r, g, b = rgb
    # Warm colors have more red, cool have more blue
    if r > b + 30:
        return "warm"
    elif b > r + 30:
        return "cool"
    return "neutral"


class PaletteAdherenceCritic:
    """
    Evaluates rendered images for adherence to theme color palette.

    Uses multiple analysis methods:
    1. Histogram analysis for color distribution
    2. Dominant color extraction via k-means clustering
    3. Per-pixel palette distance calculation
    4. Saturation/temperature band checking
    """

    def __init__(
        self,
        theme_config: Any | None = None,
        palette_colors: dict[str, str] | None = None,
        threshold: float = 0.65,
        tolerance_pct: float = 15.0,
        saturation_band: tuple[float, float] | None = None,
        temperature: str | None = None,
        sample_method: str = "histogram",
    ):
        """
        Initialize the palette adherence critic.

        Args:
            theme_config: Optional ThemeConfig instance
            palette_colors: Dict of name -> hex color (used if theme_config not provided)
            threshold: Minimum score to pass (0-1)
            tolerance_pct: Color matching tolerance percentage
            saturation_band: (min, max) saturation range (0-1)
            temperature: Expected temperature ("cool", "neutral", "warm")
            sample_method: "histogram" or "dominant_colors"
        """
        self.threshold = threshold
        self.tolerance_pct = tolerance_pct / 100.0
        self.sample_method = sample_method

        # Extract palette from theme or use provided
        if theme_config is not None:
            self.palette = {
                "dominant": theme_config.palette.dominant.hex,
                "secondary": theme_config.palette.secondary.hex,
                "accent": theme_config.palette.accent.hex,
                "danger": theme_config.palette.danger.hex,
                "neutral": theme_config.palette.neutral.hex,
            }
            self.saturation_band = theme_config.palette.saturation_band
            self.temperature = theme_config.palette.temperature
            self.dominant_usage_min = theme_config.palette.dominant.usage_min_pct
        else:
            self.palette = palette_colors or {}
            self.saturation_band = saturation_band or (0.0, 1.0)
            self.temperature = temperature
            self.dominant_usage_min = None

        # Pre-compute RGB values
        self.palette_rgb = {
            name: hex_to_rgb(hex_color) for name, hex_color in self.palette.items()
        }

    def _extract_dominant_colors(
        self, image_path: Path, n_colors: int = 8
    ) -> list[tuple[tuple[int, int, int], float]]:
        """
        Extract dominant colors from image using k-means clustering.

        Returns list of (rgb, coverage) tuples.
        """
        try:
            from PIL import Image
            import numpy as np
        except ImportError:
            logger.warning("PIL/numpy not available, using fallback")
            return []

        image = Image.open(image_path).convert("RGB")

        # Resize for performance
        max_size = 200
        if max(image.size) > max_size:
            ratio = max_size / max(image.size)
            new_size = (int(image.width * ratio), int(image.height * ratio))
            image = image.resize(new_size, Image.Resampling.LANCZOS)

        pixels = np.array(image).reshape(-1, 3)

        try:
            from sklearn.cluster import KMeans

            kmeans = KMeans(n_clusters=n_colors, n_init=10, random_state=42)
            labels = kmeans.fit_predict(pixels)
            centers = kmeans.cluster_centers_.astype(int)

            # Calculate coverage for each cluster
            unique, counts = np.unique(labels, return_counts=True)
            total = len(labels)

            result = []
            for i, center in enumerate(centers):
                coverage = counts[i] / total if i < len(counts) else 0
                result.append((tuple(center), coverage))

            # Sort by coverage descending
            result.sort(key=lambda x: x[1], reverse=True)
            return result

        except ImportError:
            # Fallback: simple histogram-based extraction
            return self._histogram_dominant(image, n_colors)

    def _histogram_dominant(
        self, image, n_colors: int
    ) -> list[tuple[tuple[int, int, int], float]]:
        """Fallback histogram-based dominant color extraction."""
        import numpy as np

        pixels = np.array(image).reshape(-1, 3)

        # Quantize to reduce color space
        quantized = (pixels // 32) * 32 + 16

        # Count unique colors
        unique_colors = {}
        for pixel in quantized:
            key = tuple(pixel)
            unique_colors[key] = unique_colors.get(key, 0) + 1

        # Sort by frequency
        sorted_colors = sorted(unique_colors.items(), key=lambda x: x[1], reverse=True)

        total = len(pixels)
        result = []
        for color, count in sorted_colors[:n_colors]:
            result.append((color, count / total))

        return result

    def _analyze_histogram(
        self, image_path: Path
    ) -> dict[str, Any]:
        """Analyze image color histogram."""
        try:
            from PIL import Image
            import numpy as np
        except ImportError:
            return {"error": "PIL/numpy not available"}

        image = Image.open(image_path).convert("RGB")
        pixels = np.array(image).reshape(-1, 3)

        # Compute per-pixel saturation
        saturations = []
        temperatures = {"cool": 0, "neutral": 0, "warm": 0}

        sample_step = max(1, len(pixels) // 10000)  # Sample up to 10k pixels
        for i in range(0, len(pixels), sample_step):
            r, g, b = pixels[i]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            saturations.append(s)
            temp = get_color_temperature((r, g, b))
            temperatures[temp] += 1

        avg_saturation = np.mean(saturations) if saturations else 0.5
        temp_counts = sum(temperatures.values())
        dominant_temp = max(temperatures.keys(), key=lambda k: temperatures[k])

        return {
            "avg_saturation": float(avg_saturation),
            "saturation_std": float(np.std(saturations)) if saturations else 0,
            "dominant_temperature": dominant_temp,
            "temperature_distribution": {
                k: v / temp_counts if temp_counts > 0 else 0
                for k, v in temperatures.items()
            },
            "sample_count": len(saturations),
        }

    def _compute_palette_distance(
        self, dominant_colors: list[tuple[tuple[int, int, int], float]]
    ) -> tuple[float, list[ColorMatch], list[str]]:
        """
        Compute how well dominant colors match the palette.

        Returns:
            (palette_coverage, matches, out_of_palette_colors)
        """
        matches = []
        out_of_palette = []
        weighted_distance = 0
        total_coverage = 0

        for rgb, coverage in dominant_colors:
            # Find closest palette color
            min_dist = 1.0
            best_match = None

            for name, palette_rgb in self.palette_rgb.items():
                dist = color_distance(rgb, palette_rgb)
                if dist < min_dist:
                    min_dist = dist
                    best_match = name

            hex_color = rgb_to_hex(*rgb)

            if min_dist <= self.tolerance_pct:
                # Close enough to be considered a match
                matches.append(
                    ColorMatch(
                        palette_color_name=best_match,
                        palette_hex=self.palette[best_match],
                        matched_hex=hex_color,
                        distance=min_dist,
                        pixel_coverage=coverage,
                    )
                )
                total_coverage += coverage
            else:
                out_of_palette.append(hex_color)

            weighted_distance += min_dist * coverage

        # Normalize weighted distance
        avg_distance = weighted_distance / sum(c for _, c in dominant_colors) if dominant_colors else 1.0

        return total_coverage, matches, out_of_palette

    def evaluate(self, image_path: str | Path) -> PaletteResult:
        """
        Evaluate a rendered image for palette adherence.

        Args:
            image_path: Path to the rendered image

        Returns:
            PaletteResult with scores and analysis details
        """
        image_path = Path(image_path)

        if not image_path.exists():
            raise FileNotFoundError(f"Image not found: {image_path}")

        violations = []

        # Extract dominant colors
        dominant_colors = self._extract_dominant_colors(image_path)
        dominant_hexes = [rgb_to_hex(*rgb) for rgb, _ in dominant_colors[:5]]

        # Compute palette match
        palette_coverage, matches, out_of_palette = self._compute_palette_distance(
            dominant_colors
        )

        # Average distance to palette
        if matches:
            avg_distance = sum(m.distance for m in matches) / len(matches)
            color_distance_score = 1.0 - avg_distance
        else:
            color_distance_score = 0.0
            violations.append("No colors matched palette within tolerance")

        # Analyze histogram for saturation/temperature
        histogram_analysis = self._analyze_histogram(image_path)

        # Saturation compliance
        avg_sat = histogram_analysis.get("avg_saturation", 0.5)
        sat_min, sat_max = self.saturation_band
        if sat_min <= avg_sat <= sat_max:
            saturation_compliance = 1.0
        else:
            # Calculate how far outside the band
            if avg_sat < sat_min:
                saturation_compliance = max(0, 1 - (sat_min - avg_sat) * 2)
            else:
                saturation_compliance = max(0, 1 - (avg_sat - sat_max) * 2)
            violations.append(
                f"Saturation {avg_sat:.2f} outside band [{sat_min:.2f}, {sat_max:.2f}]"
            )

        # Temperature compliance
        if self.temperature:
            dominant_temp = histogram_analysis.get("dominant_temperature", "neutral")
            if dominant_temp == self.temperature:
                temperature_compliance = 1.0
            elif dominant_temp == "neutral" or self.temperature == "neutral":
                temperature_compliance = 0.7
            else:
                temperature_compliance = 0.3
                violations.append(
                    f"Temperature is {dominant_temp}, expected {self.temperature}"
                )
        else:
            temperature_compliance = 1.0

        # Check dominant color coverage if specified
        if self.dominant_usage_min is not None:
            dominant_match = next(
                (m for m in matches if m.palette_color_name == "dominant"), None
            )
            if dominant_match:
                if dominant_match.pixel_coverage < self.dominant_usage_min:
                    violations.append(
                        f"Dominant color coverage {dominant_match.pixel_coverage:.1%} "
                        f"below minimum {self.dominant_usage_min:.1%}"
                    )
            else:
                violations.append("Dominant palette color not found in image")

        # Compute overall score
        score = (
            palette_coverage * 0.35
            + color_distance_score * 0.30
            + saturation_compliance * 0.20
            + temperature_compliance * 0.15
        )

        return PaletteResult(
            score=score,
            passed=score >= self.threshold,
            palette_coverage=palette_coverage,
            color_distance=color_distance_score,
            saturation_compliance=saturation_compliance,
            temperature_compliance=temperature_compliance,
            dominant_colors=dominant_hexes,
            matches=matches,
            out_of_palette=out_of_palette[:5],  # Limit to top 5
            violations=violations,
            sample_count=histogram_analysis.get("sample_count", 0),
            analysis_method=self.sample_method,
        )

    def evaluate_batch(
        self, render_dir: str | Path, pattern: str = "*.png"
    ) -> dict[str, Any]:
        """
        Evaluate all renders in a directory.

        Args:
            render_dir: Directory containing rendered images
            pattern: Glob pattern for image files

        Returns:
            Dict with overall results and per-image scores
        """
        render_dir = Path(render_dir)
        images = list(render_dir.glob(pattern))

        if not images:
            return {
                "error": f"No images found matching {pattern} in {render_dir}",
                "overall_score": 0,
                "overall_passed": False,
            }

        results = []
        total_score = 0

        for image_path in images:
            try:
                result = self.evaluate(image_path)
                results.append(
                    {
                        "file": str(image_path.name),
                        "score": result.score,
                        "passed": result.passed,
                        "palette_coverage": result.palette_coverage,
                        "violations": result.violations,
                    }
                )
                total_score += result.score
            except Exception as e:
                logger.error(f"Failed to evaluate {image_path}: {e}")
                results.append(
                    {
                        "file": str(image_path.name),
                        "score": 0,
                        "passed": False,
                        "error": str(e),
                    }
                )

        avg_score = total_score / len(results) if results else 0

        return {
            "overall_score": avg_score,
            "overall_passed": avg_score >= self.threshold,
            "threshold": self.threshold,
            "results": results,
            "stats": {
                "total": len(results),
                "passed": sum(1 for r in results if r.get("passed", False)),
                "failed": sum(1 for r in results if not r.get("passed", True)),
            },
            "palette": self.palette,
        }

    def to_report(self, result: PaletteResult) -> dict[str, Any]:
        """Convert result to gate report format."""
        return {
            "critic_id": "palette_adherence",
            "score": result.score,
            "passed": result.passed,
            "threshold": self.threshold,
            "subscores": {
                "palette_coverage": result.palette_coverage,
                "color_distance": result.color_distance,
                "saturation_compliance": result.saturation_compliance,
                "temperature_compliance": result.temperature_compliance,
            },
            "violations": result.violations,
            "analysis": {
                "dominant_colors": result.dominant_colors,
                "matches": [
                    {
                        "palette": m.palette_color_name,
                        "matched": m.matched_hex,
                        "distance": m.distance,
                        "coverage": m.pixel_coverage,
                    }
                    for m in result.matches
                ],
                "out_of_palette": result.out_of_palette,
                "sample_count": result.sample_count,
                "method": result.analysis_method,
            },
        }


# CLI interface
if __name__ == "__main__":
    import sys

    if len(sys.argv) < 3:
        print("Usage: python -m cyntra.fab.critics.palette <theme_yaml> <image_or_dir>")
        print("  Or: python -m cyntra.fab.critics.palette --colors '#E8E4DF,#2D2D2D,#00FFCC' <image>")
        sys.exit(1)

    if sys.argv[1] == "--colors":
        # Direct color specification
        colors = sys.argv[2].split(",")
        palette = {f"color_{i}": c.strip() for i, c in enumerate(colors)}
        critic = PaletteAdherenceCritic(palette_colors=palette)
        path = Path(sys.argv[3])
    else:
        # Load from theme
        from cyntra.fab.theme import load_theme

        theme = load_theme(Path(sys.argv[1]))
        critic = PaletteAdherenceCritic(theme_config=theme)
        path = Path(sys.argv[2])

    if path.is_dir():
        # Batch evaluation
        results = critic.evaluate_batch(path)
        print(json.dumps(results, indent=2))
    else:
        # Single image
        result = critic.evaluate(path)
        print(f"Score: {result.score:.2f} ({'PASS' if result.passed else 'FAIL'})")
        print(f"  Palette Coverage: {result.palette_coverage:.1%}")
        print(f"  Color Distance: {result.color_distance:.2f}")
        print(f"  Saturation Compliance: {result.saturation_compliance:.2f}")
        print(f"  Temperature Compliance: {result.temperature_compliance:.2f}")

        if result.matches:
            print("\nPalette Matches:")
            for m in result.matches:
                print(f"  {m.palette_color_name}: {m.matched_hex} (dist={m.distance:.2f}, cov={m.pixel_coverage:.1%})")

        if result.out_of_palette:
            print(f"\nOut-of-palette colors: {', '.join(result.out_of_palette)}")

        if result.violations:
            print("\nViolations:")
            for v in result.violations:
                print(f"  - {v}")
