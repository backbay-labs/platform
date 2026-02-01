"""
Kernel event streaming endpoints.

Provides list + SSE + WebSocket access to `.cyntra/logs/events.jsonl`.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any, AsyncGenerator

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from cyntra.infra.api.server import get_event_reader

router = APIRouter()


def _get_events_path() -> Path:
    reader = get_event_reader()
    return reader.events_file


def _event_matches(
    event: dict[str, Any],
    event_type: str | None,
    issue_id: str | None,
    task_id: str | None,
) -> bool:
    if event_type and event.get("type") != event_type:
        return False
    if issue_id and event.get("issue_id") != issue_id:
        return False
    if task_id:
        data = event.get("data") or {}
        if isinstance(data, dict) and data.get("task_id") != task_id:
            return False
    return True


def _load_events(
    *,
    limit: int,
    offset: int,
    event_type: str | None,
    issue_id: str | None,
    task_id: str | None,
) -> list[dict[str, Any]]:
    events_path = _get_events_path()
    if not events_path.exists():
        return []

    events: list[dict[str, Any]] = []
    try:
        with events_path.open("r", encoding="utf-8") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    event = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if _event_matches(event, event_type, issue_id, task_id):
                    events.append(event)
    except OSError as exc:
        raise HTTPException(status_code=500, detail="Failed to read events log") from exc

    return events[offset : offset + limit]


@router.get("")
async def list_events(
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    event_type: str | None = Query(None, alias="type"),
    issue_id: str | None = Query(None),
    task_id: str | None = Query(None),
) -> dict[str, Any]:
    """
    List kernel events from the events log.

    Supports filtering by event type, issue_id, and task_id.
    """
    events = _load_events(
        limit=limit,
        offset=offset,
        event_type=event_type,
        issue_id=issue_id,
        task_id=task_id,
    )

    return {
        "events": events,
        "offset": offset,
        "limit": limit,
        "count": len(events),
    }


async def _stream_events(
    *,
    event_type: str | None = None,
    issue_id: str | None = None,
    task_id: str | None = None,
    timeout: float = 600.0,
) -> AsyncGenerator[str, None]:
    """
    Stream events.jsonl as SSE.

    Tails the events file and yields matching events as they appear.
    """
    events_path = _get_events_path()
    last_position = 0
    start_time = asyncio.get_event_loop().time()

    while True:
        if asyncio.get_event_loop().time() - start_time > timeout:
            yield f"data: {json.dumps({'type': 'timeout', 'message': 'Stream timeout reached'})}\n\n"
            break

        if events_path.exists():
            try:
                with events_path.open("r", encoding="utf-8") as f:
                    f.seek(last_position)
                    for line in f:
                        if not line.strip():
                            continue
                        try:
                            event = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        if _event_matches(event, event_type, issue_id, task_id):
                            yield f"data: {json.dumps(event)}\n\n"
                    last_position = f.tell()
            except OSError:
                pass

        await asyncio.sleep(0.1)


@router.get("/stream")
async def stream_events(
    event_type: str | None = Query(None, alias="type"),
    issue_id: str | None = Query(None),
    task_id: str | None = Query(None),
    timeout: float = Query(600.0, ge=10.0, le=3600.0),
) -> StreamingResponse:
    """
    Stream kernel events via Server-Sent Events (SSE).
    """
    return StreamingResponse(
        _stream_events(
            event_type=event_type,
            issue_id=issue_id,
            task_id=task_id,
            timeout=timeout,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.websocket("/ws")
async def websocket_events(websocket: WebSocket) -> None:
    """
    Stream kernel events via WebSocket.

    Query params:
    - type: filter event type
    - issue_id: filter by issue
    - task_id: filter by HSM task
    """
    await websocket.accept()

    event_type = websocket.query_params.get("type")
    issue_id = websocket.query_params.get("issue_id")
    task_id = websocket.query_params.get("task_id")

    events_path = _get_events_path()
    last_position = 0
    last_heartbeat = asyncio.get_event_loop().time()
    heartbeat_interval = 10.0

    try:
        while True:
            current_time = asyncio.get_event_loop().time()
            if current_time - last_heartbeat >= heartbeat_interval:
                await websocket.send_json({"type": "heartbeat", "timestamp": current_time})
                last_heartbeat = current_time

            if events_path.exists():
                try:
                    with events_path.open("r", encoding="utf-8") as f:
                        f.seek(last_position)
                        for line in f:
                            if not line.strip():
                                continue
                            try:
                                event = json.loads(line)
                            except json.JSONDecodeError:
                                continue
                            if _event_matches(event, event_type, issue_id, task_id):
                                await websocket.send_json(event)
                        last_position = f.tell()
                except OSError:
                    pass

            await asyncio.sleep(0.1)

    except WebSocketDisconnect:
        return
    except Exception:
        try:
            await websocket.close()
        except Exception:
            pass
