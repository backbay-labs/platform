"""
Theme Inheritance System

Enables themes to extend a base theme, inheriting and overriding properties.
Supports multi-level inheritance with conflict resolution.

Usage:
    from cyntra.fab.theme_inheritance import resolve_theme_inheritance

    # Resolve a theme with its full inheritance chain
    resolved = resolve_theme_inheritance("my_custom_theme", themes_dir)

    # Access fully resolved properties
    print(resolved.palette.dominant.hex)  # May come from parent or override
"""

from __future__ import annotations

import copy
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from .theme import ThemeConfig, load_theme


@dataclass
class InheritanceChain:
    """Represents the inheritance chain for a theme."""

    theme_id: str
    ancestors: list[str] = field(default_factory=list)
    depth: int = 0
    conflicts: list[str] = field(default_factory=list)


def _deep_merge(base: dict, overlay: dict, path: str = "") -> dict:
    """
    Deep merge overlay onto base, with overlay values taking precedence.

    Lists are replaced, not merged.
    Returns a new dict.
    """
    result = copy.deepcopy(base)

    for key, overlay_value in overlay.items():
        current_path = f"{path}.{key}" if path else key

        if key not in result:
            # New key from overlay
            result[key] = copy.deepcopy(overlay_value)
        elif isinstance(result[key], dict) and isinstance(overlay_value, dict):
            # Both are dicts - recurse
            result[key] = _deep_merge(result[key], overlay_value, current_path)
        else:
            # Override with overlay value
            result[key] = copy.deepcopy(overlay_value)

    return result


def get_inheritance_chain(
    theme_id: str,
    themes_dir: Path,
    _visited: set[str] | None = None,
) -> InheritanceChain:
    """
    Resolve the full inheritance chain for a theme.

    Args:
        theme_id: The theme to resolve
        themes_dir: Directory containing theme folders

    Returns:
        InheritanceChain with ancestors list (oldest to newest)

    Raises:
        ValueError: If circular inheritance detected
    """
    if _visited is None:
        _visited = set()

    if theme_id in _visited:
        raise ValueError(f"Circular inheritance detected: {theme_id} appears twice in chain")

    _visited.add(theme_id)

    # Load theme YAML to check extends field
    theme_path = themes_dir / theme_id / "theme.yaml"
    if not theme_path.exists():
        raise FileNotFoundError(f"Theme not found: {theme_id}")

    with open(theme_path) as f:
        config = yaml.safe_load(f)

    extends = config.get("extends")

    if extends is None:
        # Base theme - no ancestors
        return InheritanceChain(theme_id=theme_id, ancestors=[], depth=0)

    # Recursively get parent chain
    parent_chain = get_inheritance_chain(extends, themes_dir, _visited)

    return InheritanceChain(
        theme_id=theme_id,
        ancestors=parent_chain.ancestors + [extends],
        depth=parent_chain.depth + 1,
    )


def _load_raw_theme(theme_id: str, themes_dir: Path) -> dict:
    """Load raw theme YAML without validation."""
    theme_path = themes_dir / theme_id / "theme.yaml"
    with open(theme_path) as f:
        return yaml.safe_load(f)


def resolve_theme_config(
    theme_id: str,
    themes_dir: Path | None = None,
) -> dict:
    """
    Resolve a theme's configuration with all inherited properties merged.

    Args:
        theme_id: Theme to resolve
        themes_dir: Optional themes directory override

    Returns:
        Fully resolved configuration dict
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    # Get inheritance chain
    chain = get_inheritance_chain(theme_id, themes_dir)

    # Start with empty base
    resolved = {}

    # Apply each ancestor in order (oldest to newest)
    for ancestor_id in chain.ancestors:
        ancestor_config = _load_raw_theme(ancestor_id, themes_dir)
        resolved = _deep_merge(resolved, ancestor_config)

    # Apply the theme itself last (highest priority)
    theme_config = _load_raw_theme(theme_id, themes_dir)
    resolved = _deep_merge(resolved, theme_config)

    # Remove 'extends' field from resolved config
    resolved.pop("extends", None)

    return resolved


def resolve_theme_inheritance(
    theme_id: str,
    themes_dir: Path | None = None,
) -> ThemeConfig:
    """
    Load a theme with full inheritance resolution.

    Args:
        theme_id: Theme to load
        themes_dir: Optional themes directory override

    Returns:
        ThemeConfig with all inherited properties applied
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    # Get resolved config
    resolved_config = resolve_theme_config(theme_id, themes_dir)

    # Write to temp file for ThemeConfig to load
    import tempfile

    with tempfile.NamedTemporaryFile(mode="w", suffix=".yaml", delete=False) as f:
        yaml.dump(resolved_config, f)
        temp_path = Path(f.name)

    try:
        return load_theme(temp_path)
    finally:
        temp_path.unlink()


def list_theme_hierarchy(themes_dir: Path | None = None) -> dict[str, list[str]]:
    """
    List all themes and their inheritance relationships.

    Returns:
        Dict mapping theme_id -> list of themes that extend it
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    hierarchy: dict[str, list[str]] = {}

    for theme_dir in themes_dir.iterdir():
        if not theme_dir.is_dir():
            continue

        theme_path = theme_dir / "theme.yaml"
        if not theme_path.exists():
            continue

        theme_id = theme_dir.name

        with open(theme_path) as f:
            config = yaml.safe_load(f)

        extends = config.get("extends")

        if extends:
            if extends not in hierarchy:
                hierarchy[extends] = []
            hierarchy[extends].append(theme_id)

        # Ensure theme itself is in hierarchy
        if theme_id not in hierarchy:
            hierarchy[theme_id] = []

    return hierarchy


def validate_inheritance(themes_dir: Path | None = None) -> list[str]:
    """
    Validate all theme inheritance relationships.

    Returns:
        List of error messages (empty if all valid)
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    errors = []

    for theme_dir in themes_dir.iterdir():
        if not theme_dir.is_dir():
            continue

        theme_path = theme_dir / "theme.yaml"
        if not theme_path.exists():
            continue

        theme_id = theme_dir.name

        try:
            chain = get_inheritance_chain(theme_id, themes_dir)

            # Check depth limit
            if chain.depth > 5:
                errors.append(
                    f"{theme_id}: Inheritance depth {chain.depth} exceeds limit of 5"
                )

        except ValueError as e:
            errors.append(f"{theme_id}: {e}")
        except FileNotFoundError as e:
            errors.append(f"{theme_id}: {e}")

    return errors


@dataclass
class ThemeDiff:
    """Represents differences between a theme and its parent."""

    theme_id: str
    parent_id: str | None
    overridden_paths: list[str]
    added_paths: list[str]
    removed_paths: list[str]


def compute_theme_diff(
    theme_id: str,
    themes_dir: Path | None = None,
) -> ThemeDiff:
    """
    Compute what a theme overrides from its parent.

    Args:
        theme_id: Theme to analyze

    Returns:
        ThemeDiff with override information
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    theme_config = _load_raw_theme(theme_id, themes_dir)
    parent_id = theme_config.get("extends")

    if parent_id is None:
        return ThemeDiff(
            theme_id=theme_id,
            parent_id=None,
            overridden_paths=[],
            added_paths=list(_flatten_keys(theme_config)),
            removed_paths=[],
        )

    parent_config = resolve_theme_config(parent_id, themes_dir)

    theme_paths = set(_flatten_keys(theme_config))
    parent_paths = set(_flatten_keys(parent_config))

    # Remove 'extends' from comparison
    theme_paths.discard("extends")

    overridden = []
    added = []

    for path in theme_paths:
        if path in parent_paths:
            # Check if value differs
            theme_val = _get_nested(theme_config, path)
            parent_val = _get_nested(parent_config, path)
            if theme_val != parent_val:
                overridden.append(path)
        else:
            added.append(path)

    # Technically themes can't "remove" properties, but we track
    # paths in parent that aren't explicitly set in child
    removed = [p for p in parent_paths if p not in theme_paths]

    return ThemeDiff(
        theme_id=theme_id,
        parent_id=parent_id,
        overridden_paths=sorted(overridden),
        added_paths=sorted(added),
        removed_paths=sorted(removed),
    )


def _flatten_keys(d: dict, prefix: str = "") -> list[str]:
    """Flatten nested dict keys to dot-notation paths."""
    keys = []
    for k, v in d.items():
        path = f"{prefix}.{k}" if prefix else k
        keys.append(path)
        if isinstance(v, dict):
            keys.extend(_flatten_keys(v, path))
    return keys


def _get_nested(d: dict, path: str) -> Any:
    """Get value at dot-notation path."""
    parts = path.split(".")
    current = d
    for part in parts:
        if not isinstance(current, dict) or part not in current:
            return None
        current = current[part]
    return current


if __name__ == "__main__":
    import json
    import sys

    if len(sys.argv) < 2:
        print("Usage: python -m cyntra.fab.theme_inheritance <theme_id> [themes_dir]")
        sys.exit(1)

    theme_id = sys.argv[1]
    themes_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None

    # Get chain
    chain = get_inheritance_chain(theme_id, themes_dir or Path("."))
    print(f"Inheritance chain for {theme_id}:")
    print(f"  Ancestors: {chain.ancestors}")
    print(f"  Depth: {chain.depth}")

    # Get diff
    diff = compute_theme_diff(theme_id, themes_dir)
    print(f"\nDiff from parent ({diff.parent_id}):")
    print(f"  Overridden: {len(diff.overridden_paths)} paths")
    print(f"  Added: {len(diff.added_paths)} paths")
