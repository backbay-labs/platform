"""Theme domain module.

This module provides theme configuration, discovery, inheritance resolution,
analytics, gates, and prompt generation for the fab pipeline.
"""

from .analytics import (
    ComparisonReport,
    CriticStats,
    GateRun,
    ThemeAnalytics,
    ThemeStats,
)
from .discovery import (
    DiscoveredTheme,
    ExtractedMaterials,
    ExtractedPalette,
    ExtractedShapeLanguage,
    ThemeDiscovery,
)
from .gate import (
    StyleLawViolation,
    ThemeGate,
    ThemeGateResult,
    run_theme_gate,
)
from .inheritance import (
    InheritanceChain,
    ThemeDiff,
    compute_theme_diff,
    get_inheritance_chain,
    list_theme_hierarchy,
    resolve_theme_config,
    resolve_theme_inheritance,
    validate_inheritance,
)
from .preview_server import ThemePreviewServer
from .prompts import (
    PromptExperiment,
    PromptExperimentTracker,
    PromptTemplate,
    PromptVariant,
    ThemePromptEngine,
    create_prompt_gate_integration,
)
from .report import generate_html_report
from .theme import (
    Atmosphere,
    ColorSlot,
    FinishRules,
    Lighting,
    Material,
    Palette,
    ShapeLanguage,
    StyleLaw,
    ThemeConfig,
    WearLevel,
    list_available_themes,
    load_theme,
    load_theme_by_id,
)

__all__ = [
    # theme.py
    "Atmosphere",
    "ColorSlot",
    "FinishRules",
    "Lighting",
    "Material",
    "Palette",
    "ShapeLanguage",
    "StyleLaw",
    "ThemeConfig",
    "WearLevel",
    "list_available_themes",
    "load_theme",
    "load_theme_by_id",
    # analytics.py
    "ComparisonReport",
    "CriticStats",
    "GateRun",
    "ThemeAnalytics",
    "ThemeStats",
    # discovery.py
    "DiscoveredTheme",
    "ExtractedMaterials",
    "ExtractedPalette",
    "ExtractedShapeLanguage",
    "ThemeDiscovery",
    # gate.py
    "StyleLawViolation",
    "ThemeGate",
    "ThemeGateResult",
    "run_theme_gate",
    # inheritance.py
    "InheritanceChain",
    "ThemeDiff",
    "compute_theme_diff",
    "get_inheritance_chain",
    "list_theme_hierarchy",
    "resolve_theme_config",
    "resolve_theme_inheritance",
    "validate_inheritance",
    # preview_server.py
    "ThemePreviewServer",
    # prompts.py
    "PromptExperiment",
    "PromptExperimentTracker",
    "PromptTemplate",
    "PromptVariant",
    "ThemePromptEngine",
    "create_prompt_gate_integration",
    # report.py
    "generate_html_report",
]
