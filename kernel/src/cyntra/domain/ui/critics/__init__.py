"""
UI Critics Package

Multi-signal critics for frontend/UI evaluation:
- Typography: Font usage, hierarchy, readability
- Color: WCAG compliance, harmony, anti-pattern detection
- Spacing: Grid adherence, alignment, visual rhythm
- Accessibility: axe-core based checks
- Aesthetic: VLM ensemble with calibration

Each critic follows the same protocol and returns UICriticResult.
"""

from .base import CriticProtocol, UICriticResult
from .typography import TypographyCritic
from .color import ColorCritic
from .spacing import SpacingCritic
from .accessibility import AccessibilityCritic
from .aesthetic import AestheticCritic

__all__ = [
    "CriticProtocol",
    "UICriticResult",
    "TypographyCritic",
    "ColorCritic",
    "SpacingCritic",
    "AccessibilityCritic",
    "AestheticCritic",
]
