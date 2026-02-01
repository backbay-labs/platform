"""Backend abstractions for stages."""

from .base import Backend, LoadableBackend
from .capability import BackendCapability
from .registry import BackendRegistry, BackendSelection
from .requirements import BackendRequirements, HardwareRequirements
from .selection import BackendSelector

__all__ = [
    "Backend",
    "LoadableBackend",
    "BackendCapability",
    "BackendRegistry",
    "BackendSelection",
    "BackendSelector",
    "BackendRequirements",
    "HardwareRequirements",
]
