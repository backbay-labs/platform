"""Visual critics."""

from .alignment import AlignmentCritic, AlignmentResult
from .category import CategoryCritic, CategoryResult
from .realism import RealismCritic, RealismResult
from .silhouette import SilhouetteCritic

__all__ = [
    "AlignmentCritic",
    "AlignmentResult",
    "CategoryCritic",
    "CategoryResult",
    "RealismCritic",
    "RealismResult",
    "SilhouetteCritic",
]
