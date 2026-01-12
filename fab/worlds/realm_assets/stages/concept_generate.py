"""
Concept Generate Stage - Generate concept art for realm assets using AI.

Supports multiple backends:
- OpenAI DALL-E 3: High quality, fast, ~$0.04/image
- SDXL (RunPod): Self-hosted, cost-effective at scale

This stage outputs a concept image that feeds into the mesh generation stage.
"""

import asyncio
import json
import sys
from pathlib import Path


def execute(context: dict) -> dict:
    """
    Generate concept art for a realm asset.

    Args:
        context: Stage execution context with params, inputs, output_dir

    Returns:
        Stage result dict with success status, outputs, metadata
    """
    params = context["params"]
    output_dir = Path(context["output_dir"])

    # Extract parameters
    backend = params.get("concept.backend", "auto")
    asset_type = params.get("asset.type", "structure")

    # Asset-specific params
    structure_type = params.get("structure.type", "spire")
    structure_style = params.get("structure.style", "mystical")
    structure_name = params.get("structure.name", "Unnamed Structure")
    structure_tags = params.get("structure.tags", [])

    companion_form = params.get("companion.form", "sprite")
    companion_personality = params.get("companion.personality", "curious")
    companion_agent_type = params.get("companion.agent_type", "claude")

    terrain_feature = params.get("terrain.feature_type", "island")
    terrain_style = params.get("terrain.style", "floating_islands")

    seed = params.get("concept.seed")

    # Run async generation
    result = asyncio.run(
        _generate_concept(
            output_dir=output_dir,
            backend=backend,
            asset_type=asset_type,
            structure_type=structure_type,
            structure_style=structure_style,
            structure_name=structure_name,
            structure_tags=structure_tags,
            companion_form=companion_form,
            companion_personality=companion_personality,
            companion_agent_type=companion_agent_type,
            terrain_feature=terrain_feature,
            terrain_style=terrain_style,
            seed=seed,
        )
    )

    return result


async def _generate_concept(
    output_dir: Path,
    backend: str,
    asset_type: str,
    structure_type: str,
    structure_style: str,
    structure_name: str,
    structure_tags: list[str],
    companion_form: str,
    companion_personality: str,
    companion_agent_type: str,
    terrain_feature: str,
    terrain_style: str,
    seed: int | None,
) -> dict:
    """Async concept generation."""
    try:
        # Import here to avoid issues when running in Blender
        from cyntra.fab.concept_generator import (
            Backend,
            ConceptGenerator,
        )

        # Map backend string to enum
        backend_enum = {
            "auto": Backend.AUTO,
            "openai": Backend.OPENAI,
            "sdxl": Backend.SDXL,
        }.get(backend.lower(), Backend.AUTO)

        generator = ConceptGenerator()

        # Generate based on asset type
        if asset_type == "structure":
            result = await generator.generate_for_structure(
                structure_type=structure_type,
                name=structure_name,
                tags=structure_tags,
                style=structure_style,
                backend=backend_enum,
            )

        elif asset_type == "companion":
            result = await generator.generate_for_companion(
                form=companion_form,
                agent_type=companion_agent_type,
                personality=companion_personality,
                backend=backend_enum,
            )

        elif asset_type == "terrain":
            result = await generator.generate_for_terrain(
                feature_type=terrain_feature,
                terrain_style=terrain_style,
                backend=backend_enum,
            )

        else:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Unknown asset type: {asset_type}"],
            }

        if not result.success:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [result.error or "Concept generation failed"],
            }

        # Save concept image
        output_dir.mkdir(parents=True, exist_ok=True)
        concept_path = output_dir / "concept.png"
        result.save(concept_path)

        # Save metadata
        metadata = {
            "asset_type": asset_type,
            "backend_used": result.backend_used.value if result.backend_used else None,
            "prompt_used": result.prompt_used,
            "seed": result.seed,
            "generation_time_ms": result.generation_time_ms,
            **result.metadata,
        }

        metadata_path = output_dir / "concept_metadata.json"
        metadata_path.write_text(json.dumps(metadata, indent=2))

        return {
            "success": True,
            "outputs": [str(concept_path)],
            "metadata": metadata,
        }

    except ImportError as e:
        # Fallback: create a placeholder if cyntra not available
        return _fallback_concept(output_dir, asset_type, str(e))

    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Concept generation error: {str(e)}"],
        }


def _fallback_concept(output_dir: Path, asset_type: str, error: str) -> dict:
    """Create a fallback placeholder concept when AI is unavailable."""
    try:
        from PIL import Image, ImageDraw, ImageFont

        # Create a simple placeholder image
        img = Image.new("RGB", (1024, 1024), color=(240, 240, 240))
        draw = ImageDraw.Draw(img)

        # Add text
        text = f"Placeholder: {asset_type}\n(AI unavailable)"
        draw.text((512, 512), text, fill=(100, 100, 100), anchor="mm")

        # Draw a simple shape based on asset type
        if asset_type == "structure":
            # Triangle (spire)
            draw.polygon([(512, 200), (300, 800), (724, 800)], outline=(80, 80, 80), width=3)
        elif asset_type == "companion":
            # Circle (orb)
            draw.ellipse([312, 312, 712, 712], outline=(80, 80, 80), width=3)
        elif asset_type == "terrain":
            # Irregular shape (island)
            draw.polygon(
                [(200, 600), (400, 400), (600, 450), (800, 550), (700, 700), (300, 750)],
                outline=(80, 80, 80),
                width=3,
            )

        output_dir.mkdir(parents=True, exist_ok=True)
        concept_path = output_dir / "concept.png"
        img.save(concept_path)

        return {
            "success": True,
            "outputs": [str(concept_path)],
            "metadata": {
                "fallback": True,
                "fallback_reason": error,
            },
        }

    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Fallback concept creation failed: {str(e)}"],
        }


if __name__ == "__main__":
    # Allow running standalone for testing
    import tempfile

    test_context = {
        "params": {
            "concept.backend": "auto",
            "asset.type": "structure",
            "structure.type": "crystal",
            "structure.style": "mystical",
            "structure.name": "Test Crystal",
            "structure.tags": ["glowing", "ancient"],
        },
        "inputs": {},
        "output_dir": tempfile.mkdtemp(),
    }

    result = execute(test_context)
    print(json.dumps(result, indent=2))
