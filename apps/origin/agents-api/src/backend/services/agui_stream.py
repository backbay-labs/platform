"""AG-UI SSE stream helpers.

Phase A (Spike): provide a hardcoded dev stream that emits a small sequence of
AG-UI-like events over Server-Sent Events.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
from typing import Any

from backend.services.agui_models import sanitize_patch_ops, sanitize_workspace

logger = logging.getLogger(__name__)

MAX_EVENT_BYTES = 100_000
MAX_EVENTS_PER_SECOND = 20


def _new_id() -> str:
    return uuid.uuid4().hex


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _encode_sse_data(payload: dict[str, Any]) -> str:
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    if len(encoded.encode("utf-8")) > MAX_EVENT_BYTES:
        raise ValueError("AG-UI SSE event too large")
    return f"data: {encoded}\n\n"


class _TokenBucket:
    def __init__(self, *, rate_per_second: int, burst: int) -> None:
        self._rate = float(rate_per_second)
        self._capacity = float(burst)
        self._tokens = float(burst)
        self._last = time.monotonic()

    async def consume(self, tokens: int = 1) -> None:
        want = float(tokens)
        while True:
            now = time.monotonic()
            elapsed = now - self._last
            self._last = now
            self._tokens = min(self._capacity, self._tokens + elapsed * self._rate)
            if self._tokens >= want:
                self._tokens -= want
                return
            await asyncio.sleep((want - self._tokens) / self._rate)


async def dev_agui_stream(user_id: str) -> AsyncGenerator[str]:
    """Emit a hardcoded, non-LLM AG-UI event stream for dev/prototyping."""
    run_id = f"dev-run:{_new_id()}"
    thread_id = f"dev-thread:{user_id}"
    started_at = _now_utc().isoformat()
    limiter = _TokenBucket(rate_per_second=MAX_EVENTS_PER_SECOND, burst=MAX_EVENTS_PER_SECOND)

    # Hint for EventSource reconnect behavior (ms). Heartbeats below should keep the
    # connection open, but this prevents tight reconnect loops if something closes.
    yield "retry: 15000\n\n"
    yield ": connected\n\n"
    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "RUN_STARTED",
            "runId": run_id,
            "threadId": thread_id,
            "ts": started_at,
        }
    )

    message_id = f"dev-msg:{_new_id()}"
    chunks = [
        "Booting Glyph workspace…",
        "Loading allowlisted primitives…",
        "Spinning up focus timer…",
        "Preparing safe props…",
        "Rendering panels…",
        "Hydrating toasts…",
        "Almost there…",
        "Workspace assembled.",
        "Standing by for next run.",
        "Done.",
    ]

    for index, chunk in enumerate(chunks):
        await limiter.consume()
        yield _encode_sse_data(
            {
                "type": "TEXT_MESSAGE_CONTENT",
                "runId": run_id,
                "threadId": thread_id,
                "messageId": message_id,
                "index": index,
                "content": chunk,
                "ts": _now_utc().isoformat(),
            }
        )
        await asyncio.sleep(0.15)

    initial_workspace = sanitize_workspace(
        {
            "schemaVersion": 1,
            "panels": [],
            "toasts": [
                {
                    "id": "toast_boot",
                    "kind": "info",
                    "message": "Booting workspace…",
                    "ttlMs": 2500,
                }
            ],
            "meta": {
                "createdByUserId": user_id,
                "scope": "mission",
            },
        }
    )
    if initial_workspace is None:
        raise ValueError("dev stream workspace validation failed")

    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "ACTIVITY_SNAPSHOT",
            "runId": run_id,
            "threadId": thread_id,
            "activityType": "GLIA_WORKSPACE",
            "content": initial_workspace,
            "ts": _now_utc().isoformat(),
        }
    )

    await asyncio.sleep(0.2)

    delta_1 = sanitize_patch_ops(
        [
            {
                "op": "add",
                "path": "/panels/-",
                "value": {
                    "id": "focus_timer_1",
                    "kind": "focus_timer",
                    "slot": "primary",
                    "title": "Focus Timer",
                    "props": {
                        "durationSeconds": 25 * 60,
                        "label": "Deep work (25m)",
                        "autoStart": True,
                        "mode": "countdown",
                    },
                },
            },
            {
                "op": "add",
                "path": "/panels/-",
                "value": {
                    "id": "objectives_1",
                    "kind": "objective_stepper",
                    "slot": "secondary",
                    "title": "Objectives",
                    "props": {
                        "steps": [
                            {"id": "s1", "title": "Warmup", "status": "done"},
                            {"id": "s2", "title": "Deep work", "status": "doing"},
                            {"id": "s3", "title": "Quick review", "status": "todo"},
                        ],
                        "activeId": "s2",
                        "showCounts": True,
                    },
                },
            },
            {
                "op": "add",
                "path": "/toasts/-",
                "value": {
                    "id": "toast_ready",
                    "kind": "success",
                    "message": "Workspace ready (dev stream)",
                    "ttlMs": 5000,
                    "action": {"label": "Open Drawboard", "action": "open_tool", "targetId": "glia.drawboard"},
                },
            },
        ]
    )
    if delta_1 is not None:
        await limiter.consume()
        yield _encode_sse_data(
            {
                "type": "ACTIVITY_DELTA",
                "runId": run_id,
                "threadId": thread_id,
                "activityType": "GLIA_WORKSPACE",
                "patch": delta_1,
                "ts": _now_utc().isoformat(),
            }
        )

    await asyncio.sleep(0.2)

    # Demonstrate server-side sanitization by attempting to add an unknown panel kind.
    unsafe_delta = sanitize_patch_ops(
        [
            {
                "op": "add",
                "path": "/panels/-",
                "value": {
                    "id": "unknown_panel_1",
                    "kind": "evil_component",
                    "slot": "secondary",
                    "title": "<script>alert(1)</script>",
                    "props": {"html": "<b>nope</b>", "url": "https://example.com"},
                },
            }
        ]
    )
    if unsafe_delta is not None:
        await limiter.consume()
        yield _encode_sse_data(
            {
                "type": "ACTIVITY_DELTA",
                "runId": run_id,
                "threadId": thread_id,
                "activityType": "GLIA_WORKSPACE",
                "patch": unsafe_delta,
                "ts": _now_utc().isoformat(),
            }
        )

    workspace = sanitize_workspace(
        {
            "schemaVersion": 1,
            "panels": [
                {
                    "id": "focus_timer_1",
                    "kind": "focus_timer",
                    "slot": "primary",
                    "title": "Focus Timer",
                    "props": {
                        "durationSeconds": 25 * 60,
                        "label": "Deep work (25m)",
                        "autoStart": True,
                        "mode": "countdown",
                    },
                },
                {
                    "id": "unknown_panel_1",
                    "kind": "evil_component",
                    "slot": "secondary",
                    "title": "<script>alert(1)</script>",
                    "props": {"html": "<b>nope</b>", "url": "https://example.com"},
                },
            ],
            "toasts": [
                {
                    "id": "toast_1",
                    "kind": "info",
                    "message": "Workspace ready (dev stream)",
                    "ttlMs": 4000,
                }
            ],
            "meta": {
                "createdByUserId": user_id,
                "scope": "mission",
            },
        }
    )
    if workspace is None:
        raise ValueError("dev stream workspace validation failed")

    # Final snapshot (sanitized); should never include unknown panels.
    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "ACTIVITY_SNAPSHOT",
            "runId": run_id,
            "threadId": thread_id,
            "activityType": "GLIA_WORKSPACE",
            "content": workspace,
            "ts": _now_utc().isoformat(),
        }
    )

    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "RUN_FINISHED",
            "runId": run_id,
            "threadId": thread_id,
            "ts": _now_utc().isoformat(),
        }
    )

    logger.info("agui_dev_stream_finished user_id=%s run_id=%s", user_id, run_id)

    # Keep the SSE connection alive so the browser EventSource doesn't enter a
    # reconnect loop (which would duplicate the dev run events).
    try:
        while True:
            await asyncio.sleep(15)
            yield ": heartbeat\n\n"
    except asyncio.CancelledError:
        logger.info("agui_dev_stream_disconnected user_id=%s run_id=%s", user_id, run_id)
        raise


def _build_workspace_snapshot(*, user_id: str, scope: str) -> dict[str, Any]:
    workspace = sanitize_workspace(
        {
            "schemaVersion": 1,
            "panels": [
                {
                    "id": "focus_timer_1",
                    "kind": "focus_timer",
                    "slot": "primary",
                    "title": "Focus Timer",
                    "props": {
                        "durationSeconds": 25 * 60,
                        "label": "Deep work (25m)",
                        "autoStart": True,
                        "mode": "countdown",
                    },
                }
            ],
            "toasts": [
                {
                    "id": "toast_1",
                    "kind": "info",
                    "message": "Workspace ready",
                    "ttlMs": 4000,
                }
            ],
            "meta": {
                "createdByUserId": user_id,
                "scope": scope,
            },
        }
    )
    if workspace is None:
        raise ValueError("workspace snapshot validation failed")
    return workspace


async def mission_agui_stream(
    *, user_id: str, mission_id: str, mission_run_id: str
) -> AsyncGenerator[str]:
    """Emit a hardcoded AG-UI event stream scoped to a mission run."""
    run_id = f"missionRun:{mission_run_id}"
    thread_id = f"mission:{mission_id}"
    limiter = _TokenBucket(rate_per_second=MAX_EVENTS_PER_SECOND, burst=MAX_EVENTS_PER_SECOND)

    yield "retry: 15000\n\n"
    yield ": connected\n\n"
    await limiter.consume()
    yield _encode_sse_data(
        {"type": "RUN_STARTED", "runId": run_id, "threadId": thread_id, "ts": _now_utc().isoformat()}
    )

    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "STEP_STARTED",
            "runId": run_id,
            "threadId": thread_id,
            "stepId": "assemble_workspace",
            "title": "Assemble workspace",
            "ts": _now_utc().isoformat(),
        }
    )

    message_id = f"mission-msg:{_new_id()}"
    chunks = [
        "Starting mission workspace…",
        "Selecting safe primitives…",
        "Assembling focus timer…",
        "Preparing toasts…",
        "Workspace assembled.",
    ]

    for index, chunk in enumerate(chunks):
        await limiter.consume()
        yield _encode_sse_data(
            {
                "type": "TEXT_MESSAGE_CONTENT",
                "runId": run_id,
                "threadId": thread_id,
                "messageId": message_id,
                "index": index,
                "content": chunk,
                "ts": _now_utc().isoformat(),
            }
        )
        await asyncio.sleep(0.2)

    # First snapshot: minimal placeholder state.
    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "ACTIVITY_SNAPSHOT",
            "runId": run_id,
            "threadId": thread_id,
            "activityType": "GLIA_WORKSPACE",
            "content": sanitize_workspace(
                {
                    "schemaVersion": 1,
                    "panels": [],
                    "toasts": [
                        {
                            "id": "toast_boot",
                            "kind": "info",
                            "message": "Booting workspace…",
                            "ttlMs": 3000,
                        }
                    ],
                    "meta": {"createdByUserId": user_id, "scope": "mission"},
                }
            )
            or {"schemaVersion": 1, "panels": [], "toasts": [], "meta": {"createdByUserId": user_id, "scope": "mission"}},
            "ts": _now_utc().isoformat(),
        }
    )

    await asyncio.sleep(0.3)

    delta = sanitize_patch_ops(
        [
            {
                "op": "add",
                "path": "/panels/-",
                "value": {
                    "id": "focus_timer_1",
                    "kind": "focus_timer",
                    "slot": "primary",
                    "title": "Focus Timer",
                    "props": {
                        "durationSeconds": 25 * 60,
                        "label": "Deep work (25m)",
                        "autoStart": True,
                        "mode": "countdown",
                    },
                },
            },
            {
                "op": "add",
                "path": "/toasts/-",
                "value": {
                    "id": "toast_ready",
                    "kind": "success",
                    "message": "Workspace ready",
                    "ttlMs": 4000,
                },
            },
        ]
    )
    if delta is not None:
        await limiter.consume()
        yield _encode_sse_data(
            {
                "type": "ACTIVITY_DELTA",
                "runId": run_id,
                "threadId": thread_id,
                "activityType": "GLIA_WORKSPACE",
                "patch": delta,
                "ts": _now_utc().isoformat(),
            }
        )

    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "STEP_FINISHED",
            "runId": run_id,
            "threadId": thread_id,
            "stepId": "assemble_workspace",
            "ts": _now_utc().isoformat(),
        }
    )
    await limiter.consume()
    yield _encode_sse_data(
        {
            "type": "RUN_FINISHED",
            "runId": run_id,
            "threadId": thread_id,
            "ts": _now_utc().isoformat(),
        }
    )

    logger.info(
        "agui_mission_stream_finished user_id=%s mission_id=%s run_id=%s",
        user_id,
        mission_id,
        run_id,
    )

    try:
        while True:
            await asyncio.sleep(15)
            yield ": heartbeat\n\n"
    except asyncio.CancelledError:
        logger.info(
            "agui_mission_stream_disconnected user_id=%s mission_id=%s run_id=%s",
            user_id,
            mission_id,
            run_id,
        )
        raise
