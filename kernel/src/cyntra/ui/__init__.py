"""
Cyntra UI Gate System

Multi-signal quality gates for frontend/UI evaluation, following the fab
gate patterns. Evaluates screenshots against aesthetic, accessibility,
and design system compliance criteria.

Usage:
    python -m cyntra.ui.gate --help
    python -m cyntra.ui.gate --screenshot app.png --config ui_aesthetic_v001
    python -m cyntra.ui.gate --url http://localhost:5173 --config ui_aesthetic_v001
"""

from .capture import CaptureResult, capture_screenshot_sync, capture_with_axe
from .config import CaptureConfig, UIGateConfig, load_ui_gate_config
from .gate import UIGateResult, run_ui_gate
from .quality_loop import (
    UIQualityLoop,
    QualityVerdict,
    CriticResult,
    RefinementSuggestion,
    evaluate_workspace_for_agent,
    create_refinement_prompt,
)

__all__ = [
    # Capture
    "CaptureConfig",
    "CaptureResult",
    "capture_screenshot_sync",
    "capture_with_axe",
    # Config
    "UIGateConfig",
    "load_ui_gate_config",
    # Gate
    "UIGateResult",
    "run_ui_gate",
    # Quality Loop
    "UIQualityLoop",
    "QualityVerdict",
    "CriticResult",
    "RefinementSuggestion",
    "evaluate_workspace_for_agent",
    "create_refinement_prompt",
]
