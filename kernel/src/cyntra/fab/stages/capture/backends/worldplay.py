"""WorldPlay capture backend stub."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from cyntra.fab.capture.backends.base import CaptureBackend, CaptureInput, CaptureMode, CaptureOutput


class WorldPlayCaptureBackend(CaptureBackend):
    name = "worldplay"
    supported_modes = [CaptureMode.AUTO_EXPLORE]

    async def capture(
        self,
        inputs: CaptureInput,
        output_dir: Path,
        mode: CaptureMode,
        params: dict[str, Any],
    ) -> CaptureOutput:
        return CaptureOutput(success=False, errors=["WorldPlay capture backend not implemented"])

