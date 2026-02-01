"""Local asset vault helpers."""

from __future__ import annotations

import hashlib
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml


@dataclass
class VaultAddon:
    id: str
    kind: str
    local_path: Path
    install_path: Path
    sha256: str | None
    godot_min: str | None
    upstream: str | None
    pinned_ref: str | None
    license: str | None
    why: str | None


@dataclass
class VaultTemplate:
    id: str
    kind: str
    local_path: Path
    sha256: str | None
    godot_min: str | None
    upstream: str | None
    pinned_ref: str | None
    version: str | None
    why: str | None


class VaultRegistry:
    def __init__(self, vault_root: Path, catalog: dict[str, Any]) -> None:
        self.vault_root = vault_root
        self._catalog = catalog
        self._addons: list[VaultAddon] | None = None
        self._templates: list[VaultTemplate] | None = None

    @classmethod
    def load(cls, vault_root: Path) -> VaultRegistry:
        catalog_path = vault_root / "catalog.yaml"
        catalog = yaml.safe_load(catalog_path.read_text(encoding="utf-8"))
        if not isinstance(catalog, dict):
            raise ValueError("Vault catalog must be a YAML object")
        return cls(vault_root=vault_root, catalog=catalog)

    def _addon_entries(self) -> list[VaultAddon]:
        if self._addons is not None:
            return self._addons

        addons: list[VaultAddon] = []
        for item in self._catalog.get("addons", []) or []:
            if not isinstance(item, dict):
                continue
            addon_id = str(item.get("id") or "")
            if not addon_id:
                continue
            local_path = self.vault_root / "godot" / "addons" / addon_id / "addon"
            install_path = Path(str(item.get("install_path") or f"addons/{addon_id}"))
            addons.append(
                VaultAddon(
                    id=addon_id,
                    kind=str(item.get("kind") or ""),
                    local_path=local_path,
                    install_path=install_path,
                    sha256=item.get("sha256"),
                    godot_min=item.get("godot_min"),
                    upstream=item.get("upstream"),
                    pinned_ref=item.get("pinned_ref"),
                    license=item.get("license"),
                    why=item.get("why"),
                )
            )
        self._addons = addons
        return addons

    def _template_entries(self) -> list[VaultTemplate]:
        if self._templates is not None:
            return self._templates

        templates: list[VaultTemplate] = []
        for item in self._catalog.get("templates", []) or []:
            if not isinstance(item, dict):
                continue
            template_id = str(item.get("id") or "")
            if not template_id:
                continue
            local_path = self.vault_root / "godot" / "templates" / template_id / "project"
            templates.append(
                VaultTemplate(
                    id=template_id,
                    kind=str(item.get("kind") or ""),
                    local_path=local_path,
                    sha256=item.get("sha256"),
                    godot_min=item.get("godot_min"),
                    upstream=item.get("upstream"),
                    pinned_ref=item.get("pinned_ref"),
                    version=item.get("version"),
                    why=item.get("why"),
                )
            )
        self._templates = templates
        return templates

    def list_addons(self, kind: str | None = None) -> list[dict[str, Any]]:
        addons = self._catalog.get("addons", []) or []
        if kind:
            return [a for a in addons if isinstance(a, dict) and a.get("kind") == kind]
        return [a for a in addons if isinstance(a, dict)]

    def list_templates(self) -> list[dict[str, Any]]:
        return [t for t in (self._catalog.get("templates", []) or []) if isinstance(t, dict)]

    def get_addon(self, addon_id: str) -> VaultAddon | None:
        for addon in self._addon_entries():
            if addon.id == addon_id:
                return addon
        return None

    def get_template(self, template_id: str) -> VaultTemplate | None:
        for template in self._template_entries():
            if template.id == template_id:
                return template
        return None

    def resolve_world_addons(self, required_addons: list[dict[str, Any]]) -> list[VaultAddon]:
        resolved: list[VaultAddon] = []
        for item in required_addons:
            if not isinstance(item, dict):
                continue
            addon_id = str(item.get("id") or "")
            if not addon_id:
                continue
            addon = self.get_addon(addon_id)
            if addon is None:
                if item.get("required", False):
                    continue
                continue
            resolved.append(addon)
        return resolved

    def install_addon(self, addon_id: str, project_dir: Path, verify_hash: bool = True) -> bool:
        addon = self.get_addon(addon_id)
        if addon is None or not addon.local_path.exists():
            return False

        if verify_hash and addon.sha256:
            actual = self._compute_dir_hash(addon.local_path)
            if actual != addon.sha256:
                return False

        dest = project_dir / addon.install_path
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.exists():
            shutil.rmtree(dest)
        shutil.copytree(addon.local_path, dest)
        return True

    def copy_template(self, template_id: str, target_dir: Path, verify_hash: bool = True) -> bool:
        template = self.get_template(template_id)
        if template is None or not template.local_path.exists():
            return False

        if verify_hash and template.sha256:
            actual = self._compute_dir_hash(template.local_path)
            if actual != template.sha256:
                return False

        if target_dir.exists():
            shutil.rmtree(target_dir)
        shutil.copytree(template.local_path, target_dir)
        return True

    def _compute_dir_hash(self, dir_path: Path) -> str:
        hasher = hashlib.sha256()
        for file_path in sorted(dir_path.rglob("*")):
            if file_path.is_file():
                rel_path = file_path.relative_to(dir_path)
                hasher.update(str(rel_path).encode())
                hasher.update(file_path.read_bytes())
        return hasher.hexdigest()


_VAULT_REGISTRY: VaultRegistry | None = None


def _find_vault_root(start: Path) -> Path | None:
    for candidate in [start.resolve(), *start.resolve().parents]:
        vault = candidate / "fab" / "library" / "vault"
        if (vault / "catalog.yaml").exists():
            return vault
    return None


def get_vault_registry() -> VaultRegistry:
    global _VAULT_REGISTRY
    if _VAULT_REGISTRY is not None:
        return _VAULT_REGISTRY

    vault_root = _find_vault_root(Path.cwd())
    if vault_root is None:
        raise FileNotFoundError("Vault root not found (expected fab/library/vault/catalog.yaml)")

    _VAULT_REGISTRY = VaultRegistry.load(vault_root)
    return _VAULT_REGISTRY


def get_addon(addon_id: str) -> VaultAddon | None:
    return get_vault_registry().get_addon(addon_id)


def get_template(template_id: str) -> VaultTemplate | None:
    return get_vault_registry().get_template(template_id)


def install_addon(addon_id: str, project_dir: Path, verify_hash: bool = True) -> bool:
    return get_vault_registry().install_addon(addon_id, project_dir, verify_hash=verify_hash)


def copy_template(template_id: str, target_dir: Path, verify_hash: bool = True) -> bool:
    return get_vault_registry().copy_template(template_id, target_dir, verify_hash=verify_hash)


__all__ = [
    "VaultRegistry",
    "VaultAddon",
    "VaultTemplate",
    "get_vault_registry",
    "get_addon",
    "get_template",
    "install_addon",
    "copy_template",
]
