"""Theme gate - re-exports from canonical location."""

from cyntra.fab.domain.themes.gate import (
    StyleLawViolation,
    ThemeGate,
    ThemeGateResult,
    run_theme_gate,
)

__all__ = [
    "StyleLawViolation",
    "ThemeGate",
    "ThemeGateResult",
    "run_theme_gate",
]
