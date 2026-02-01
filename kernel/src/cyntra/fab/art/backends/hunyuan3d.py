"""
Hunyuan3D Mesh Generation Backend

Generates 3D meshes from images using Hunyuan3D-2.
Supports RunPod deployment and local inference.
"""

from __future__ import annotations

import asyncio
import base64
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx
import os

from ..base import (
    ArtBackend,
    ArtifactType,
    GenerationInput,
    GenerationOutput,
    OutputFormat,
)


# Default RunPod endpoint - can be overridden by HUNYUAN3D_ENDPOINT env var
RUNPOD_HUNYUAN3D_ENDPOINT = "https://vaqxisv8gmqk4m-8888.proxy.runpod.net"


@dataclass
class Hunyuan3DConfig:
    """Configuration for Hunyuan3D backend."""

    endpoint: str = ""  # Will use HUNYUAN3D_ENDPOINT env or RunPod default
    model: str = "hunyuan3d-dit-v2-0-turbo"
    timeout_seconds: int = 300  # 3D generation takes longer

    # Generation params
    octree_resolution: int = 256
    num_inference_steps: int = 30

    # RunPod specific
    pod_id: str | None = None
    api_key: str | None = None

    def __post_init__(self):
        if not self.endpoint:
            self.endpoint = os.environ.get("HUNYUAN3D_ENDPOINT", RUNPOD_HUNYUAN3D_ENDPOINT)


class Hunyuan3DBackend(ArtBackend):
    """
    Hunyuan3D-2 mesh generation backend.

    Takes an image and generates a 3D mesh (GLB/GLTF format).
    Connects to a Hunyuan3D inference server via HTTP API.
    """

    name = "hunyuan3d"
    supported_types = [
        ArtifactType.SIGIL,
        ArtifactType.PORTRAIT,
        ArtifactType.ICON,
        ArtifactType.BANNER,
        ArtifactType.CARD,
    ]
    supported_formats = [OutputFormat.GLB, OutputFormat.GLTF, OutputFormat.FBX]

    def __init__(self, config: Hunyuan3DConfig | None = None):
        self.config = config or Hunyuan3DConfig()
        self._client: httpx.AsyncClient | None = None

    async def _get_client(self) -> httpx.AsyncClient:
        """Get or create HTTP client."""
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=self.config.timeout_seconds)
        return self._client

    async def health_check(self) -> bool:
        """Check if Hunyuan3D server is available."""
        try:
            client = await self._get_client()
            response = await client.get(f"{self.config.endpoint}/health")
            return response.status_code == 200
        except Exception:
            return False

    async def generate(self, inputs: GenerationInput) -> GenerationOutput:
        """
        Generate 3D mesh from image using Hunyuan3D.

        Note: This backend expects an image to already exist. Use in
        conjunction with FluxBackend for full pipeline.

        Args:
            inputs: Generation input (image_path in params or from previous stage)

        Returns:
            GenerationOutput with mesh path
        """
        start_time = time.time()
        errors: list[str] = []

        try:
            client = await self._get_client()

            # Get input image path
            image_path = inputs.params.get("image_path")
            if not image_path:
                errors.append("No image_path provided for 3D generation")
                return GenerationOutput(
                    success=False,
                    artifact_type=inputs.spec.artifact_type,
                    errors=errors,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    model_used=self.config.model,
                )

            image_path = Path(image_path)
            if not image_path.exists():
                errors.append(f"Input image not found: {image_path}")
                return GenerationOutput(
                    success=False,
                    artifact_type=inputs.spec.artifact_type,
                    errors=errors,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    model_used=self.config.model,
                )

            # Read and encode image
            image_data = image_path.read_bytes()
            image_b64 = base64.b64encode(image_data).decode("utf-8")

            # Build request payload
            payload = {
                "image": image_b64,
                "seed": inputs.prompt.seed,
                "octree_resolution": self.config.octree_resolution,
                "num_inference_steps": self.config.num_inference_steps,
                "output_format": inputs.mesh_format.value,
            }

            # Add any extra params
            payload.update({k: v for k, v in inputs.params.items() if k != "image_path"})

            # Make generation request
            response = await client.post(
                f"{self.config.endpoint}/generate",
                json=payload,
            )

            if response.status_code != 200:
                errors.append(f"Hunyuan3D server error: {response.status_code} - {response.text}")
                return GenerationOutput(
                    success=False,
                    artifact_type=inputs.spec.artifact_type,
                    errors=errors,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    model_used=self.config.model,
                )

            # Parse response
            result = response.json()

            # Decode mesh and save
            mesh_data = base64.b64decode(result["mesh"])
            mesh_format = inputs.mesh_format or OutputFormat.GLB
            mesh_path = inputs.output_dir / f"generated.{mesh_format.value}"
            inputs.output_dir.mkdir(parents=True, exist_ok=True)
            mesh_path.write_bytes(mesh_data)

            return GenerationOutput(
                success=True,
                artifact_type=inputs.spec.artifact_type,
                mesh_path=mesh_path,
                seed_used=inputs.prompt.seed,
                generation_time_ms=int((time.time() - start_time) * 1000),
                model_used=self.config.model,
                metadata={
                    "octree_resolution": self.config.octree_resolution,
                    "num_inference_steps": self.config.num_inference_steps,
                    "source_image": str(image_path),
                },
            )

        except httpx.ConnectError as e:
            errors.append(f"Could not connect to Hunyuan3D server at {self.config.endpoint}: {e}")
        except httpx.TimeoutException:
            errors.append(f"Hunyuan3D generation timed out after {self.config.timeout_seconds}s")
        except Exception as e:
            errors.append(f"Hunyuan3D generation error: {e}")

        return GenerationOutput(
            success=False,
            artifact_type=inputs.spec.artifact_type,
            errors=errors,
            generation_time_ms=int((time.time() - start_time) * 1000),
            model_used=self.config.model,
        )

    async def close(self) -> None:
        """Close the HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None


# ═══════════════════════════════════════════════════════════════════════════════
# PIPELINE HELPER
# ═══════════════════════════════════════════════════════════════════════════════


async def image_to_mesh(
    image_path: Path,
    output_path: Path | None = None,
    endpoint: str = "http://localhost:8088",
    seed: int = 0,
) -> Path | None:
    """
    Quick helper to convert an image to a 3D mesh.

    Returns the path to the generated mesh, or None on failure.
    """
    from ..base import ComposedPrompt, GenerationInput
    from ..artifacts.sigil import SigilSpec

    # Create minimal spec
    spec = SigilSpec.from_seed(str(seed))

    prompt_obj = ComposedPrompt(
        prompt="",
        negative_prompt="",
        seed=seed,
    )

    output_dir = output_path.parent if output_path else image_path.parent

    inputs = GenerationInput(
        prompt=prompt_obj,
        spec=spec,
        output_dir=output_dir,
        generate_3d=True,
        params={"image_path": str(image_path)},
    )

    backend = Hunyuan3DBackend(Hunyuan3DConfig(endpoint=endpoint))
    try:
        result = await backend.generate(inputs)
        return result.mesh_path if result.success else None
    finally:
        await backend.close()
