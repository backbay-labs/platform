"""
UniVideo Integration - Unified video understanding, generation, and editing.

UniVideo from Kling Team provides native multi-identity video generation,
eliminating the need for LoRA training for character consistency.

Key capabilities:
- multiid: Generate videos with multiple reference identities (characters)
- i2v: Image-to-video with strong reference preservation
- v2v_edit: Edit existing videos while preserving structure
- i+v2v_edit: Edit videos using reference images as style/identity guides

Architecture:
- MLLM: Qwen2.5-VL-7B for instruction understanding
- MMDiT: HunyuanVideo-based for video synthesis

See: https://github.com/KlingTeam/UniVideo
Paper: https://arxiv.org/abs/2510.08377
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import structlog

from .bible import UniverseBible, Character

logger = structlog.get_logger()


class UniVideoTask(str, Enum):
    """Available UniVideo tasks."""

    UNDERSTANDING = "understanding"  # Video understanding/captioning
    MULTI_ID = "multiid"  # Multi-identity video generation
    TEXT_TO_VIDEO = "t2v"  # Text-to-video
    TEXT_TO_IMAGE = "t2i"  # Text-to-image
    IMAGE_TO_IMAGE_EDIT = "i2i_edit"  # Image editing
    IMAGE_TO_VIDEO = "i2v"  # Image-to-video
    VIDEO_TO_VIDEO_EDIT = "v2v_edit"  # Video editing
    IMAGE_VIDEO_TO_VIDEO_EDIT = "i+v2v_edit"  # Image+video editing


class UniVideoVariant(str, Enum):
    """UniVideo model variants."""

    # Variant 1: img, video, txt -> mllm -> last layer hidden -> mmdit
    HIDDEN = "univideo_qwen2p5vl7b_hidden_hunyuanvideo"

    # Variant 2: img, video, txt, queries -> mllm -> txt + queries -> mmdit
    QUERIES = "univideo_qwen2p5vl7b_queries_hunyuanvideo"


@dataclass
class UniVideoConfig:
    """Configuration for UniVideo inference."""

    # Model paths
    checkpoint_dir: Path = Path("ckpts/univideo")
    variant: UniVideoVariant = UniVideoVariant.HIDDEN

    # Generation parameters
    num_frames: int = 49  # ~2 seconds at 24fps
    height: int = 480
    width: int = 720
    fps: int = 24
    num_inference_steps: int = 50
    guidance_scale: float = 7.5

    # GPU settings
    device: str = "cuda"
    dtype: str = "bfloat16"

    def config_path(self) -> Path:
        """Get the config YAML path for this variant."""
        return Path(f"configs/{self.variant.value}.yaml")


@dataclass
class UniVideoResult:
    """Result from UniVideo inference."""

    task: UniVideoTask
    output_path: Path | None = None
    understanding_text: str | None = None  # For understanding task
    success: bool = False
    error: str | None = None
    generation_time_seconds: float = 0.0


class UniVideoGenerator:
    """
    UniVideo-based video generation with native multi-ID support.

    Key advantage: No LoRA training needed for character consistency.
    Just provide reference images and get videos with those identities.
    """

    def __init__(
        self,
        bible: UniverseBible,
        config: UniVideoConfig | None = None,
        univideo_path: Path | None = None,
    ):
        self.bible = bible
        self.config = config or UniVideoConfig()
        self.univideo_path = univideo_path or Path("UniVideo")

    def is_available(self) -> bool:
        """Check if UniVideo is available locally."""
        inference_script = self.univideo_path / "univideo_inference.py"
        return inference_script.exists()

    async def generate_multi_id_video(
        self,
        prompt: str,
        reference_images: list[Path],
        output_path: Path,
        num_frames: int | None = None,
    ) -> UniVideoResult:
        """
        Generate video with multiple reference identities.

        This is the key capability for character-consistent universe content.
        Reference images are used as identity anchors for generation.

        Args:
            prompt: Generation prompt (e.g., "Two characters talking in a lab")
            reference_images: Character reference images
            output_path: Where to save the video
            num_frames: Optional frame count override

        Returns:
            UniVideoResult with output path
        """
        return await self._run_inference(
            task=UniVideoTask.MULTI_ID,
            prompt=prompt,
            reference_images=reference_images,
            output_path=output_path,
            num_frames=num_frames,
        )

    async def generate_from_image(
        self,
        prompt: str,
        initial_image: Path,
        output_path: Path,
        num_frames: int | None = None,
    ) -> UniVideoResult:
        """
        Generate video from an initial image.

        Args:
            prompt: Generation prompt
            initial_image: Starting frame
            output_path: Where to save the video
            num_frames: Optional frame count override

        Returns:
            UniVideoResult with output path
        """
        return await self._run_inference(
            task=UniVideoTask.IMAGE_TO_VIDEO,
            prompt=prompt,
            input_image=initial_image,
            output_path=output_path,
            num_frames=num_frames,
        )

    async def edit_video(
        self,
        prompt: str,
        input_video: Path,
        output_path: Path,
        reference_images: list[Path] | None = None,
    ) -> UniVideoResult:
        """
        Edit an existing video with text instructions.

        Optionally use reference images to guide style/identity changes.

        Args:
            prompt: Edit instruction (e.g., "Change the background to a forest")
            input_video: Video to edit
            output_path: Where to save the result
            reference_images: Optional style/identity references

        Returns:
            UniVideoResult with output path
        """
        if reference_images:
            return await self._run_inference(
                task=UniVideoTask.IMAGE_VIDEO_TO_VIDEO_EDIT,
                prompt=prompt,
                input_video=input_video,
                reference_images=reference_images,
                output_path=output_path,
            )
        else:
            return await self._run_inference(
                task=UniVideoTask.VIDEO_TO_VIDEO_EDIT,
                prompt=prompt,
                input_video=input_video,
                output_path=output_path,
            )

    async def understand_video(
        self,
        video_path: Path,
        prompt: str = "Describe this video in detail.",
    ) -> UniVideoResult:
        """
        Understand and describe a video using the MLLM component.

        Args:
            video_path: Video to analyze
            prompt: Question or instruction for the MLLM

        Returns:
            UniVideoResult with understanding_text
        """
        return await self._run_inference(
            task=UniVideoTask.UNDERSTANDING,
            prompt=prompt,
            input_video=video_path,
            output_path=None,
        )

    async def _run_inference(
        self,
        task: UniVideoTask,
        prompt: str,
        output_path: Path | None = None,
        input_image: Path | None = None,
        input_video: Path | None = None,
        reference_images: list[Path] | None = None,
        num_frames: int | None = None,
    ) -> UniVideoResult:
        """Run UniVideo inference."""
        import time

        start_time = time.time()

        if not self.is_available():
            return UniVideoResult(
                task=task,
                error="UniVideo not available. Clone from https://github.com/KlingTeam/UniVideo",
            )

        # Build command
        cmd = [
            "python", str(self.univideo_path / "univideo_inference.py"),
            "--task", task.value,
            "--config", str(self.univideo_path / self.config.config_path()),
            "--prompt", prompt,
        ]

        # Add inputs based on task
        if input_image:
            cmd.extend(["--input_image", str(input_image)])

        if input_video:
            cmd.extend(["--input_video", str(input_video)])

        if reference_images:
            for ref in reference_images:
                cmd.extend(["--reference_image", str(ref)])

        if output_path:
            output_path.parent.mkdir(parents=True, exist_ok=True)
            cmd.extend(["--output", str(output_path)])

        # Override parameters
        frames = num_frames or self.config.num_frames
        cmd.extend([
            "--num_frames", str(frames),
            "--height", str(self.config.height),
            "--width", str(self.config.width),
        ])

        try:
            logger.info("Running UniVideo", task=task.value, prompt=prompt[:50])

            result = subprocess.run(
                cmd,
                capture_output=True,
                timeout=1200,  # 20 minute timeout
                cwd=str(self.univideo_path),
            )

            if result.returncode == 0:
                elapsed = time.time() - start_time

                # For understanding task, parse output text
                understanding_text = None
                if task == UniVideoTask.UNDERSTANDING:
                    understanding_text = result.stdout.decode().strip()

                return UniVideoResult(
                    task=task,
                    output_path=output_path,
                    understanding_text=understanding_text,
                    success=True,
                    generation_time_seconds=elapsed,
                )
            else:
                return UniVideoResult(
                    task=task,
                    error=f"UniVideo failed: {result.stderr.decode()[:500]}",
                )

        except subprocess.TimeoutExpired:
            return UniVideoResult(
                task=task,
                error="UniVideo timed out (>20 minutes)",
            )
        except Exception as e:
            return UniVideoResult(
                task=task,
                error=f"UniVideo error: {str(e)}",
            )

    async def generate_shot_with_characters(
        self,
        prompt: str,
        character_ids: list[str],
        output_path: Path,
        num_frames: int | None = None,
    ) -> UniVideoResult:
        """
        Generate a shot using character references from the universe bible.

        This is the main method for universe content generation.
        Automatically gathers reference images for specified characters.

        Args:
            prompt: Shot description
            character_ids: Character IDs from the bible
            output_path: Where to save the video
            num_frames: Optional frame count override

        Returns:
            UniVideoResult with output path
        """
        # Gather reference images for characters
        reference_images = []

        for char_id in character_ids:
            char = self.bible.get_character(char_id)
            if char and char.reference_images:
                for ref_path in char.reference_images:
                    if self.bible.universe_dir:
                        full_path = self.bible.universe_dir / ref_path
                    else:
                        full_path = Path(ref_path)

                    if full_path.exists():
                        reference_images.append(full_path)
                        break  # Use first available reference

        if not reference_images:
            logger.warning(
                "No reference images found for characters",
                character_ids=character_ids,
            )
            # Fall back to text-to-video
            return await self._run_inference(
                task=UniVideoTask.TEXT_TO_VIDEO,
                prompt=prompt,
                output_path=output_path,
                num_frames=num_frames,
            )

        # Build enhanced prompt with character descriptions
        char_prompts = []
        for char_id in character_ids:
            char = self.bible.get_character(char_id)
            if char:
                char_prompts.append(char.to_full_prompt())

        enhanced_prompt = prompt
        if char_prompts:
            enhanced_prompt = f"{', '.join(char_prompts)}. {prompt}"

        # Add style suffix
        enhanced_prompt = f"{enhanced_prompt}, {self.bible.style.to_prompt_suffix()}"

        return await self.generate_multi_id_video(
            prompt=enhanced_prompt,
            reference_images=reference_images,
            output_path=output_path,
            num_frames=num_frames,
        )


def get_univideo_requirements() -> dict[str, Any]:
    """Get hardware requirements for UniVideo."""
    return {
        "gpu_memory_gb": 48,  # HunyuanVideo + Qwen2.5-VL-7B
        "recommended_gpu": "A100 80GB or H100",
        "alternative_gpu": "2x A100 40GB with model parallel",
        "storage_gb": 100,  # Models + workspace
        "base_models": [
            "Qwen/Qwen2.5-VL-7B-Instruct",
            "tencent/HunyuanVideo",
        ],
        "python_version": "3.11",
        "cuda_version": "12.1",
    }


async def compare_generators(
    prompt: str,
    reference_images: list[Path],
    output_dir: Path,
) -> dict[str, Any]:
    """
    Compare LTX-2 and UniVideo generation for the same prompt.

    Useful for quality evaluation.
    """
    results = {}

    # UniVideo (if available)
    try:
        from .bible import UniverseBible

        bible = UniverseBible(name="test", version="1.0")
        univideo = UniVideoGenerator(bible=bible)

        if univideo.is_available():
            result = await univideo.generate_multi_id_video(
                prompt=prompt,
                reference_images=reference_images,
                output_path=output_dir / "univideo_output.mp4",
            )
            results["univideo"] = {
                "success": result.success,
                "time_seconds": result.generation_time_seconds,
                "error": result.error,
            }
    except Exception as e:
        results["univideo"] = {"error": str(e)}

    # LTX-2 comparison would go here
    # ...

    return results
