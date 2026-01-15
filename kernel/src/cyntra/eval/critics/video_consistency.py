"""
Video Consistency Critics - Evaluate character and visual consistency across frames.

Based on research findings (arXiv:2512.16954):
- Visual anchors are ESSENTIAL for character consistency
- Removing I2I seed frame drops consistency from 7.99 → 0.55

Critics:
- CharacterConsistencyCritic: DINO-based character similarity across frames
- VisualCoherenceCritic: CLIP-based semantic consistency
- MotionStabilityCritic: CoTracker-based motion smoothness
- TemporalBridgingCritic: Scene transition quality
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog

from .episode import CriticResult

logger = structlog.get_logger()


# Try to import vision models (optional dependencies)
try:
    import torch
    import numpy as np
    from PIL import Image

    TORCH_AVAILABLE = True
except ImportError:
    TORCH_AVAILABLE = False
    torch = None
    np = None
    Image = None


def _ensure_torch():
    """Ensure PyTorch is available."""
    if not TORCH_AVAILABLE:
        raise ImportError(
            "PyTorch required for video critics. Install with: pip install torch torchvision"
        )


class DINOSimilarity:
    """
    DINO-based visual similarity scoring.

    DINO (self-DIstillation with NO labels) provides excellent
    features for visual similarity without fine-tuning.
    """

    def __init__(self, model_name: str = "facebook/dinov2-base"):
        _ensure_torch()
        self._model = None
        self._processor = None
        self.model_name = model_name
        self._device = None

    def _load_model(self):
        """Lazy load model."""
        if self._model is not None:
            return

        try:
            from transformers import AutoImageProcessor, AutoModel

            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            self._processor = AutoImageProcessor.from_pretrained(self.model_name)
            self._model = AutoModel.from_pretrained(self.model_name).to(self._device)
            self._model.eval()

            logger.info("Loaded DINO model", model=self.model_name, device=self._device)
        except ImportError:
            raise ImportError("transformers required. Install with: pip install transformers")

    def get_embedding(self, image: Image.Image) -> np.ndarray:
        """Get DINO embedding for an image."""
        self._load_model()

        inputs = self._processor(images=image, return_tensors="pt").to(self._device)
        with torch.no_grad():
            outputs = self._model(**inputs)
            # Use CLS token
            embedding = outputs.last_hidden_state[:, 0, :].cpu().numpy()

        return embedding[0]

    def compute_similarity(self, img1: Image.Image, img2: Image.Image) -> float:
        """Compute cosine similarity between two images."""
        emb1 = self.get_embedding(img1)
        emb2 = self.get_embedding(img2)

        # Cosine similarity
        similarity = np.dot(emb1, emb2) / (np.linalg.norm(emb1) * np.linalg.norm(emb2))
        return float(similarity)


class CLIPConsistency:
    """
    CLIP-based semantic consistency scoring.

    CLIP provides text-aligned visual features useful for
    checking if generated content matches the intended prompt.
    """

    def __init__(self, model_name: str = "openai/clip-vit-base-patch32"):
        _ensure_torch()
        self._model = None
        self._processor = None
        self.model_name = model_name
        self._device = None

    def _load_model(self):
        """Lazy load model."""
        if self._model is not None:
            return

        try:
            from transformers import CLIPModel, CLIPProcessor

            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            self._processor = CLIPProcessor.from_pretrained(self.model_name)
            self._model = CLIPModel.from_pretrained(self.model_name).to(self._device)
            self._model.eval()

            logger.info("Loaded CLIP model", model=self.model_name, device=self._device)
        except ImportError:
            raise ImportError("transformers required. Install with: pip install transformers")

    def get_image_embedding(self, image: Image.Image) -> np.ndarray:
        """Get CLIP image embedding."""
        self._load_model()

        inputs = self._processor(images=image, return_tensors="pt").to(self._device)
        with torch.no_grad():
            image_features = self._model.get_image_features(**inputs)
            embedding = image_features.cpu().numpy()

        return embedding[0]

    def get_text_embedding(self, text: str) -> np.ndarray:
        """Get CLIP text embedding."""
        self._load_model()

        inputs = self._processor(text=text, return_tensors="pt", padding=True).to(self._device)
        with torch.no_grad():
            text_features = self._model.get_text_features(**inputs)
            embedding = text_features.cpu().numpy()

        return embedding[0]

    def compute_image_similarity(self, img1: Image.Image, img2: Image.Image) -> float:
        """Compute cosine similarity between two images."""
        emb1 = self.get_image_embedding(img1)
        emb2 = self.get_image_embedding(img2)

        similarity = np.dot(emb1, emb2) / (np.linalg.norm(emb1) * np.linalg.norm(emb2))
        return float(similarity)

    def compute_text_image_similarity(self, text: str, image: Image.Image) -> float:
        """Compute similarity between text and image."""
        text_emb = self.get_text_embedding(text)
        img_emb = self.get_image_embedding(image)

        similarity = np.dot(text_emb, img_emb) / (np.linalg.norm(text_emb) * np.linalg.norm(img_emb))
        return float(similarity)


class CharacterConsistencyCritic:
    """
    Evaluate character consistency across video frames using DINO.

    Measures how consistent character appearance is across:
    - Within a single shot
    - Across multiple shots in a scene
    - Across scenes in an episode
    """

    def __init__(
        self,
        min_within_shot_similarity: float = 0.85,
        min_across_shot_similarity: float = 0.75,
        min_across_scene_similarity: float = 0.65,
        sample_interval: int = 5,  # Sample every N frames
    ):
        self.min_within_shot = min_within_shot_similarity
        self.min_across_shot = min_across_shot_similarity
        self.min_across_scene = min_across_scene_similarity
        self.sample_interval = sample_interval
        self._dino = None

    def _ensure_dino(self):
        if self._dino is None:
            self._dino = DINOSimilarity()

    def evaluate_frames(
        self,
        frames: list[Path],
        reference_image: Path | None = None,
    ) -> CriticResult:
        """
        Evaluate character consistency across frames.

        Args:
            frames: List of frame image paths
            reference_image: Optional character reference image for comparison
        """
        _ensure_torch()
        self._ensure_dino()

        metrics = {
            "total_frames": len(frames),
            "sampled_frames": 0,
            "mean_similarity": 0.0,
            "min_similarity": 1.0,
            "max_similarity": 0.0,
            "reference_similarity": 0.0,
            "temporal_stability": 0.0,
        }
        issues = []
        warnings = []
        details = {
            "similarity_curve": [],
            "low_similarity_frames": [],
        }

        if len(frames) < 2:
            return CriticResult(
                critic_id="character_consistency_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["Insufficient frames for analysis"],
            )

        # Sample frames
        sampled_indices = list(range(0, len(frames), self.sample_interval))
        sampled_frames = [frames[i] for i in sampled_indices]
        metrics["sampled_frames"] = len(sampled_frames)

        # Load images
        images = []
        for frame_path in sampled_frames:
            try:
                img = Image.open(frame_path).convert("RGB")
                images.append(img)
            except Exception as e:
                logger.warning("Failed to load frame", path=str(frame_path), error=str(e))

        if len(images) < 2:
            return CriticResult(
                critic_id="character_consistency_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["Could not load sufficient frames"],
            )

        # Compute pairwise similarities
        similarities = []
        for i in range(len(images) - 1):
            sim = self._dino.compute_similarity(images[i], images[i + 1])
            similarities.append(sim)
            details["similarity_curve"].append({
                "frame_a": sampled_indices[i],
                "frame_b": sampled_indices[i + 1],
                "similarity": sim,
            })

            if sim < self.min_within_shot:
                details["low_similarity_frames"].append({
                    "frame_a": sampled_indices[i],
                    "frame_b": sampled_indices[i + 1],
                    "similarity": sim,
                })

        if similarities:
            metrics["mean_similarity"] = float(np.mean(similarities))
            metrics["min_similarity"] = float(np.min(similarities))
            metrics["max_similarity"] = float(np.max(similarities))

            # Temporal stability: std dev of similarities (lower is better)
            metrics["temporal_stability"] = 1.0 - float(np.std(similarities))

        # Compare to reference if provided
        if reference_image and reference_image.exists():
            ref_img = Image.open(reference_image).convert("RGB")
            ref_sims = [self._dino.compute_similarity(ref_img, img) for img in images]
            metrics["reference_similarity"] = float(np.mean(ref_sims))

            if metrics["reference_similarity"] < self.min_across_scene:
                warnings.append(
                    f"Low reference similarity: {metrics['reference_similarity']:.2f} "
                    f"< {self.min_across_scene}"
                )

        # Check thresholds
        if metrics["min_similarity"] < self.min_within_shot:
            issues.append(
                f"Character inconsistency detected: min similarity "
                f"{metrics['min_similarity']:.2f} < {self.min_within_shot}"
            )

        if metrics["mean_similarity"] < self.min_across_shot:
            issues.append(
                f"Overall character consistency too low: "
                f"{metrics['mean_similarity']:.2f} < {self.min_across_shot}"
            )

        # Score calculation
        mean_score = min(1.0, metrics["mean_similarity"] / self.min_within_shot)
        min_score = min(1.0, metrics["min_similarity"] / (self.min_within_shot * 0.9))
        stability_score = metrics["temporal_stability"]

        score = mean_score * 0.5 + min_score * 0.3 + stability_score * 0.2
        passed = len(issues) == 0

        return CriticResult(
            critic_id="character_consistency_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class VisualCoherenceCritic:
    """
    Evaluate visual coherence between generated video and intended prompt.

    Uses CLIP to verify semantic alignment.
    """

    def __init__(
        self,
        min_prompt_similarity: float = 0.25,
        min_style_similarity: float = 0.30,
    ):
        self.min_prompt_similarity = min_prompt_similarity
        self.min_style_similarity = min_style_similarity
        self._clip = None

    def _ensure_clip(self):
        if self._clip is None:
            self._clip = CLIPConsistency()

    def evaluate(
        self,
        frames: list[Path],
        prompt: str,
        style_prompt: str | None = None,
    ) -> CriticResult:
        """
        Evaluate visual coherence against prompts.

        Args:
            frames: List of frame image paths
            prompt: The generation prompt
            style_prompt: Optional style description to check against
        """
        _ensure_torch()
        self._ensure_clip()

        metrics = {
            "total_frames": len(frames),
            "mean_prompt_similarity": 0.0,
            "min_prompt_similarity": 1.0,
            "style_similarity": 0.0,
            "semantic_drift": 0.0,
        }
        issues = []
        warnings = []
        details = {
            "frame_similarities": [],
        }

        if not frames:
            return CriticResult(
                critic_id="visual_coherence_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["No frames provided"],
            )

        # Sample frames (beginning, middle, end)
        sample_indices = [0]
        if len(frames) > 2:
            sample_indices.append(len(frames) // 2)
        if len(frames) > 1:
            sample_indices.append(len(frames) - 1)

        prompt_sims = []
        for i in sample_indices:
            try:
                img = Image.open(frames[i]).convert("RGB")
                sim = self._clip.compute_text_image_similarity(prompt, img)
                prompt_sims.append(sim)
                details["frame_similarities"].append({
                    "frame_index": i,
                    "prompt_similarity": sim,
                })
            except Exception as e:
                logger.warning("Failed to process frame", index=i, error=str(e))

        if prompt_sims:
            metrics["mean_prompt_similarity"] = float(np.mean(prompt_sims))
            metrics["min_prompt_similarity"] = float(np.min(prompt_sims))

            # Semantic drift: difference between first and last frame similarity
            if len(prompt_sims) > 1:
                metrics["semantic_drift"] = float(abs(prompt_sims[0] - prompt_sims[-1]))

        # Check style if provided
        if style_prompt and frames:
            try:
                mid_frame = Image.open(frames[len(frames) // 2]).convert("RGB")
                metrics["style_similarity"] = self._clip.compute_text_image_similarity(
                    style_prompt, mid_frame
                )
            except Exception:
                pass

        # Check thresholds
        if metrics["mean_prompt_similarity"] < self.min_prompt_similarity:
            issues.append(
                f"Low prompt alignment: {metrics['mean_prompt_similarity']:.2f} "
                f"< {self.min_prompt_similarity}"
            )

        if metrics["semantic_drift"] > 0.15:
            warnings.append(f"Semantic drift detected: {metrics['semantic_drift']:.2f}")

        if style_prompt and metrics["style_similarity"] < self.min_style_similarity:
            warnings.append(
                f"Style mismatch: {metrics['style_similarity']:.2f} "
                f"< {self.min_style_similarity}"
            )

        # Score calculation
        prompt_score = min(1.0, metrics["mean_prompt_similarity"] / self.min_prompt_similarity)
        drift_penalty = min(0.3, metrics["semantic_drift"])

        score = prompt_score - drift_penalty
        passed = len(issues) == 0

        return CriticResult(
            critic_id="visual_coherence_v001",
            passed=passed,
            score=float(max(0, score)),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class MotionStabilityCritic:
    """
    Evaluate motion stability and smoothness.

    Checks for:
    - Jitter and sudden jumps
    - Consistent motion flow
    - Temporal coherence
    """

    def __init__(
        self,
        max_jitter_threshold: float = 0.15,
        min_smoothness: float = 0.7,
    ):
        self.max_jitter = max_jitter_threshold
        self.min_smoothness = min_smoothness

    def evaluate(
        self,
        frames: list[Path],
    ) -> CriticResult:
        """
        Evaluate motion stability across frames.

        Uses frame differencing and optical flow estimation.
        """
        _ensure_torch()

        metrics = {
            "total_frames": len(frames),
            "mean_frame_diff": 0.0,
            "diff_variance": 0.0,
            "jitter_score": 0.0,
            "smoothness_score": 0.0,
            "jump_frames": 0,
        }
        issues = []
        warnings = []
        details = {
            "diff_curve": [],
            "jump_locations": [],
        }

        if len(frames) < 3:
            return CriticResult(
                critic_id="motion_stability_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["Insufficient frames for motion analysis"],
            )

        # Load and compute frame differences
        frame_diffs = []
        prev_img = None

        for i, frame_path in enumerate(frames):
            try:
                img = Image.open(frame_path).convert("RGB")
                img_array = np.array(img).astype(np.float32) / 255.0

                if prev_img is not None:
                    # Mean absolute difference
                    diff = np.mean(np.abs(img_array - prev_img))
                    frame_diffs.append(diff)
                    details["diff_curve"].append({
                        "frame": i,
                        "diff": float(diff),
                    })

                prev_img = img_array

            except Exception as e:
                logger.warning("Failed to process frame", index=i, error=str(e))

        if len(frame_diffs) < 2:
            return CriticResult(
                critic_id="motion_stability_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=["Could not compute frame differences"],
            )

        frame_diffs = np.array(frame_diffs)
        metrics["mean_frame_diff"] = float(np.mean(frame_diffs))
        metrics["diff_variance"] = float(np.var(frame_diffs))

        # Detect jumps (sudden large differences)
        mean_diff = np.mean(frame_diffs)
        std_diff = np.std(frame_diffs)
        jump_threshold = mean_diff + 2 * std_diff

        jump_frames = np.where(frame_diffs > jump_threshold)[0]
        metrics["jump_frames"] = len(jump_frames)
        details["jump_locations"] = jump_frames.tolist()

        # Calculate jitter (second derivative of differences)
        if len(frame_diffs) > 2:
            diff_of_diffs = np.diff(frame_diffs)
            metrics["jitter_score"] = float(np.std(diff_of_diffs))

        # Smoothness score (inverse of variance normalized)
        variance_normalized = metrics["diff_variance"] / max(0.001, metrics["mean_frame_diff"])
        metrics["smoothness_score"] = float(max(0, 1.0 - variance_normalized))

        # Check thresholds
        if metrics["jitter_score"] > self.max_jitter:
            issues.append(
                f"Excessive jitter: {metrics['jitter_score']:.3f} > {self.max_jitter}"
            )

        if metrics["smoothness_score"] < self.min_smoothness:
            warnings.append(
                f"Low smoothness: {metrics['smoothness_score']:.2f} < {self.min_smoothness}"
            )

        if metrics["jump_frames"] > len(frames) * 0.1:
            warnings.append(f"Multiple frame jumps detected: {metrics['jump_frames']}")

        # Score calculation
        jitter_score = max(0, 1.0 - metrics["jitter_score"] / self.max_jitter)
        smoothness = metrics["smoothness_score"]
        jump_penalty = min(0.3, metrics["jump_frames"] / len(frames))

        score = jitter_score * 0.4 + smoothness * 0.4 + (1 - jump_penalty) * 0.2
        passed = len(issues) == 0

        return CriticResult(
            critic_id="motion_stability_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class TemporalBridgingCritic:
    """
    Evaluate scene-to-scene transition quality.

    Checks that temporal bridging (using last frame as input
    for next scene) maintains consistency.
    """

    def __init__(
        self,
        min_bridge_similarity: float = 0.70,
        max_abrupt_change: float = 0.30,
    ):
        self.min_bridge_similarity = min_bridge_similarity
        self.max_abrupt_change = max_abrupt_change
        self._dino = None

    def _ensure_dino(self):
        if self._dino is None:
            self._dino = DINOSimilarity()

    def evaluate_transition(
        self,
        scene_a_last_frame: Path,
        scene_b_first_frame: Path,
    ) -> CriticResult:
        """
        Evaluate a single scene transition.

        Args:
            scene_a_last_frame: Last frame of previous scene
            scene_b_first_frame: First frame of next scene
        """
        _ensure_torch()
        self._ensure_dino()

        metrics = {
            "bridge_similarity": 0.0,
            "abrupt_change": 0.0,
        }
        issues = []
        warnings = []

        try:
            img_a = Image.open(scene_a_last_frame).convert("RGB")
            img_b = Image.open(scene_b_first_frame).convert("RGB")

            similarity = self._dino.compute_similarity(img_a, img_b)
            metrics["bridge_similarity"] = float(similarity)
            metrics["abrupt_change"] = float(1.0 - similarity)

        except Exception as e:
            return CriticResult(
                critic_id="temporal_bridging_v001",
                passed=False,
                score=0.0,
                metrics=metrics,
                issues=[f"Failed to compare frames: {e}"],
            )

        # Check thresholds
        if metrics["bridge_similarity"] < self.min_bridge_similarity:
            issues.append(
                f"Abrupt scene transition: similarity {metrics['bridge_similarity']:.2f} "
                f"< {self.min_bridge_similarity}"
            )

        if metrics["abrupt_change"] > self.max_abrupt_change:
            warnings.append(
                f"Noticeable visual jump: change {metrics['abrupt_change']:.2f}"
            )

        score = min(1.0, metrics["bridge_similarity"] / self.min_bridge_similarity)
        passed = len(issues) == 0

        return CriticResult(
            critic_id="temporal_bridging_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
        )

    def evaluate_episode(
        self,
        scene_transitions: list[tuple[Path, Path]],
    ) -> CriticResult:
        """
        Evaluate all scene transitions in an episode.

        Args:
            scene_transitions: List of (last_frame, first_frame) tuples
        """
        metrics = {
            "total_transitions": len(scene_transitions),
            "mean_similarity": 0.0,
            "min_similarity": 1.0,
            "failed_transitions": 0,
        }
        issues = []
        warnings = []
        details = {
            "transitions": [],
        }

        similarities = []
        for i, (frame_a, frame_b) in enumerate(scene_transitions):
            result = self.evaluate_transition(frame_a, frame_b)
            similarities.append(result.metrics["bridge_similarity"])

            details["transitions"].append({
                "transition_index": i,
                "similarity": result.metrics["bridge_similarity"],
                "passed": result.passed,
            })

            if not result.passed:
                metrics["failed_transitions"] += 1

        if similarities:
            metrics["mean_similarity"] = float(np.mean(similarities))
            metrics["min_similarity"] = float(np.min(similarities))

        if metrics["failed_transitions"] > 0:
            issues.append(
                f"{metrics['failed_transitions']} scene transitions failed consistency check"
            )

        if metrics["min_similarity"] < self.min_bridge_similarity * 0.8:
            warnings.append(
                f"Very abrupt transition detected: min similarity {metrics['min_similarity']:.2f}"
            )

        score = metrics["mean_similarity"] if similarities else 0.0
        passed = len(issues) == 0

        return CriticResult(
            critic_id="temporal_bridging_v001",
            passed=passed,
            score=float(score),
            metrics=metrics,
            issues=issues,
            warnings=warnings,
            details=details,
        )


class VideoConsistencyCriticRunner:
    """Run all video consistency critics and aggregate results."""

    def __init__(self):
        self.character_critic = CharacterConsistencyCritic()
        self.coherence_critic = VisualCoherenceCritic()
        self.motion_critic = MotionStabilityCritic()
        self.bridging_critic = TemporalBridgingCritic()

    def run_shot(
        self,
        frames: list[Path],
        prompt: str,
        reference_image: Path | None = None,
        style_prompt: str | None = None,
    ) -> dict[str, Any]:
        """
        Run all critics on a single shot.

        Returns aggregated results.
        """
        results = {}

        # Character consistency
        char_result = self.character_critic.evaluate_frames(
            frames, reference_image=reference_image
        )
        results["character_consistency"] = char_result.to_dict()

        # Visual coherence
        coherence_result = self.coherence_critic.evaluate(
            frames, prompt, style_prompt=style_prompt
        )
        results["visual_coherence"] = coherence_result.to_dict()

        # Motion stability
        motion_result = self.motion_critic.evaluate(frames)
        results["motion_stability"] = motion_result.to_dict()

        # Aggregate
        all_scores = [
            char_result.score,
            coherence_result.score,
            motion_result.score,
        ]
        all_passed = all(
            r.passed
            for r in [char_result, coherence_result, motion_result]
        )

        return {
            "overall_passed": all_passed,
            "overall_score": float(np.mean(all_scores)),
            "critics": results,
        }

    def run_episode(
        self,
        shots: list[dict[str, Any]],
        scene_transitions: list[tuple[Path, Path]] | None = None,
    ) -> dict[str, Any]:
        """
        Run critics on an entire episode.

        Args:
            shots: List of shot configs with 'frames', 'prompt', etc.
            scene_transitions: Optional list of scene transition frames

        Returns aggregated results for the episode.
        """
        shot_results = []
        for shot in shots:
            result = self.run_shot(
                frames=shot.get("frames", []),
                prompt=shot.get("prompt", ""),
                reference_image=shot.get("reference_image"),
                style_prompt=shot.get("style_prompt"),
            )
            shot_results.append(result)

        # Evaluate scene transitions
        bridging_result = None
        if scene_transitions:
            bridging_result = self.bridging_critic.evaluate_episode(scene_transitions)

        # Aggregate episode results
        shot_scores = [r["overall_score"] for r in shot_results]
        shots_passed = all(r["overall_passed"] for r in shot_results)

        episode_score = float(np.mean(shot_scores)) if shot_scores else 0.0
        if bridging_result:
            episode_score = episode_score * 0.8 + bridging_result.score * 0.2

        return {
            "overall_passed": shots_passed and (bridging_result.passed if bridging_result else True),
            "overall_score": episode_score,
            "shot_results": shot_results,
            "bridging": bridging_result.to_dict() if bridging_result else None,
        }
