"""
Moodboard Generation Orchestrator

Generates reference images for moodboards using:
- Text-to-image (SDXL/Flux) for theme-based generation
- IP-Adapter for style-consistent variations
- CLIP for similarity filtering

Usage:
    generator = MoodboardGenerator(moodboard_manager, comfy_endpoint="http://localhost:8188")

    # Generate from theme description
    result = generator.generate(GenerationRequest(
        mode=GenerationMode.FROM_TEXT,
        theme=theme,
        role="mood",
        count=4,
    ))

    # Generate variations of existing image
    result = generator.generate_variations(source_image, theme, count=4)

    # Explore contrasting styles
    result = generator.explore_contrasts(theme, count=4)
"""

from __future__ import annotations

import logging
import time
import uuid
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    from .moodboard import CLIPEmbedder, MoodboardManager
    from .theme import ThemeConfig

logger = logging.getLogger(__name__)


class GenerationMode(Enum):
    """Generation strategy."""

    FROM_TEXT = "from_text"  # Pure text-to-image from theme description
    SIMILAR = "similar"  # Style-consistent with reference image(s)
    CONTRAST = "contrast"  # Deliberate style departure
    INTERPOLATE = "interpolate"  # Blend between two references


@dataclass
class GenerationRequest:
    """Request for moodboard image generation."""

    mode: GenerationMode
    theme: ThemeConfig
    role: str  # color, material, shape, lighting, mood
    count: int = 4
    reference_images: list[Path] = field(default_factory=list)
    strength: float = 0.7  # For IP-Adapter modes (0-1)
    seed: int | None = None
    negative_prompt: str = ""
    width: int = 1024
    height: int = 1024
    steps: int = 30
    cfg_scale: float = 7.5


@dataclass
class GeneratedImage:
    """A single generated image with metadata."""

    path: Path
    embedding: np.ndarray | None = None
    similarity_score: float = 0.0
    generation_time: float = 0.0
    prompt: str = ""
    seed: int = 0


@dataclass
class GenerationResult:
    """Result of generation request."""

    request_id: str
    images: list[GeneratedImage]
    total_time: float
    metadata: dict[str, Any]

    @property
    def paths(self) -> list[Path]:
        """Get all image paths."""
        return [img.path for img in self.images]

    @property
    def top_image(self) -> GeneratedImage | None:
        """Get highest scoring image."""
        if not self.images:
            return None
        return max(self.images, key=lambda i: i.similarity_score)


class MoodboardGenerator:
    """Orchestrates moodboard image generation."""

    # Role-specific prompt templates
    ROLE_TEMPLATES = {
        "color": "color palette study, {temperature} tones, color harmony, {palette}",
        "material": "material texture study, surface detail, close-up, {materials}",
        "shape": "form study, {shape_desc}, silhouette, composition",
        "lighting": "lighting study, {temperature} light, atmospheric, dramatic",
        "mood": "atmospheric mood piece, {tagline}, evocative, cinematic",
    }

    def __init__(
        self,
        moodboard_manager: MoodboardManager | None = None,
        clip_embedder: CLIPEmbedder | None = None,
        comfy_endpoint: str = "http://localhost:8188",
        output_dir: Path | None = None,
    ) -> None:
        """
        Initialize the moodboard generator.

        Args:
            moodboard_manager: Optional manager for accessing current moodboard
            clip_embedder: Optional CLIP embedder for similarity scoring
            comfy_endpoint: ComfyUI API endpoint
            output_dir: Directory to save generated images
        """
        self.moodboard = moodboard_manager
        self.clip = clip_embedder
        self.comfy_endpoint = comfy_endpoint
        self.output_dir = output_dir or Path(".cyntra/generated_refs")
        self.output_dir.mkdir(parents=True, exist_ok=True)

        # Cache moodboard embeddings for scoring
        self._moodboard_embeddings: list[np.ndarray] | None = None

    def generate(self, request: GenerationRequest) -> GenerationResult:
        """
        Generate moodboard images based on request.

        Args:
            request: Generation parameters

        Returns:
            GenerationResult with generated images and metadata
        """
        start_time = time.time()
        request_id = str(uuid.uuid4())[:8]

        logger.info(
            f"Starting generation {request_id}: mode={request.mode.value}, "
            f"role={request.role}, count={request.count}"
        )

        # Build prompt from theme
        prompt = self._build_prompt(request)

        # Generate images
        images = self._generate_images(request, prompt, request_id)

        # Compute embeddings and score against moodboard
        if self.clip:
            for img in images:
                try:
                    img.embedding = self.clip.embed_image(img.path)
                    img.similarity_score = self._score_against_moodboard(img.embedding)
                except Exception as e:
                    logger.warning(f"Failed to embed {img.path}: {e}")

        # Filter based on mode
        if request.mode == GenerationMode.SIMILAR and len(images) > 1:
            images = self._filter_by_similarity(images, keep_high=True, top_k=request.count // 2)
        elif request.mode == GenerationMode.CONTRAST and len(images) > 1:
            images = self._filter_by_similarity(images, keep_high=False, top_k=request.count // 2)

        total_time = time.time() - start_time

        result = GenerationResult(
            request_id=request_id,
            images=images,
            total_time=total_time,
            metadata={
                "mode": request.mode.value,
                "theme_id": request.theme.theme_id,
                "role": request.role,
                "prompt": prompt,
                "negative_prompt": request.negative_prompt,
            },
        )

        logger.info(
            f"Generation {request_id} complete: {len(images)} images in {total_time:.1f}s"
        )

        return result

    def _build_prompt(self, request: GenerationRequest) -> str:
        """Build generation prompt from theme and role."""
        theme = request.theme

        # Get theme properties
        theme_name = getattr(theme, "name", "Theme")
        tagline = getattr(theme, "tagline", "")

        # Get palette info
        try:
            palette = theme.palette
            if hasattr(palette, "dominant"):
                dominant = palette.dominant.name if hasattr(palette.dominant, "name") else "dominant"
                accent = palette.accent.name if hasattr(palette.accent, "name") else "accent"
                temperature = getattr(palette, "temperature", "neutral")
            else:
                dominant, accent, temperature = "dominant", "accent", "neutral"
            palette_desc = f"{dominant} and {accent} colors"
        except (AttributeError, TypeError):
            palette_desc = "harmonious colors"
            temperature = "neutral"

        # Get shape language info
        try:
            shape = theme.shape_language
            softness = getattr(shape, "geometry_softness", 0.5)
            shape_desc = "organic curves" if softness > 0.5 else "geometric forms"
        except (AttributeError, TypeError):
            shape_desc = "balanced forms"

        # Get materials info
        try:
            materials = theme.materials
            if materials and hasattr(materials[0], "category"):
                materials_desc = ", ".join(m.category for m in materials[:3])
            else:
                materials_desc = "mixed materials"
        except (AttributeError, TypeError, IndexError):
            materials_desc = "mixed materials"

        # Start with theme style
        base = f"{theme_name} style, {tagline}" if tagline else f"{theme_name} style"

        # Add role-specific terms
        role_template = self.ROLE_TEMPLATES.get(request.role, "{tagline}")
        role_part = role_template.format(
            temperature=temperature,
            palette=palette_desc,
            materials=materials_desc,
            shape_desc=shape_desc,
            tagline=tagline or "atmospheric",
        )

        # Combine parts
        prompt = f"{base}, {role_part}"

        # Add quality terms
        prompt += ", high quality, professional, detailed, concept art"

        # Clean up
        prompt = " ".join(prompt.split())

        return prompt

    def _generate_images(
        self,
        request: GenerationRequest,
        prompt: str,
        request_id: str,
    ) -> list[GeneratedImage]:
        """Generate images using the appropriate workflow."""
        images: list[GeneratedImage] = []

        # Select workflow based on mode
        if request.mode == GenerationMode.FROM_TEXT:
            workflow = self._create_txt2img_workflow(request, prompt)
        elif request.mode in (GenerationMode.SIMILAR, GenerationMode.INTERPOLATE):
            workflow = self._create_ip_adapter_workflow(request, prompt)
        elif request.mode == GenerationMode.CONTRAST:
            workflow = self._create_contrast_workflow(request, prompt)
        else:
            workflow = self._create_txt2img_workflow(request, prompt)

        # Generate each image
        for i in range(request.count):
            seed = (request.seed or int(time.time())) + i

            try:
                start = time.time()
                image_data = self._execute_workflow(workflow, seed)
                gen_time = time.time() - start

                # Save image
                image_path = self.output_dir / f"{request_id}_{i}.png"
                image_path.write_bytes(image_data)

                images.append(GeneratedImage(
                    path=image_path,
                    generation_time=gen_time,
                    prompt=prompt,
                    seed=seed,
                ))

                logger.debug(f"Generated image {i+1}/{request.count}: {image_path}")

            except Exception as e:
                logger.error(f"Generation failed for {request_id}_{i}: {e}")

        return images

    def _create_txt2img_workflow(
        self,
        request: GenerationRequest,
        prompt: str,
    ) -> dict[str, Any]:
        """Create text-to-image workflow."""
        return {
            "workflow_type": "txt2img",
            "prompt": prompt,
            "negative_prompt": request.negative_prompt or "blurry, low quality, watermark",
            "width": request.width,
            "height": request.height,
            "steps": request.steps,
            "cfg_scale": request.cfg_scale,
            "model": "sdxl_base",
        }

    def _create_ip_adapter_workflow(
        self,
        request: GenerationRequest,
        prompt: str,
    ) -> dict[str, Any]:
        """Create IP-Adapter workflow for style transfer."""
        if not request.reference_images:
            logger.warning("No reference images for IP-Adapter, falling back to txt2img")
            return self._create_txt2img_workflow(request, prompt)

        return {
            "workflow_type": "ip_adapter",
            "prompt": prompt,
            "negative_prompt": request.negative_prompt or "blurry, low quality",
            "reference_images": [str(p) for p in request.reference_images],
            "ip_adapter_strength": request.strength,
            "width": request.width,
            "height": request.height,
            "steps": request.steps,
            "cfg_scale": request.cfg_scale,
        }

    def _create_contrast_workflow(
        self,
        request: GenerationRequest,
        prompt: str,
    ) -> dict[str, Any]:
        """Create workflow that generates contrasting styles."""
        if not request.reference_images:
            # Without references, just use txt2img with modified prompt
            contrast_prompt = f"different style than typical, {prompt}"
            return self._create_txt2img_workflow(
                GenerationRequest(
                    mode=GenerationMode.FROM_TEXT,
                    theme=request.theme,
                    role=request.role,
                    count=request.count,
                    negative_prompt=request.negative_prompt,
                    width=request.width,
                    height=request.height,
                    steps=request.steps,
                    cfg_scale=request.cfg_scale,
                ),
                contrast_prompt,
            )

        # Use negative IP-Adapter influence
        workflow = self._create_ip_adapter_workflow(request, prompt)
        workflow["ip_adapter_strength"] = -request.strength
        return workflow

    def _execute_workflow(
        self,
        workflow: dict[str, Any],
        seed: int,
    ) -> bytes:
        """Execute workflow via ComfyUI API."""
        import requests

        workflow["seed"] = seed

        try:
            response = requests.post(
                f"{self.comfy_endpoint}/api/generate",
                json=workflow,
                timeout=120,
            )
            response.raise_for_status()
            return response.content

        except requests.exceptions.ConnectionError:
            logger.warning("ComfyUI not available, returning placeholder")
            return self._generate_placeholder_image(workflow)

        except Exception as e:
            logger.error(f"Workflow execution failed: {e}")
            raise

    def _generate_placeholder_image(self, workflow: dict[str, Any]) -> bytes:
        """Generate a placeholder image when ComfyUI is unavailable."""
        import io

        from PIL import Image

        # Create a simple colored placeholder
        width = workflow.get("width", 512)
        height = workflow.get("height", 512)

        # Use a theme-related color if possible
        color = (100, 100, 150)  # Default blue-gray

        img = Image.new("RGB", (width, height), color)

        # Add noise for variety
        arr = np.array(img)
        noise = np.random.randint(-20, 20, arr.shape)
        arr = np.clip(arr + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)

        # Save to bytes
        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        return buffer.getvalue()

    def _score_against_moodboard(self, embedding: np.ndarray) -> float:
        """Score an embedding against the current moodboard."""
        moodboard_embeddings = self._get_moodboard_embeddings()

        if not moodboard_embeddings:
            return 0.0

        # Compute cosine similarity to each moodboard image
        similarities = []
        emb_norm = np.linalg.norm(embedding)

        for mb_emb in moodboard_embeddings:
            mb_norm = np.linalg.norm(mb_emb)
            if emb_norm > 0 and mb_norm > 0:
                sim = np.dot(embedding, mb_emb) / (emb_norm * mb_norm)
                similarities.append(float(sim))

        if not similarities:
            return 0.0

        # Return mean similarity
        return sum(similarities) / len(similarities)

    def _get_moodboard_embeddings(self) -> list[np.ndarray]:
        """Get embeddings for current moodboard images."""
        if self._moodboard_embeddings is not None:
            return self._moodboard_embeddings

        if not self.moodboard or not self.moodboard.current or not self.clip:
            return []

        embeddings = []
        for img in self.moodboard.current.images[:10]:  # Limit to 10 images
            try:
                path = Path(img.url) if hasattr(img, "url") else Path(img)
                if path.exists():
                    emb = self.clip.embed_image(path)
                    embeddings.append(emb)
            except Exception as e:
                logger.warning(f"Failed to embed moodboard image: {e}")

        self._moodboard_embeddings = embeddings
        return embeddings

    def _filter_by_similarity(
        self,
        images: list[GeneratedImage],
        keep_high: bool,
        top_k: int,
    ) -> list[GeneratedImage]:
        """Filter images by similarity score."""
        if len(images) <= top_k:
            return images

        # Sort by similarity
        sorted_images = sorted(
            images,
            key=lambda i: i.similarity_score,
            reverse=keep_high,
        )

        return sorted_images[:top_k]

    def generate_variations(
        self,
        source_image: Path,
        theme: ThemeConfig,
        count: int = 4,
        strength: float = 0.6,
    ) -> GenerationResult:
        """
        Generate style-consistent variations of an image.

        Args:
            source_image: Image to create variations of
            theme: Theme for prompt construction
            count: Number of variations to generate
            strength: How much to follow the reference (0-1)

        Returns:
            GenerationResult with variations
        """
        return self.generate(GenerationRequest(
            mode=GenerationMode.SIMILAR,
            theme=theme,
            role="mood",
            count=count,
            reference_images=[source_image],
            strength=strength,
        ))

    def explore_contrasts(
        self,
        theme: ThemeConfig,
        count: int = 4,
    ) -> GenerationResult:
        """
        Generate images that contrast with current moodboard.

        Args:
            theme: Theme for prompt construction
            count: Number of contrasts to generate

        Returns:
            GenerationResult with contrasting images
        """
        # Use current moodboard images as negative reference
        refs: list[Path] = []
        if self.moodboard and self.moodboard.current:
            for img in self.moodboard.current.images[:3]:
                path = Path(img.url) if hasattr(img, "url") else Path(img)
                if path.exists():
                    refs.append(path)

        mode = GenerationMode.CONTRAST if refs else GenerationMode.FROM_TEXT

        return self.generate(GenerationRequest(
            mode=mode,
            theme=theme,
            role="mood",
            count=count,
            reference_images=refs,
            strength=0.5,
        ))

    def clear_cache(self) -> None:
        """Clear cached embeddings."""
        self._moodboard_embeddings = None


@dataclass
class MoodboardGenerationBatch:
    """Batch of generation requests."""

    requests: list[GenerationRequest]
    results: list[GenerationResult] = field(default_factory=list)

    @property
    def total_images(self) -> int:
        """Get total number of images generated."""
        return sum(len(r.images) for r in self.results)


class MoodboardGenerationPipeline:
    """Pipeline for multi-stage moodboard generation."""

    def __init__(self, generator: MoodboardGenerator) -> None:
        """
        Initialize the pipeline.

        Args:
            generator: MoodboardGenerator instance
        """
        self.generator = generator

    def explore_theme(
        self,
        theme: ThemeConfig,
        images_per_role: int = 2,
    ) -> MoodboardGenerationBatch:
        """
        Generate exploration images across all roles.

        Args:
            theme: Theme to explore
            images_per_role: Number of images per role

        Returns:
            Batch with results for each role
        """
        roles = ["color", "material", "shape", "lighting", "mood"]

        batch = MoodboardGenerationBatch(requests=[])

        for role in roles:
            request = GenerationRequest(
                mode=GenerationMode.FROM_TEXT,
                theme=theme,
                role=role,
                count=images_per_role,
            )
            batch.requests.append(request)

            result = self.generator.generate(request)
            batch.results.append(result)

            logger.info(f"Generated {len(result.images)} images for role: {role}")

        return batch

    def refine_with_references(
        self,
        theme: ThemeConfig,
        reference_images: list[Path],
        count: int = 4,
    ) -> GenerationResult:
        """
        Generate refined images using style references.

        Args:
            theme: Theme for prompt construction
            reference_images: Images to use as style reference
            count: Number of images to generate

        Returns:
            GenerationResult with refined images
        """
        return self.generator.generate(GenerationRequest(
            mode=GenerationMode.SIMILAR,
            theme=theme,
            role="mood",
            count=count,
            reference_images=reference_images,
            strength=0.7,
        ))
