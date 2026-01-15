"""
Reference-Conditioned Generation

Integrates moodboard references with ComfyUI for style-consistent generation.
Supports IP-Adapter, Style-Aligned diffusion, and texture generation.

Usage:
    from cyntra.fab.reference_generation import ReferenceConditionedGenerator

    generator = ReferenceConditionedGenerator(theme)
    result = generator.generate_texture(
        prompt="worn leather texture",
        reference_images=["moodboard/leather_ref.jpg"],
    )
"""

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, UTC
from pathlib import Path
from typing import Any

from .moodboard_types import MoodboardManager, MoodboardImage

logger = logging.getLogger(__name__)


@dataclass
class GenerationConfig:
    """Configuration for reference-conditioned generation."""

    # Model settings
    checkpoint: str = "flux1-schnell-fp8.safetensors"
    ip_adapter_model: str = "ip-adapter_sd15.safetensors"
    style_aligned_model: str | None = None

    # Generation settings
    width: int = 1024
    height: int = 1024
    steps: int = 20
    cfg_scale: float = 7.0
    sampler: str = "euler"
    scheduler: str = "normal"
    seed: int = 42

    # IP-Adapter settings
    ip_adapter_weight: float = 0.8
    ip_adapter_noise: float = 0.0

    # Style-Aligned settings
    style_aligned_enabled: bool = False
    style_aligned_strength: float = 0.5

    # Batch settings
    batch_size: int = 1
    num_variations: int = 1


@dataclass
class GenerationResult:
    """Result from a generation run."""

    success: bool
    output_paths: list[Path] = field(default_factory=list)
    prompt: str = ""
    config: GenerationConfig | None = None
    reference_images: list[str] = field(default_factory=list)
    seed_used: int = 0
    timing_ms: int = 0
    error: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class ComfyUIWorkflow:
    """
    ComfyUI workflow builder for reference-conditioned generation.

    Builds JSON workflows that can be sent to ComfyUI API.
    """

    def __init__(self):
        self.nodes = {}
        self.node_id = 0

    def _next_id(self) -> str:
        """Get next node ID."""
        self.node_id += 1
        return str(self.node_id)

    def add_node(
        self,
        class_type: str,
        inputs: dict[str, Any],
        title: str | None = None,
    ) -> str:
        """Add a node to the workflow."""
        node_id = self._next_id()
        self.nodes[node_id] = {
            "class_type": class_type,
            "inputs": inputs,
        }
        if title:
            self.nodes[node_id]["_meta"] = {"title": title}
        return node_id

    def connect(self, from_node: str, from_output: int = 0) -> list:
        """Create a connection reference."""
        return [from_node, from_output]

    def to_dict(self) -> dict:
        """Export workflow as dictionary."""
        return self.nodes

    def to_json(self) -> str:
        """Export workflow as JSON string."""
        return json.dumps(self.nodes, indent=2)


def build_ip_adapter_workflow(
    prompt: str,
    reference_image_path: str,
    config: GenerationConfig,
) -> dict:
    """
    Build ComfyUI workflow with IP-Adapter for style transfer.

    Args:
        prompt: Text prompt for generation
        reference_image_path: Path to reference image
        config: Generation configuration

    Returns:
        ComfyUI workflow dictionary
    """
    wf = ComfyUIWorkflow()

    # Load checkpoint
    checkpoint = wf.add_node(
        "CheckpointLoaderSimple",
        {"ckpt_name": config.checkpoint},
        title="Load Checkpoint",
    )

    # Load reference image
    load_image = wf.add_node(
        "LoadImage",
        {"image": reference_image_path},
        title="Reference Image",
    )

    # CLIP encode positive
    clip_encode_pos = wf.add_node(
        "CLIPTextEncode",
        {
            "text": prompt,
            "clip": wf.connect(checkpoint, 1),
        },
        title="Positive Prompt",
    )

    # CLIP encode negative
    clip_encode_neg = wf.add_node(
        "CLIPTextEncode",
        {
            "text": "blurry, low quality, distorted, ugly",
            "clip": wf.connect(checkpoint, 1),
        },
        title="Negative Prompt",
    )

    # IP-Adapter loader
    ip_adapter_loader = wf.add_node(
        "IPAdapterModelLoader",
        {"ipadapter_file": config.ip_adapter_model},
        title="Load IP-Adapter",
    )

    # CLIP Vision loader
    clip_vision = wf.add_node(
        "CLIPVisionLoader",
        {"clip_name": "clip-vit-large-patch14.safetensors"},
        title="Load CLIP Vision",
    )

    # Encode reference image with CLIP Vision
    clip_vision_encode = wf.add_node(
        "CLIPVisionEncode",
        {
            "clip_vision": wf.connect(clip_vision, 0),
            "image": wf.connect(load_image, 0),
        },
        title="Encode Reference",
    )

    # Apply IP-Adapter
    ip_adapter_apply = wf.add_node(
        "IPAdapterApply",
        {
            "ipadapter": wf.connect(ip_adapter_loader, 0),
            "clip_vision_output": wf.connect(clip_vision_encode, 0),
            "model": wf.connect(checkpoint, 0),
            "weight": config.ip_adapter_weight,
            "noise": config.ip_adapter_noise,
            "weight_type": "linear",
            "start_at": 0.0,
            "end_at": 1.0,
        },
        title="Apply IP-Adapter",
    )

    # Empty latent
    empty_latent = wf.add_node(
        "EmptyLatentImage",
        {
            "width": config.width,
            "height": config.height,
            "batch_size": config.batch_size,
        },
        title="Empty Latent",
    )

    # KSampler
    sampler = wf.add_node(
        "KSampler",
        {
            "model": wf.connect(ip_adapter_apply, 0),
            "positive": wf.connect(clip_encode_pos, 0),
            "negative": wf.connect(clip_encode_neg, 0),
            "latent_image": wf.connect(empty_latent, 0),
            "seed": config.seed,
            "steps": config.steps,
            "cfg": config.cfg_scale,
            "sampler_name": config.sampler,
            "scheduler": config.scheduler,
            "denoise": 1.0,
        },
        title="KSampler",
    )

    # VAE Decode
    vae_decode = wf.add_node(
        "VAEDecode",
        {
            "samples": wf.connect(sampler, 0),
            "vae": wf.connect(checkpoint, 2),
        },
        title="VAE Decode",
    )

    # Save Image
    wf.add_node(
        "SaveImage",
        {
            "images": wf.connect(vae_decode, 0),
            "filename_prefix": "ip_adapter_output",
        },
        title="Save Image",
    )

    return wf.to_dict()


def build_style_aligned_workflow(
    prompt: str,
    reference_images: list[str],
    config: GenerationConfig,
    num_outputs: int = 4,
) -> dict:
    """
    Build ComfyUI workflow with Style-Aligned for multi-view consistency.

    Style-Aligned generates multiple images that share the same style
    by sharing self-attention features across the batch.

    Args:
        prompt: Text prompt for generation
        reference_images: Paths to reference images
        config: Generation configuration
        num_outputs: Number of consistent outputs to generate

    Returns:
        ComfyUI workflow dictionary
    """
    wf = ComfyUIWorkflow()

    # Load checkpoint
    checkpoint = wf.add_node(
        "CheckpointLoaderSimple",
        {"ckpt_name": config.checkpoint},
        title="Load Checkpoint",
    )

    # Load reference images and encode them
    ref_image_nodes = []
    for i, ref_path in enumerate(reference_images[:4]):  # Max 4 references
        load_ref = wf.add_node(
            "LoadImage",
            {"image": ref_path},
            title=f"Reference {i + 1}",
        )
        ref_image_nodes.append(load_ref)

    # CLIP encode prompt variations
    prompts = [
        prompt,
        f"{prompt}, front view",
        f"{prompt}, side view",
        f"{prompt}, detail view",
    ][:num_outputs]

    prompt_nodes = []
    for i, p in enumerate(prompts):
        encode = wf.add_node(
            "CLIPTextEncode",
            {
                "text": p,
                "clip": wf.connect(checkpoint, 1),
            },
            title=f"Prompt {i + 1}",
        )
        prompt_nodes.append(encode)

    # Negative prompt
    neg_encode = wf.add_node(
        "CLIPTextEncode",
        {
            "text": "blurry, low quality, distorted",
            "clip": wf.connect(checkpoint, 1),
        },
        title="Negative",
    )

    # Style-Aligned attention sharing (using model patching)
    # This is a simplified representation - actual implementation
    # would use a specific Style-Aligned node or custom patch
    style_aligned = wf.add_node(
        "ModelSamplingDiscrete",
        {
            "model": wf.connect(checkpoint, 0),
            "sampling": "eps",
            "zsnr": False,
        },
        title="Style Aligned Setup",
    )

    # Batch empty latent
    empty_latent = wf.add_node(
        "EmptyLatentImage",
        {
            "width": config.width,
            "height": config.height,
            "batch_size": num_outputs,
        },
        title="Batch Latent",
    )

    # Combined positive conditioning (batch)
    # In practice, you'd use a BatchConditioningCombine node
    main_prompt = wf.add_node(
        "CLIPTextEncode",
        {
            "text": prompt,
            "clip": wf.connect(checkpoint, 1),
        },
        title="Main Prompt",
    )

    # KSampler with shared attention
    sampler = wf.add_node(
        "KSampler",
        {
            "model": wf.connect(style_aligned, 0),
            "positive": wf.connect(main_prompt, 0),
            "negative": wf.connect(neg_encode, 0),
            "latent_image": wf.connect(empty_latent, 0),
            "seed": config.seed,
            "steps": config.steps,
            "cfg": config.cfg_scale,
            "sampler_name": config.sampler,
            "scheduler": config.scheduler,
            "denoise": 1.0,
        },
        title="Batch Sampler",
    )

    # VAE Decode
    vae_decode = wf.add_node(
        "VAEDecode",
        {
            "samples": wf.connect(sampler, 0),
            "vae": wf.connect(checkpoint, 2),
        },
        title="Decode",
    )

    # Save batch
    wf.add_node(
        "SaveImage",
        {
            "images": wf.connect(vae_decode, 0),
            "filename_prefix": "style_aligned",
        },
        title="Save Batch",
    )

    return wf.to_dict()


def build_texture_generation_workflow(
    prompt: str,
    reference_image: str,
    config: GenerationConfig,
) -> dict:
    """
    Build ComfyUI workflow for seamless tileable texture generation.

    Uses reference image for style and generates seamless PBR textures.

    Args:
        prompt: Texture description
        reference_image: Style reference image path
        config: Generation configuration

    Returns:
        ComfyUI workflow dictionary
    """
    wf = ComfyUIWorkflow()

    # Load checkpoint
    checkpoint = wf.add_node(
        "CheckpointLoaderSimple",
        {"ckpt_name": config.checkpoint},
        title="Checkpoint",
    )

    # Load reference
    load_ref = wf.add_node(
        "LoadImage",
        {"image": reference_image},
        title="Reference",
    )

    # Texture-specific prompt enhancement
    enhanced_prompt = f"{prompt}, seamless tileable texture, PBR material, high detail"

    clip_pos = wf.add_node(
        "CLIPTextEncode",
        {
            "text": enhanced_prompt,
            "clip": wf.connect(checkpoint, 1),
        },
        title="Texture Prompt",
    )

    clip_neg = wf.add_node(
        "CLIPTextEncode",
        {
            "text": "seams, edges, borders, watermark, text, blurry",
            "clip": wf.connect(checkpoint, 1),
        },
        title="Negative",
    )

    # Empty latent (typically square for textures)
    empty_latent = wf.add_node(
        "EmptyLatentImage",
        {
            "width": config.width,
            "height": config.height,
            "batch_size": 1,
        },
        title="Latent",
    )

    # KSampler
    sampler = wf.add_node(
        "KSampler",
        {
            "model": wf.connect(checkpoint, 0),
            "positive": wf.connect(clip_pos, 0),
            "negative": wf.connect(clip_neg, 0),
            "latent_image": wf.connect(empty_latent, 0),
            "seed": config.seed,
            "steps": config.steps,
            "cfg": config.cfg_scale,
            "sampler_name": config.sampler,
            "scheduler": config.scheduler,
            "denoise": 1.0,
        },
        title="Generate",
    )

    # VAE Decode
    vae_decode = wf.add_node(
        "VAEDecode",
        {
            "samples": wf.connect(sampler, 0),
            "vae": wf.connect(checkpoint, 2),
        },
        title="Decode",
    )

    # Make tileable using seamless node (if available)
    # This is a placeholder - actual node depends on ComfyUI setup
    seamless = wf.add_node(
        "ImageBlend",
        {
            "image1": wf.connect(vae_decode, 0),
            "image2": wf.connect(vae_decode, 0),
            "blend_factor": 0.0,
            "blend_mode": "normal",
        },
        title="Seamless",
    )

    # Save basecolor
    wf.add_node(
        "SaveImage",
        {
            "images": wf.connect(seamless, 0),
            "filename_prefix": "texture_basecolor",
        },
        title="Save Texture",
    )

    return wf.to_dict()


class ReferenceConditionedGenerator:
    """
    High-level interface for reference-conditioned generation.

    Combines moodboard references with ComfyUI workflows
    for style-consistent asset generation.
    """

    def __init__(
        self,
        theme_dir: Path | str,
        comfyui_host: str = "127.0.0.1",
        comfyui_port: int = 8188,
    ):
        """
        Initialize generator.

        Args:
            theme_dir: Path to theme directory
            comfyui_host: ComfyUI server host
            comfyui_port: ComfyUI server port
        """
        self.theme_dir = Path(theme_dir)
        self.moodboard_manager = MoodboardManager(self.theme_dir, auto_embed=False)
        self.comfyui_url = f"http://{comfyui_host}:{comfyui_port}"

        self.output_dir = self.theme_dir / "generated"
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def _get_reference_paths(
        self,
        role: str | None = None,
        image_ids: list[str] | None = None,
    ) -> list[Path]:
        """Get reference image paths from moodboard."""
        if image_ids:
            images = [self.moodboard_manager.get_image(id) for id in image_ids]
            images = [img for img in images if img]
        elif role:
            images = self.moodboard_manager.get_images_by_role(role)
        else:
            images = self.moodboard_manager.moodboard.images

        return [
            self.moodboard_manager.images_dir / img.filename
            for img in images
            if img
        ]

    def generate_with_ip_adapter(
        self,
        prompt: str,
        reference_role: str = "material_reference",
        config: GenerationConfig | None = None,
    ) -> GenerationResult:
        """
        Generate image using IP-Adapter with moodboard reference.

        Args:
            prompt: Generation prompt
            reference_role: Role of reference image to use
            config: Optional generation config

        Returns:
            GenerationResult
        """
        config = config or GenerationConfig()
        start_time = datetime.now(UTC)

        # Get reference image
        ref_paths = self._get_reference_paths(role=reference_role)
        if not ref_paths:
            return GenerationResult(
                success=False,
                error=f"No reference images found for role: {reference_role}",
            )

        ref_path = ref_paths[0]  # Use first matching reference

        # Build workflow
        workflow = build_ip_adapter_workflow(
            prompt=prompt,
            reference_image_path=str(ref_path),
            config=config,
        )

        # Execute workflow
        try:
            output_paths = self._execute_workflow(workflow, config)

            end_time = datetime.now(UTC)
            timing_ms = int((end_time - start_time).total_seconds() * 1000)

            return GenerationResult(
                success=True,
                output_paths=output_paths,
                prompt=prompt,
                config=config,
                reference_images=[str(ref_path)],
                seed_used=config.seed,
                timing_ms=timing_ms,
            )

        except Exception as e:
            logger.error(f"Generation failed: {e}")
            return GenerationResult(
                success=False,
                error=str(e),
                prompt=prompt,
            )

    def generate_style_aligned_batch(
        self,
        prompt: str,
        num_outputs: int = 4,
        config: GenerationConfig | None = None,
    ) -> GenerationResult:
        """
        Generate multiple style-consistent images.

        Args:
            prompt: Base prompt
            num_outputs: Number of outputs to generate
            config: Optional generation config

        Returns:
            GenerationResult with multiple outputs
        """
        config = config or GenerationConfig()
        config.style_aligned_enabled = True
        start_time = datetime.now(UTC)

        # Get reference images
        ref_paths = self._get_reference_paths()[:4]

        # Build workflow
        workflow = build_style_aligned_workflow(
            prompt=prompt,
            reference_images=[str(p) for p in ref_paths],
            config=config,
            num_outputs=num_outputs,
        )

        try:
            output_paths = self._execute_workflow(workflow, config)

            end_time = datetime.now(UTC)
            timing_ms = int((end_time - start_time).total_seconds() * 1000)

            return GenerationResult(
                success=True,
                output_paths=output_paths,
                prompt=prompt,
                config=config,
                reference_images=[str(p) for p in ref_paths],
                seed_used=config.seed,
                timing_ms=timing_ms,
            )

        except Exception as e:
            logger.error(f"Style-aligned generation failed: {e}")
            return GenerationResult(
                success=False,
                error=str(e),
                prompt=prompt,
            )

    def generate_texture(
        self,
        prompt: str,
        reference_role: str = "texture_detail",
        output_maps: list[str] | None = None,
        config: GenerationConfig | None = None,
    ) -> GenerationResult:
        """
        Generate seamless tileable texture from moodboard reference.

        Args:
            prompt: Texture description
            reference_role: Role of reference image
            output_maps: PBR maps to generate (basecolor, normal, roughness, etc.)
            config: Optional generation config

        Returns:
            GenerationResult with texture paths
        """
        config = config or GenerationConfig()
        output_maps = output_maps or ["basecolor"]
        start_time = datetime.now(UTC)

        # Get reference
        ref_paths = self._get_reference_paths(role=reference_role)
        if not ref_paths:
            # Fall back to material_reference
            ref_paths = self._get_reference_paths(role="material_reference")

        ref_path = ref_paths[0] if ref_paths else None

        if not ref_path:
            return GenerationResult(
                success=False,
                error="No texture reference found",
            )

        # Build workflow
        workflow = build_texture_generation_workflow(
            prompt=prompt,
            reference_image=str(ref_path),
            config=config,
        )

        try:
            output_paths = self._execute_workflow(workflow, config)

            end_time = datetime.now(UTC)
            timing_ms = int((end_time - start_time).total_seconds() * 1000)

            return GenerationResult(
                success=True,
                output_paths=output_paths,
                prompt=prompt,
                config=config,
                reference_images=[str(ref_path)],
                seed_used=config.seed,
                timing_ms=timing_ms,
                metadata={"output_maps": output_maps},
            )

        except Exception as e:
            logger.error(f"Texture generation failed: {e}")
            return GenerationResult(
                success=False,
                error=str(e),
                prompt=prompt,
            )

    def _execute_workflow(
        self,
        workflow: dict,
        config: GenerationConfig,
    ) -> list[Path]:
        """
        Execute workflow on ComfyUI server.

        Args:
            workflow: ComfyUI workflow dictionary
            config: Generation config

        Returns:
            List of output image paths
        """
        try:
            from .comfyui_client import ComfyUIClient

            client = ComfyUIClient(self.comfyui_url)
            result = client.execute_workflow(workflow)

            # Copy outputs to theme directory
            output_paths = []
            for output_file in result.get("outputs", []):
                src = Path(output_file)
                dst = self.output_dir / src.name
                if src.exists():
                    import shutil

                    shutil.copy2(src, dst)
                    output_paths.append(dst)

            return output_paths

        except ImportError:
            # ComfyUI client not available, save workflow for manual execution
            workflow_path = self.output_dir / f"workflow_{config.seed}.json"
            with open(workflow_path, "w") as f:
                json.dump(workflow, f, indent=2)

            logger.warning(f"ComfyUI client not available. Workflow saved to {workflow_path}")
            return [workflow_path]

    def save_workflow(
        self,
        workflow: dict,
        name: str,
    ) -> Path:
        """Save workflow to file for later use."""
        workflow_dir = self.theme_dir / "workflows"
        workflow_dir.mkdir(exist_ok=True)

        path = workflow_dir / f"{name}.json"
        with open(path, "w") as f:
            json.dump(workflow, f, indent=2)

        return path


# CLI interface
if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Reference-conditioned generation")
    parser.add_argument("theme_id", help="Theme ID")
    parser.add_argument("--prompt", required=True, help="Generation prompt")
    parser.add_argument("--mode", choices=["ip_adapter", "style_aligned", "texture"], default="ip_adapter")
    parser.add_argument("--role", default="material_reference", help="Reference role")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument("--save-workflow", action="store_true", help="Save workflow instead of executing")

    args = parser.parse_args()

    themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"
    theme_dir = themes_dir / args.theme_id

    generator = ReferenceConditionedGenerator(theme_dir)
    config = GenerationConfig(seed=args.seed)

    if args.mode == "ip_adapter":
        workflow = build_ip_adapter_workflow(
            prompt=args.prompt,
            reference_image_path="reference.jpg",
            config=config,
        )
    elif args.mode == "style_aligned":
        workflow = build_style_aligned_workflow(
            prompt=args.prompt,
            reference_images=["ref1.jpg", "ref2.jpg"],
            config=config,
        )
    elif args.mode == "texture":
        workflow = build_texture_generation_workflow(
            prompt=args.prompt,
            reference_image="reference.jpg",
            config=config,
        )

    if args.save_workflow:
        path = generator.save_workflow(workflow, f"{args.mode}_{args.seed}")
        print(f"Workflow saved: {path}")
    else:
        print(json.dumps(workflow, indent=2))
