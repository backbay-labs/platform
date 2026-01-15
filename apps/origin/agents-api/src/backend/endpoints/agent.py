"""Agent API endpoints.

Provides endpoints for agent operations:
- Chat with Glyph
- Plan mission
- Run session
- Reflect on period
"""

from datetime import date

from fastapi import APIRouter
from pydantic import BaseModel, Field

from segrada_commons import SurfaceType
from segrada_agents import (
    AgentResponse,
    ChatResponse,
    MissionKind,
    PlanMissionRequest,
    PlanMissionResponse,
    ReflectPeriodKind,
    ReflectPeriodRequest,
    ReflectPeriodResponse,
    RunSessionRequest,
    RunSessionResponse,
    ChatRequest as AgentChatRequest,
)
from segrada_agents.schemas.api import EnergyLevel
from segrada_agents.schemas.core import MissionConstraints, MissionPreferences

from backend.deps import AgentServiceDep, CurrentUserDep

router = APIRouter()


# Request/Response models
class ChatRequestBody(BaseModel):
    """Request body for chat."""

    message: str = Field(..., min_length=1, max_length=10000)
    surface: SurfaceType = SurfaceType.OTHER
    session_id: str | None = None
    current_mission_id: str | None = None
    current_block_id: str | None = None


class ChatResponseModel(BaseModel):
    """Response from chat."""

    response: AgentResponse
    conversation_id: str


class PlanMissionBody(BaseModel):
    """Request body for planning a mission."""

    raw_input: str = Field(..., min_length=1, max_length=5000)
    kind: MissionKind | None = None
    deadline: date | None = None
    estimated_hours: float | None = Field(None, ge=0)
    surface: SurfaceType = SurfaceType.OTHER
    graph_context: list[str] = Field(default_factory=list)


class RunSessionBody(BaseModel):
    """Request body for running a session."""

    mission_id: str | None = None
    block_id: str | None = None
    available_minutes: int | None = Field(None, ge=5, le=480)
    energy_level: EnergyLevel | None = None
    mood_note: str | None = Field(None, max_length=500)
    surface: SurfaceType = SurfaceType.FOCUS_DOCK
    is_continuation: bool = False
    adjustment_request: str | None = None


class ReflectPeriodBody(BaseModel):
    """Request body for reflecting on a period."""

    kind: ReflectPeriodKind
    mission_id: str | None = None
    block_id: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    user_reflection: str | None = Field(None, max_length=5000)
    focus_score: int | None = Field(None, ge=1, le=5)
    energy_score: int | None = Field(None, ge=1, le=5)
    surface: SurfaceType = SurfaceType.FOCUS_DOCK


@router.post(
    "/chat",
    response_model=ChatResponseModel,
    summary="Chat with Glyph",
    description="Send a message to Glyph for free-form conversation.",
)
async def chat(
    body: ChatRequestBody,
    user_id: CurrentUserDep,
    agent_service: AgentServiceDep,
) -> ChatResponseModel:
    """Chat with Glyph."""
    response = await agent_service.chat(
        user_id=user_id,
        message=body.message,
        surface=body.surface,
        session_id=body.session_id,
    )

    return ChatResponseModel(
        response=response,
        conversation_id=response.conversation_id,
    )


@router.post(
    "/plan-mission",
    response_model=PlanMissionResponse,
    summary="Plan a mission",
    description="Have Glyph plan a new mission from your description.",
)
async def plan_mission(
    body: PlanMissionBody,
    user_id: CurrentUserDep,
    agent_service: AgentServiceDep,
) -> PlanMissionResponse:
    """Plan a mission with Glyph."""
    request = PlanMissionRequest(
        raw_input=body.raw_input,
        kind=body.kind,
        deadline=body.deadline,
        estimated_hours=body.estimated_hours,
        surface=body.surface,
        graph_context=body.graph_context,
    )

    return await agent_service.plan_mission(user_id, request)


@router.post(
    "/run-session",
    response_model=RunSessionResponse,
    summary="Run a focus session",
    description="Start or continue a focus session with Glyph's guidance.",
)
async def run_session(
    body: RunSessionBody,
    user_id: CurrentUserDep,
    agent_service: AgentServiceDep,
) -> RunSessionResponse:
    """Run a focus session with Glyph."""
    request = RunSessionRequest(
        mission_id=body.mission_id,
        block_id=body.block_id,
        available_minutes=body.available_minutes,
        energy_level=body.energy_level,
        mood_note=body.mood_note,
        surface=body.surface,
        is_continuation=body.is_continuation,
        adjustment_request=body.adjustment_request,
    )

    return await agent_service.run_session(user_id, request)


@router.post(
    "/reflect",
    response_model=ReflectPeriodResponse,
    summary="Reflect on a period",
    description="Have Glyph reflect on a block, day, week, or mission.",
)
async def reflect_period(
    body: ReflectPeriodBody,
    user_id: CurrentUserDep,
    agent_service: AgentServiceDep,
) -> ReflectPeriodResponse:
    """Reflect on a period with Glyph."""
    request = ReflectPeriodRequest(
        kind=body.kind,
        mission_id=body.mission_id,
        block_id=body.block_id,
        start_date=body.start_date,
        end_date=body.end_date,
        user_reflection=body.user_reflection,
        focus_score=body.focus_score,
        energy_score=body.energy_score,
        surface=body.surface,
    )

    return await agent_service.reflect_period(user_id, request)
