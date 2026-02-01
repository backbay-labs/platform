"""Backend capability definitions."""

from enum import Enum


class BackendCapability(str, Enum):
    """Capabilities that backends can support."""

    SINGLE_IMAGE = "single_image"
    MULTI_VIEW = "multi_view"
    TEXT_PROMPT = "text_prompt"
    VIDEO_INPUT = "video_input"
    SCENE_COMPOSITION = "scene_composition"
    TEXTURE_SYNTHESIS = "texture_synthesis"
    REFINES_GEOMETRY = "refines_geometry"
