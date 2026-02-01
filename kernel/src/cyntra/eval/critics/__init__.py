"""
Cyntra Critics - Multi-signal quality evaluation.

Critics evaluate different aspects of assets, episodes, and outputs:
- UI Aesthetic: CLIP-based UI quality scoring
- Design Coherence: Design system compliance
- Episode Critics: Traversability, physics, training readiness
- Video Consistency: Character/visual coherence across video frames
"""

from cyntra.eval.critics.ui_aesthetic import AestheticResult, UIAestheticCritic
from cyntra.eval.critics.episode import (
    CriticResult,
    CoverageCritic,
    EpisodeCriticRunner,
    PhysicsSanityCritic,
    TrainingReadinessCritic,
    TraversabilityCritic,
)
from cyntra.eval.critics.video_consistency import (
    CharacterConsistencyCritic,
    CLIPConsistency,
    DINOSimilarity,
    MotionStabilityCritic,
    TemporalBridgingCritic,
    VideoConsistencyCriticRunner,
    VisualCoherenceCritic,
)

__all__ = [
    # UI Aesthetic
    "UIAestheticCritic",
    "AestheticResult",
    # Episode Critics
    "CriticResult",
    "CoverageCritic",
    "EpisodeCriticRunner",
    "PhysicsSanityCritic",
    "TrainingReadinessCritic",
    "TraversabilityCritic",
    # Video Consistency
    "CharacterConsistencyCritic",
    "CLIPConsistency",
    "DINOSimilarity",
    "MotionStabilityCritic",
    "TemporalBridgingCritic",
    "VideoConsistencyCriticRunner",
    "VisualCoherenceCritic",
]
