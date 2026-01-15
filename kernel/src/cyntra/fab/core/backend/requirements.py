"""Hardware requirements for backends."""

from dataclasses import dataclass


@dataclass(frozen=True)
class HardwareRequirements:
    """Hardware requirements for a backend."""

    vram_gb: float
    vram_gb_max: float | None = None
    cuda: bool = True
    min_ram_gb: int = 16


# Backwards-compatible alias.
BackendRequirements = HardwareRequirements
