"""
Dispatch endpoints for executing issues via toolchains.
"""

from __future__ import annotations

import uuid
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from cyntra.infra.api.server import get_config, get_state_manager

router = APIRouter()
logger = logging.getLogger(__name__)


class DispatchRequest(BaseModel):
    """Request body for dispatching an issue."""

    toolchain: str | None = Field(
        None,
        description="Target toolchain (codex, claude, opencode, crush). If not specified, uses routing rules.",
    )
    speculate: bool = Field(
        False,
        description="Enable speculate+vote mode with parallel execution",
    )
    parallelism: int = Field(
        2,
        ge=1,
        le=5,
        description="Number of parallel executions in speculate mode",
    )
    dry_run: bool = Field(
        False,
        description="Preview what would happen without executing",
    )


class DispatchResponse(BaseModel):
    """Response from a dispatch request."""

    run_id: str
    issue_id: str
    workcell_id: str | None = None
    toolchain: str | None = None
    status: str
    stream_url: str
    ws_url: str


async def _execute_dispatch(
    config: Any,
    issue: Any,
    run_id: str,
    run_dir: Path,
    toolchain: str | None,
    speculate: bool,
    parallelism: int,
) -> None:
    """
    Background task for dispatch execution.

    This runs the actual toolchain execution asynchronously.
    """
    import json

    from cyntra.core.dispatcher import Dispatcher
    from cyntra.trust.primitives.pipeline import finalize_run_artifacts
    from cyntra.core.workcell.manager import WorkcellManager

    # Create workcell
    wc_manager = WorkcellManager(config)
    workcell_path = wc_manager.create_workcell(issue.id)

    # Write initial telemetry event
    telemetry_path = run_dir / "telemetry.jsonl"
    with open(telemetry_path, "a") as f:
        f.write(
            json.dumps(
                {
                    "type": "started",
                    "timestamp": datetime.now(UTC).isoformat(),
                    "run_id": run_id,
                    "issue_id": issue.id,
                    "workcell_id": workcell_path.name,
                    "toolchain": toolchain,
                    "speculate": speculate,
                }
            )
            + "\n"
        )

    try:
        dispatcher = Dispatcher(config)

        if speculate:
            # Create multiple workcells for speculation
            result = await dispatcher.dispatch_speculate_async(
                issue=issue,
                parallelism=parallelism,
                toolchain_override=toolchain,
            )
        else:
            result = dispatcher.dispatch(
                issue=issue,
                workcell_path=workcell_path,
                toolchain_override=toolchain,
            )

        # Write completion event
        with open(telemetry_path, "a") as f:
            f.write(
                json.dumps(
                    {
                        "type": "completed",
                        "timestamp": datetime.now(UTC).isoformat(),
                        "run_id": run_id,
                        "status": result.status if hasattr(result, "status") else "success",
                    }
                )
                + "\n"
            )

        # Write proof.json
        proof_path = run_dir / "proof.json"
        proof_data = {
            "run_id": run_id,
            "issue_id": issue.id,
            "status": result.status if hasattr(result, "status") else "success",
            "completed_at": datetime.now(UTC).isoformat(),
        }
        if hasattr(result, "to_dict"):
            proof_data.update(result.to_dict())
        proof_path.write_text(json.dumps(proof_data, indent=2))

        try:
            finalize_run_artifacts(run_dir)
        except Exception:
            logger.exception("Failed to finalize trust artifacts", extra={"run_id": run_id})

    except Exception as e:
        # Write error event
        with open(telemetry_path, "a") as f:
            f.write(
                json.dumps(
                    {
                        "type": "error",
                        "timestamp": datetime.now(UTC).isoformat(),
                        "run_id": run_id,
                        "error": str(e),
                    }
                )
                + "\n"
            )

        # Write failed proof
        proof_path = run_dir / "proof.json"
        proof_path.write_text(
            json.dumps(
                {
                    "run_id": run_id,
                    "issue_id": issue.id,
                    "status": "failed",
                    "error": str(e),
                    "completed_at": datetime.now(UTC).isoformat(),
                },
                indent=2,
            )
        )


@router.post("/issues/{issue_id}/dispatch", response_model=DispatchResponse)
async def dispatch_issue(
    issue_id: str,
    request: DispatchRequest,
    background_tasks: BackgroundTasks,
) -> DispatchResponse:
    """
    Dispatch an issue to a toolchain for execution.

    Returns immediately with a run_id and stream URL.
    Use the stream URL to follow execution progress in real-time.
    """
    config = get_config()
    state_manager = get_state_manager()

    # Load issue
    graph = state_manager.load_graph()
    issue = graph.get_issue(issue_id)

    if not issue:
        raise HTTPException(status_code=404, detail=f"Issue {issue_id} not found")

    # Check issue status
    if issue.status not in ("open", "ready", None):
        raise HTTPException(
            status_code=400,
            detail=f"Issue {issue_id} has status '{issue.status}', expected 'open' or 'ready'",
        )

    # Generate run ID
    run_id = str(uuid.uuid4())

    # Create run directory
    run_dir = config.runs_dir / run_id
    run_dir.mkdir(parents=True, exist_ok=True)

    # Determine toolchain
    toolchain = request.toolchain or issue.dk_tool_hint

    if request.dry_run:
        # Return preview without executing
        return DispatchResponse(
            run_id=run_id,
            issue_id=issue_id,
            workcell_id=None,
            toolchain=toolchain,
            status="dry_run",
            stream_url=f"/api/runs/{run_id}/stream",
            ws_url=f"/api/runs/{run_id}/ws",
        )

    # Mark issue as in_progress
    state_manager.update_issue_status(issue_id, "in_progress")

    # Start background execution
    background_tasks.add_task(
        _execute_dispatch,
        config=config,
        issue=issue,
        run_id=run_id,
        run_dir=run_dir,
        toolchain=toolchain,
        speculate=request.speculate,
        parallelism=request.parallelism,
    )

    return DispatchResponse(
        run_id=run_id,
        issue_id=issue_id,
        workcell_id=None,  # Will be created in background
        toolchain=toolchain,
        status="dispatched",
        stream_url=f"/api/runs/{run_id}/stream",
        ws_url=f"/api/runs/{run_id}/ws",
    )
