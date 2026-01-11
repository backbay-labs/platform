"""
Silhouette Critic

Analyzes rendered images for shape language compliance:
- Edge density analysis (hard vs soft geometry)
- Symmetry detection
- Silhouette complexity scoring
- Motif pattern matching via CLIP

Usage:
    from cyntra.fab.critics.silhouette import SilhouetteCritic
    from cyntra.fab.theme import load_theme_by_id

    theme = load_theme_by_id("cyntra_sigil")
    critic = SilhouetteCritic(theme)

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


@dataclass
class EdgeAnalysis:
    """Edge detection analysis results."""

    edge_density: float  # Ratio of edge pixels to total
    edge_continuity: float  # How continuous/smooth edges are
    edge_sharpness: float  # Average gradient magnitude at edges
    complexity_score: float  # Silhouette complexity (0=simple, 1=complex)


@dataclass
class SymmetryAnalysis:
    """Symmetry detection results."""

    horizontal_symmetry: float  # Left-right symmetry (0-1)
    vertical_symmetry: float  # Top-bottom symmetry (0-1)
    radial_symmetry: float  # Radial/rotational symmetry estimate
    overall_symmetry: float  # Weighted combination


@dataclass
class MotifAnalysis:
    """Motif pattern matching results."""

    primary_detected: bool
    primary_confidence: float
    secondary_detected: bool
    secondary_confidence: float
    avoided_detected: list[str]  # Avoided motifs that were found
    motif_compliance: float  # Overall motif compliance


@dataclass
class SilhouetteResult:
    """Result from silhouette critic evaluation."""

    score: float  # Aggregate 0-1
    passed: bool
    image_path: str

    # Edge analysis
    edge_analysis: EdgeAnalysis
    edge_compliance: float  # How well edges match theme geometry_softness

    # Symmetry analysis
    symmetry_analysis: SymmetryAnalysis
    symmetry_compliance: float  # How well symmetry matches theme preference

    # Silhouette density
    silhouette_density: str  # sparse, moderate, dense
    density_compliance: float

    # Motif analysis
    motif_analysis: MotifAnalysis | None

    violations: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "score": self.score,
            "passed": self.passed,
            "image_path": self.image_path,
            "edge_analysis": {
                "edge_density": self.edge_analysis.edge_density,
                "edge_continuity": self.edge_analysis.edge_continuity,
                "edge_sharpness": self.edge_analysis.edge_sharpness,
                "complexity_score": self.edge_analysis.complexity_score,
            },
            "edge_compliance": self.edge_compliance,
            "symmetry_analysis": {
                "horizontal_symmetry": self.symmetry_analysis.horizontal_symmetry,
                "vertical_symmetry": self.symmetry_analysis.vertical_symmetry,
                "radial_symmetry": self.symmetry_analysis.radial_symmetry,
                "overall_symmetry": self.symmetry_analysis.overall_symmetry,
            },
            "symmetry_compliance": self.symmetry_compliance,
            "silhouette_density": self.silhouette_density,
            "density_compliance": self.density_compliance,
            "motif_analysis": (
                {
                    "primary_detected": self.motif_analysis.primary_detected,
                    "primary_confidence": self.motif_analysis.primary_confidence,
                    "secondary_detected": self.motif_analysis.secondary_detected,
                    "secondary_confidence": self.motif_analysis.secondary_confidence,
                    "avoided_detected": self.motif_analysis.avoided_detected,
                    "motif_compliance": self.motif_analysis.motif_compliance,
                }
                if self.motif_analysis
                else None
            ),
            "violations": self.violations,
            "warnings": self.warnings,
        }


def _sobel_edges(gray: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Compute Sobel edge gradients."""
    # Sobel kernels
    sobel_x = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], dtype=np.float32)
    sobel_y = np.array([[-1, -2, -1], [0, 0, 0], [1, 2, 1]], dtype=np.float32)

    from scipy import ndimage

    gx = ndimage.convolve(gray.astype(np.float32), sobel_x)
    gy = ndimage.convolve(gray.astype(np.float32), sobel_y)

    return gx, gy


def _compute_edge_map(gray: np.ndarray, threshold: float = 0.1) -> np.ndarray:
    """Compute binary edge map using gradient magnitude."""
    try:
        gx, gy = _sobel_edges(gray)
        magnitude = np.sqrt(gx**2 + gy**2)

        # Normalize to 0-1
        if magnitude.max() > 0:
            magnitude = magnitude / magnitude.max()

        return (magnitude > threshold).astype(np.float32)
    except ImportError:
        # Fallback if scipy not available
        logger.warning("scipy not available - using simple gradient")
        dx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
        dy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
        magnitude = np.sqrt(dx**2 + dy**2)
        if magnitude.max() > 0:
            magnitude = magnitude / magnitude.max()
        return (magnitude > threshold).astype(np.float32)


def _analyze_edges(gray: np.ndarray) -> EdgeAnalysis:
    """Analyze edge characteristics of the image."""
    edge_map = _compute_edge_map(gray)

    # Edge density: ratio of edge pixels
    edge_density = float(edge_map.sum() / edge_map.size)

    # Edge sharpness: gradient magnitude at edge pixels
    try:
        gx, gy = _sobel_edges(gray)
        magnitude = np.sqrt(gx**2 + gy**2)
        if magnitude.max() > 0:
            magnitude = magnitude / magnitude.max()
        edge_sharpness = float(magnitude[edge_map > 0.5].mean()) if edge_map.sum() > 0 else 0.0
    except Exception:
        edge_sharpness = 0.5

    # Edge continuity: how connected the edges are
    # Approximate by measuring the ratio of edge segments
    try:
        from scipy import ndimage

        labeled, num_features = ndimage.label(edge_map > 0.5)
        if num_features > 0:
            # More continuous = fewer segments relative to edge pixels
            avg_segment_size = edge_map.sum() / num_features
            # Normalize - larger segments = higher continuity
            edge_continuity = min(1.0, avg_segment_size / 100.0)
        else:
            edge_continuity = 0.0
    except ImportError:
        edge_continuity = 0.5

    # Complexity: combination of density and fragmentation
    complexity_score = min(1.0, edge_density * 5 + (1 - edge_continuity) * 0.3)

    return EdgeAnalysis(
        edge_density=edge_density,
        edge_continuity=edge_continuity,
        edge_sharpness=edge_sharpness,
        complexity_score=complexity_score,
    )


def _analyze_symmetry(gray: np.ndarray, mask: np.ndarray | None = None) -> SymmetryAnalysis:
    """Analyze symmetry of the image or silhouette."""
    if mask is not None:
        # Apply mask
        gray = gray * mask

    h, w = gray.shape

    # Horizontal (left-right) symmetry
    left = gray[:, : w // 2]
    right = np.flip(gray[:, w // 2 : w // 2 * 2], axis=1)

    if left.size > 0 and right.size > 0:
        # Resize to same shape if needed
        min_w = min(left.shape[1], right.shape[1])
        left = left[:, :min_w]
        right = right[:, :min_w]

        diff_h = np.abs(left.astype(float) - right.astype(float))
        h_sym = 1.0 - (diff_h.mean() / 255.0 if gray.max() > 1 else diff_h.mean())
    else:
        h_sym = 0.0

    # Vertical (top-bottom) symmetry
    top = gray[: h // 2, :]
    bottom = np.flip(gray[h // 2 : h // 2 * 2, :], axis=0)

    if top.size > 0 and bottom.size > 0:
        min_h = min(top.shape[0], bottom.shape[0])
        top = top[:min_h, :]
        bottom = bottom[:min_h, :]

        diff_v = np.abs(top.astype(float) - bottom.astype(float))
        v_sym = 1.0 - (diff_v.mean() / 255.0 if gray.max() > 1 else diff_v.mean())
    else:
        v_sym = 0.0

    # Radial symmetry (approximate by checking multiple axes)
    radial_scores = []
    try:
        from scipy import ndimage

        center = (h // 2, w // 2)
        for angle in [45, 90, 135, 180]:
            rotated = ndimage.rotate(gray, angle, reshape=False, order=1)
            diff = np.abs(gray.astype(float) - rotated.astype(float))
            score = 1.0 - (diff.mean() / 255.0 if gray.max() > 1 else diff.mean())
            radial_scores.append(score)
        radial_sym = sum(radial_scores) / len(radial_scores)
    except ImportError:
        radial_sym = (h_sym + v_sym) / 2  # Fallback

    # Overall symmetry - weighted average
    overall = h_sym * 0.5 + v_sym * 0.3 + radial_sym * 0.2

    return SymmetryAnalysis(
        horizontal_symmetry=float(h_sym),
        vertical_symmetry=float(v_sym),
        radial_symmetry=float(radial_sym),
        overall_symmetry=float(overall),
    )


def _classify_density(edge_density: float, complexity: float) -> str:
    """Classify silhouette density."""
    combined = edge_density * 0.6 + complexity * 0.4

    if combined < 0.15:
        return "sparse"
    elif combined < 0.35:
        return "moderate"
    else:
        return "dense"


class SilhouetteCritic:
    """
    Analyzes rendered images for shape language compliance.

    Checks edge density, symmetry, and silhouette complexity against
    theme specifications.
    """

    def __init__(
        self,
        theme: ThemeConfig,
        use_clip_motifs: bool = True,
        edge_threshold: float = 0.1,
    ):
        """
        Initialize silhouette critic.

        Args:
            theme: ThemeConfig instance
            use_clip_motifs: Whether to use CLIP for motif detection
            edge_threshold: Threshold for edge detection
        """
        self.theme = theme
        self.use_clip_motifs = use_clip_motifs
        self.edge_threshold = edge_threshold

        # Extract shape language expectations
        self.target_softness = theme.shape_language.geometry_softness
        self.target_symmetry = theme.shape_language.symmetry_preference
        self.target_density = theme.shape_language.silhouette_density

        self.primary_motif = theme.shape_language.motifs_primary
        self.secondary_motif = theme.shape_language.motifs_secondary
        self.avoid_motifs = theme.shape_language.motifs_avoid

        # CLIP model for motif detection
        self._clip_loaded = False
        self._model = None
        self._preprocess = None
        self._tokenizer = None

    def _load_clip(self):
        """Lazy load CLIP for motif detection."""
        if self._clip_loaded or not self.use_clip_motifs:
            return

        try:
            import open_clip
            import torch

            self._model, _, self._preprocess = open_clip.create_model_and_transforms(
                "ViT-B-32", pretrained="openai", device="cpu"
            )
            self._tokenizer = open_clip.get_tokenizer("ViT-B-32")
            self._model.eval()
            self._torch = torch
            self._clip_loaded = True
            logger.info("Loaded CLIP for motif detection")
        except ImportError:
            logger.warning("CLIP not available - skipping motif analysis")
            self.use_clip_motifs = False

    def _detect_motifs(self, image: Image.Image) -> MotifAnalysis:
        """Detect motifs using CLIP."""
        if not self.use_clip_motifs:
            return MotifAnalysis(
                primary_detected=False,
                primary_confidence=0.0,
                secondary_detected=False,
                secondary_confidence=0.0,
                avoided_detected=[],
                motif_compliance=0.5,  # Unknown
            )

        self._load_clip()

        if self._model is None:
            return MotifAnalysis(
                primary_detected=False,
                primary_confidence=0.0,
                secondary_detected=False,
                secondary_confidence=0.0,
                avoided_detected=[],
                motif_compliance=0.5,
            )

        try:
            img_tensor = self._preprocess(image).unsqueeze(0)

            # Build text prompts
            prompts = []
            prompt_labels = []

            if self.primary_motif:
                prompts.append(f"an image featuring {self.primary_motif} motif")
                prompt_labels.append(("primary", self.primary_motif))

            if self.secondary_motif:
                prompts.append(f"an image featuring {self.secondary_motif} motif")
                prompt_labels.append(("secondary", self.secondary_motif))

            for avoid in self.avoid_motifs:
                prompts.append(f"an image featuring {avoid} motif")
                prompt_labels.append(("avoid", avoid))

            if not prompts:
                return MotifAnalysis(
                    primary_detected=False,
                    primary_confidence=0.0,
                    secondary_detected=False,
                    secondary_confidence=0.0,
                    avoided_detected=[],
                    motif_compliance=1.0,  # Nothing to check
                )

            # Add neutral prompt for comparison
            prompts.append("a plain image with no particular motif")
            prompt_labels.append(("neutral", "none"))

            with self._torch.no_grad():
                # Encode image
                img_features = self._model.encode_image(img_tensor)
                img_features = img_features / img_features.norm(dim=-1, keepdim=True)

                # Encode text
                text_tokens = self._tokenizer(prompts)
                text_features = self._model.encode_text(text_tokens)
                text_features = text_features / text_features.norm(dim=-1, keepdim=True)

                # Compute similarities
                similarities = (img_features @ text_features.T).squeeze().numpy()

            # Parse results
            primary_conf = 0.0
            secondary_conf = 0.0
            avoided_detected = []
            neutral_score = 0.0

            for i, (label_type, label_name) in enumerate(prompt_labels):
                sim = (similarities[i] + 1) / 2  # Convert to 0-1

                if label_type == "primary":
                    primary_conf = float(sim)
                elif label_type == "secondary":
                    secondary_conf = float(sim)
                elif label_type == "avoid":
                    if sim > 0.55:  # Detected threshold
                        avoided_detected.append(label_name)
                elif label_type == "neutral":
                    neutral_score = float(sim)

            # Compute compliance
            primary_detected = primary_conf > 0.5 and primary_conf > neutral_score
            secondary_detected = secondary_conf > 0.5 and secondary_conf > neutral_score

            # Score: good if primary detected, no avoided motifs
            compliance = 0.5
            if self.primary_motif:
                compliance = primary_conf * 0.4
            if not avoided_detected:
                compliance += 0.3
            if secondary_detected:
                compliance += 0.2
            else:
                compliance += 0.1  # No penalty for missing secondary

            return MotifAnalysis(
                primary_detected=primary_detected,
                primary_confidence=primary_conf,
                secondary_detected=secondary_detected,
                secondary_confidence=secondary_conf,
                avoided_detected=avoided_detected,
                motif_compliance=min(1.0, compliance),
            )

        except Exception as e:
            logger.error(f"Motif detection failed: {e}")
            return MotifAnalysis(
                primary_detected=False,
                primary_confidence=0.0,
                secondary_detected=False,
                secondary_confidence=0.0,
                avoided_detected=[],
                motif_compliance=0.5,
            )

    def _compute_edge_compliance(self, edge_analysis: EdgeAnalysis) -> float:
        """Compute how well edges match theme expectations."""
        # target_softness: 0 = hard/angular, 1 = soft/organic

        # Hard geometry = high sharpness, high density
        # Soft geometry = low sharpness, moderate density

        if self.target_softness > 0.6:
            # Theme wants soft - penalize high sharpness
            sharpness_score = 1.0 - edge_analysis.edge_sharpness
            density_score = 1.0 - abs(edge_analysis.edge_density - 0.2) * 3
        else:
            # Theme wants hard - reward high sharpness
            sharpness_score = edge_analysis.edge_sharpness
            density_score = 1.0 - abs(edge_analysis.edge_density - 0.3) * 2

        return max(0.0, min(1.0, (sharpness_score + density_score) / 2))

    def _compute_symmetry_compliance(self, symmetry_analysis: SymmetryAnalysis) -> float:
        """Compute how well symmetry matches theme expectations."""
        # target_symmetry: 0 = asymmetric, 1 = highly symmetric

        actual = symmetry_analysis.overall_symmetry
        target = self.target_symmetry

        # Score based on distance from target
        diff = abs(actual - target)
        return max(0.0, 1.0 - diff * 2)

    def _compute_density_compliance(self, density: str) -> float:
        """Compute density compliance with theme."""
        if density == self.target_density:
            return 1.0

        # Adjacent densities get partial score
        density_order = ["sparse", "moderate", "dense"]
        try:
            actual_idx = density_order.index(density)
            target_idx = density_order.index(self.target_density)
            diff = abs(actual_idx - target_idx)
            return 1.0 - diff * 0.3
        except ValueError:
            return 0.5

    def evaluate(
        self,
        image_path: Path,
        mask_path: Path | None = None,
    ) -> SilhouetteResult:
        """
        Evaluate an image for silhouette compliance.

        Args:
            image_path: Path to render image
            mask_path: Optional path to silhouette mask

        Returns:
            SilhouetteResult
        """
        violations = []
        warnings = []

        # Load image
        img = Image.open(image_path).convert("RGB")
        gray = np.array(img.convert("L"))

        # Load mask if provided
        mask = None
        if mask_path and mask_path.exists():
            mask_img = Image.open(mask_path).convert("L")
            mask = np.array(mask_img) / 255.0

        # Analyze edges
        edge_analysis = _analyze_edges(gray)
        edge_compliance = self._compute_edge_compliance(edge_analysis)

        if edge_compliance < 0.5:
            if self.target_softness > 0.6:
                warnings.append("EDGES_TOO_HARD: theme prefers soft geometry")
            else:
                warnings.append("EDGES_TOO_SOFT: theme prefers hard geometry")

        # Analyze symmetry
        symmetry_analysis = _analyze_symmetry(gray, mask)
        symmetry_compliance = self._compute_symmetry_compliance(symmetry_analysis)

        if symmetry_compliance < 0.5:
            if self.target_symmetry > 0.7:
                warnings.append("LOW_SYMMETRY: theme prefers symmetric forms")
            elif self.target_symmetry < 0.3:
                warnings.append("HIGH_SYMMETRY: theme prefers asymmetric forms")

        # Classify density
        silhouette_density = _classify_density(
            edge_analysis.edge_density, edge_analysis.complexity_score
        )
        density_compliance = self._compute_density_compliance(silhouette_density)

        if density_compliance < 0.7:
            warnings.append(
                f"DENSITY_MISMATCH: got {silhouette_density}, expected {self.target_density}"
            )

        # Analyze motifs
        motif_analysis = self._detect_motifs(img)

        if motif_analysis.avoided_detected:
            violations.append(
                f"AVOIDED_MOTIFS_DETECTED: {', '.join(motif_analysis.avoided_detected)}"
            )

        if self.primary_motif and not motif_analysis.primary_detected:
            warnings.append(f"PRIMARY_MOTIF_WEAK: {self.primary_motif}")

        # Compute overall score
        score_components = [
            edge_compliance * 0.3,
            symmetry_compliance * 0.25,
            density_compliance * 0.2,
            (motif_analysis.motif_compliance if motif_analysis else 0.5) * 0.25,
        ]
        score = sum(score_components)

        # Penalize for violations
        score -= len(violations) * 0.15

        passed = score >= 0.65 and len(violations) == 0

        return SilhouetteResult(
            score=max(0.0, min(1.0, score)),
            passed=passed,
            image_path=str(image_path),
            edge_analysis=edge_analysis,
            edge_compliance=edge_compliance,
            symmetry_analysis=symmetry_analysis,
            symmetry_compliance=symmetry_compliance,
            silhouette_density=silhouette_density,
            density_compliance=density_compliance,
            motif_analysis=motif_analysis,
            violations=violations,
            warnings=warnings,
        )

    def evaluate_batch(
        self,
        image_paths: list[Path],
        mask_paths: list[Path] | None = None,
    ) -> list[SilhouetteResult]:
        """Evaluate multiple images."""
        if mask_paths is None:
            mask_paths = [None] * len(image_paths)

        return [
            self.evaluate(img, mask)
            for img, mask in zip(image_paths, mask_paths, strict=False)
        ]


if __name__ == "__main__":
    import json
    import sys

    from cyntra.fab.theme import load_theme_by_id

    if len(sys.argv) < 3:
        print("Usage: python -m cyntra.fab.critics.silhouette <theme_id> <image.png>")
        sys.exit(1)

    theme_id = sys.argv[1]
    image_path = Path(sys.argv[2])

    theme = load_theme_by_id(theme_id)
    critic = SilhouetteCritic(theme)

    result = critic.evaluate(image_path)

    print(json.dumps(result.to_dict(), indent=2))
    sys.exit(0 if result.passed else 1)
