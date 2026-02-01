"""Base classes for capture backends."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any


class CaptureMode(Enum):
    """Capture operation modes."""

    STATIC = "static"  # Pass-through existing images
    SCRIPTED = "scripted"  # Predefined trajectory
    INTERACTIVE = "interactive"  # User-controlled
    AUTO_EXPLORE = "auto_explore"  # Agent-driven exploration


@dataclass
class FrameInfo:
    """Information about a captured frame."""

    frame_id: int
    timestamp_ms: int
    path: Path
    is_keyframe: bool = False

    # Camera pose (optional, for 3D reconstruction)
    rotation: list[float] | None = None  # 3x3 rotation matrix flattened
    translation: list[float] | None = None  # 3D translation vector

    # Camera intrinsics (optional)
    fx: float | None = None
    fy: float | None = None
    cx: float | None = None
    cy: float | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        result: dict[str, Any] = {
            "frame_id": self.frame_id,
            "timestamp_ms": self.timestamp_ms,
            "path": str(self.path),
            "is_keyframe": self.is_keyframe,
        }
        if self.rotation is not None:
            result["pose"] = {
                "rotation": self.rotation,
                "translation": self.translation or [0, 0, 0],
            }
        if self.fx is not None:
            result["intrinsics"] = {
                "fx": self.fx,
                "fy": self.fy,
                "cx": self.cx,
                "cy": self.cy,
            }
        return result


@dataclass
class CaptureInput:
    """Input specification for capture stage."""

    seed_image: Path | None = None
    seed_images: list[Path] | None = None
    trajectory: str | None = None  # For scripted mode: "w-10, right-2, w-5"
    keyframe_interval: int = 12

    @classmethod
    def from_stage_inputs(cls, inputs: dict[str, Any], run_dir: Path) -> CaptureInput:
        """Create CaptureInput from stage input configuration."""
        def resolve_path(p: str | Path | None) -> Path | None:
            if p is None:
                return None
            path = Path(p)
            if path.is_absolute():
                return path
            return run_dir / path

        seed_image = resolve_path(inputs.get("seed_image"))
        seed_images_raw = inputs.get("seed_images", [])
        seed_images = [resolve_path(p) for p in seed_images_raw] if seed_images_raw else None
        seed_images = [p for p in (seed_images or []) if p is not None] or None

        return cls(
            seed_image=seed_image,
            seed_images=seed_images,
            trajectory=inputs.get("trajectory"),
            keyframe_interval=inputs.get("keyframe_interval", 12),
        )


@dataclass
class CaptureOutput:
    """Output from capture stage."""

    success: bool
    frames: list[FrameInfo] = field(default_factory=list)
    keyframes: list[FrameInfo] = field(default_factory=list)
    trajectory_path: Path | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)
    duration_ms: int | None = None

    def to_stage_result(self) -> dict[str, Any]:
        """Convert to stage executor result format."""
        outputs = []
        for kf in self.keyframes:
            outputs.append(str(kf.path))
        if self.trajectory_path:
            outputs.append(str(self.trajectory_path))

        return {
            "success": self.success,
            "outputs": outputs,
            "metadata": {
                **self.metadata,
                "frame_count": len(self.frames),
                "keyframe_count": len(self.keyframes),
                "duration_ms": self.duration_ms,
            },
            "errors": self.errors,
        }


class CaptureBackend(ABC):
    """Abstract base class for capture backends."""

    name: str
    supported_modes: list[CaptureMode]

    def supports_mode(self, mode: CaptureMode) -> bool:
        """Check if backend supports a capture mode."""
        return mode in self.supported_modes

    @abstractmethod
    async def capture(
        self,
        inputs: CaptureInput,
        output_dir: Path,
        mode: CaptureMode,
        params: dict[str, Any],
    ) -> CaptureOutput:
        """
        Execute capture operation.

        Args:
            inputs: Capture input specification
            output_dir: Directory to write captured frames
            mode: Capture mode (static, scripted, etc.)
            params: Backend-specific parameters

        Returns:
            CaptureOutput with captured frames and metadata
        """
        ...
