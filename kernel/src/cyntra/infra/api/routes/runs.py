"""
Run status and streaming endpoints.

Provides real-time access to execution progress via SSE and WebSocket.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any, AsyncGenerator

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from cyntra.infra.api.server import get_config

router = APIRouter()


def _get_run_dir(run_id: str) -> Path:
    """Get the run directory for a run ID."""
    config = get_config()
    return config.runs_dir / run_id


def _load_proof(run_dir: Path) -> dict[str, Any] | None:
    """Load proof.json if it exists."""
    proof_path = run_dir / "proof.json"
    if proof_path.exists():
        try:
            return json.loads(proof_path.read_text())
        except (json.JSONDecodeError, OSError):
            return None
    return None


def _load_events(run_dir: Path, limit: int = 100) -> list[dict[str, Any]]:
    """Load recent events from telemetry.jsonl."""
    telemetry_path = run_dir / "telemetry.jsonl"
    events = []

    if telemetry_path.exists():
        try:
            lines = telemetry_path.read_text().splitlines()
            for line in lines[-limit:]:
                if line.strip():
                    try:
                        events.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue
        except OSError:
            pass

    return events


def _load_json_file(run_dir: Path, filename: str) -> dict[str, Any]:
    """Load a JSON file from a run directory."""
    path = run_dir / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"{filename} not found for run")
    try:
        data = json.loads(path.read_text())
    except (json.JSONDecodeError, OSError) as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load {filename}") from exc
    if not isinstance(data, dict):
        raise HTTPException(status_code=500, detail=f"Invalid {filename} format")
    return data


@router.get("/{run_id}")
async def get_run_status(run_id: str) -> dict[str, Any]:
    """
    Get current status of a run.

    Returns run metadata, status, and recent events.
    """
    run_dir = _get_run_dir(run_id)

    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")

    proof = _load_proof(run_dir)
    events = _load_events(run_dir, limit=50)

    # Determine status from proof or events
    if proof:
        status = proof.get("status", "unknown")
    elif events:
        last_event = events[-1]
        if last_event.get("type") == "completed":
            status = last_event.get("status", "completed")
        elif last_event.get("type") == "error":
            status = "failed"
        else:
            status = "running"
    else:
        status = "pending"

    return {
        "run_id": run_id,
        "status": status,
        "proof": proof,
        "events": events,
        "event_count": len(events),
    }


@router.get("/{run_id}/receipt")
async def get_run_receipt(run_id: str) -> dict[str, Any]:
    """
    Fetch the generated run receipt (`receipt.json`).

    This is useful for downstream systems (BFFs, publishers) that need the
    canonical RunReceipt payload to publish/attest or index.
    """
    run_dir = _get_run_dir(run_id)
    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")
    return _load_json_file(run_dir, "receipt.json")


@router.get("/{run_id}/bundle_pointer")
async def get_run_bundle_pointer(run_id: str) -> dict[str, Any]:
    """
    Fetch the bundle pointer (`bundle_pointer.json`) if present.

    This file is produced when a bundle store is configured during finalization.
    """
    run_dir = _get_run_dir(run_id)
    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")
    return _load_json_file(run_dir, "bundle_pointer.json")


async def _stream_telemetry(
    run_dir: Path,
    timeout: float = 600.0,
) -> AsyncGenerator[str, None]:
    """
    Stream telemetry events as SSE.

    Tails the telemetry.jsonl file and yields new events.
    Stops when proof.json indicates completion or timeout.
    """
    telemetry_path = run_dir / "telemetry.jsonl"
    proof_path = run_dir / "proof.json"

    last_position = 0
    start_time = asyncio.get_event_loop().time()

    while True:
        # Check timeout
        if asyncio.get_event_loop().time() - start_time > timeout:
            yield f"data: {json.dumps({'type': 'timeout', 'message': 'Stream timeout reached'})}\n\n"
            break

        # Read new events
        if telemetry_path.exists():
            try:
                with open(telemetry_path, "r") as f:
                    f.seek(last_position)
                    for line in f:
                        if line.strip():
                            yield f"data: {line.strip()}\n\n"
                    last_position = f.tell()
            except OSError:
                pass

        # Check if run completed
        if proof_path.exists():
            try:
                proof = json.loads(proof_path.read_text())
                status = proof.get("status", "unknown")
                if status in ("success", "failed", "timeout", "partial"):
                    yield f"data: {json.dumps({'type': 'run_completed', 'status': status, 'proof': proof})}\n\n"
                    break
            except (json.JSONDecodeError, OSError):
                pass

        # Small delay before next check
        await asyncio.sleep(0.1)


@router.get("/{run_id}/stream")
async def stream_run_events(run_id: str) -> StreamingResponse:
    """
    Stream run events via Server-Sent Events (SSE).

    Connect to this endpoint to receive real-time updates as the run progresses.
    Events are JSON-encoded and follow the SSE format.

    Event types:
    - started: Run has started
    - tool_call: Toolchain made a tool call
    - response_chunk: Partial response from LLM
    - completed: Run finished (success/failed/timeout)
    - error: An error occurred
    - run_completed: Final event with proof data
    """
    run_dir = _get_run_dir(run_id)

    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")

    return StreamingResponse(
        _stream_telemetry(run_dir),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # Disable nginx buffering
        },
    )


@router.websocket("/{run_id}/ws")
async def websocket_run_events(websocket: WebSocket, run_id: str) -> None:
    """
    Stream run events via WebSocket.

    Alternative to SSE for clients that prefer WebSocket.
    Includes heartbeat messages every 10 seconds.
    """
    run_dir = _get_run_dir(run_id)

    if not run_dir.exists():
        await websocket.close(code=4004, reason=f"Run {run_id} not found")
        return

    await websocket.accept()

    telemetry_path = run_dir / "telemetry.jsonl"
    proof_path = run_dir / "proof.json"

    last_position = 0
    last_heartbeat = asyncio.get_event_loop().time()
    heartbeat_interval = 10.0

    try:
        while True:
            current_time = asyncio.get_event_loop().time()

            # Send heartbeat
            if current_time - last_heartbeat >= heartbeat_interval:
                await websocket.send_json({"type": "heartbeat", "timestamp": current_time})
                last_heartbeat = current_time

            # Read new events
            if telemetry_path.exists():
                try:
                    with open(telemetry_path, "r") as f:
                        f.seek(last_position)
                        for line in f:
                            if line.strip():
                                try:
                                    event = json.loads(line.strip())
                                    await websocket.send_json(event)
                                except json.JSONDecodeError:
                                    continue
                        last_position = f.tell()
                except OSError:
                    pass

            # Check if run completed
            if proof_path.exists():
                try:
                    proof = json.loads(proof_path.read_text())
                    status = proof.get("status", "unknown")
                    if status in ("success", "failed", "timeout", "partial"):
                        await websocket.send_json({
                            "type": "run_completed",
                            "status": status,
                            "proof": proof,
                        })
                        break
                except (json.JSONDecodeError, OSError):
                    pass

            await asyncio.sleep(0.1)

    except WebSocketDisconnect:
        pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass


@router.get("/{run_id}/events")
async def get_run_events(
    run_id: str,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    """
    Get paginated events for a run.

    Useful for fetching historical events or catching up after disconnect.
    """
    run_dir = _get_run_dir(run_id)

    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")

    telemetry_path = run_dir / "telemetry.jsonl"
    events = []

    if telemetry_path.exists():
        try:
            lines = telemetry_path.read_text().splitlines()
            for line in lines:
                if line.strip():
                    try:
                        events.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue
        except OSError:
            pass

    total = len(events)
    events = events[offset : offset + limit]

    return {
        "run_id": run_id,
        "events": events,
        "total": total,
        "offset": offset,
        "limit": limit,
    }
