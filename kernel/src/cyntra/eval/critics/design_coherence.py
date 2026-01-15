"""
Design Coherence Critic

Evaluates UI screenshots for internal consistency and adherence to the
design system. Checks for coherent use of colors, spacing, typography,
and visual patterns across multiple components.

Usage:
    from cyntra.eval.critics.design_coherence import DesignCoherenceCritic

    critic = DesignCoherenceCritic()
    result = critic.evaluate_coherence(manifest_path)
"""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional
import json


@dataclass
class CoherenceResult:
    """Result from coherence evaluation."""

    score: float  # 0-1 overall coherence score
    passed: bool

    # Sub-scores
    color_consistency: float  # Same colors used consistently
    spacing_consistency: float  # Consistent spacing patterns
    typography_consistency: float  # Consistent font usage
    component_consistency: float  # Similar components look similar

    # Detected issues
    issues: list[str] = field(default_factory=list)

    # Recommendations
    recommendations: list[str] = field(default_factory=list)


class DesignCoherenceCritic:
    """
    Evaluates design coherence across multiple UI screenshots.

    Checks for:
    1. Consistent color palette usage
    2. Consistent spacing patterns
    3. Consistent typography
    4. Similar component treatments
    """

    def __init__(self, threshold: float = 0.75):
        self.threshold = threshold

        # Design tokens for reference
        self.expected_colors = {
            # Foundation
            "void": (8, 2, 260),  # OKLCH L, C, H
            "abyss": (12, 2, 260),
            "obsidian": (18, 1.5, 260),
            "slate": (25, 1, 260),
            # Signals
            "active": (75, 18, 160),
            "success": (72, 16, 145),
            "warning": (78, 16, 85),
            "error": (65, 22, 25),
            # Accent
            "gold": (78, 12, 65),
        }

        self.expected_spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48]

    def _extract_dominant_colors(self, image_path: Path, n_colors: int = 8):
        """Extract dominant colors from an image using k-means."""
        try:
            from PIL import Image
            import numpy as np
            from sklearn.cluster import KMeans
        except ImportError:
            return []

        image = Image.open(image_path).convert("RGB")
        # Resize for speed
        image = image.resize((100, 100))

        pixels = np.array(image).reshape(-1, 3)

        # Filter out very dark pixels (background)
        mask = pixels.sum(axis=1) > 30
        if mask.sum() < n_colors:
            return []

        pixels = pixels[mask]

        kmeans = KMeans(n_clusters=min(n_colors, len(pixels)), random_state=42)
        kmeans.fit(pixels)

        # Get cluster centers as colors
        colors = kmeans.cluster_centers_.astype(int)
        # Get cluster sizes for weighting
        labels, counts = np.unique(kmeans.labels_, return_counts=True)
        weights = counts / counts.sum()

        return [
            {"rgb": tuple(colors[i]), "weight": float(weights[i])}
            for i in range(len(colors))
        ]

    def _rgb_to_oklch_approx(self, r, g, b):
        """Approximate RGB to OKLCH conversion."""
        # Simplified conversion for comparison purposes
        import colorsys

        # Normalize
        r, g, b = r / 255, g / 255, b / 255

        # Get HSL
        h, l, s = colorsys.rgb_to_hls(r, g, b)

        # Approximate OKLCH
        L = l * 100  # Lightness 0-100
        C = s * 30  # Chroma (simplified)
        H = h * 360  # Hue in degrees

        return (L, C, H)

    def _color_distance(self, c1, c2):
        """Compute perceptual color distance in OKLCH space."""
        # Simple Euclidean in OKLCH
        dL = (c1[0] - c2[0]) ** 2
        dC = (c1[1] - c2[1]) ** 2
        # Hue is circular
        dH = min(abs(c1[2] - c2[2]), 360 - abs(c1[2] - c2[2])) ** 2

        return (dL + dC + dH) ** 0.5

    def _check_color_consistency(self, all_colors: list[list[dict]]) -> tuple[float, list[str]]:
        """Check if colors are consistently used across screenshots."""
        if not all_colors:
            return 0.5, ["No color data available"]

        # Flatten all colors
        flat_colors = []
        for img_colors in all_colors:
            for c in img_colors:
                oklch = self._rgb_to_oklch_approx(*c["rgb"])
                flat_colors.append({"oklch": oklch, "weight": c["weight"]})

        if len(flat_colors) < 2:
            return 0.5, []

        # Check consistency: colors should cluster around expected palette
        issues = []
        matches = 0
        total = 0

        for c in flat_colors:
            if c["weight"] < 0.05:
                continue  # Skip minor colors

            total += 1
            oklch = c["oklch"]

            # Find closest expected color
            min_dist = float("inf")
            closest = None
            for name, expected in self.expected_colors.items():
                dist = self._color_distance(oklch, expected)
                if dist < min_dist:
                    min_dist = dist
                    closest = name

            # Threshold for "matching" a palette color
            if min_dist < 20:
                matches += 1
            else:
                # Unexpected color
                issues.append(
                    f"Unexpected color RGB{c['rgb'][:3]} (closest: {closest}, dist: {min_dist:.1f})"
                )

        score = matches / total if total > 0 else 0.5
        return score, issues[:5]  # Limit issues

    def _check_spacing_consistency(self, all_colors: list) -> tuple[float, list[str]]:
        """
        Check spacing consistency (placeholder - would need layout analysis).

        In a full implementation, this would:
        1. Detect UI element bounding boxes
        2. Measure gaps between elements
        3. Check if gaps match expected spacing tokens
        """
        # Placeholder - return neutral score
        return 0.7, []

    def _check_typography_consistency(self, all_colors: list) -> tuple[float, list[str]]:
        """
        Check typography consistency (placeholder - would need OCR/font detection).

        In a full implementation, this would:
        1. Detect text regions
        2. Estimate font sizes
        3. Check if sizes match expected scale
        """
        # Placeholder - return neutral score
        return 0.7, []

    def _check_component_consistency(
        self, manifest: dict, color_data: list[list[dict]]
    ) -> tuple[float, list[str]]:
        """
        Check if similar components have similar appearance.

        Groups components by type and checks visual similarity within groups.
        """
        issues = []

        # Group by component type (from story ID)
        groups = {}
        for i, capture in enumerate(manifest["captures"]):
            story_id = capture["storyId"]
            # Extract component type from story ID (e.g., "ui-button" from "ui-button--default")
            parts = story_id.split("--")
            component = parts[0] if parts else story_id

            if component not in groups:
                groups[component] = []
            groups[component].append(i)

        # Check consistency within each group
        consistent_groups = 0
        total_groups = 0

        for component, indices in groups.items():
            if len(indices) < 2:
                continue  # Need at least 2 to compare

            total_groups += 1

            # Compare color palettes within group
            group_colors = [color_data[i] for i in indices if i < len(color_data)]

            if len(group_colors) < 2:
                continue

            # Check if dominant colors are similar
            first_colors = set(str(c["rgb"]) for c in group_colors[0][:3])

            all_similar = True
            for colors in group_colors[1:]:
                these_colors = set(str(c["rgb"]) for c in colors[:3])
                overlap = len(first_colors & these_colors)
                if overlap < 1:
                    all_similar = False
                    issues.append(f"Inconsistent colors in {component} variants")
                    break

            if all_similar:
                consistent_groups += 1

        score = consistent_groups / total_groups if total_groups > 0 else 0.7
        return score, issues[:5]

    def evaluate_coherence(self, manifest_path: str | Path) -> CoherenceResult:
        """
        Evaluate design coherence across all screenshots in manifest.

        Args:
            manifest_path: Path to manifest.json from screenshot-capture

        Returns:
            CoherenceResult with consistency scores and issues
        """
        manifest_path = Path(manifest_path)

        with open(manifest_path) as f:
            manifest = json.load(f)

        # Extract colors from all screenshots
        all_colors = []
        for capture in manifest["captures"]:
            image_path = Path(capture["path"])
            if image_path.exists():
                colors = self._extract_dominant_colors(image_path)
                all_colors.append(colors)
            else:
                all_colors.append([])

        # Run consistency checks
        color_score, color_issues = self._check_color_consistency(all_colors)
        spacing_score, spacing_issues = self._check_spacing_consistency(all_colors)
        typography_score, typography_issues = self._check_typography_consistency(all_colors)
        component_score, component_issues = self._check_component_consistency(
            manifest, all_colors
        )

        # Combine issues
        all_issues = color_issues + spacing_issues + typography_issues + component_issues

        # Weighted overall score
        score = (
            color_score * 0.35 +
            spacing_score * 0.20 +
            typography_score * 0.20 +
            component_score * 0.25
        )

        # Generate recommendations
        recommendations = []
        if color_score < 0.7:
            recommendations.append(
                "Review color usage - some colors don't match the design system palette"
            )
        if component_score < 0.7:
            recommendations.append(
                "Ensure component variants maintain consistent visual appearance"
            )

        return CoherenceResult(
            score=score,
            passed=score >= self.threshold,
            color_consistency=color_score,
            spacing_consistency=spacing_score,
            typography_consistency=typography_score,
            component_consistency=component_score,
            issues=all_issues,
            recommendations=recommendations,
        )


# CLI interface
if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("Usage: python -m cyntra.critics.design_coherence <manifest.json>")
        sys.exit(1)

    manifest_path = Path(sys.argv[1])
    critic = DesignCoherenceCritic()

    result = critic.evaluate_coherence(manifest_path)

    print(f"Coherence Score: {result.score:.2f} ({'PASS' if result.passed else 'FAIL'})")
    print(f"  Color Consistency: {result.color_consistency:.2f}")
    print(f"  Spacing Consistency: {result.spacing_consistency:.2f}")
    print(f"  Typography Consistency: {result.typography_consistency:.2f}")
    print(f"  Component Consistency: {result.component_consistency:.2f}")

    if result.issues:
        print("\nIssues:")
        for issue in result.issues:
            print(f"  - {issue}")

    if result.recommendations:
        print("\nRecommendations:")
        for rec in result.recommendations:
            print(f"  - {rec}")
