"""
Mesh Generate Stage - Generate 3D mesh from concept image using AI.

Supports multiple backends:
- Trellis: High-quality image-to-3D (~30s, best topology)
- TripoSR: Fast image-to-3D (~5s, good for iterations)

Takes concept image from previous stage and outputs raw GLB mesh.
"""

import asyncio
import json
from pathlib import Path


def execute(context: dict) -> dict:
    """
    Generate 3D mesh from concept image.

    Args:
        context: Stage execution context with params, inputs, output_dir

    Returns:
        Stage result dict with success status, outputs, metadata
    """
    params = context["params"]
    inputs = context["inputs"]
    output_dir = Path(context["output_dir"])

    # Extract parameters
    backend = params.get("mesh.backend", "auto")
    output_format = params.get("mesh.format", "glb")
    quality = params.get("mesh.quality", "balanced")

    # Quality presets
    quality_settings = {
        "fast": {
            "backend": "triposr",
            "resolution": 192,
        },
        "balanced": {
            "backend": "trellis",
            "texture_resolution": 1024,
        },
        "high": {
            "backend": "trellis",
            "texture_resolution": 2048,
        },
    }

    settings = quality_settings.get(quality, quality_settings["balanced"])
    if backend != "auto":
        settings["backend"] = backend

    # Find concept image from inputs
    concept_path = None
    for stage_id, stage_dir in inputs.items():
        if "concept" in stage_id:
            stage_path = Path(stage_dir)
            potential_paths = [
                stage_path / "concept.png",
                stage_path / "concept.jpg",
            ]
            for p in potential_paths:
                if p.exists():
                    concept_path = p
                    break
            # Also check for any PNG/JPG in the directory
            if concept_path is None:
                for ext in ["*.png", "*.jpg", "*.jpeg"]:
                    files = list(stage_path.glob(ext))
                    if files:
                        concept_path = files[0]
                        break
            if concept_path:
                break

    if concept_path is None:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No concept image found in inputs"],
        }

    # Run async generation
    result = asyncio.run(
        _generate_mesh(
            concept_path=concept_path,
            output_dir=output_dir,
            backend=settings.get("backend", "trellis"),
            output_format=output_format,
            **{k: v for k, v in settings.items() if k != "backend"},
        )
    )

    return result


async def _generate_mesh(
    concept_path: Path,
    output_dir: Path,
    backend: str,
    output_format: str,
    **kwargs,
) -> dict:
    """Async mesh generation."""
    try:
        from cyntra.fab.mesh_generator import (
            MeshBackend,
            MeshFormat,
            MeshGenerator,
        )

        # Map backend string to enum
        backend_enum = {
            "auto": MeshBackend.AUTO,
            "trellis": MeshBackend.TRELLIS,
            "triposr": MeshBackend.TRIPOSR,
        }.get(backend.lower(), MeshBackend.AUTO)

        format_enum = {
            "glb": MeshFormat.GLB,
            "gltf": MeshFormat.GLTF,
            "obj": MeshFormat.OBJ,
        }.get(output_format.lower(), MeshFormat.GLB)

        generator = MeshGenerator()

        result = await generator.generate(
            image=concept_path,
            backend=backend_enum,
            output_format=format_enum,
            **kwargs,
        )

        if not result.success:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [result.error or "Mesh generation failed"],
            }

        # Save mesh
        output_dir.mkdir(parents=True, exist_ok=True)
        mesh_path = output_dir / f"raw_mesh.{output_format}"
        result.save(mesh_path)

        # Save metadata
        metadata = {
            "backend_used": result.backend_used.value if result.backend_used else None,
            "vertex_count": result.vertex_count,
            "face_count": result.face_count,
            "generation_time_ms": result.generation_time_ms,
            "format": output_format,
            "concept_image": str(concept_path),
            **result.metadata,
        }

        metadata_path = output_dir / "mesh_metadata.json"
        metadata_path.write_text(json.dumps(metadata, indent=2))

        return {
            "success": True,
            "outputs": [str(mesh_path)],
            "metadata": metadata,
        }

    except ImportError as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Mesh generator not available: {str(e)}"],
        }

    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Mesh generation error: {str(e)}"],
        }


if __name__ == "__main__":
    # Allow running standalone for testing
    import sys
    import tempfile

    if len(sys.argv) < 2:
        print("Usage: python mesh_generate.py <concept_image_path>")
        sys.exit(1)

    concept_path = Path(sys.argv[1])
    if not concept_path.exists():
        print(f"Concept image not found: {concept_path}")
        sys.exit(1)

    test_context = {
        "params": {
            "mesh.backend": "auto",
            "mesh.format": "glb",
            "mesh.quality": "balanced",
        },
        "inputs": {
            "concept_generate": str(concept_path.parent),
        },
        "output_dir": tempfile.mkdtemp(),
    }

    result = execute(test_context)
    print(json.dumps(result, indent=2))
