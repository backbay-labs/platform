"""
Mesh Generator - Generate 3D meshes from concept images.

Supports multiple backends:
- Trellis: High-quality image-to-3D (Microsoft)
- TripoSR: Fast image-to-3D (Stability AI)

Usage:
    from cyntra.fab.mesh_generator import MeshGenerator, MeshBackend

    generator = MeshGenerator()

    # Generate from concept image
    result = await generator.generate(
        image=concept_image,
        backend=MeshBackend.TRELLIS,
    )

    # Save the mesh
    result.save("output.glb")
"""

from __future__ import annotations

import base64
import hashlib
import io
import tempfile
import time
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import httpx
import structlog
from PIL import Image

logger = structlog.get_logger(__name__)


# =============================================================================
# TYPES
# =============================================================================


class MeshBackend(Enum):
    """Mesh generation backend."""

    AUTO = "auto"  # Automatically select best available
    TRELLIS = "trellis"  # Microsoft Trellis (high quality, self-hosted)
    TRIPOSR = "triposr"  # Stability AI TripoSR (fast, self-hosted)
    FAL_TRELLIS = "fal_trellis"  # Trellis via fal.ai API (managed)


class MeshFormat(Enum):
    """Output mesh format."""

    GLB = "glb"
    GLTF = "gltf"
    OBJ = "obj"
    PLY = "ply"


@dataclass
class MeshResult:
    """Result of mesh generation."""

    success: bool
    mesh_data: bytes | None = None
    mesh_base64: str | None = None
    format: MeshFormat = MeshFormat.GLB
    backend_used: MeshBackend | None = None
    vertex_count: int = 0
    face_count: int = 0
    generation_time_ms: int = 0
    error: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def save(self, path: Path | str) -> None:
        """Save the mesh to a file."""
        path = Path(path)

        if self.mesh_data is not None:
            path.write_bytes(self.mesh_data)
        elif self.mesh_base64 is not None:
            mesh_bytes = base64.b64decode(self.mesh_base64)
            path.write_bytes(mesh_bytes)

    def get_bytes(self) -> bytes | None:
        """Get mesh data as bytes."""
        if self.mesh_data is not None:
            return self.mesh_data
        elif self.mesh_base64 is not None:
            return base64.b64decode(self.mesh_base64)
        return None


# =============================================================================
# TRELLIS CLIENT
# =============================================================================


class TrellisMeshGenerator:
    """Generate 3D meshes using Microsoft Trellis."""

    def __init__(
        self,
        server_url: str | None = None,
        default_texture_resolution: int = 1024,
    ):
        self.server_url = server_url or "http://localhost:18001"
        self.default_texture_resolution = default_texture_resolution
        self._is_available: bool | None = None

    async def generate(
        self,
        image: Image.Image | Path | str,
        output_format: MeshFormat = MeshFormat.GLB,
        texture_resolution: int | None = None,
    ) -> MeshResult:
        """
        Generate mesh from concept image using Trellis.

        Args:
            image: Input concept image
            output_format: Desired output format
            texture_resolution: Texture resolution (default 1024)

        Returns:
            MeshResult with generated mesh
        """
        start_time = time.time()

        texture_resolution = texture_resolution or self.default_texture_resolution

        # Load and encode image
        if isinstance(image, (str, Path)):
            image = Image.open(image)

        # Convert to base64
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        image_b64 = base64.b64encode(buffer.getvalue()).decode()

        try:
            async with httpx.AsyncClient(timeout=300) as client:
                response = await client.post(
                    f"{self.server_url}/generate",
                    json={
                        "image_base64": image_b64,
                        "output_format": output_format.value,
                        "texture_resolution": texture_resolution,
                    },
                )

                if response.status_code != 200:
                    error_msg = f"Trellis server error: {response.status_code}"
                    try:
                        error_data = response.json()
                        error_msg = error_data.get("detail", error_msg)
                    except Exception:
                        pass

                    return MeshResult(
                        success=False,
                        backend_used=MeshBackend.TRELLIS,
                        error=error_msg,
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                data = response.json()
                mesh_b64 = data["mesh_base64"]
                mesh_data = base64.b64decode(mesh_b64)

                return MeshResult(
                    success=True,
                    mesh_data=mesh_data,
                    mesh_base64=mesh_b64,
                    format=output_format,
                    backend_used=MeshBackend.TRELLIS,
                    vertex_count=data.get("vertices", 0),
                    face_count=data.get("faces", 0),
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    metadata={
                        "texture_resolution": texture_resolution,
                    },
                )

        except httpx.TimeoutException:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.TRELLIS,
                error="Trellis request timed out (mesh generation can take 30-60s)",
                generation_time_ms=int((time.time() - start_time) * 1000),
            )
        except Exception as e:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.TRELLIS,
                error=str(e),
                generation_time_ms=int((time.time() - start_time) * 1000),
            )

    async def check_health(self) -> bool:
        """Check if Trellis server is healthy."""
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(f"{self.server_url}/health")
                if response.status_code == 200:
                    data = response.json()
                    return data.get("status") == "healthy"
                return False
        except Exception:
            return False

    async def is_available(self) -> bool:
        """Check if Trellis backend is available."""
        if self._is_available is None:
            self._is_available = await self.check_health()
        return self._is_available


# =============================================================================
# TRIPOSR CLIENT
# =============================================================================


class TripoSRMeshGenerator:
    """Generate 3D meshes using TripoSR (fast fallback)."""

    def __init__(
        self,
        server_url: str | None = None,
        default_resolution: int = 256,
        default_foreground_ratio: float = 0.85,
    ):
        self.server_url = server_url or "http://localhost:18002"
        self.default_resolution = default_resolution
        self.default_foreground_ratio = default_foreground_ratio
        self._is_available: bool | None = None

    async def generate(
        self,
        image: Image.Image | Path | str,
        output_format: MeshFormat = MeshFormat.GLB,
        resolution: int | None = None,
        foreground_ratio: float | None = None,
    ) -> MeshResult:
        """
        Generate mesh from concept image using TripoSR.

        Args:
            image: Input concept image
            output_format: Desired output format
            resolution: Marching cubes resolution (default 256)
            foreground_ratio: Foreground crop ratio (default 0.85)

        Returns:
            MeshResult with generated mesh
        """
        start_time = time.time()

        resolution = resolution or self.default_resolution
        foreground_ratio = foreground_ratio or self.default_foreground_ratio

        # Load and encode image
        if isinstance(image, (str, Path)):
            image = Image.open(image)

        # Convert to base64
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        image_b64 = base64.b64encode(buffer.getvalue()).decode()

        try:
            async with httpx.AsyncClient(timeout=120) as client:
                response = await client.post(
                    f"{self.server_url}/generate",
                    json={
                        "image_base64": image_b64,
                        "output_format": output_format.value,
                        "resolution": resolution,
                        "foreground_ratio": foreground_ratio,
                    },
                )

                if response.status_code != 200:
                    error_msg = f"TripoSR server error: {response.status_code}"
                    try:
                        error_data = response.json()
                        error_msg = error_data.get("detail", error_msg)
                    except Exception:
                        pass

                    return MeshResult(
                        success=False,
                        backend_used=MeshBackend.TRIPOSR,
                        error=error_msg,
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                data = response.json()
                mesh_b64 = data["mesh_base64"]
                mesh_data = base64.b64decode(mesh_b64)

                return MeshResult(
                    success=True,
                    mesh_data=mesh_data,
                    mesh_base64=mesh_b64,
                    format=output_format,
                    backend_used=MeshBackend.TRIPOSR,
                    vertex_count=data.get("vertices", 0),
                    face_count=data.get("faces", 0),
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    metadata={
                        "resolution": resolution,
                        "foreground_ratio": foreground_ratio,
                    },
                )

        except httpx.TimeoutException:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.TRIPOSR,
                error="TripoSR request timed out",
                generation_time_ms=int((time.time() - start_time) * 1000),
            )
        except Exception as e:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.TRIPOSR,
                error=str(e),
                generation_time_ms=int((time.time() - start_time) * 1000),
            )

    async def check_health(self) -> bool:
        """Check if TripoSR server is healthy."""
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(f"{self.server_url}/health")
                if response.status_code == 200:
                    data = response.json()
                    return data.get("status") == "healthy"
                return False
        except Exception:
            return False

    async def is_available(self) -> bool:
        """Check if TripoSR backend is available."""
        if self._is_available is None:
            self._is_available = await self.check_health()
        return self._is_available


# =============================================================================
# FAL.AI TRELLIS CLIENT (MANAGED API)
# =============================================================================


class FalTrellisMeshGenerator:
    """
    Generate 3D meshes using Trellis via fal.ai API.

    This is a managed API that doesn't require running your own servers.
    Requires FAL_KEY environment variable.

    fal.ai pricing: ~$0.10-0.20 per generation (as of 2025)
    """

    FAL_TRELLIS_MODEL = "fal-ai/trellis"

    def __init__(self, api_key: str | None = None):
        import os

        self.api_key = api_key or os.environ.get("FAL_KEY")
        self._is_available: bool | None = None

    async def generate(
        self,
        image: Image.Image | Path | str,
        output_format: MeshFormat = MeshFormat.GLB,
        texture_size: int = 1024,
        geometry_resolution: int = 256,
        sparse_structure_steps: int = 12,
        slat_steps: int = 12,
    ) -> MeshResult:
        """
        Generate 3D mesh from image using fal.ai Trellis.

        Args:
            image: Input image (PIL Image, path, or URL)
            output_format: Output mesh format
            texture_size: Texture resolution (512-2048)
            geometry_resolution: Geometry detail level
            sparse_structure_steps: Diffusion steps for structure
            slat_steps: Diffusion steps for latents

        Returns:
            MeshResult with generated mesh data
        """
        if not self.api_key:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.FAL_TRELLIS,
                error="FAL_KEY not set. Get one at https://fal.ai/dashboard/keys",
            )

        start_time = time.time()

        try:
            # Convert image to base64 data URL
            if isinstance(image, (str, Path)):
                path = Path(image)
                if path.exists():
                    image = Image.open(path)
                else:
                    # Assume it's a URL
                    image_url = str(image)
            else:
                image_url = None

            if image_url is None:
                # Convert PIL image to data URL
                buffer = io.BytesIO()
                image.save(buffer, format="PNG")
                image_b64 = base64.b64encode(buffer.getvalue()).decode()
                image_url = f"data:image/png;base64,{image_b64}"

            # Call fal.ai API
            async with httpx.AsyncClient(timeout=180) as client:
                response = await client.post(
                    f"https://fal.run/{self.FAL_TRELLIS_MODEL}",
                    headers={
                        "Authorization": f"Key {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "image_url": image_url,
                        "ss_sampling_steps": sparse_structure_steps,
                        "slat_sampling_steps": slat_steps,
                        "mesh_simplify": 0.95,  # Simplify to 95%
                        "texture_size": texture_size,
                    },
                )

                if response.status_code != 200:
                    error_msg = f"fal.ai error: {response.status_code}"
                    try:
                        error_data = response.json()
                        error_msg = error_data.get("detail", error_msg)
                    except Exception:
                        error_msg = f"{error_msg} - {response.text[:200]}"

                    return MeshResult(
                        success=False,
                        backend_used=MeshBackend.FAL_TRELLIS,
                        error=error_msg,
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                data = response.json()

                # fal.ai returns URLs for the outputs
                glb_url = data.get("model_mesh", {}).get("url")
                if not glb_url:
                    return MeshResult(
                        success=False,
                        backend_used=MeshBackend.FAL_TRELLIS,
                        error="No mesh URL in response",
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                # Download the mesh
                mesh_response = await client.get(glb_url)
                if mesh_response.status_code != 200:
                    return MeshResult(
                        success=False,
                        backend_used=MeshBackend.FAL_TRELLIS,
                        error=f"Failed to download mesh: {mesh_response.status_code}",
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                mesh_data = mesh_response.content

                return MeshResult(
                    success=True,
                    mesh_data=mesh_data,
                    format=MeshFormat.GLB,  # fal.ai returns GLB
                    backend_used=MeshBackend.FAL_TRELLIS,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    metadata={
                        "texture_size": texture_size,
                        "glb_url": glb_url,
                        "source": "fal.ai",
                    },
                )

        except httpx.TimeoutException:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.FAL_TRELLIS,
                error="fal.ai request timed out (mesh generation can take 30-60s)",
                generation_time_ms=int((time.time() - start_time) * 1000),
            )
        except Exception as e:
            return MeshResult(
                success=False,
                backend_used=MeshBackend.FAL_TRELLIS,
                error=str(e),
                generation_time_ms=int((time.time() - start_time) * 1000),
            )

    async def is_available(self) -> bool:
        """Check if fal.ai Trellis is available (has API key)."""
        if self._is_available is None:
            self._is_available = bool(self.api_key)
        return self._is_available


# =============================================================================
# UNIFIED MESH GENERATOR
# =============================================================================


class MeshGenerator:
    """
    Unified mesh generator supporting multiple backends.

    Automatically selects the best available backend or uses a specific one.
    """

    def __init__(
        self,
        trellis_url: str | None = None,
        triposr_url: str | None = None,
        fal_api_key: str | None = None,
        cache_dir: Path | None = None,
    ):
        # Initialize backends
        self._trellis = TrellisMeshGenerator(server_url=trellis_url)
        self._triposr = TripoSRMeshGenerator(server_url=triposr_url)
        self._fal_trellis = FalTrellisMeshGenerator(api_key=fal_api_key)

        # Cache
        self.cache_dir = cache_dir or Path("./mesh_cache")
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    async def generate(
        self,
        image: Image.Image | Path | str,
        backend: MeshBackend = MeshBackend.AUTO,
        output_format: MeshFormat = MeshFormat.GLB,
        use_cache: bool = True,
        **kwargs: Any,
    ) -> MeshResult:
        """
        Generate a 3D mesh from a concept image.

        Args:
            image: Input concept image
            backend: Which backend to use (AUTO, TRELLIS, or TRIPOSR)
            output_format: Output mesh format
            use_cache: Whether to use cached results
            **kwargs: Backend-specific parameters

        Returns:
            MeshResult with the generated mesh
        """
        # Load image if needed
        if isinstance(image, (str, Path)):
            image = Image.open(image)

        # Check cache
        if use_cache:
            cached = self._get_cached(image, backend, output_format)
            if cached is not None:
                logger.info("Using cached mesh")
                return cached

        # Select backend
        if backend == MeshBackend.AUTO:
            backend = await self._select_backend()

        # Filter out MeshGenerator-level params that shouldn't be passed to backends
        backend_kwargs = {k: v for k, v in kwargs.items() if k not in ("quality",)}

        # Generate
        result: MeshResult

        if backend == MeshBackend.FAL_TRELLIS:
            result = await self._fal_trellis.generate(
                image, output_format=output_format, **backend_kwargs
            )

        elif backend == MeshBackend.TRELLIS:
            result = await self._trellis.generate(
                image, output_format=output_format, **backend_kwargs
            )
            # Fall back to fal.ai or TripoSR if Trellis fails
            if not result.success:
                if await self._fal_trellis.is_available():
                    logger.warning("Trellis failed, falling back to fal.ai Trellis")
                    result = await self._fal_trellis.generate(image, output_format=output_format)
                else:
                    logger.warning("Trellis failed, falling back to TripoSR")
                    result = await self._triposr.generate(image, output_format=output_format)

        elif backend == MeshBackend.TRIPOSR:
            result = await self._triposr.generate(
                image, output_format=output_format, **backend_kwargs
            )

        else:
            return MeshResult(
                success=False,
                error=f"Unknown backend: {backend}",
            )

        # Cache successful results
        if result.success and use_cache:
            self._save_to_cache(image, backend, output_format, result)

        return result

    async def _select_backend(self) -> MeshBackend:
        """Select the best available backend."""
        # Prefer fal.ai Trellis (managed API, no servers needed)
        if await self._fal_trellis.is_available():
            return MeshBackend.FAL_TRELLIS

        # Then self-hosted Trellis for quality
        if await self._trellis.is_available():
            return MeshBackend.TRELLIS

        # Fall back to TripoSR
        if await self._triposr.is_available():
            return MeshBackend.TRIPOSR

        # Default to fal.ai (will fail with helpful error if no API key)
        return MeshBackend.FAL_TRELLIS

    def _hash_image(self, image: Image.Image) -> str:
        """Generate hash for image caching."""
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return hashlib.sha256(buffer.getvalue()).hexdigest()[:16]

    def _get_cached(
        self,
        image: Image.Image,
        backend: MeshBackend,
        output_format: MeshFormat,
    ) -> MeshResult | None:
        """Get cached result if available."""
        image_hash = self._hash_image(image)
        cache_path = self.cache_dir / f"{image_hash}.{output_format.value}"

        if cache_path.exists():
            try:
                mesh_data = cache_path.read_bytes()
                return MeshResult(
                    success=True,
                    mesh_data=mesh_data,
                    format=output_format,
                    backend_used=backend,
                    metadata={"cached": True},
                )
            except Exception:
                pass

        return None

    def _save_to_cache(
        self,
        image: Image.Image,
        backend: MeshBackend,
        output_format: MeshFormat,
        result: MeshResult,
    ) -> None:
        """Save result to cache."""
        mesh_data = result.get_bytes()
        if mesh_data is None:
            return

        image_hash = self._hash_image(image)
        cache_path = self.cache_dir / f"{image_hash}.{output_format.value}"

        try:
            cache_path.write_bytes(mesh_data)
        except Exception as e:
            logger.warning("Failed to save to cache", error=str(e))

    async def get_status(self) -> dict[str, Any]:
        """Get status of all backends."""
        return {
            "trellis": {
                "available": await self._trellis.is_available(),
                "url": self._trellis.server_url,
            },
            "triposr": {
                "available": await self._triposr.is_available(),
                "url": self._triposr.server_url,
            },
        }


# =============================================================================
# CONVENIENCE FUNCTIONS
# =============================================================================


async def generate_mesh(
    image: Image.Image | Path | str,
    backend: MeshBackend = MeshBackend.AUTO,
    output_format: MeshFormat = MeshFormat.GLB,
    **kwargs: Any,
) -> MeshResult:
    """
    Generate a 3D mesh from a concept image.

    Convenience function for one-off generations.
    """
    generator = MeshGenerator()
    return await generator.generate(
        image,
        backend=backend,
        output_format=output_format,
        **kwargs,
    )


async def image_to_mesh(
    image_path: Path | str,
    output_path: Path | str,
    backend: MeshBackend = MeshBackend.AUTO,
) -> bool:
    """
    Convert an image to a 3D mesh file.

    Args:
        image_path: Path to input image
        output_path: Path for output mesh
        backend: Mesh generation backend

    Returns:
        True if successful
    """
    output_path = Path(output_path)

    # Determine format from extension
    ext = output_path.suffix.lower().lstrip(".")
    try:
        output_format = MeshFormat(ext)
    except ValueError:
        output_format = MeshFormat.GLB

    result = await generate_mesh(
        image_path,
        backend=backend,
        output_format=output_format,
    )

    if result.success:
        result.save(output_path)
        return True

    logger.error("Mesh generation failed", error=result.error)
    return False
