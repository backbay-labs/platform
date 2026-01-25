"""Kernel Orchestrator API endpoints."""

from typing import Any, TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

if TYPE_CHECKING:
    from segrada_agents.service.kernel_orchestrator_service import KernelOrchestratorService

router = APIRouter()


class KernelChatRequestBody(BaseModel):
    """Request body for Kernel Orchestrator chat."""

    message: str = Field(..., min_length=1, max_length=20000)
    session_id: str | None = None
    extra_context: str | None = None


class KernelAgentResponse(BaseModel):
    """Minimal agent response payload for the Kernel Orchestrator."""

    message: dict[str, Any]
    conversation_id: str
    session_id: str | None = None

    model_config = {"extra": "ignore"}


class KernelChatResponseModel(BaseModel):
    """Response from Kernel Orchestrator chat."""

    response: KernelAgentResponse
    conversation_id: str


class KernelHealthResponseModel(BaseModel):
    """Health check response for the Kernel Orchestrator."""

    status: str
    service: str


class KernelSkillRunRequestBody(BaseModel):
    """Request body for running a kernel skill."""

    skill_id: str = Field(..., min_length=1, max_length=200)
    inputs: dict[str, Any] | None = None
    inputs_file: str | None = None
    trace_dir: str | None = None
    no_trace: bool | None = None
    workcell_id: str | None = None
    issue_id: str | None = None
    timeout_seconds: int | None = None


class KernelSkillRunResponseModel(BaseModel):
    """Response for kernel skill execution."""

    result: dict[str, Any]


async def _kernel_service_dep() -> "KernelOrchestratorService":
    from backend.deps import get_kernel_orchestrator_service

    return await get_kernel_orchestrator_service()


@router.get(
    "/health",
    response_model=KernelHealthResponseModel,
    summary="Kernel Orchestrator health check",
    description="Lightweight health check for the Kernel Orchestrator service.",
)
async def health_check() -> KernelHealthResponseModel:
    """Return a lightweight health status."""
    return KernelHealthResponseModel(status="ok", service="kernel-orchestrator")


@router.post(
    "/chat",
    response_model=KernelChatResponseModel,
    summary="Chat with Kernel Orchestrator",
    description="Send a message to the Kernel Orchestrator agent.",
)
async def chat(
    body: KernelChatRequestBody,
    kernel_service: "KernelOrchestratorService" = Depends(_kernel_service_dep),
) -> KernelChatResponseModel:
    """Chat with the Kernel Orchestrator."""
    response = await kernel_service.chat(
        message=body.message,
        session_id=body.session_id,
        extra_context=body.extra_context,
    )

    return KernelChatResponseModel(
        response=response,
        conversation_id=response.conversation_id,
    )


@router.post(
    "/skill-run",
    response_model=KernelSkillRunResponseModel,
    summary="Run a kernel skill",
    description="Invoke a kernel skill directly without LLM routing.",
)
async def skill_run(
    body: KernelSkillRunRequestBody,
    kernel_service: "KernelOrchestratorService" = Depends(_kernel_service_dep),
) -> KernelSkillRunResponseModel:
    """Run a kernel skill directly."""
    if body.inputs is not None and body.inputs_file:
        raise HTTPException(
            status_code=400,
            detail="Provide either inputs or inputs_file, not both.",
        )

    result = await kernel_service.skill_run(
        skill_id=body.skill_id,
        inputs=body.inputs,
        inputs_file=body.inputs_file,
        trace_dir=body.trace_dir,
        no_trace=body.no_trace,
        workcell_id=body.workcell_id,
        issue_id=body.issue_id,
        timeout_seconds=body.timeout_seconds,
    )

    return KernelSkillRunResponseModel(result=result)
