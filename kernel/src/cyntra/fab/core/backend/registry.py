"""Backend registry."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Generic, TypeVar

from .base import Backend

T = TypeVar("T", bound=Backend)


@dataclass
class BackendSelection(Generic[T]):
    """Result of backend selection."""

    backend_id: str
    backend: T
    reason: str
    fallback_chain: list[str]


class BackendRegistry(Generic[T]):
    """Generic registry for backends."""

    def __init__(self) -> None:
        self._backends: dict[str, T] = {}
        self._priorities: dict[str, int] = {}
        self._fallback_chains: dict[str, list[str]] = {}

    def register(self, backend_id: str, backend: T, priority: int = 10) -> None:
        self._backends[backend_id] = backend
        self._priorities[backend_id] = priority

    def set_fallback_chain(self, backend_id: str, chain: list[str]) -> None:
        self._fallback_chains[backend_id] = chain

    def get(self, backend_id: str) -> T | None:
        return self._backends.get(backend_id)

    def _filter(self, inputs: Any | None, available_vram_gb: float | None) -> list[str]:
        candidates: list[str] = []
        for backend_id, backend in self._backends.items():
            if inputs is not None and hasattr(backend, "can_handle") and not backend.can_handle(inputs):
                continue
            if available_vram_gb is not None:
                requirements = getattr(backend, "requirements", None)
                if requirements and requirements.vram_gb > available_vram_gb:
                    continue
            candidates.append(backend_id)
        return candidates

    def _make_selection(
        self,
        backend_id: str,
        candidates: list[str],
        fallback_chain: str | None,
    ) -> BackendSelection[T] | None:
        backend = self._backends.get(backend_id)
        if backend is None:
            return None
        chain = self._fallback_chains.get(backend_id, [])
        if fallback_chain:
            chain = [fallback_chain, *chain]
        return BackendSelection(
            backend_id=backend_id,
            backend=backend,
            reason="priority",
            fallback_chain=chain,
        )

    def select(
        self,
        inputs: Any | None = None,
        preferred: str | None = None,
        available_vram_gb: float | None = None,
        fallback_chain: str | None = None,
    ) -> BackendSelection[T] | None:
        candidates = self._filter(inputs, available_vram_gb)
        if not candidates:
            return None
        if preferred and preferred in candidates:
            return self._make_selection(preferred, candidates, fallback_chain)
        sorted_ids = sorted(candidates, key=lambda x: self._priorities.get(x, 10))
        return self._make_selection(sorted_ids[0], candidates, fallback_chain)
