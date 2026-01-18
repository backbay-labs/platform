"""
FLUX Image Generation Backend

Generates images using FLUX.1 models (schnell, dev).
Supports RunPod deployment and local inference.
"""

from __future__ import annotations

import asyncio
import base64
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

from ..base import (
    ArtBackend,
    ArtifactType,
    ArtSpec,
    ComposedPrompt,
    GenerationInput,
    GenerationOutput,
    OutputFormat,
    PromptComposer,
)
from ..registry import get_composer


# Default RunPod endpoint - can be overridden by FLUX_ENDPOINT env var
RUNPOD_FLUX_ENDPOINT = "https://iwpbh1oxj8e78r-8888.proxy.runpod.net"


@dataclass
class FluxConfig:
    """Configuration for FLUX backend."""

    endpoint: str = ""  # Will use FLUX_ENDPOINT env or RUNPOD default
    model: str = "FLUX.1-schnell"
    default_steps: int = 4
    default_guidance: float = 0.0  # FLUX.1-schnell works best with 0.0
    timeout_seconds: int = 180

    # RunPod specific
    pod_id: str | None = None
    api_key: str | None = None

    def __post_init__(self):
        if not self.endpoint:
            self.endpoint = os.environ.get("FLUX_ENDPOINT", RUNPOD_FLUX_ENDPOINT)


class FluxBackend(ArtBackend):
    """
    FLUX.2 image generation backend.

    Supports all visual artifact types. Connects to a FLUX inference
    server (local or RunPod) via HTTP API.
    """

    name = "flux"
    supported_types = [
        ArtifactType.SIGIL,
        ArtifactType.PORTRAIT,
        ArtifactType.ICON,
        ArtifactType.TEXTURE,
        ArtifactType.BANNER,
        ArtifactType.CARD,
        ArtifactType.ENVIRONMENT,
    ]
    supported_formats = [OutputFormat.PNG, OutputFormat.JPG, OutputFormat.WEBP]

    def __init__(self, config: FluxConfig | None = None):
        self.config = config or FluxConfig()
        self._client: httpx.AsyncClient | None = None

    async def _get_client(self) -> httpx.AsyncClient:
        """Get or create HTTP client."""
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=self.config.timeout_seconds)
        return self._client

    async def health_check(self) -> bool:
        """Check if FLUX server is available."""
        try:
            client = await self._get_client()
            response = await client.get(f"{self.config.endpoint}/health")
            return response.status_code == 200
        except Exception:
            return False

    async def generate(self, inputs: GenerationInput) -> GenerationOutput:
        """
        Generate image using FLUX.

        Args:
            inputs: Generation input with prompt, dimensions, etc.

        Returns:
            GenerationOutput with image path
        """
        start_time = time.time()
        errors: list[str] = []

        try:
            client = await self._get_client()

            # Build request payload - matches our flux_server.py API
            payload = {
                "prompt": inputs.prompt.prompt,
                "seed": inputs.prompt.seed,
                "width": inputs.width,
                "height": inputs.height,
                "num_inference_steps": inputs.steps or self.config.default_steps,
                "guidance_scale": inputs.guidance_scale if inputs.guidance_scale is not None else self.config.default_guidance,
            }

            # Add any extra params
            payload.update(inputs.params)

            # Make generation request
            response = await client.post(
                f"{self.config.endpoint}/generate",
                json=payload,
            )

            if response.status_code != 200:
                errors.append(f"FLUX server error: {response.status_code} - {response.text}")
                return GenerationOutput(
                    success=False,
                    artifact_type=inputs.spec.artifact_type,
                    errors=errors,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    model_used=self.config.model,
                )

            # Parse response
            result = response.json()

            if not result.get("success", False):
                errors.append(f"FLUX generation failed: {result}")
                return GenerationOutput(
                    success=False,
                    artifact_type=inputs.spec.artifact_type,
                    errors=errors,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    model_used=self.config.model,
                )

            # Decode image and save
            image_data = base64.b64decode(result["image_b64"])
            output_format = inputs.output_format or OutputFormat.PNG

            # Use the server's filename or generate one
            filename = result.get("filename", f"generated.{output_format.value}")
            image_path = inputs.output_dir / filename
            inputs.output_dir.mkdir(parents=True, exist_ok=True)
            image_path.write_bytes(image_data)

            server_time_ms = result.get("generation_time_ms", 0)
            total_time_ms = int((time.time() - start_time) * 1000)

            return GenerationOutput(
                success=True,
                artifact_type=inputs.spec.artifact_type,
                image_path=image_path,
                seed_used=result.get("seed", inputs.prompt.seed),
                generation_time_ms=total_time_ms,
                model_used=self.config.model,
                metadata={
                    "width": inputs.width,
                    "height": inputs.height,
                    "steps": inputs.steps or self.config.default_steps,
                    "guidance": inputs.guidance_scale if inputs.guidance_scale is not None else self.config.default_guidance,
                    "server_time_ms": server_time_ms,
                    "server_filename": result.get("filename"),
                },
            )

        except httpx.ConnectError as e:
            errors.append(f"Could not connect to FLUX server at {self.config.endpoint}: {e}")
        except httpx.TimeoutException:
            errors.append(f"FLUX generation timed out after {self.config.timeout_seconds}s")
        except Exception as e:
            errors.append(f"FLUX generation error: {e}")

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
# CONVENIENCE FUNCTIONS
# ═══════════════════════════════════════════════════════════════════════════════


async def generate_image(
    prompt: str,
    seed: int = 0,
    width: int = 1024,
    height: int = 1024,
    output_dir: Path | None = None,
    endpoint: str | None = None,
    steps: int = 4,
) -> Path | None:
    """
    Quick helper to generate a single image from a prompt.

    Args:
        prompt: The text prompt for generation
        seed: Random seed for reproducibility
        width: Image width (default 1024)
        height: Image height (default 1024)
        output_dir: Directory to save the image (default: current dir)
        endpoint: FLUX server endpoint (default: uses FLUX_ENDPOINT env or RunPod)
        steps: Number of inference steps (default: 4)

    Returns:
        Path to the generated image, or None on failure.
    """
    from ..artifacts.sigil import SigilSpec

    # Create minimal spec for generation
    spec = SigilSpec.from_seed(str(seed))

    prompt_obj = ComposedPrompt(
        prompt=prompt,
        negative_prompt="",
        seed=seed,
    )

    out_dir = output_dir or Path(".")

    inputs = GenerationInput(
        prompt=prompt_obj,
        spec=spec,
        output_dir=out_dir,
        width=width,
        height=height,
        steps=steps,
    )

    config = FluxConfig(endpoint=endpoint) if endpoint else FluxConfig()
    backend = FluxBackend(config)
    try:
        result = await backend.generate(inputs)
        return result.image_path if result.success else None
    finally:
        await backend.close()


async def generate_from_spec(
    spec: ArtSpec,
    output_dir: Path | None = None,
    width: int = 1024,
    height: int = 1024,
    endpoint: str | None = None,
    steps: int = 4,
) -> GenerationOutput:
    """
    Generate an image from an artifact specification.

    Uses the appropriate composer to build a prompt from the spec,
    then generates the image via FLUX.

    Args:
        spec: Any ArtSpec subclass (SigilSpec, PortraitSpec, etc.)
        output_dir: Directory to save the image
        width: Image width (default 1024)
        height: Image height (default 1024)
        endpoint: FLUX server endpoint (default: uses env or RunPod)
        steps: Number of inference steps (default: 4)

    Returns:
        GenerationOutput with result details
    """
    # Get the appropriate composer for this spec type
    composer = get_composer(spec.artifact_type)
    if composer is None:
        return GenerationOutput(
            success=False,
            artifact_type=spec.artifact_type,
            errors=[f"No composer registered for artifact type: {spec.artifact_type}"],
        )

    # Compose the prompt
    prompt = composer.compose(spec)

    # Build generation input
    out_dir = output_dir or Path(".")
    inputs = GenerationInput(
        prompt=prompt,
        spec=spec,
        output_dir=out_dir,
        width=width,
        height=height,
        steps=steps,
    )

    # Generate
    config = FluxConfig(endpoint=endpoint) if endpoint else FluxConfig()
    backend = FluxBackend(config)
    try:
        return await backend.generate(inputs)
    finally:
        await backend.close()


async def generate_from_seed(
    artifact_type: ArtifactType,
    seed: str,
    intention: str = "",
    output_dir: Path | None = None,
    width: int = 1024,
    height: int = 1024,
    endpoint: str | None = None,
    steps: int = 4,
    **spec_overrides: Any,
) -> GenerationOutput:
    """
    Generate an artifact image from just a seed.

    Creates the spec from seed, composes the prompt, and generates.

    Args:
        artifact_type: Type of artifact to generate (SIGIL, PORTRAIT, etc.)
        seed: Hex seed for deterministic generation
        intention: Optional meaning/purpose for the artifact
        output_dir: Directory to save the image
        width: Image width (default 1024)
        height: Image height (default 1024)
        endpoint: FLUX server endpoint
        steps: Number of inference steps
        **spec_overrides: Type-specific overrides (e.g., style, palette)

    Returns:
        GenerationOutput with result details

    Example:
        >>> result = await generate_from_seed(
        ...     ArtifactType.SIGIL,
        ...     seed="0x2a7f8c3e",
        ...     intention="protection",
        ...     style="gothic",
        ... )
    """
    from ..registry import get_spec_class

    # Get the spec class for this artifact type
    spec_class = get_spec_class(artifact_type)
    if spec_class is None:
        return GenerationOutput(
            success=False,
            artifact_type=artifact_type,
            errors=[f"No spec class registered for artifact type: {artifact_type}"],
        )

    # Create spec from seed
    spec = spec_class.from_seed(seed=seed, intention=intention, **spec_overrides)

    # Generate using the spec
    return await generate_from_spec(
        spec=spec,
        output_dir=output_dir,
        width=width,
        height=height,
        endpoint=endpoint,
        steps=steps,
    )


# Synchronous wrappers for convenience
def generate_image_sync(
    prompt: str,
    seed: int = 0,
    width: int = 1024,
    height: int = 1024,
    output_dir: Path | None = None,
    endpoint: str | None = None,
    steps: int = 4,
) -> Path | None:
    """Synchronous wrapper for generate_image."""
    return asyncio.run(generate_image(
        prompt=prompt,
        seed=seed,
        width=width,
        height=height,
        output_dir=output_dir,
        endpoint=endpoint,
        steps=steps,
    ))


def generate_from_spec_sync(
    spec: ArtSpec,
    output_dir: Path | None = None,
    width: int = 1024,
    height: int = 1024,
    endpoint: str | None = None,
    steps: int = 4,
) -> GenerationOutput:
    """Synchronous wrapper for generate_from_spec."""
    return asyncio.run(generate_from_spec(
        spec=spec,
        output_dir=output_dir,
        width=width,
        height=height,
        endpoint=endpoint,
        steps=steps,
    ))


def generate_from_seed_sync(
    artifact_type: ArtifactType,
    seed: str,
    intention: str = "",
    output_dir: Path | None = None,
    width: int = 1024,
    height: int = 1024,
    endpoint: str | None = None,
    steps: int = 4,
    **spec_overrides: Any,
) -> GenerationOutput:
    """Synchronous wrapper for generate_from_seed."""
    return asyncio.run(generate_from_seed(
        artifact_type=artifact_type,
        seed=seed,
        intention=intention,
        output_dir=output_dir,
        width=width,
        height=height,
        endpoint=endpoint,
        steps=steps,
        **spec_overrides,
    ))
