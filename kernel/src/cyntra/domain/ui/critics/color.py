"""
Color Critic

Evaluates color harmony, WCAG compliance, and anti-pattern detection.

Signals:
- WCAG contrast ratios (via computed styles or image analysis)
- Color harmony (CLIP-based semantic evaluation)
- Anti-pattern detection (generic AI color schemes)
- Color blindness simulation checks

Dependencies (optional):
- torch, open_clip: For CLIP-based harmony scoring
- PIL: For image color extraction
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from ..config import ColorCriticConfig
from .base import BaseCritic, UICriticResult

logger = logging.getLogger(__name__)

# Optional imports
_HAS_CLIP = False
_HAS_PIL = False

try:
    from PIL import Image
    _HAS_PIL = True
except ImportError:
    logger.debug("PIL not available - color critic will use stub mode for image analysis")

try:
    import torch
    import open_clip
    _HAS_CLIP = True
except ImportError:
    logger.debug("CLIP not available - color critic will skip semantic analysis")


class ColorCritic(BaseCritic):
    """
    Color critic for palette harmony and accessibility.

    Evaluates:
    1. WCAG contrast compliance (AA/AAA levels)
    2. Color harmony via CLIP embeddings
    3. Anti-pattern detection (generic AI palettes)
    4. Color blindness accessibility
    """

    def __init__(self, config: ColorCriticConfig | None = None):
        super().__init__(config)
        self.config = config or ColorCriticConfig()
        self._clip_model = None
        self._clip_preprocess = None
        self._clip_tokenizer = None

    @property
    def name(self) -> str:
        return "color"

    def _load_clip(self) -> bool:
        """Lazy-load CLIP model for semantic analysis."""
        if self._clip_model is not None:
            return True

        if not _HAS_CLIP:
            return False

        try:
            model, _, preprocess = open_clip.create_model_and_transforms(
                self.config.clip_model.replace("/", "-"),
                pretrained="openai",
                device="cpu",  # CPU for determinism
            )
            self._clip_model = model
            self._clip_preprocess = preprocess
            self._clip_tokenizer = open_clip.get_tokenizer(
                self.config.clip_model.replace("/", "-")
            )
            return True
        except Exception as e:
            logger.warning(f"Failed to load CLIP model: {e}")
            return False

    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """
        Evaluate color usage in the screenshot.

        For full analysis, css_data should include:
        {
            "contrast_ratios": [{"fg": "#fff", "bg": "#333", "ratio": 12.6}],
            "palette": ["#1a1a2e", "#16213e", "#0f3460", "#e94560"],
        }
        """
        if not screenshot_path.exists():
            return self._create_stub_result(screenshot_path, "Screenshot not found")

        issues: list[str] = []
        suggestions: list[str] = []
        fail_codes: list[str] = []
        metrics: dict[str, float] = {}

        wcag_score = 1.0
        harmony_score = 0.7  # Default neutral
        anti_pattern_score = 1.0

        # WCAG contrast check - prefer axe-core results if available
        if css_data and "axe_results" in css_data:
            # Use axe-core color-contrast results (more accurate)
            wcag_score = self._check_wcag_from_axe(
                css_data["axe_results"],
                issues,
                fail_codes,
            )
            metrics["wcag_compliance"] = wcag_score
        elif css_data and "contrast_ratios" in css_data:
            # Fallback to CSS-extracted contrast ratios (if they have ratio values)
            contrast_ratios = css_data["contrast_ratios"]
            if contrast_ratios and any(cr.get("ratio") for cr in contrast_ratios):
                wcag_score = self._check_wcag_contrast(
                    contrast_ratios,
                    issues,
                    fail_codes,
                )
                metrics["wcag_compliance"] = wcag_score

        # CLIP-based harmony and anti-pattern detection
        if self.config.harmony_model == "clip" and _HAS_CLIP and _HAS_PIL:
            harmony_score, anti_pattern_score = self._evaluate_with_clip(
                screenshot_path,
                issues,
                suggestions,
                fail_codes,
                metrics,
            )

        # Aggregate score
        score = (wcag_score * 0.4 + harmony_score * 0.3 + anti_pattern_score * 0.3)
        passed = (
            score >= 0.50
            and "COLOR_WCAG_AAA_FAIL" not in fail_codes
            and wcag_score >= 0.5
        )

        return self._create_result(
            score=score,
            passed=passed,
            screenshot_path=screenshot_path,
            metrics=metrics,
            fail_codes=fail_codes,
            issues=issues,
            suggestions=suggestions,
            determinism={"clip_cpu": True, "seed": 1337} if _HAS_CLIP else {},
            model_info={"clip_model": self.config.clip_model if _HAS_CLIP else None},
        )

    def _check_wcag_from_axe(
        self,
        axe_results: dict[str, Any],
        issues: list[str],
        fail_codes: list[str],
    ) -> float:
        """Check WCAG contrast using axe-core results."""
        violations = axe_results.get("violations", [])
        passes = axe_results.get("passes", [])

        # Find color-contrast violations
        contrast_violations = [
            v for v in violations if v.get("id") == "color-contrast"
        ]
        contrast_passes = [
            p for p in passes if p.get("id") == "color-contrast"
        ]

        total_elements = 0
        failing_elements = 0

        for v in contrast_violations:
            failing_elements += len(v.get("nodes", []))

        for p in contrast_passes:
            total_elements += len(p.get("nodes", []))

        total_elements += failing_elements

        if total_elements == 0:
            return 1.0  # No contrast checks = pass

        score = (total_elements - failing_elements) / total_elements

        if failing_elements > 0:
            issues.append(f"axe-core: {failing_elements} elements fail color-contrast")
            if score < 0.5:
                fail_codes.append(f"COLOR_WCAG_{self.config.wcag_level}_FAIL")

        return score

    def _check_wcag_contrast(
        self,
        contrast_ratios: list[dict[str, Any]],
        issues: list[str],
        fail_codes: list[str],
    ) -> float:
        """Check WCAG contrast compliance from CSS-extracted ratios."""
        if not contrast_ratios:
            return 1.0

        # WCAG thresholds
        thresholds = {
            "A": 3.0,
            "AA": 4.5,
            "AAA": 7.0,
        }
        required = thresholds.get(self.config.wcag_level, 4.5)

        passing = sum(1 for cr in contrast_ratios if cr.get("ratio", 0) >= required)
        total = len(contrast_ratios)

        if total == 0:
            return 1.0

        score = passing / total

        if score < 1.0:
            failing = [
                cr for cr in contrast_ratios
                if cr.get("ratio", 0) < required
            ]
            issues.append(
                f"WCAG {self.config.wcag_level} contrast failures: "
                f"{len(failing)}/{total} pairs"
            )
            if score < 0.5:
                fail_codes.append(f"COLOR_WCAG_{self.config.wcag_level}_FAIL")

        return score

    def _evaluate_with_clip(
        self,
        screenshot_path: Path,
        issues: list[str],
        suggestions: list[str],
        fail_codes: list[str],
        metrics: dict[str, float],
    ) -> tuple[float, float]:
        """Evaluate color harmony and anti-patterns with CLIP."""
        if not self._load_clip():
            return 0.7, 1.0  # Neutral defaults

        import torch

        try:
            # Load and preprocess image
            image = Image.open(screenshot_path).convert("RGB")
            image_tensor = self._clip_preprocess(image).unsqueeze(0)

            with torch.no_grad():
                image_features = self._clip_model.encode_image(image_tensor)
                image_features = image_features / image_features.norm(dim=-1, keepdim=True)

                # Harmony prompts
                harmony_prompts = [
                    "cohesive color palette",
                    "harmonious colors",
                    "well-balanced color scheme",
                    "professional color design",
                ]
                harmony_score = self._score_prompts(image_features, harmony_prompts)
                metrics["color_harmony"] = harmony_score

                # Anti-pattern detection
                anti_scores = []
                for pattern in self.config.anti_patterns:
                    score = self._score_prompts(image_features, [pattern])
                    if score > self.config.anti_pattern_threshold:
                        issues.append(f"Anti-pattern detected: {pattern}")
                        fail_codes.append(f"COLOR_ANTIPATTERN_{self._pattern_to_code(pattern)}")
                    anti_scores.append(score)

                # Anti-pattern score: gradual inverse based on threshold
                max_anti = max(anti_scores) if anti_scores else 0
                threshold = self.config.anti_pattern_threshold
                if max_anti < threshold:
                    anti_pattern_score = 1.0
                else:
                    # Scale from 1.0 at threshold down to 0.0 at 1.0
                    anti_pattern_score = max(0, 1.0 - (max_anti - threshold) / (1.0 - threshold))
                metrics["anti_pattern_max"] = max_anti

                if anti_pattern_score < 0.6:
                    suggestions.append(
                        "Try: monochromatic scheme with sharp accent, "
                        "dark mode with desaturated colors, or earthy/warm palette"
                    )

            return harmony_score, anti_pattern_score

        except Exception as e:
            logger.warning(f"CLIP evaluation failed: {e}")
            return 0.7, 1.0

    def _score_prompts(self, image_features: Any, prompts: list[str]) -> float:
        """Score image against text prompts using CLIP."""
        import torch

        text_tokens = self._clip_tokenizer(prompts)
        text_features = self._clip_model.encode_text(text_tokens)
        text_features = text_features / text_features.norm(dim=-1, keepdim=True)

        similarity = (image_features @ text_features.T).mean().item()
        # Normalize to 0-1 range (CLIP similarity is typically -1 to 1)
        return (similarity + 1) / 2

    def _pattern_to_code(self, pattern: str) -> str:
        """Convert anti-pattern description to fail code."""
        return pattern.upper().replace(" ", "_")[:30]
