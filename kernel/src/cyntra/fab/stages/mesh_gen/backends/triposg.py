"""TriposG backend stub."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from cyntra.fab.mesh_gen.backends.base import (
    BackendRequirements,
    MeshGenBackend,
    MeshGenInput,
    MeshGenOutput,
)


class TriposGBackend(MeshGenBackend):
    name = "triposg"
    capabilities = []
    requirements = BackendRequirements(vram_gb=0.0, cuda=False)

    async def load_model(self) -> None:
        self._model_loaded = True

    async def unload_model(self) -> None:
        self._model_loaded = False

    async def generate(self, inputs: MeshGenInput, output_dir: Path, params: dict[str, Any]) -> MeshGenOutput:
        return MeshGenOutput(success=False, errors=["TriposG backend not implemented"])
