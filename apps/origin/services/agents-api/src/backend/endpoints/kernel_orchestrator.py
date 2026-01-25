"""Kernel Orchestrator API endpoints."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from segrada_agents import AgentResponse

from backend.deps import KernelOrchestratorServiceDep

router = APIRouter()


class KernelChatRequestBody(BaseModel):
    """Request body for Kernel Orchestrator chat."""

    message: str = Field(..., min_length=1, max_length=20000)
    session_id: str | None = None
    extra_context: str | None = None


class KernelChatResponseModel(BaseModel):
    """Response from Kernel Orchestrator chat."""

    response: AgentResponse
    conversation_id: str


@router.post(
    "/chat",
    response_model=KernelChatResponseModel,
    summary="Chat with Kernel Orchestrator",
    description="Send a message to the Kernel Orchestrator agent.",
)
async def chat(
    body: KernelChatRequestBody,
    kernel_service: KernelOrchestratorServiceDep,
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
