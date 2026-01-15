"""Backend protocol definitions."""

from __future__ import annotations

from abc import abstractmethod
from typing import Protocol, TypeVar, runtime_checkable

from .requirements import HardwareRequirements

I = TypeVar("I")
O = TypeVar("O")


@runtime_checkable
class Backend(Protocol[I, O]):
    """Generic protocol for backends."""

    name: str
    requirements: HardwareRequirements

    def can_handle(self, inputs: I) -> bool:
        """Check if backend can handle these inputs."""
        ...

    async def execute(self, inputs: I, output_dir, params: dict) -> O:
        """Execute the backend operation."""
        ...


@runtime_checkable
class LoadableBackend(Backend[I, O], Protocol):
    """Backend that requires model loading."""

    @property
    @abstractmethod
    def is_loaded(self) -> bool:
        """Check if model is loaded."""
        ...

    @abstractmethod
    async def load_model(self) -> None:
        """Load model into memory/VRAM."""
        ...

    @abstractmethod
    async def unload_model(self) -> None:
        """Unload model from memory/VRAM."""
        ...
