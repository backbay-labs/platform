"""GPU pool manager wiring for backend adapters."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from uuid import uuid4

import structlog

from cyntra.infra.gpu_pool.adapters import AkashAdapter, AkashAdapterConfig, BackendAdapter, WorkerLease
from cyntra.core.scheduler.routing import GpuPoolBackendConfig, GpuPoolConfig, KernelConfig

logger = structlog.get_logger()


@dataclass
class BackendSelection:
    """Selected backend for a GPU lease request."""

    backend_id: str
    reason: str


class GPUPoolManager:
    """Local GPU pool manager that instantiates configured backends."""

    def __init__(
        self,
        config: GpuPoolConfig | None = None,
        *,
        adapters: dict[str, BackendAdapter] | None = None,
    ) -> None:
        self.config = config or GpuPoolConfig()
        self._adapters: dict[str, BackendAdapter] = adapters or {}
        self._register_configured_adapters()

    @classmethod
    def from_kernel_config(cls, config: KernelConfig) -> "GPUPoolManager":
        return cls(config=config.gpu_pool)

    def register_adapter(self, backend_id: str, adapter: BackendAdapter) -> None:
        self._adapters[backend_id] = adapter

    def list_backends(self) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        for backend_id, backend_cfg in self.config.backends.items():
            results.append(
                {
                    "backend": backend_id,
                    "enabled": backend_cfg.enabled,
                    "priority": backend_cfg.priority,
                    "adapter_available": backend_id in self._adapters,
                }
            )
        return results

    def list_capacity(self, backend_id: str | None = None) -> dict[str, Any]:
        if backend_id:
            adapter = self._adapters.get(backend_id)
            if not adapter:
                return {
                    "backend": backend_id,
                    "status": "missing_adapter",
                }
            return adapter.list_capacity()

        results = {}
        for backend in self._sorted_enabled_backends():
            adapter = self._adapters.get(backend)
            if adapter:
                results[backend] = adapter.list_capacity()
        return {"backends": results}

    def request_worker(
        self,
        profile_id: str,
        gpu_type: str | None,
        gpu_count: int,
        ttl_seconds: int,
        *,
        backend_hint: str | None = None,
        pool_id: str | None = None,
        allowed_backends: list[str] | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> WorkerLease:
        candidates = self._candidate_backends(
            backend_hint=backend_hint,
            pool_id=pool_id,
            allowed_backends=allowed_backends,
        )
        if not candidates:
            return WorkerLease(
                lease_id=f"lease_failed_{uuid4().hex[:8]}",
                backend="none",
                state="failed",
                metadata={
                    "error": "No GPU backends available for request.",
                    "backend_hint": backend_hint,
                    "pool_id": pool_id,
                    "allowed_backends": allowed_backends,
                },
            )

        errors: list[dict[str, Any]] = []
        for backend_id in candidates:
            adapter = self._adapters.get(backend_id)
            if not adapter:
                continue
            try:
                return adapter.request_worker(
                    profile_id=profile_id,
                    gpu_type=gpu_type,
                    gpu_count=gpu_count,
                    ttl_seconds=ttl_seconds,
                    metadata=metadata,
                )
            except Exception as exc:  # noqa: BLE001 - surface backend errors
                errors.append({"backend": backend_id, "error": str(exc)})

        return WorkerLease(
            lease_id=f"lease_failed_{uuid4().hex[:8]}",
            backend=candidates[0] if candidates else "none",
            state="failed",
            metadata={
                "error": "All GPU backends failed to provision worker.",
                "backend_hint": backend_hint,
                "pool_id": pool_id,
                "allowed_backends": allowed_backends,
                "errors": errors,
            },
        )

    def release_worker(
        self,
        worker_id: str | None = None,
        *,
        backend_id: str | None = None,
        lease: WorkerLease | None = None,
    ) -> dict[str, Any]:
        if lease:
            backend_id = backend_id or lease.backend
            worker_id = worker_id or lease.worker_id
        if not backend_id or not worker_id:
            return {"status": "error", "error": "backend_id and worker_id required"}
        adapter = self._adapters.get(backend_id)
        if not adapter:
            return {"status": "error", "error": f"backend {backend_id} not registered"}
        return adapter.release_worker(worker_id)

    def health_check(
        self, backend_id: str | None = None, worker_id: str | None = None
    ) -> dict[str, Any]:
        if backend_id:
            adapter = self._adapters.get(backend_id)
            if not adapter:
                return {"backend": backend_id, "status": "missing_adapter"}
            return adapter.health_check(worker_id=worker_id)

        results = {}
        for backend in self._sorted_enabled_backends():
            adapter = self._adapters.get(backend)
            if adapter:
                results[backend] = adapter.health_check(worker_id=worker_id)
        return {"backends": results}

    def select_backend(
        self,
        *,
        backend_hint: str | None = None,
        pool_id: str | None = None,
        allowed_backends: list[str] | None = None,
    ) -> BackendSelection | None:
        candidates = self._candidate_backends(
            backend_hint=backend_hint,
            pool_id=pool_id,
            allowed_backends=allowed_backends,
        )
        if not candidates:
            return None
        if backend_hint and backend_hint in candidates:
            return BackendSelection(backend_id=backend_hint, reason="hint")
        return BackendSelection(backend_id=candidates[0], reason="priority")

    def _candidate_backends(
        self,
        *,
        backend_hint: str | None,
        pool_id: str | None,
        allowed_backends: list[str] | None,
    ) -> list[str]:
        candidates = self._sorted_enabled_backends()
        if pool_id:
            pool_backends = self._pool_backends(pool_id)
            if pool_backends:
                candidates = [b for b in candidates if b in pool_backends]
        if allowed_backends:
            allowed_set = {b for b in allowed_backends}
            candidates = [b for b in candidates if b in allowed_set]
        if backend_hint:
            if backend_hint in candidates:
                return [backend_hint]
            return []
        return candidates

    def _sorted_enabled_backends(self) -> list[str]:
        entries: list[tuple[int, str]] = []
        for backend_id, cfg in self.config.backends.items():
            if not cfg.enabled:
                continue
            if backend_id not in self._adapters:
                continue
            entries.append((cfg.priority, backend_id))
        entries.sort(key=lambda item: (item[0], item[1]))
        return [backend_id for _, backend_id in entries]

    def _pool_backends(self, pool_id: str) -> list[str]:
        for pool in self.config.pools:
            if pool.id == pool_id:
                return pool.backends
        return []

    def _register_configured_adapters(self) -> None:
        for backend_id, backend_cfg in self.config.backends.items():
            if not backend_cfg.enabled or backend_id in self._adapters:
                continue
            adapter = self._build_adapter(backend_id, backend_cfg)
            if adapter:
                self._adapters[backend_id] = adapter

    def _build_adapter(
        self, backend_id: str, backend_cfg: GpuPoolBackendConfig
    ) -> BackendAdapter | None:
        if backend_id == "akash":
            adapter_config = AkashAdapterConfig.from_dict(backend_cfg.config)
            return AkashAdapter(adapter_config)
        logger.debug("GPU backend adapter not implemented", backend=backend_id)
        return None
