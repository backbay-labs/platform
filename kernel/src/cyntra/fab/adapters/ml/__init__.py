"""ML model adapters."""

from .clip import embed as clip_embed
from .dino import embed as dino_embed
from .grounded_sam import segment as grounded_sam_segment

__all__ = ["clip_embed", "dino_embed", "grounded_sam_segment"]
