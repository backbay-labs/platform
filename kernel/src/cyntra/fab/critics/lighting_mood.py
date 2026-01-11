"""
Lighting Mood Critic

Analyzes rendered images for lighting compliance:
- Key/fill ratio measurement
- Volumetric density checking (fog, haze)
- Color temperature analysis
- Atmosphere mood matching

Usage:
    from cyntra.fab.critics.lighting_mood import LightingMoodCritic
    from cyntra.fab.theme import load_theme_by_id

    theme = load_theme_by_id("cyntra_sigil")
    critic = LightingMoodCritic(theme)

    result = critic.evaluate(Path("render.png"))
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np
from PIL import Image

if TYPE_CHECKING:
    from cyntra.fab.theme import ThemeConfig

logger = logging.getLogger(__name__)


# Color temperature reference values (Kelvin)
DAYLIGHT_TEMP = 6500  # Neutral daylight
WARM_TEMP = 3200  # Tungsten, warm
COOL_TEMP = 9000  # Blue sky, cool


@dataclass
class ContrastAnalysis:
    """Lighting contrast analysis results."""

    key_fill_ratio: float  # Estimated key-to-fill ratio
    dynamic_range: float  # Range of luminance values (0-1)
    shadow_density: float  # How dark shadows are (0=bright, 1=dark)
    highlight_intensity: float  # Intensity of highlights
    contrast_score: float  # Overall contrast (0=flat, 1=high contrast)


@dataclass
class TemperatureAnalysis:
    """Color temperature analysis results."""

    estimated_kelvin: float  # Estimated color temperature in Kelvin
    temperature_class: str  # warm, neutral, cool
    warm_bias: float  # Bias toward warm colors (0-1)
    cool_bias: float  # Bias toward cool colors (0-1)
    tint: float  # Green-magenta shift


@dataclass
class AtmosphereAnalysis:
    """Atmospheric effects analysis."""

    fog_density: float  # Estimated fog/haze density (0-1)
    has_volumetrics: bool  # Whether volumetric effects detected
    atmosphere_depth: float  # How much atmosphere affects scene
    haze_color: tuple[int, int, int] | None  # Detected haze tint


@dataclass
class LightingMoodResult:
    """Result from lighting mood critic evaluation."""

    score: float  # Aggregate 0-1
    passed: bool
    image_path: str

    # Contrast analysis
    contrast_analysis: ContrastAnalysis
    contrast_compliance: float  # How well contrast matches theme

    # Temperature analysis
    temperature_analysis: TemperatureAnalysis
    temperature_compliance: float  # How well temperature matches theme

    # Atmosphere analysis
    atmosphere_analysis: AtmosphereAnalysis
    atmosphere_compliance: float  # How well atmosphere matches theme

    # Overall mood
    detected_mood: str  # dramatic, moody, bright, ethereal, etc.
    mood_confidence: float

    violations: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "score": self.score,
            "passed": self.passed,
            "image_path": self.image_path,
            "contrast_analysis": {
                "key_fill_ratio": self.contrast_analysis.key_fill_ratio,
                "dynamic_range": self.contrast_analysis.dynamic_range,
                "shadow_density": self.contrast_analysis.shadow_density,
                "highlight_intensity": self.contrast_analysis.highlight_intensity,
                "contrast_score": self.contrast_analysis.contrast_score,
            },
            "contrast_compliance": self.contrast_compliance,
            "temperature_analysis": {
                "estimated_kelvin": self.temperature_analysis.estimated_kelvin,
                "temperature_class": self.temperature_analysis.temperature_class,
                "warm_bias": self.temperature_analysis.warm_bias,
                "cool_bias": self.temperature_analysis.cool_bias,
                "tint": self.temperature_analysis.tint,
            },
            "temperature_compliance": self.temperature_compliance,
            "atmosphere_analysis": {
                "fog_density": self.atmosphere_analysis.fog_density,
                "has_volumetrics": self.atmosphere_analysis.has_volumetrics,
                "atmosphere_depth": self.atmosphere_analysis.atmosphere_depth,
                "haze_color": self.atmosphere_analysis.haze_color,
            },
            "atmosphere_compliance": self.atmosphere_compliance,
            "detected_mood": self.detected_mood,
            "mood_confidence": self.mood_confidence,
            "violations": self.violations,
            "warnings": self.warnings,
        }


def _rgb_to_luminance(rgb: np.ndarray) -> np.ndarray:
    """Convert RGB image to luminance using ITU-R BT.709."""
    return 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]


def _analyze_contrast(rgb: np.ndarray) -> ContrastAnalysis:
    """Analyze lighting contrast in the image."""
    luminance = _rgb_to_luminance(rgb)

    # Dynamic range
    lum_min = float(luminance.min())
    lum_max = float(luminance.max())
    dynamic_range = lum_max - lum_min

    # Shadow and highlight analysis
    shadows = luminance[luminance < 0.3]
    midtones = luminance[(luminance >= 0.3) & (luminance <= 0.7)]
    highlights = luminance[luminance > 0.7]

    shadow_density = 1.0 - (shadows.mean() if len(shadows) > 0 else 0.5)
    highlight_intensity = highlights.mean() if len(highlights) > 0 else 0.5

    # Estimate key/fill ratio from shadow-highlight relationship
    # High ratio = dramatic lighting, low ratio = flat lighting
    if len(shadows) > 0 and len(highlights) > 0:
        avg_shadow = shadows.mean()
        avg_highlight = highlights.mean()
        if avg_shadow > 0.01:
            key_fill_ratio = avg_highlight / avg_shadow
        else:
            key_fill_ratio = 10.0  # Very high contrast
        key_fill_ratio = min(10.0, max(1.0, key_fill_ratio))
    else:
        key_fill_ratio = 1.0  # Flat lighting

    # Overall contrast score
    # Combine dynamic range and key/fill ratio
    contrast_score = min(1.0, (dynamic_range * 0.5 + (key_fill_ratio - 1) / 9 * 0.5))

    return ContrastAnalysis(
        key_fill_ratio=float(key_fill_ratio),
        dynamic_range=float(dynamic_range),
        shadow_density=float(shadow_density),
        highlight_intensity=float(highlight_intensity),
        contrast_score=float(contrast_score),
    )


def _estimate_color_temperature(rgb: np.ndarray) -> TemperatureAnalysis:
    """Estimate color temperature from image."""
    # Average color
    avg_r = float(rgb[:, :, 0].mean())
    avg_g = float(rgb[:, :, 1].mean())
    avg_b = float(rgb[:, :, 2].mean())

    # Normalize
    total = avg_r + avg_g + avg_b
    if total < 0.01:
        return TemperatureAnalysis(
            estimated_kelvin=6500,
            temperature_class="neutral",
            warm_bias=0.5,
            cool_bias=0.5,
            tint=0.0,
        )

    norm_r = avg_r / total
    norm_b = avg_b / total

    # Warm bias: higher red relative to blue
    warm_bias = norm_r / (norm_r + norm_b) if (norm_r + norm_b) > 0 else 0.5
    cool_bias = 1.0 - warm_bias

    # Tint: green-magenta shift
    norm_g = avg_g / total
    expected_g = 0.333  # Neutral
    tint = (norm_g - expected_g) * 3  # Scale for visibility

    # Estimate Kelvin (very approximate)
    # More blue = higher Kelvin, more red = lower Kelvin
    if warm_bias > 0.55:
        estimated_kelvin = WARM_TEMP + (0.55 - warm_bias) * 10000
        temperature_class = "warm"
    elif cool_bias > 0.55:
        estimated_kelvin = DAYLIGHT_TEMP + (cool_bias - 0.5) * 6000
        temperature_class = "cool"
    else:
        estimated_kelvin = DAYLIGHT_TEMP
        temperature_class = "neutral"

    estimated_kelvin = max(2000, min(12000, estimated_kelvin))

    return TemperatureAnalysis(
        estimated_kelvin=float(estimated_kelvin),
        temperature_class=temperature_class,
        warm_bias=float(warm_bias),
        cool_bias=float(cool_bias),
        tint=float(tint),
    )


def _analyze_atmosphere(rgb: np.ndarray) -> AtmosphereAnalysis:
    """Analyze atmospheric effects in the image."""
    # Check for fog/haze by analyzing saturation reduction at distance
    # (In a single image, we approximate by looking at low-saturation regions)

    # Convert to HSV-like space
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    delta = max_c - min_c

    # Saturation
    saturation = np.where(max_c > 0.01, delta / max_c, 0)

    # Luminance
    luminance = _rgb_to_luminance(rgb)

    # Fog indicators:
    # 1. High luminance + low saturation = fog
    # 2. Variance reduction in distant regions (hard to measure in single image)

    fog_mask = (saturation < 0.15) & (luminance > 0.4)
    fog_ratio = fog_mask.sum() / fog_mask.size

    # Estimate fog density
    fog_density = min(1.0, fog_ratio * 2)

    # Check for volumetric effects (light shafts, god rays)
    # Approximate by checking for high-variance bright regions
    bright_mask = luminance > 0.8
    if bright_mask.sum() > 100:
        bright_variance = luminance[bright_mask].var()
        has_volumetrics = bright_variance > 0.01
    else:
        has_volumetrics = False

    # Atmosphere depth: how much the scene feels "deep"
    # Higher fog + lower saturation variance = more atmosphere
    sat_variance = saturation.var()
    atmosphere_depth = fog_density * 0.5 + (1.0 - min(1.0, sat_variance * 5)) * 0.5

    # Detect haze color
    if fog_ratio > 0.1:
        fog_pixels = rgb[fog_mask]
        if len(fog_pixels) > 10:
            haze_r = int(fog_pixels[:, 0].mean() * 255)
            haze_g = int(fog_pixels[:, 1].mean() * 255)
            haze_b = int(fog_pixels[:, 2].mean() * 255)
            haze_color = (haze_r, haze_g, haze_b)
        else:
            haze_color = None
    else:
        haze_color = None

    return AtmosphereAnalysis(
        fog_density=float(fog_density),
        has_volumetrics=has_volumetrics,
        atmosphere_depth=float(atmosphere_depth),
        haze_color=haze_color,
    )


def _classify_mood(
    contrast: ContrastAnalysis,
    temperature: TemperatureAnalysis,
    atmosphere: AtmosphereAnalysis,
) -> tuple[str, float]:
    """Classify the overall lighting mood."""
    mood_scores: dict[str, float] = {}

    # Dramatic: high contrast, deep shadows
    mood_scores["dramatic"] = (
        contrast.contrast_score * 0.5
        + contrast.shadow_density * 0.3
        + (1.0 - atmosphere.fog_density) * 0.2
    )

    # Moody: moderate contrast, atmospheric
    mood_scores["moody"] = (
        (1.0 - abs(contrast.contrast_score - 0.5)) * 0.4
        + atmosphere.atmosphere_depth * 0.4
        + (1.0 - temperature.warm_bias) * 0.2
    )

    # Bright: low shadows, high highlights
    mood_scores["bright"] = (
        (1.0 - contrast.shadow_density) * 0.4
        + contrast.highlight_intensity * 0.3
        + (1.0 - atmosphere.fog_density) * 0.3
    )

    # Ethereal: atmospheric, soft, often cool
    mood_scores["ethereal"] = (
        atmosphere.fog_density * 0.4
        + (1.0 - contrast.contrast_score) * 0.3
        + temperature.cool_bias * 0.3
    )

    # Warm: warm temperature, soft lighting
    mood_scores["warm"] = (
        temperature.warm_bias * 0.5
        + (1.0 - contrast.shadow_density) * 0.3
        + (1.0 - contrast.contrast_score) * 0.2
    )

    # Find highest scoring mood
    best_mood = max(mood_scores, key=mood_scores.get)  # type: ignore
    confidence = mood_scores[best_mood]

    return best_mood, confidence


class LightingMoodCritic:
    """
    Analyzes rendered images for lighting mood compliance.

    Checks contrast ratios, color temperature, and atmospheric effects
    against theme specifications.
    """

    def __init__(
        self,
        theme: ThemeConfig,
        contrast_tolerance: float = 0.2,
    ):
        """
        Initialize lighting mood critic.

        Args:
            theme: ThemeConfig instance
            contrast_tolerance: Tolerance for contrast matching
        """
        self.theme = theme
        self.contrast_tolerance = contrast_tolerance

        # Extract lighting expectations from theme
        self.target_key_intensity = theme.lighting.key_light_intensity
        self.target_fill_ratio = theme.lighting.fill_ratio
        self.target_fog_density = theme.lighting.atmosphere.fog_density
        self.target_volumetrics = theme.lighting.atmosphere.volumetrics
        self.target_god_rays = theme.lighting.atmosphere.god_rays
        self.target_temperature = theme.palette.temperature  # warm, neutral, cool

        # Compute expected key/fill ratio
        # fill_ratio of 0.3 means fill is 30% of key
        # Higher key intensity + lower fill = higher contrast
        if self.target_fill_ratio > 0.01:
            self.expected_key_fill = self.target_key_intensity / self.target_fill_ratio
        else:
            self.expected_key_fill = 8.0  # High contrast

        self.expected_key_fill = min(8.0, max(1.0, self.expected_key_fill))

    def _compute_contrast_compliance(self, contrast: ContrastAnalysis) -> float:
        """Compute how well contrast matches theme expectations."""
        # Compare key/fill ratio
        ratio_diff = abs(contrast.key_fill_ratio - self.expected_key_fill)
        ratio_tolerance = self.expected_key_fill * self.contrast_tolerance

        if ratio_diff <= ratio_tolerance:
            ratio_score = 1.0
        else:
            ratio_score = max(0.0, 1.0 - (ratio_diff - ratio_tolerance) / self.expected_key_fill)

        # Check if shadows are appropriate
        if self.expected_key_fill > 4:
            # High contrast expected - shadows should be dark
            shadow_score = contrast.shadow_density
        else:
            # Lower contrast - shadows should be lifted
            shadow_score = 1.0 - abs(contrast.shadow_density - 0.5)

        return ratio_score * 0.6 + shadow_score * 0.4

    def _compute_temperature_compliance(self, temperature: TemperatureAnalysis) -> float:
        """Compute how well temperature matches theme expectations."""
        if self.target_temperature == "warm":
            return temperature.warm_bias
        elif self.target_temperature == "cool":
            return temperature.cool_bias
        else:  # neutral
            # Neutral = close to 0.5 on both
            return 1.0 - abs(temperature.warm_bias - 0.5) * 2

    def _compute_atmosphere_compliance(self, atmosphere: AtmosphereAnalysis) -> float:
        """Compute how well atmosphere matches theme expectations."""
        scores = []

        # Fog density
        fog_diff = abs(atmosphere.fog_density - self.target_fog_density)
        fog_score = max(0.0, 1.0 - fog_diff * 2)
        scores.append(fog_score)

        # Volumetrics
        if self.target_volumetrics:
            vol_score = 1.0 if atmosphere.has_volumetrics else 0.3
        else:
            vol_score = 0.7 if not atmosphere.has_volumetrics else 0.4
        scores.append(vol_score)

        return sum(scores) / len(scores)

    def evaluate(self, image_path: Path) -> LightingMoodResult:
        """
        Evaluate an image for lighting mood compliance.

        Args:
            image_path: Path to render image

        Returns:
            LightingMoodResult
        """
        violations = []
        warnings = []

        # Load image
        img = Image.open(image_path).convert("RGB")
        rgb = np.array(img).astype(np.float32) / 255.0

        # Analyze contrast
        contrast = _analyze_contrast(rgb)
        contrast_compliance = self._compute_contrast_compliance(contrast)

        if contrast_compliance < 0.5:
            if self.expected_key_fill > 4:
                warnings.append("LOW_CONTRAST: theme expects dramatic lighting")
            else:
                warnings.append("HIGH_CONTRAST: theme expects softer lighting")

        # Analyze temperature
        temperature = _estimate_color_temperature(rgb)
        temperature_compliance = self._compute_temperature_compliance(temperature)

        if temperature_compliance < 0.5:
            warnings.append(
                f"TEMPERATURE_MISMATCH: got {temperature.temperature_class}, "
                f"expected {self.target_temperature}"
            )

        # Analyze atmosphere
        atmosphere = _analyze_atmosphere(rgb)
        atmosphere_compliance = self._compute_atmosphere_compliance(atmosphere)

        if self.target_volumetrics and not atmosphere.has_volumetrics:
            warnings.append("MISSING_VOLUMETRICS: theme expects volumetric lighting")

        if self.target_fog_density > 0.3 and atmosphere.fog_density < 0.15:
            warnings.append("INSUFFICIENT_FOG: theme expects atmospheric haze")

        # Classify mood
        detected_mood, mood_confidence = _classify_mood(contrast, temperature, atmosphere)

        # Compute overall score
        score_components = [
            contrast_compliance * 0.4,
            temperature_compliance * 0.3,
            atmosphere_compliance * 0.3,
        ]
        score = sum(score_components)

        # Penalize for violations
        score -= len(violations) * 0.15

        passed = score >= 0.65 and len(violations) == 0

        return LightingMoodResult(
            score=max(0.0, min(1.0, score)),
            passed=passed,
            image_path=str(image_path),
            contrast_analysis=contrast,
            contrast_compliance=contrast_compliance,
            temperature_analysis=temperature,
            temperature_compliance=temperature_compliance,
            atmosphere_analysis=atmosphere,
            atmosphere_compliance=atmosphere_compliance,
            detected_mood=detected_mood,
            mood_confidence=mood_confidence,
            violations=violations,
            warnings=warnings,
        )

    def evaluate_batch(self, image_paths: list[Path]) -> list[LightingMoodResult]:
        """Evaluate multiple images."""
        return [self.evaluate(img) for img in image_paths]

    def evaluate_consistency(
        self,
        image_paths: list[Path],
    ) -> dict[str, Any]:
        """
        Evaluate lighting consistency across multiple renders.

        Args:
            image_paths: List of render paths

        Returns:
            Dict with consistency metrics
        """
        results = self.evaluate_batch(image_paths)

        if not results:
            return {"consistent": True, "variance": 0.0}

        # Compute variance across results
        temperatures = [r.temperature_analysis.estimated_kelvin for r in results]
        contrasts = [r.contrast_analysis.key_fill_ratio for r in results]
        fog_densities = [r.atmosphere_analysis.fog_density for r in results]

        temp_var = float(np.std(temperatures)) / DAYLIGHT_TEMP
        contrast_var = float(np.std(contrasts)) / max(contrasts) if max(contrasts) > 0 else 0
        fog_var = float(np.std(fog_densities))

        overall_variance = (temp_var + contrast_var + fog_var) / 3

        return {
            "consistent": overall_variance < 0.15,
            "variance": overall_variance,
            "temperature_variance": temp_var,
            "contrast_variance": contrast_var,
            "fog_variance": fog_var,
            "results": [r.to_dict() for r in results],
        }


if __name__ == "__main__":
    import json
    import sys

    from cyntra.fab.theme import load_theme_by_id

    if len(sys.argv) < 3:
        print("Usage: python -m cyntra.fab.critics.lighting_mood <theme_id> <image.png>")
        sys.exit(1)

    theme_id = sys.argv[1]
    image_path = Path(sys.argv[2])

    theme = load_theme_by_id(theme_id)
    critic = LightingMoodCritic(theme)

    result = critic.evaluate(image_path)

    print(json.dumps(result.to_dict(), indent=2))
    sys.exit(0 if result.passed else 1)
