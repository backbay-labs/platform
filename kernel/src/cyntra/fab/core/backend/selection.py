"""Backend selection helpers."""

from __future__ import annotations

from .registry import BackendRegistry, BackendSelection


class BackendSelector:
    """Helper that wraps BackendRegistry selection."""

    def __init__(self, registry: BackendRegistry):
        self._registry = registry

    def select(self, **kwargs) -> BackendSelection | None:
        return self._registry.select(**kwargs)
