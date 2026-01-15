"""GPU pool backend adapter interface."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol


@dataclass
class WorkerLease:
    """Lightweight lease record returned by adapters."""

    lease_id: str
    backend: str
    state: str
    worker_id: str | None = None
    endpoint: str | None = None
    artifacts_uri: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class BackendAdapter(Protocol):
    """Protocol for GPU backend adapters."""

    backend_id: str

    def list_capacity(self) -> dict[str, Any]:
        ...

    def request_worker(
        self,
        profile_id: str,
        gpu_type: str | None,
        gpu_count: int,
        ttl_seconds: int,
        metadata: dict[str, Any] | None = None,
    ) -> WorkerLease:
        ...

    def release_worker(self, worker_id: str) -> dict[str, Any]:
        ...

    def health_check(self, worker_id: str | None = None) -> dict[str, Any]:
        ...
