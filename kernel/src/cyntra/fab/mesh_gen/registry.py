"""Backend registry for mesh generation."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import structlog

from cyntra.fab.mesh_gen.backends.base import (
    BackendCapability,
    MeshGenBackend,
    MeshGenInput,
)

logger = structlog.get_logger()


@dataclass
class BackendConfig:
    """Configuration for a mesh generation backend."""

    enabled: bool = True
    priority: int = 10  # Lower = higher priority
    config: dict[str, Any] = field(default_factory=dict)


@dataclass
class BackendSelection:
    """Result of backend selection."""

    backend_id: str
    backend: MeshGenBackend
    reason: str
    fallback_chain: list[str] = field(default_factory=list)


class BackendRegistry:
    """
    Registry for mesh generation backends with selection logic.

    Supports:
    - VRAM-aware backend selection
    - Capability-based filtering
    - Priority-based fallback chains
    - Runtime backend registration
    """

    def __init__(self) -> None:
        self._backends: dict[str, MeshGenBackend] = {}
        self._configs: dict[str, BackendConfig] = {}
        self._fallback_chains: dict[str, list[str]] = {
            "default": ["hunyuan3d", "triposg", "craftsman"],
            "high_quality": ["hunyuan3d"],
            "low_vram": ["triposg", "craftsman"],
            "scene": ["midi", "gen3r"],
        }

    def register(
        self,
        backend_id: str,
        backend: MeshGenBackend,
        config: BackendConfig | None = None,
    ) -> None:
        """Register a backend with optional configuration."""
        self._backends[backend_id] = backend
        self._configs[backend_id] = config or BackendConfig()
        logger.debug(
            "Registered mesh_gen backend",
            backend_id=backend_id,
            capabilities=[c.value for c in backend.capabilities],
        )

    def unregister(self, backend_id: str) -> None:
        """Remove a backend from the registry."""
        self._backends.pop(backend_id, None)
        self._configs.pop(backend_id, None)

    def get(self, backend_id: str) -> MeshGenBackend | None:
        """Get a backend by ID."""
        return self._backends.get(backend_id)

    def list_backends(self) -> list[dict[str, Any]]:
        """List all registered backends with their status."""
        results = []
        for backend_id, backend in self._backends.items():
            config = self._configs.get(backend_id, BackendConfig())
            results.append({
                "id": backend_id,
                "name": backend.name,
                "enabled": config.enabled,
                "priority": config.priority,
                "capabilities": [c.value for c in backend.capabilities],
                "vram_gb": backend.requirements.vram_gb,
                "is_loaded": backend.is_loaded,
            })
        return sorted(results, key=lambda x: x["priority"])

    def select(
        self,
        inputs: MeshGenInput | None = None,
        required_capabilities: list[BackendCapability] | None = None,
        preferred_backend: str | None = None,
        available_vram_gb: float | None = None,
        fallback_chain: str | None = None,
    ) -> BackendSelection | None:
        """
        Select the best backend for the given requirements.

        Selection priority:
        1. User-specified preferred_backend (if available and capable)
        2. Filter by VRAM requirements
        3. Filter by required capabilities
        4. Filter by input compatibility
        5. Sort by priority
        6. Return first match with fallback chain

        Args:
            inputs: Input specification to check compatibility
            required_capabilities: Capabilities the backend must support
            preferred_backend: User-specified backend preference
            available_vram_gb: Available VRAM for filtering
            fallback_chain: Named fallback chain to use

        Returns:
            BackendSelection with selected backend and fallbacks, or None
        """
        candidates = self._filter_candidates(
            inputs=inputs,
            required_capabilities=required_capabilities,
            available_vram_gb=available_vram_gb,
        )

        if not candidates:
            logger.warning(
                "No suitable mesh_gen backend found",
                required_capabilities=required_capabilities,
                available_vram_gb=available_vram_gb,
            )
            return None

        # Check preferred backend first
        if preferred_backend and preferred_backend in candidates:
            backend = self._backends[preferred_backend]
            fallbacks = self._get_fallbacks(
                preferred_backend, candidates, fallback_chain
            )
            return BackendSelection(
                backend_id=preferred_backend,
                backend=backend,
                reason="preferred",
                fallback_chain=fallbacks,
            )

        # Sort by priority and select first
        sorted_candidates = sorted(
            candidates,
            key=lambda bid: self._configs.get(bid, BackendConfig()).priority,
        )
        selected_id = sorted_candidates[0]
        backend = self._backends[selected_id]
        fallbacks = self._get_fallbacks(selected_id, sorted_candidates, fallback_chain)

        return BackendSelection(
            backend_id=selected_id,
            backend=backend,
            reason="priority",
            fallback_chain=fallbacks,
        )

    def _filter_candidates(
        self,
        inputs: MeshGenInput | None,
        required_capabilities: list[BackendCapability] | None,
        available_vram_gb: float | None,
    ) -> list[str]:
        """Filter backends by requirements."""
        candidates = []

        for backend_id, backend in self._backends.items():
            config = self._configs.get(backend_id, BackendConfig())

            # Skip disabled backends
            if not config.enabled:
                continue

            # Check VRAM requirements
            if available_vram_gb is not None:
                if backend.requirements.vram_gb > available_vram_gb:
                    continue

            # Check required capabilities
            if required_capabilities:
                if not all(backend.supports(cap) for cap in required_capabilities):
                    continue

            # Check input compatibility
            if inputs and not backend.can_handle(inputs):
                continue

            candidates.append(backend_id)

        return candidates

    def _get_fallbacks(
        self,
        selected_id: str,
        candidates: list[str],
        fallback_chain_name: str | None,
    ) -> list[str]:
        """Get fallback chain for selected backend."""
        # Use named chain if specified
        if fallback_chain_name and fallback_chain_name in self._fallback_chains:
            chain = self._fallback_chains[fallback_chain_name]
            return [bid for bid in chain if bid in candidates and bid != selected_id]

        # Otherwise use remaining candidates
        return [bid for bid in candidates if bid != selected_id]

    def set_fallback_chain(self, name: str, backends: list[str]) -> None:
        """Define a named fallback chain."""
        self._fallback_chains[name] = backends


def create_default_registry() -> BackendRegistry:
    """Create a registry with default backends registered."""
    from cyntra.fab.mesh_gen.backends.hunyuan3d import Hunyuan3DBackend

    registry = BackendRegistry()

    # Register Hunyuan3D (default high-quality backend)
    registry.register(
        "hunyuan3d",
        Hunyuan3DBackend(),
        BackendConfig(enabled=True, priority=1),
    )

    return registry
