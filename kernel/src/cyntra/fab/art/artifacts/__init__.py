"""
Art Artifact Types

Each type module defines:
- A Spec subclass (e.g., SigilSpec)
- A Composer subclass (e.g., SigilComposer)
- Type-specific enums and traits

Types auto-register on import.
"""

# Import artifacts to trigger registration
from . import sigil
from . import portrait
from . import icon
from . import texture
from . import banner
from . import card
from . import environment
from . import music

__all__ = ["sigil", "portrait", "icon", "texture", "banner", "card", "environment", "music"]
