"""AG-UI SSE endpoints.

Phase A: hardcoded dev stream for wiring.
Phase B: mission-scoped stream for mission runs.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from backend.deps import CurrentUserDep
from backend.services.agui_stream import dev_agui_stream, mission_agui_stream

router = APIRouter()


@router.get(
    "/dev/stream",
    summary="Dev AG-UI SSE stream",
    description="Hardcoded AG-UI-like SSE stream for prototyping.",
)
async def dev_stream(user_id: CurrentUserDep) -> StreamingResponse:
    """Stream a small sequence of AG-UI-like events over SSE."""
    return StreamingResponse(
        dev_agui_stream(user_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get(
    "/missions/{mission_id}/runs/{mission_run_id}/stream",
    summary="Mission AG-UI SSE stream",
    description="Hardcoded AG-UI-like SSE stream for a mission run.",
)
async def mission_stream(
    mission_id: str, mission_run_id: str, user_id: CurrentUserDep
) -> StreamingResponse:
    """Stream an AG-UI-like event stream scoped to a mission run."""
    return StreamingResponse(
        mission_agui_stream(
            user_id=user_id,
            mission_id=mission_id,
            mission_run_id=mission_run_id,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
