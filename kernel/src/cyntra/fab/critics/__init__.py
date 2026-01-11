"""
Fab Critics - Multi-signal evaluation for 3D assets.

Critics analyze renders and mesh data to produce structured scores and failure codes.
Each critic is deterministic, versioned, and produces auditable results.

Available Critics:
- CategoryCritic: Multi-view semantic classification (is it a car?)
- AlignmentCritic: Text-to-image similarity (does it match the prompt?)
- RealismCritic: Image quality and visual plausibility
- GeometryCritic: Mesh analysis and structural validation
- PaletteAdherenceCritic: Theme color palette adherence checking
- WorldConsistencyCritic: Cross-asset style consistency validation
- ThemeMaterialCritic: Theme material palette validation
- SilhouetteCritic: Shape language and silhouette analysis
- LightingMoodCritic: Lighting and atmosphere validation
- FurnitureCritic: (optional) Library furniture presence and distribution
- StructuralRhythmCritic: (optional) Gothic bay spacing and symmetry
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from .alignment import AlignmentCritic, AlignmentResult
from .category import CategoryCritic, CategoryResult
from .geometry import GeometryCritic, GeometryResult
from .palette import PaletteAdherenceCritic, PaletteResult
from .realism import RealismCritic, RealismResult
from .world_consistency import WorldConsistencyCritic, ConsistencyReport

# Art direction critics
try:
    from .theme_material import ThemeMaterialCritic, ThemeMaterialResult
except ImportError:
    ThemeMaterialCritic = None  # type: ignore[assignment,misc]
    ThemeMaterialResult = None  # type: ignore[assignment,misc]

try:
    from .silhouette import SilhouetteCritic, SilhouetteResult
except ImportError:
    SilhouetteCritic = None  # type: ignore[assignment,misc]
    SilhouetteResult = None  # type: ignore[assignment,misc]

try:
    from .lighting_mood import LightingMoodCritic, LightingMoodResult
except ImportError:
    LightingMoodCritic = None  # type: ignore[assignment,misc]
    LightingMoodResult = None  # type: ignore[assignment,misc]

if TYPE_CHECKING:
    from .furniture import FurnitureCritic as FurnitureCritic
    from .structural_rhythm import StructuralRhythmCritic as StructuralRhythmCritic

try:
    from .furniture import FurnitureCritic
except ModuleNotFoundError:
    FurnitureCritic = None  # type: ignore[assignment]

try:
    from .structural_rhythm import StructuralRhythmCritic
except ModuleNotFoundError:
    StructuralRhythmCritic = None  # type: ignore[assignment]

__all__ = [
    # Category
    "CategoryCritic",
    "CategoryResult",
    # Alignment
    "AlignmentCritic",
    "AlignmentResult",
    # Realism
    "RealismCritic",
    "RealismResult",
    # Geometry
    "GeometryCritic",
    "GeometryResult",
    # Palette
    "PaletteAdherenceCritic",
    "PaletteResult",
    # World Consistency
    "WorldConsistencyCritic",
    "ConsistencyReport",
]

# Optional art direction critics
if ThemeMaterialCritic is not None:
    __all__.extend(["ThemeMaterialCritic", "ThemeMaterialResult"])
if SilhouetteCritic is not None:
    __all__.extend(["SilhouetteCritic", "SilhouetteResult"])
if LightingMoodCritic is not None:
    __all__.extend(["LightingMoodCritic", "LightingMoodResult"])
if FurnitureCritic is not None:
    __all__.append("FurnitureCritic")
if StructuralRhythmCritic is not None:
    __all__.append("StructuralRhythmCritic")
