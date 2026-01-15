"""Theme inheritance - re-exports from canonical location."""

from cyntra.fab.domain.themes.inheritance import (
    InheritanceChain,
    ThemeDiff,
    compute_theme_diff,
    get_inheritance_chain,
    list_theme_hierarchy,
    resolve_theme_config,
    resolve_theme_inheritance,
    validate_inheritance,
)

__all__ = [
    "InheritanceChain",
    "ThemeDiff",
    "compute_theme_diff",
    "get_inheritance_chain",
    "list_theme_hierarchy",
    "resolve_theme_config",
    "resolve_theme_inheritance",
    "validate_inheritance",
]
