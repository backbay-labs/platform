"""
Art Generation Backends

Backends handle actual model invocation:
- FluxBackend: FLUX.2 image generation
- Hunyuan3DBackend: 3D mesh from image
- (Future) SunoBackend: Music generation
"""

from .flux import (
    FluxBackend,
    FluxConfig,
    generate_image,
    generate_image_sync,
    generate_from_spec,
    generate_from_spec_sync,
    generate_from_seed,
    generate_from_seed_sync,
)
from .hunyuan3d import Hunyuan3DBackend

__all__ = [
    # Backends
    "FluxBackend",
    "FluxConfig",
    "Hunyuan3DBackend",
    # Convenience functions
    "generate_image",
    "generate_image_sync",
    "generate_from_spec",
    "generate_from_spec_sync",
    "generate_from_seed",
    "generate_from_seed_sync",
]
