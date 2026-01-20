"""Fab template registry + lightweight adherence checks.

The canonical on-disk registry lives at `fab/library/templates/registry.json`.
This module provides a small runtime wrapper that is safe to import even when
the rest of the Fab toolchain (Blender, ML deps, etc) is unavailable.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


@dataclass(frozen=True)
class TemplateEntry:
    template_id: str
    category: str
    version: str
    path: Path
    description: str | None = None
    constraints: dict[str, Any] = field(default_factory=dict)
    golden_scores: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class TemplateAdherenceResult:
    passed: bool
    reasons: list[str] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {"passed": self.passed, "reasons": list(self.reasons), "metrics": dict(self.metrics)}


class TemplateRegistry:
    """Loads and queries the template registry."""

    def __init__(self, registry_path: Path | None = None) -> None:
        if registry_path is None:
            repo_root = _find_repo_root(Path(__file__).resolve())
            registry_path = repo_root / "fab" / "library" / "templates" / "registry.json"
        self.registry_path = registry_path
        self._templates: dict[str, TemplateEntry] = {}
        self._load()

    def _load(self) -> None:
        if not self.registry_path.exists():
            return
        payload = json.loads(self.registry_path.read_text(encoding="utf-8"))
        templates = payload.get("templates") if isinstance(payload, dict) else None
        if not isinstance(templates, list):
            return

        root = self.registry_path.parent
        for item in templates:
            if not isinstance(item, dict):
                continue
            template_id = str(item.get("template_id") or "").strip()
            category = str(item.get("category") or "").strip()
            version = str(item.get("version") or "").strip()
            rel_path = str(item.get("path") or "").strip()
            if not template_id or not category or not version or not rel_path:
                continue
            entry = TemplateEntry(
                template_id=template_id,
                category=category,
                version=version,
                path=(root / rel_path).resolve(),
                description=item.get("description"),
                constraints=dict(item.get("constraints") or {}),
                golden_scores=dict(item.get("golden_scores") or {}),
            )
            self._templates[template_id] = entry

    def get_template(self, template_id: str | None) -> TemplateEntry | None:
        if not template_id:
            return None
        return self._templates.get(template_id)

    def list_templates(self) -> list[TemplateEntry]:
        return list(self._templates.values())


class TemplateChecker:
    """Basic template adherence checker.

    This intentionally implements only lightweight checks (no Blender needed).
    """

    def __init__(self, template: TemplateEntry) -> None:
        self._template = template

    def check_adherence(
        self,
        *,
        asset_bounds: Any | None = None,
        asset_parts: Any | None = None,
        asset_triangle_count: int = 0,
        template_triangle_count: int = 0,
    ) -> TemplateAdherenceResult:
        reasons: list[str] = []
        metrics: dict[str, Any] = {
            "asset_triangle_count": int(asset_triangle_count or 0),
            "template_triangle_count": int(template_triangle_count or 0),
        }

        constraints = self._template.constraints or {}

        required_parts = constraints.get("required_parts")
        if isinstance(required_parts, list) and required_parts:
            missing: list[str] = []
            if isinstance(asset_parts, (list, tuple, set)):
                asset_part_set = {str(p) for p in asset_parts}
                for part in required_parts:
                    if str(part) not in asset_part_set:
                        missing.append(str(part))
            else:
                missing = [str(p) for p in required_parts]
            if missing:
                reasons.append(f"missing_required_parts:{','.join(missing)}")
                metrics["missing_required_parts"] = missing

        bounds_cfg = constraints.get("bounds_m")
        if isinstance(bounds_cfg, dict) and asset_bounds is not None:
            # Accept either {"length": x, ...} or {"length": [min,max], ...}
            for dim in ("length", "width", "height"):
                rng = bounds_cfg.get(dim)
                if not (isinstance(rng, (list, tuple)) and len(rng) == 2):
                    continue
                try:
                    lo = float(rng[0])
                    hi = float(rng[1])
                except Exception:
                    continue
                value = None
                if isinstance(asset_bounds, dict) and dim in asset_bounds:
                    try:
                        value = float(asset_bounds[dim])
                    except Exception:
                        value = None
                if value is None:
                    continue
                if value < lo or value > hi:
                    reasons.append(f"bounds_{dim}_out_of_range")
                    metrics[f"bounds_{dim}"] = value

        passed = not reasons
        return TemplateAdherenceResult(passed=passed, reasons=reasons, metrics=metrics)


def get_template_registry() -> TemplateRegistry:
    return TemplateRegistry()


def check_template_adherence(
    template: TemplateEntry,
    *,
    asset_bounds: Any | None = None,
    asset_parts: Any | None = None,
    asset_triangle_count: int = 0,
    template_triangle_count: int = 0,
) -> TemplateAdherenceResult:
    return TemplateChecker(template).check_adherence(
        asset_bounds=asset_bounds,
        asset_parts=asset_parts,
        asset_triangle_count=asset_triangle_count,
        template_triangle_count=template_triangle_count,
    )


TemplateManifest = dict[str, Any]

__all__ = [
    "TemplateAdherenceResult",
    "TemplateChecker",
    "TemplateEntry",
    "TemplateManifest",
    "TemplateRegistry",
    "check_template_adherence",
    "get_template_registry",
]

