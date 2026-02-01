"""Agent service adapter.

Thin wrapper around GlyphAgentService to provide
a clean interface for the backend endpoints.
"""

from segrada_commons import get_logger, SurfaceType
from segrada_agents import (
    AgentSettings,
    GlyphAgentService,
    RepositoryBundle,
    ChatRequest,
    ChatResponse,
    PlanMissionRequest,
    PlanMissionResponse,
    RunSessionRequest,
    RunSessionResponse,
    ReflectPeriodRequest,
    ReflectPeriodResponse,
    AgentResponse,
)

logger = get_logger(__name__)


class AgentAdapter:
    """Adapter for the GlyphAgentService.

    Provides a simplified interface for backend endpoints to
    interact with the agent system.
    """

    def __init__(self, service: GlyphAgentService) -> None:
        """Initialize the adapter.

        Args:
            service: The GlyphAgentService instance.
        """
        self._service = service

    async def chat(
        self,
        user_id: str,
        message: str,
        surface: SurfaceType = SurfaceType.OTHER,
        session_id: str | None = None,
    ) -> AgentResponse:
        """Send a chat message to Glyph.

        Args:
            user_id: The user ID.
            message: The message to send.
            surface: The surface type.
            session_id: Optional session ID for continuity.

        Returns:
            Agent response.
        """
        return await self._service.chat(
            user_id=user_id,
            message=message,
            surface=surface,
            session_id=session_id,
        )

    async def plan_mission(
        self,
        user_id: str,
        request: PlanMissionRequest,
    ) -> PlanMissionResponse:
        """Plan a new mission.

        Args:
            user_id: The user ID.
            request: Plan mission request.

        Returns:
            Plan mission response with mission and proposed blocks.
        """
        return await self._service.plan_mission(user_id, request)

    async def run_session(
        self,
        user_id: str,
        request: RunSessionRequest,
    ) -> RunSessionResponse:
        """Run a focus session.

        Args:
            user_id: The user ID.
            request: Run session request.

        Returns:
            Run session response with block and guidance.
        """
        return await self._service.run_session(user_id, request)

    async def reflect_period(
        self,
        user_id: str,
        request: ReflectPeriodRequest,
    ) -> ReflectPeriodResponse:
        """Reflect on a period.

        Args:
            user_id: The user ID.
            request: Reflect period request.

        Returns:
            Reflect period response with insights.
        """
        return await self._service.reflect_period(user_id, request)

    async def handle_chat_request(
        self,
        user_id: str,
        request: ChatRequest,
    ) -> ChatResponse:
        """Handle a structured chat request.

        Args:
            user_id: The user ID.
            request: Chat request.

        Returns:
            Chat response.
        """
        return await self._service.handle_chat_request(user_id, request)

    def clear_session(self, session_id: str) -> None:
        """Clear a chat session.

        Args:
            session_id: The session ID to clear.
        """
        self._service.clear_session(session_id)
