"""Static capture backend - pass-through for existing images."""

from __future__ import annotations

import json
import shutil
import time
from pathlib import Path
from typing import Any

import structlog

from cyntra.fab.capture.backends.base import (
    CaptureBackend,
    CaptureInput,
    CaptureMode,
    CaptureOutput,
    FrameInfo,
)

logger = structlog.get_logger()


class StaticCaptureBackend(CaptureBackend):
    """
    Static capture backend that passes through existing images.

    This is the simplest capture backend - it takes existing images
    and treats them as "captured" keyframes. Useful for:
    - Testing the pipeline with existing concept art
    - Processing pre-captured images
    - Bypassing WorldPlay when images are already available
    """

    name = "static"
    supported_modes = [CaptureMode.STATIC]

    async def capture(
        self,
        inputs: CaptureInput,
        output_dir: Path,
        mode: CaptureMode,
        params: dict[str, Any],
    ) -> CaptureOutput:
        """
        Pass through existing images as captured keyframes.

        Args:
            inputs: CaptureInput with seed_image or seed_images
            output_dir: Directory to copy images to
            mode: Must be CaptureMode.STATIC
            params: Optional parameters (unused for static)

        Returns:
            CaptureOutput with images as keyframes
        """
        start_time = time.time()

        if mode != CaptureMode.STATIC:
            return CaptureOutput(
                success=False,
                errors=[f"StaticCaptureBackend only supports STATIC mode, got {mode}"],
            )

        # Collect input images
        source_images: list[Path] = []
        if inputs.seed_image and inputs.seed_image.exists():
            source_images.append(inputs.seed_image)
        if inputs.seed_images:
            for img in inputs.seed_images:
                if img.exists():
                    source_images.append(img)

        if not source_images:
            return CaptureOutput(
                success=False,
                errors=["No valid input images found"],
            )

        # Create output directories
        keyframes_dir = output_dir / "keyframes"
        keyframes_dir.mkdir(parents=True, exist_ok=True)

        frames: list[FrameInfo] = []
        keyframes: list[FrameInfo] = []
        errors: list[str] = []

        for idx, src_path in enumerate(source_images):
            try:
                # Copy image to keyframes directory
                dst_name = f"keyframe_{idx:04d}{src_path.suffix}"
                dst_path = keyframes_dir / dst_name
                shutil.copy2(src_path, dst_path)

                frame_info = FrameInfo(
                    frame_id=idx,
                    timestamp_ms=idx * 1000,  # Synthetic timestamps
                    path=dst_path,
                    is_keyframe=True,
                )
                frames.append(frame_info)
                keyframes.append(frame_info)

                logger.debug(
                    "Copied image as keyframe",
                    src=str(src_path),
                    dst=str(dst_path),
                    frame_id=idx,
                )
            except Exception as e:
                errors.append(f"Failed to copy {src_path}: {e}")
                logger.warning("Failed to copy image", src=str(src_path), error=str(e))

        # Write trajectory JSON (minimal for static capture)
        trajectory_path = output_dir / "trajectory.json"
        trajectory_data = {
            "backend": self.name,
            "mode": mode.value,
            "source_images": [str(p) for p in source_images],
            "frames": [f.to_dict() for f in frames],
        }
        trajectory_path.write_text(json.dumps(trajectory_data, indent=2))

        duration_ms = int((time.time() - start_time) * 1000)

        success = len(keyframes) > 0
        if not success and not errors:
            errors.append("No keyframes were captured")

        logger.info(
            "Static capture complete",
            keyframe_count=len(keyframes),
            duration_ms=duration_ms,
            success=success,
        )

        return CaptureOutput(
            success=success,
            frames=frames,
            keyframes=keyframes,
            trajectory_path=trajectory_path,
            metadata={
                "backend": self.name,
                "source_count": len(source_images),
            },
            errors=errors,
            duration_ms=duration_ms,
        )
