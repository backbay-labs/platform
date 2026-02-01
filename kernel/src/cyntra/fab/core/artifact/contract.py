"""Canonical artifact contract."""

from dataclasses import dataclass


@dataclass(frozen=True)
class CanonicalContract:
    """The canonical contract for all fab mesh artifacts."""

    up_axis: str = "Z"
    forward_axis: str = "-Y"
    handedness: str = "right"
    unit: str = "meters"
    rotation_format: str = "quaternion_xyzw"
    origin: str = "world"


CANONICAL = CanonicalContract()

# Backwards-compatible alias for specs that refer to ArtifactContract.
ArtifactContract = CanonicalContract
