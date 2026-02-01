"""
UI Aesthetic Critic

Evaluates UI screenshots for aesthetic quality using CLIP embeddings
and optional VLM-based analysis. Part of the UI Quality Gate system.

This critic provides:
1. Aesthetic score from learned embeddings (NIMA/LAION-Aesthetics style)
2. Design coherence check (consistency with design system)
3. Optional VLM critique for detailed feedback

Usage:
    from cyntra.eval.critics.ui_aesthetic import UIAestheticCritic

    critic = UIAestheticCritic()
    result = critic.evaluate("path/to/screenshot.png")
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Optional
import json


@dataclass
class AestheticResult:
    """Result from aesthetic evaluation."""

    score: float  # 0-1 overall aesthetic score
    passed: bool  # Whether score meets threshold

    # Sub-scores
    composition: float  # Balance, alignment, spacing
    color_harmony: float  # Color relationships
    typography: float  # Text readability, hierarchy
    visual_clarity: float  # Noise, clutter, focus

    # Design system coherence
    token_compliance: float  # Use of design tokens
    consistency: float  # Internal consistency

    # Optional VLM critique
    critique: Optional[str] = None
    suggestions: Optional[list[str]] = None


class UIAestheticCritic:
    """
    Evaluates UI screenshots for aesthetic quality.

    Uses multiple signals:
    1. CLIP embeddings compared against aesthetic reference images
    2. Color analysis for harmony and contrast
    3. Layout analysis for balance and alignment
    4. Optional VLM for nuanced critique
    """

    def __init__(
        self,
        threshold: float = 0.65,
        use_vlm: bool = False,
        vlm_model: str = "claude-3-haiku",
    ):
        self.threshold = threshold
        self.use_vlm = use_vlm
        self.vlm_model = vlm_model

        # Design system reference colors (OKLCH values from tokens.css)
        self.reference_colors = {
            "void": (0.08, 0.02, 260),
            "abyss": (0.12, 0.02, 260),
            "accent": (0.78, 0.12, 65),
            "signal_active": (0.75, 0.18, 160),
            "signal_success": (0.72, 0.16, 145),
            "signal_error": (0.65, 0.22, 25),
        }

        # Reference aesthetics (description for CLIP similarity)
        self.aesthetic_references = [
            "professional dark mode interface, clean minimal design",
            "sleek modern dashboard, deep space observatory aesthetic",
            "high quality UI design, consistent spacing and typography",
            "premium software interface, balanced composition",
        ]

        self._clip_model = None
        self._vlm_client = None

    def _load_clip(self):
        """Lazy load CLIP model."""
        if self._clip_model is not None:
            return

        try:
            import torch
            import clip

            device = "cuda" if torch.cuda.is_available() else "cpu"
            self._clip_model, self._clip_preprocess = clip.load("ViT-L/14", device=device)
            self._device = device
        except ImportError:
            # CLIP not available, use fallback scoring
            self._clip_model = None

    def _compute_clip_aesthetic(self, image_path: Path) -> float:
        """Compute aesthetic score using CLIP embeddings."""
        self._load_clip()

        if self._clip_model is None:
            # Fallback: return neutral score
            return 0.5

        import torch
        from PIL import Image
        import clip

        # Load and preprocess image
        image = Image.open(image_path).convert("RGB")
        image_input = self._clip_preprocess(image).unsqueeze(0).to(self._device)

        # Encode image
        with torch.no_grad():
            image_features = self._clip_model.encode_image(image_input)
            image_features /= image_features.norm(dim=-1, keepdim=True)

            # Encode reference texts
            text_tokens = clip.tokenize(self.aesthetic_references).to(self._device)
            text_features = self._clip_model.encode_text(text_tokens)
            text_features /= text_features.norm(dim=-1, keepdim=True)

            # Compute similarity
            similarity = (image_features @ text_features.T).squeeze()

            # Average similarity as aesthetic score
            score = similarity.mean().item()

            # Normalize to 0-1 range (CLIP similarities typically -1 to 1)
            score = (score + 1) / 2

        return float(score)

    def _analyze_colors(self, image_path: Path) -> tuple[float, float]:
        """Analyze color harmony and token compliance."""
        try:
            from PIL import Image
            import colorsys
        except ImportError:
            return 0.5, 0.5

        image = Image.open(image_path).convert("RGB")

        # Sample colors from image
        pixels = list(image.getdata())
        sample_size = min(1000, len(pixels))
        import random
        sampled = random.sample(pixels, sample_size)

        # Analyze color distribution
        dark_count = sum(1 for r, g, b in sampled if (r + g + b) / 3 < 50)
        dark_ratio = dark_count / sample_size

        # Our design system is dark-first, expect high dark ratio
        token_compliance = min(1.0, dark_ratio / 0.7)

        # Compute color harmony (simplified - check for complementary relationships)
        hues = []
        for r, g, b in sampled:
            if max(r, g, b) > 30:  # Skip very dark pixels
                h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                if s > 0.1:  # Only count saturated colors
                    hues.append(h)

        if len(hues) > 10:
            # Check for harmonic relationships (complementary, analogous)
            hue_bins = [0] * 12
            for h in hues:
                bin_idx = int(h * 12) % 12
                hue_bins[bin_idx] += 1

            # Entropy-based harmony score
            total = sum(hue_bins)
            if total > 0:
                probs = [b / total for b in hue_bins if b > 0]
                entropy = -sum(p * (p + 1e-10) for p in probs)
                # Lower entropy = more focused palette = better harmony
                harmony = max(0, 1 - entropy / 2.5)
            else:
                harmony = 0.5
        else:
            harmony = 0.7  # Minimal color, neutral score

        return float(harmony), float(token_compliance)

    def _analyze_layout(self, image_path: Path) -> tuple[float, float]:
        """Analyze composition and visual clarity."""
        try:
            from PIL import Image
            import numpy as np
        except ImportError:
            return 0.5, 0.5

        image = Image.open(image_path).convert("L")  # Grayscale
        img_array = np.array(image)

        h, w = img_array.shape

        # Composition: Check for balance (compare left/right, top/bottom)
        left = img_array[:, :w // 2].mean()
        right = img_array[:, w // 2:].mean()
        top = img_array[:h // 2, :].mean()
        bottom = img_array[h // 2:, :].mean()

        h_balance = 1 - abs(left - right) / 255
        v_balance = 1 - abs(top - bottom) / 255
        composition = (h_balance + v_balance) / 2

        # Visual clarity: Edge density (too many edges = cluttered)
        try:
            from scipy import ndimage
            edges = ndimage.sobel(img_array.astype(float))
            edge_density = np.abs(edges).mean() / 255
            # Optimal edge density around 0.1-0.2
            clarity = 1 - abs(edge_density - 0.15) / 0.15
            clarity = max(0, min(1, clarity))
        except ImportError:
            clarity = 0.5

        return float(composition), float(clarity)

    def _vlm_critique(self, image_path: Path) -> tuple[str, list[str]]:
        """Get detailed critique from VLM."""
        if not self.use_vlm:
            return None, None

        try:
            import anthropic
            import base64
        except ImportError:
            return None, None

        # Encode image
        with open(image_path, "rb") as f:
            image_data = base64.standard_b64encode(f.read()).decode("utf-8")

        client = anthropic.Anthropic()

        prompt = """Analyze this UI screenshot for aesthetic quality. Consider:

1. Visual hierarchy and composition
2. Color harmony and contrast
3. Typography and readability
4. Spacing and alignment
5. Overall polish and professionalism

Provide:
1. A brief critique (2-3 sentences)
2. Up to 3 specific suggestions for improvement

Format your response as JSON:
{
  "critique": "...",
  "suggestions": ["...", "...", "..."]
}"""

        try:
            response = client.messages.create(
                model=self.vlm_model,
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
                                    "data": image_data,
                                },
                            },
                            {"type": "text", "text": prompt},
                        ],
                    }
                ],
            )

            result = json.loads(response.content[0].text)
            return result.get("critique"), result.get("suggestions", [])
        except Exception as e:
            return f"VLM analysis failed: {e}", []

    def evaluate(self, image_path: str | Path) -> AestheticResult:
        """
        Evaluate a UI screenshot for aesthetic quality.

        Args:
            image_path: Path to the screenshot image

        Returns:
            AestheticResult with scores and optional critique
        """
        image_path = Path(image_path)

        if not image_path.exists():
            raise FileNotFoundError(f"Image not found: {image_path}")

        # Compute sub-scores
        clip_score = self._compute_clip_aesthetic(image_path)
        color_harmony, token_compliance = self._analyze_colors(image_path)
        composition, visual_clarity = self._analyze_layout(image_path)

        # Typography score (simplified - based on contrast and clarity)
        typography = (visual_clarity + color_harmony) / 2

        # Consistency (based on token compliance and color harmony)
        consistency = (token_compliance + color_harmony) / 2

        # Weighted overall score
        score = (
            clip_score * 0.35 +
            composition * 0.15 +
            color_harmony * 0.15 +
            typography * 0.10 +
            visual_clarity * 0.10 +
            token_compliance * 0.10 +
            consistency * 0.05
        )

        # Optional VLM critique
        critique, suggestions = self._vlm_critique(image_path)

        return AestheticResult(
            score=score,
            passed=score >= self.threshold,
            composition=composition,
            color_harmony=color_harmony,
            typography=typography,
            visual_clarity=visual_clarity,
            token_compliance=token_compliance,
            consistency=consistency,
            critique=critique,
            suggestions=suggestions,
        )

    def evaluate_batch(
        self,
        manifest_path: str | Path,
    ) -> dict:
        """
        Evaluate all screenshots in a capture manifest.

        Args:
            manifest_path: Path to manifest.json from screenshot-capture

        Returns:
            Dict with overall results and per-screenshot scores
        """
        manifest_path = Path(manifest_path)

        with open(manifest_path) as f:
            manifest = json.load(f)

        results = []
        total_score = 0

        for capture in manifest["captures"]:
            image_path = Path(capture["path"])
            if image_path.exists():
                result = self.evaluate(image_path)
                results.append({
                    "storyId": capture["storyId"],
                    "name": capture.get("name", ""),
                    "score": result.score,
                    "passed": result.passed,
                    "composition": result.composition,
                    "color_harmony": result.color_harmony,
                    "token_compliance": result.token_compliance,
                })
                total_score += result.score

        avg_score = total_score / len(results) if results else 0

        return {
            "timestamp": manifest["timestamp"],
            "overall_score": avg_score,
            "overall_passed": avg_score >= self.threshold,
            "threshold": self.threshold,
            "results": results,
            "stats": {
                "total": len(results),
                "passed": sum(1 for r in results if r["passed"]),
                "failed": sum(1 for r in results if not r["passed"]),
            },
        }


# CLI interface
if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("Usage: python -m cyntra.critics.ui_aesthetic <image_or_manifest>")
        sys.exit(1)

    path = Path(sys.argv[1])
    critic = UIAestheticCritic(use_vlm="--vlm" in sys.argv)

    if path.suffix == ".json":
        # Batch evaluation
        results = critic.evaluate_batch(path)
        print(json.dumps(results, indent=2))
    else:
        # Single image
        result = critic.evaluate(path)
        print(f"Score: {result.score:.2f} ({'PASS' if result.passed else 'FAIL'})")
        print(f"  Composition: {result.composition:.2f}")
        print(f"  Color Harmony: {result.color_harmony:.2f}")
        print(f"  Typography: {result.typography:.2f}")
        print(f"  Visual Clarity: {result.visual_clarity:.2f}")
        print(f"  Token Compliance: {result.token_compliance:.2f}")

        if result.critique:
            print(f"\nCritique: {result.critique}")
        if result.suggestions:
            print("\nSuggestions:")
            for s in result.suggestions:
                print(f"  - {s}")
