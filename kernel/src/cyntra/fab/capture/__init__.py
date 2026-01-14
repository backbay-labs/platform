"""Capture stage for image/video acquisition from various sources."""

from cyntra.fab.capture.backends.base import (
    CaptureBackend,
    CaptureInput,
    CaptureMode,
    CaptureOutput,
    FrameInfo,
)
from cyntra.fab.capture.executor import execute_capture_stage

__all__ = [
    "CaptureBackend",
    "CaptureInput",
    "CaptureMode",
    "CaptureOutput",
    "FrameInfo",
    "execute_capture_stage",
]
