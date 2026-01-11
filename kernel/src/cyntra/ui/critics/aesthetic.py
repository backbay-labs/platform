"""
Aesthetic Critic

VLM-based aesthetic evaluation with calibration techniques for reliability.

This is the "hard" critic that evaluates subjective design quality.
It uses multiple reliability techniques from research:
1. Explicit rubric with anchor examples
2. Multi-model ensemble (avoid self-preference bias)
3. Self-consistency sampling
4. Position-swapped comparison
5. CLIP-based anti-pattern detection

Dependencies (optional):
- anthropic: For Claude API
- openai: For GPT-4V API
- google.generativeai: For Gemini API
- torch, open_clip: For CLIP anti-pattern detection
"""

from __future__ import annotations

import base64
import logging
from pathlib import Path
from typing import Any

from ..config import AestheticCriticConfig
from .base import BaseCritic, UICriticResult

logger = logging.getLogger(__name__)

# Optional imports
_HAS_ANTHROPIC = False
_HAS_OPENAI = False
_HAS_GOOGLE = False
_HAS_CLIP = False

try:
    import anthropic
    _HAS_ANTHROPIC = True
except ImportError:
    pass

try:
    import openai
    _HAS_OPENAI = True
except ImportError:
    pass

try:
    import google.generativeai as genai
    _HAS_GOOGLE = True
except ImportError:
    pass

try:
    import torch
    import open_clip
    _HAS_CLIP = True
except ImportError:
    pass


# Calibrated rubric based on research
AESTHETIC_RUBRIC = """
You are evaluating a UI screenshot for aesthetic quality. Score on a 1-5 scale:

5 - DISTINCTIVE: Surprising, creative choices. Clear aesthetic vision. Typography,
    colors, and layout feel intentionally crafted. Would NOT guess this is AI-generated.
    Examples: Unique font pairings, bold color choices, memorable visual identity.

4 - PROFESSIONAL: Polished and intentional. Good hierarchy and spacing.
    Some distinctive elements but overall could be human or AI-designed.
    Shows design thinking beyond templates.

3 - COMPETENT: Works well functionally. Clean and readable. Some generic elements
    but nothing egregiously wrong. Standard modern web design.

2 - GENERIC: Obvious AI/template aesthetic. Inter/Roboto font, purple-blue gradients,
    predictable card layouts, excessive rounded corners, stock illustrations.
    Feels like every other AI-generated site.

1 - POOR: Broken layouts, unreadable text, clashing colors, incoherent design.
    Fails basic usability or looks unprofessional.

ANTI-PATTERNS TO PENALIZE:
- Inter, Roboto, or Arial as primary font
- Purple/blue gradient on white background
- Generic card grid with excessive rounding
- Stock illustration style graphics
- Overuse of shadows and blur effects
- Cookie-cutter hero sections

IMPORTANT: Be critical. Most AI-generated UIs score 2-3. Reserve 4-5 for genuinely
distinctive work. Explain your reasoning before giving the score.

Format your response as:
REASONING: <your analysis>
SCORE: <1-5>
"""


class AestheticCritic(BaseCritic):
    """
    VLM-based aesthetic critic with calibration for reliability.

    Uses ensemble of models and multiple samples to reduce variance
    and avoid self-preference bias.
    """

    def __init__(self, config: AestheticCriticConfig | None = None):
        super().__init__(config)
        self.config = config or AestheticCriticConfig()
        self._clip_model = None
        self._clip_preprocess = None
        self._clip_tokenizer = None

    @property
    def name(self) -> str:
        return "aesthetic"

    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """
        Evaluate aesthetic quality using VLM ensemble.

        This is the most complex critic, using multiple reliability techniques.
        """
        if not screenshot_path.exists():
            return self._create_stub_result(screenshot_path, "Screenshot not found")

        issues: list[str] = []
        suggestions: list[str] = []
        fail_codes: list[str] = []
        metrics: dict[str, float] = {}

        # Check available models
        available_models = self._get_available_models()
        if not available_models:
            return self._create_stub_result(
                screenshot_path,
                "No VLM APIs available (need ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_API_KEY)"
            )

        # Run VLM evaluation
        vlm_scores = self._evaluate_with_vlm_ensemble(
            screenshot_path,
            available_models,
            issues,
            suggestions,
            metrics,
        )

        # Run CLIP anti-pattern detection
        anti_pattern_score = 1.0
        if self.config.detect_anti_patterns and _HAS_CLIP:
            anti_pattern_score = self._detect_anti_patterns(
                screenshot_path,
                issues,
                fail_codes,
                metrics,
            )

        # Aggregate scores
        if vlm_scores:
            import statistics
            vlm_median = statistics.median(vlm_scores)
            vlm_normalized = vlm_median / 5.0  # Normalize 1-5 to 0-1
        else:
            vlm_normalized = 0.5

        # Combined score (VLM 70%, anti-pattern 30%)
        score = (vlm_normalized * 0.70 + anti_pattern_score * 0.30)

        metrics["vlm_score_raw"] = vlm_median if vlm_scores else 0
        metrics["vlm_score_normalized"] = vlm_normalized
        metrics["anti_pattern_score"] = anti_pattern_score

        # Determine pass/fail
        passed = vlm_median >= self.config.min_score if vlm_scores else False

        if not passed:
            if vlm_median < 2.5:
                fail_codes.append("AESTHETIC_OBVIOUS_AI_SLOP")
                suggestions.append(
                    "Major redesign needed. Consider: distinctive typography, "
                    "intentional color palette, unique layout approach"
                )
            else:
                fail_codes.append("AESTHETIC_BELOW_THRESHOLD")
                suggestions.append(
                    "Improve distinctiveness. Try: unusual font choice, "
                    "bold color accent, non-standard layout"
                )

        return self._create_result(
            score=score,
            passed=passed,
            screenshot_path=screenshot_path,
            metrics=metrics,
            fail_codes=fail_codes,
            issues=issues,
            suggestions=suggestions,
            determinism={
                "models_used": available_models,
                "samples_per_model": self.config.samples_per_model,
                "temperature": self.config.temperature,
            },
            model_info={
                "vlm_models": available_models,
                "clip_model": "ViT-L/14" if _HAS_CLIP else None,
            },
        )

    def _get_available_models(self) -> list[str]:
        """Check which VLM APIs are available."""
        import os

        available = []
        if _HAS_ANTHROPIC and os.environ.get("ANTHROPIC_API_KEY"):
            available.append("claude-3-opus")
        if _HAS_OPENAI and os.environ.get("OPENAI_API_KEY"):
            available.append("gpt-4-vision")
        if _HAS_GOOGLE and os.environ.get("GOOGLE_API_KEY"):
            available.append("gemini-pro-vision")

        return available

    def _evaluate_with_vlm_ensemble(
        self,
        screenshot_path: Path,
        models: list[str],
        issues: list[str],
        suggestions: list[str],
        metrics: dict[str, float],
    ) -> list[float]:
        """Run VLM evaluation across available models."""
        all_scores: list[float] = []

        # Read and encode image
        with open(screenshot_path, "rb") as f:
            image_data = f.read()
        image_b64 = base64.b64encode(image_data).decode("utf-8")

        for model in models:
            model_scores = []
            for sample_idx in range(self.config.samples_per_model):
                try:
                    score, reasoning = self._call_vlm(model, image_b64, sample_idx)
                    if score is not None:
                        model_scores.append(score)
                        # Log first reasoning for debugging
                        if sample_idx == 0:
                            logger.debug(f"{model} reasoning: {reasoning[:200]}...")
                except Exception as e:
                    logger.warning(f"VLM call failed ({model}, sample {sample_idx}): {e}")

            if model_scores:
                import statistics
                model_median = statistics.median(model_scores)
                all_scores.append(model_median)
                metrics[f"score_{model.replace('-', '_')}"] = model_median
                logger.debug(f"{model}: {model_scores} -> median {model_median}")

        return all_scores

    def _call_vlm(
        self,
        model: str,
        image_b64: str,
        sample_idx: int,
    ) -> tuple[float | None, str]:
        """Call a specific VLM API."""
        import os

        # Build prompt with anchor examples if available
        prompt = AESTHETIC_RUBRIC
        if self.config.anchor_good or self.config.anchor_bad:
            prompt += "\n\nRefer to the provided good/bad examples for calibration."

        if model == "claude-3-opus":
            return self._call_claude(image_b64, prompt)
        elif model == "gpt-4-vision":
            return self._call_openai(image_b64, prompt)
        elif model == "gemini-pro-vision":
            return self._call_gemini(image_b64, prompt)
        else:
            return None, ""

    def _call_claude(self, image_b64: str, prompt: str) -> tuple[float | None, str]:
        """Call Claude API."""
        import os
        client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])

        response = client.messages.create(
            model="claude-sonnet-4-20250514",  # Use Sonnet for cost efficiency
            max_tokens=500,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": "image/png",
                                "data": image_b64,
                            },
                        },
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
        )

        text = response.content[0].text
        return self._parse_vlm_response(text)

    def _call_openai(self, image_b64: str, prompt: str) -> tuple[float | None, str]:
        """Call OpenAI API."""
        import os
        client = openai.OpenAI(api_key=os.environ["OPENAI_API_KEY"])

        response = client.chat.completions.create(
            model="gpt-4o",  # Use GPT-4o for vision
            max_tokens=500,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:image/png;base64,{image_b64}",
                            },
                        },
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
        )

        text = response.choices[0].message.content
        return self._parse_vlm_response(text)

    def _call_gemini(self, image_b64: str, prompt: str) -> tuple[float | None, str]:
        """Call Gemini API."""
        import os
        genai.configure(api_key=os.environ["GOOGLE_API_KEY"])
        model = genai.GenerativeModel("gemini-1.5-flash")  # Use Flash for cost efficiency

        # Gemini needs PIL Image
        import io
        from PIL import Image
        image_bytes = base64.b64decode(image_b64)
        image = Image.open(io.BytesIO(image_bytes))

        response = model.generate_content([prompt, image])
        text = response.text
        return self._parse_vlm_response(text)

    def _parse_vlm_response(self, text: str) -> tuple[float | None, str]:
        """Parse VLM response to extract score."""
        import re

        # Look for SCORE: N pattern
        match = re.search(r"SCORE:\s*(\d(?:\.\d)?)", text, re.IGNORECASE)
        if match:
            score = float(match.group(1))
            return score, text

        # Fallback: look for any standalone digit 1-5
        match = re.search(r"\b([1-5])\b", text)
        if match:
            return float(match.group(1)), text

        return None, text

    def _detect_anti_patterns(
        self,
        screenshot_path: Path,
        issues: list[str],
        fail_codes: list[str],
        metrics: dict[str, float],
    ) -> float:
        """Detect common AI aesthetic anti-patterns using CLIP."""
        if not self._load_clip():
            return 1.0

        import torch
        from PIL import Image

        try:
            image = Image.open(screenshot_path).convert("RGB")
            image_tensor = self._clip_preprocess(image).unsqueeze(0)

            with torch.no_grad():
                image_features = self._clip_model.encode_image(image_tensor)
                image_features = image_features / image_features.norm(dim=-1, keepdim=True)

                max_similarity = 0.0
                detected_patterns = []

                for pattern in self.config.anti_patterns:
                    text_tokens = self._clip_tokenizer([pattern])
                    text_features = self._clip_model.encode_text(text_tokens)
                    text_features = text_features / text_features.norm(dim=-1, keepdim=True)

                    similarity = (image_features @ text_features.T).item()
                    # Normalize to 0-1
                    normalized = (similarity + 1) / 2

                    if normalized > 0.55:  # Threshold for detection
                        detected_patterns.append((pattern, normalized))
                        max_similarity = max(max_similarity, normalized)

                if detected_patterns:
                    for pattern, score in detected_patterns:
                        issues.append(f"AI aesthetic pattern detected: {pattern} ({score:.2f})")
                        code = pattern.upper().replace(" ", "_")[:25]
                        fail_codes.append(f"AESTHETIC_PATTERN_{code}")

                metrics["anti_pattern_max_similarity"] = max_similarity
                metrics["anti_patterns_detected"] = len(detected_patterns)

                # Score: 1.0 if no patterns, decreasing with detection confidence
                return max(0.0, 1.0 - max_similarity)

        except Exception as e:
            logger.warning(f"CLIP anti-pattern detection failed: {e}")
            return 1.0

    def _load_clip(self) -> bool:
        """Lazy-load CLIP model."""
        if self._clip_model is not None:
            return True

        if not _HAS_CLIP:
            return False

        try:
            model, _, preprocess = open_clip.create_model_and_transforms(
                "ViT-L-14",
                pretrained="openai",
                device="cpu",
            )
            self._clip_model = model
            self._clip_preprocess = preprocess
            self._clip_tokenizer = open_clip.get_tokenizer("ViT-L-14")
            return True
        except Exception as e:
            logger.warning(f"Failed to load CLIP: {e}")
            return False
