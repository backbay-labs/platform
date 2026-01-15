"""
Workbench Provider - Controlled reverse engineering workbench execution.

This provider is scaffolding for Ghidra-style workbenches. It is intended
for future container-backed execution with strict policy enforcement.
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from cyntra.core.providers.base import ExecutionContext, ExecutionResult, SandboxProvider
from cyntra.core.providers.capabilities import ExecutionCapabilities

logger = logging.getLogger(__name__)


class WorkbenchProvider(SandboxProvider):
    """
    Workbench execution provider (scaffolding).

    Intended for controlled RE environments (Ghidra, pwnboxes) with
    strict policy envelopes and telemetry capture.
    """

    name = "workbench"
    capabilities = ExecutionCapabilities(
        gpu=False,
        isolation_level="container",
        max_runtime=timedelta(hours=6),
        max_concurrent=4,
        persistent_volume=True,
        network_egress=False,
        network_policy=True,
        process_telemetry=True,
        file_telemetry=True,
        network_telemetry=True,
        gui_access=True,
    )

    def __init__(self, config: dict[str, Any] | None = None):
        self.config = config or {}
        self.workbench_root = Path(self.config.get("workbench_root", ".cyntra/workbenches"))
        self.workbench_root.mkdir(parents=True, exist_ok=True)
        self._sandboxes: dict[str, Path] = {}

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        """Execute a workbench session (stub)."""
        start_time = datetime.utcnow()
        ctx.ensure_shields()

        if ctx.ledger_writer or ctx.shield_manager:
            from cyntra.trust.ledger.events import StepStartedEvent
            await ctx.emit_event(StepStartedEvent(
                run_id=ctx.run_id,
                step_id=ctx.step_id,
                provider=self.name,
                manifest_id=ctx.manifest.manifest_id if ctx.manifest else "",
            ))

        sandbox_id = await self.create_sandbox(ctx)
        sandbox_path = self._sandboxes.get(sandbox_id)

        stub_payload = {
            "status": "not_implemented",
            "message": "WorkbenchProvider is scaffolding only.",
            "run_id": ctx.run_id,
            "sandbox_id": sandbox_id,
            "created_at": start_time.isoformat() + "Z",
        }

        artifacts: dict[str, Path | bytes] = {}
        if sandbox_path:
            stub_path = sandbox_path / "workbench_stub.json"
            stub_path.write_text(json.dumps(stub_payload, indent=2))
            artifacts["workbench_stub"] = stub_path

        if ctx.ledger_writer or ctx.shield_manager:
            from cyntra.trust.ledger.events import StepCompletedEvent
            await ctx.emit_event(StepCompletedEvent(
                run_id=ctx.run_id,
                step_id=ctx.step_id,
                status="error",
                duration_ms=int((datetime.utcnow() - start_time).total_seconds() * 1000),
                exit_code=1,
            ))

        return ExecutionResult(
            status="error",
            exit_code=1,
            artifacts=artifacts,
            error_message="WorkbenchProvider not implemented.",
            started_at=start_time,
            completed_at=datetime.utcnow(),
        )

    async def stream_logs(self, ctx: ExecutionContext) -> AsyncIterator[str]:
        """Stream logs from a running execution (stub)."""
        return
        yield  # pragma: no cover

    async def cancel(self, ctx: ExecutionContext) -> bool:
        """Cancel a running execution (stub)."""
        return False

    async def health_check(self) -> bool:
        """Check provider health (stub)."""
        return self.workbench_root.exists()

    async def create_sandbox(self, ctx: ExecutionContext) -> str:
        """Create a sandbox directory for the workbench session."""
        sandbox_id = f"workbench-{ctx.run_id}"
        sandbox_path = self.workbench_root / sandbox_id
        sandbox_path.mkdir(parents=True, exist_ok=True)
        self._sandboxes[sandbox_id] = sandbox_path
        return sandbox_id

    async def destroy_sandbox(self, sandbox_id: str) -> None:
        """Destroy a sandbox (stub cleanup)."""
        self._sandboxes.pop(sandbox_id, None)
