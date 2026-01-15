"""
Concept Generator - Generate concept art for realm assets.

Supports multiple backends:
- OpenAI DALL-E 3: High quality, fast, no GPU needed
- Self-hosted SDXL: Cost-effective, customizable, batch capable

Usage:
    from cyntra.fab.concept_generator import ConceptGenerator, Backend

    generator = ConceptGenerator()

    # Auto-select best available backend
    result = await generator.generate(
        prompt="mystical crystal spire tower",
        style="fantasy game asset",
    )

    # Force specific backend
    result = await generator.generate(
        prompt="cute robot companion",
        backend=Backend.OPENAI,
    )
"""

from __future__ import annotations

import base64
import hashlib
import io
import os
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


class Backend(Enum):
    """Concept generation backend."""

    AUTO = "auto"  # Automatically select best available
    OPENAI = "openai"  # OpenAI DALL-E 3
    SDXL = "sdxl"  # Self-hosted SDXL on RunPod


@dataclass
class ConceptResult:
    """Result of concept generation."""

    success: bool
    image: Image.Image | None = None
    image_base64: str | None = None
    backend_used: Backend | None = None
    seed: int | None = None
    prompt_used: str | None = None
    generation_time_ms: int = 0
    error: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def save(self, path: Path | str) -> None:
        """Save the image to a file."""
        if self.image is not None:
            self.image.save(str(path))
        elif self.image_base64 is not None:
            img_data = base64.b64decode(self.image_base64)
            Path(path).write_bytes(img_data)


# =============================================================================
# PROMPT TEMPLATES
# =============================================================================


STRUCTURE_PROMPT_TEMPLATE = """Low-poly stylized 3D {structure_type} for fantasy game environment.
Style: {style_description}
Theme: {tags}
Characteristics: {name}

Requirements:
- Clean geometric shapes with stylized proportions
- Suitable for real-time game rendering
- Emissive glow areas for magical effects
- Isometric 3/4 view angle
- Simple white/gray background
- Professional game concept art quality
- Single isolated object, no environment"""

COMPANION_PROMPT_TEMPLATE = """Low-poly stylized 3D {form_description} game companion character.
Agent type: {agent_type} AI assistant
Personality: {personality_description}

Requirements:
- Cute, approachable design
- Clean topology suitable for animation
- Distinct recognizable silhouette
- Emissive areas for glow effects
- Mobile game aesthetic
- Isometric 3/4 view
- Simple white/gray background
- Single character, no environment"""

TERRAIN_PROMPT_TEMPLATE = """Low-poly stylized 3D {feature_description} for fantasy game environment.
Style: {terrain_style}

Requirements:
- Modular design for tiling and arrangement
- Clean topology
- Stylized, not realistic
- Game-ready optimization
- Floating realm aesthetic
- Isometric 3/4 view
- Simple white/gray background
- Single isolated element"""


STYLE_DESCRIPTIONS = {
    "dark": "dark gothic ominous shadowy mysterious",
    "light": "luminous pristine radiant ethereal glowing",
    "mystical": "magical arcane enchanted mystical fantasy",
    "technical": "mechanical precise geometric technological futuristic",
    "organic": "living growing natural organic flowing",
    "abstract": "surreal impossible dreamlike abstract artistic",
}

STRUCTURE_DESCRIPTIONS = {
    "spire": "tall architectural tower monument spire",
    "garden": "organic crystalline garden with glowing plants",
    "crystal": "prismatic crystal formation cluster",
    "beacon": "signal light tower beacon antenna",
    "monument": "commemorative sculpture achievement marker monument",
    "nexus": "central hub energy core nexus sphere",
    "portal": "dimensional gateway swirling vortex portal",
    "archive": "knowledge repository library archive structure",
}

COMPANION_FORM_DESCRIPTIONS = {
    "sprite": "small floating magical orb wisp fairy light spirit",
    "creature": "cute fantasy creature magical pet small animal companion",
    "construct": "small robot mechanical helper drone assistant",
    "elemental": "energy being elemental spirit pure energy form",
}

PERSONALITY_DESCRIPTIONS = {
    "diligent": "focused determined hardworking serious",
    "curious": "alert inquisitive wide-eyed exploring",
    "serene": "calm peaceful meditative tranquil",
    "playful": "bouncy energetic cheerful happy",
    "guardian": "protective watchful strong defender",
}

TERRAIN_FEATURE_DESCRIPTIONS = {
    "island": "floating island chunk rocky platform suspended landmass",
    "bridge": "magical bridge energy connection floating pathway",
    "crystal_cluster": "crystal formation gem cluster prismatic rocks",
    "ancient_pillar": "ruined column ancient monument stone pillar",
    "energy_well": "magical fountain energy source glowing pool",
    "floating_rock": "floating boulder suspended stone gravity-defying rock",
}

TERRAIN_STYLE_DESCRIPTIONS = {
    "floating_islands": "floating in void broken edges exposed rock layers",
    "crystalline": "geometric faceted crystal growths shimmering",
    "organic": "mossy overgrown living stone natural",
    "ancient_ruins": "weathered cracked vine-covered ancient",
    "digital_void": "neon edges grid patterns holographic digital",
}


# =============================================================================
# OPENAI CLIENT
# =============================================================================


class OpenAIConceptGenerator:
    """Generate concept art using OpenAI DALL-E 3."""

    def __init__(
        self,
        api_key: str | None = None,
        model: str = "dall-e-3",
        default_size: str = "1024x1024",
        default_quality: str = "standard",
    ):
        self.api_key = api_key or os.environ.get("OPENAI_API_KEY")
        self.model = model
        self.default_size = default_size
        self.default_quality = default_quality

        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not set")

    async def generate(
        self,
        prompt: str,
        size: str | None = None,
        quality: str | None = None,
        style: str = "vivid",
    ) -> ConceptResult:
        """Generate concept image using DALL-E 3."""
        start_time = time.time()

        size = size or self.default_size
        quality = quality or self.default_quality

        try:
            async with httpx.AsyncClient(timeout=120) as client:
                response = await client.post(
                    "https://api.openai.com/v1/images/generations",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": self.model,
                        "prompt": prompt,
                        "n": 1,
                        "size": size,
                        "quality": quality,
                        "style": style,
                        "response_format": "b64_json",
                    },
                )

                if response.status_code != 200:
                    error_data = response.json()
                    error_msg = error_data.get("error", {}).get("message", str(response.status_code))
                    return ConceptResult(
                        success=False,
                        backend_used=Backend.OPENAI,
                        error=f"OpenAI API error: {error_msg}",
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                data = response.json()
                image_b64 = data["data"][0]["b64_json"]
                revised_prompt = data["data"][0].get("revised_prompt", prompt)

                # Decode image
                image_data = base64.b64decode(image_b64)
                image = Image.open(io.BytesIO(image_data))

                return ConceptResult(
                    success=True,
                    image=image,
                    image_base64=image_b64,
                    backend_used=Backend.OPENAI,
                    prompt_used=revised_prompt,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    metadata={
                        "model": self.model,
                        "size": size,
                        "quality": quality,
                        "style": style,
                    },
                )

        except httpx.TimeoutException:
            return ConceptResult(
                success=False,
                backend_used=Backend.OPENAI,
                error="OpenAI request timed out",
                generation_time_ms=int((time.time() - start_time) * 1000),
            )
        except Exception as e:
            return ConceptResult(
                success=False,
                backend_used=Backend.OPENAI,
                error=str(e),
                generation_time_ms=int((time.time() - start_time) * 1000),
            )

    @property
    def is_available(self) -> bool:
        """Check if OpenAI backend is available."""
        return bool(self.api_key)


# =============================================================================
# SDXL CLIENT
# =============================================================================


class SDXLConceptGenerator:
    """Generate concept art using self-hosted SDXL on RunPod."""

    def __init__(
        self,
        server_url: str | None = None,
        default_steps: int = 30,
        default_cfg_scale: float = 7.5,
    ):
        self.server_url = server_url or "http://localhost:18000"
        self.default_steps = default_steps
        self.default_cfg_scale = default_cfg_scale
        self._is_available: bool | None = None

    async def generate(
        self,
        prompt: str,
        negative_prompt: str = "blurry, low quality, distorted, ugly, bad anatomy, watermark, signature",
        width: int = 1024,
        height: int = 1024,
        steps: int | None = None,
        cfg_scale: float | None = None,
        seed: int | None = None,
    ) -> ConceptResult:
        """Generate concept image using SDXL."""
        start_time = time.time()

        steps = steps or self.default_steps
        cfg_scale = cfg_scale or self.default_cfg_scale

        try:
            async with httpx.AsyncClient(timeout=180) as client:
                response = await client.post(
                    f"{self.server_url}/generate",
                    json={
                        "prompt": prompt,
                        "negative_prompt": negative_prompt,
                        "width": width,
                        "height": height,
                        "steps": steps,
                        "cfg_scale": cfg_scale,
                        "seed": seed,
                    },
                )

                if response.status_code != 200:
                    return ConceptResult(
                        success=False,
                        backend_used=Backend.SDXL,
                        error=f"SDXL server error: {response.status_code}",
                        generation_time_ms=int((time.time() - start_time) * 1000),
                    )

                data = response.json()
                image_b64 = data["image_base64"]
                seed_used = data.get("seed")

                # Decode image
                image_data = base64.b64decode(image_b64)
                image = Image.open(io.BytesIO(image_data))

                return ConceptResult(
                    success=True,
                    image=image,
                    image_base64=image_b64,
                    backend_used=Backend.SDXL,
                    seed=seed_used,
                    prompt_used=prompt,
                    generation_time_ms=int((time.time() - start_time) * 1000),
                    metadata={
                        "steps": steps,
                        "cfg_scale": cfg_scale,
                        "width": width,
                        "height": height,
                    },
                )

        except httpx.TimeoutException:
            return ConceptResult(
                success=False,
                backend_used=Backend.SDXL,
                error="SDXL server request timed out",
                generation_time_ms=int((time.time() - start_time) * 1000),
            )
        except Exception as e:
            return ConceptResult(
                success=False,
                backend_used=Backend.SDXL,
                error=str(e),
                generation_time_ms=int((time.time() - start_time) * 1000),
            )

    async def check_health(self) -> bool:
        """Check if SDXL server is healthy."""
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(f"{self.server_url}/health")
                return response.status_code == 200
        except Exception:
            return False

    @property
    async def is_available(self) -> bool:
        """Check if SDXL backend is available."""
        if self._is_available is None:
            self._is_available = await self.check_health()
        return self._is_available


# =============================================================================
# UNIFIED CONCEPT GENERATOR
# =============================================================================


class ConceptGenerator:
    """
    Unified concept generator supporting multiple backends.

    Automatically selects the best available backend or uses a specific one.
    """

    def __init__(
        self,
        openai_api_key: str | None = None,
        sdxl_server_url: str | None = None,
        cache_dir: Path | None = None,
    ):
        # Initialize backends
        self._openai: OpenAIConceptGenerator | None = None
        self._sdxl: SDXLConceptGenerator | None = None

        # Try to initialize OpenAI
        try:
            self._openai = OpenAIConceptGenerator(api_key=openai_api_key)
        except ValueError:
            logger.info("OpenAI backend not available (no API key)")

        # Initialize SDXL client
        self._sdxl = SDXLConceptGenerator(server_url=sdxl_server_url)

        # Cache
        self.cache_dir = cache_dir or Path("./concept_cache")
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    async def generate(
        self,
        prompt: str,
        backend: Backend = Backend.AUTO,
        use_cache: bool = True,
        **kwargs: Any,
    ) -> ConceptResult:
        """
        Generate a concept image.

        Args:
            prompt: The generation prompt
            backend: Which backend to use (AUTO, OPENAI, or SDXL)
            use_cache: Whether to use cached results
            **kwargs: Backend-specific parameters

        Returns:
            ConceptResult with the generated image
        """
        # Check cache
        if use_cache:
            cached = self._get_cached(prompt, backend)
            if cached is not None:
                logger.info("Using cached concept", prompt_hash=self._hash_prompt(prompt)[:8])
                return cached

        # Select backend
        if backend == Backend.AUTO:
            backend = await self._select_backend()

        # Generate
        result: ConceptResult

        if backend == Backend.OPENAI:
            if self._openai is None:
                return ConceptResult(
                    success=False,
                    error="OpenAI backend not configured",
                )
            result = await self._openai.generate(prompt, **kwargs)

        elif backend == Backend.SDXL:
            if self._sdxl is None:
                return ConceptResult(
                    success=False,
                    error="SDXL backend not configured",
                )
            result = await self._sdxl.generate(prompt, **kwargs)

        else:
            return ConceptResult(
                success=False,
                error=f"Unknown backend: {backend}",
            )

        # Cache successful results
        if result.success and use_cache:
            self._save_to_cache(prompt, backend, result)

        return result

    async def generate_for_structure(
        self,
        structure_type: str,
        name: str,
        tags: list[str],
        style: str,
        backend: Backend = Backend.AUTO,
        **kwargs: Any,
    ) -> ConceptResult:
        """Generate concept art for a structure."""
        style_desc = STYLE_DESCRIPTIONS.get(style, style)
        struct_desc = STRUCTURE_DESCRIPTIONS.get(structure_type, structure_type)

        prompt = STRUCTURE_PROMPT_TEMPLATE.format(
            structure_type=struct_desc,
            style_description=style_desc,
            tags=", ".join(tags[:5]) if tags else "fantasy magical",
            name=name,
        )

        return await self.generate(prompt, backend=backend, **kwargs)

    async def generate_for_companion(
        self,
        form: str,
        agent_type: str,
        personality: str,
        backend: Backend = Backend.AUTO,
        **kwargs: Any,
    ) -> ConceptResult:
        """Generate concept art for a companion."""
        form_desc = COMPANION_FORM_DESCRIPTIONS.get(form, form)
        personality_desc = PERSONALITY_DESCRIPTIONS.get(personality, personality)

        prompt = COMPANION_PROMPT_TEMPLATE.format(
            form_description=form_desc,
            agent_type=agent_type,
            personality_description=personality_desc,
        )

        return await self.generate(prompt, backend=backend, **kwargs)

    async def generate_for_terrain(
        self,
        feature_type: str,
        terrain_style: str,
        backend: Backend = Backend.AUTO,
        **kwargs: Any,
    ) -> ConceptResult:
        """Generate concept art for a terrain feature."""
        feature_desc = TERRAIN_FEATURE_DESCRIPTIONS.get(feature_type, feature_type)
        style_desc = TERRAIN_STYLE_DESCRIPTIONS.get(terrain_style, terrain_style)

        prompt = TERRAIN_PROMPT_TEMPLATE.format(
            feature_description=feature_desc,
            terrain_style=style_desc,
        )

        return await self.generate(prompt, backend=backend, **kwargs)

    async def _select_backend(self) -> Backend:
        """Select the best available backend."""
        # Prefer OpenAI for speed and quality
        if self._openai is not None and self._openai.is_available:
            return Backend.OPENAI

        # Fall back to SDXL if available
        if self._sdxl is not None and await self._sdxl.is_available:
            return Backend.SDXL

        # Default to OpenAI (will fail if not configured)
        return Backend.OPENAI

    def _hash_prompt(self, prompt: str) -> str:
        """Generate hash for prompt caching."""
        return hashlib.sha256(prompt.encode()).hexdigest()

    def _get_cached(self, prompt: str, backend: Backend) -> ConceptResult | None:
        """Get cached result if available."""
        prompt_hash = self._hash_prompt(prompt)
        cache_path = self.cache_dir / f"{prompt_hash}.png"

        if cache_path.exists():
            try:
                image = Image.open(cache_path)
                return ConceptResult(
                    success=True,
                    image=image,
                    backend_used=backend,
                    prompt_used=prompt,
                    metadata={"cached": True},
                )
            except Exception:
                pass

        return None

    def _save_to_cache(
        self, prompt: str, backend: Backend, result: ConceptResult
    ) -> None:
        """Save result to cache."""
        if result.image is None:
            return

        prompt_hash = self._hash_prompt(prompt)
        cache_path = self.cache_dir / f"{prompt_hash}.png"

        try:
            result.image.save(cache_path)
        except Exception as e:
            logger.warning("Failed to save to cache", error=str(e))


# =============================================================================
# CONVENIENCE FUNCTIONS
# =============================================================================


async def generate_concept(
    prompt: str,
    backend: Backend = Backend.AUTO,
    **kwargs: Any,
) -> ConceptResult:
    """
    Generate a concept image.

    Convenience function for one-off generations.
    """
    generator = ConceptGenerator()
    return await generator.generate(prompt, backend=backend, **kwargs)


async def generate_structure_concept(
    structure_type: str,
    name: str,
    tags: list[str],
    style: str,
    **kwargs: Any,
) -> ConceptResult:
    """Generate concept art for a structure."""
    generator = ConceptGenerator()
    return await generator.generate_for_structure(
        structure_type=structure_type,
        name=name,
        tags=tags,
        style=style,
        **kwargs,
    )


async def generate_companion_concept(
    form: str,
    agent_type: str,
    personality: str,
    **kwargs: Any,
) -> ConceptResult:
    """Generate concept art for a companion."""
    generator = ConceptGenerator()
    return await generator.generate_for_companion(
        form=form,
        agent_type=agent_type,
        personality=personality,
        **kwargs,
    )


async def generate_terrain_concept(
    feature_type: str,
    terrain_style: str,
    **kwargs: Any,
) -> ConceptResult:
    """Generate concept art for a terrain feature."""
    generator = ConceptGenerator()
    return await generator.generate_for_terrain(
        feature_type=feature_type,
        terrain_style=terrain_style,
        **kwargs,
    )
