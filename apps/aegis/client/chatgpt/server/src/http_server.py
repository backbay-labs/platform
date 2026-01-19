"""HTTP server wrapper for Glia Coach MCP.

ChatGPT Apps SDK connects to MCP servers via HTTP POST to /mcp.
This wraps the MCP server with a FastAPI HTTP layer.
"""

import logging
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .config import get_settings
from .tools import (
    commit_mission_tool,
    create_mission_proposals,
    get_concept_graph,
    get_progress_summary,
    list_mistake_clusters,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# =============================================================================
# Auth Dependencies
# =============================================================================


async def verify_auth(
    authorization: str | None = Header(None),
) -> dict[str, Any]:
    """Verify authentication based on configured mode.

    In dev mode: accepts DEV_API_KEY as Bearer token
    In oauth mode: validates OAuth 2.1 access token (TODO: implement)

    Returns user context dict on success.
    """
    settings = get_settings()

    if settings.auth_mode == "dev":
        # Dev mode: simple API key check
        if not authorization:
            # Allow unauthenticated for local dev
            logger.warning("No auth header, allowing for dev mode")
            return {"user_id": "dev_user", "mode": "dev"}

        if authorization.startswith("Bearer "):
            token = authorization[7:]
            if token == settings.dev_api_key:
                return {"user_id": "dev_user", "mode": "dev", "authenticated": True}

        raise HTTPException(status_code=401, detail="Invalid API key")

    elif settings.auth_mode == "oauth":
        # OAuth 2.1 mode (production)
        # TODO: Implement proper OAuth token validation
        # - Verify JWT signature against JWKS
        # - Check scopes
        # - Extract user claims
        if not authorization:
            raise HTTPException(status_code=401, detail="Authorization required")

        # Placeholder for OAuth validation
        raise HTTPException(status_code=501, detail="OAuth mode not yet implemented")

    raise HTTPException(status_code=500, detail="Unknown auth mode")


# =============================================================================
# App Setup
# =============================================================================


def create_app() -> FastAPI:
    """Create FastAPI app for MCP HTTP transport."""
    app = FastAPI(
        title="Glia Coach MCP Server",
        description="MCP Server for ChatGPT Apps SDK - Study intelligence from Glia",
        version="0.1.0",
    )

    # CORS for ChatGPT iframe
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],  # ChatGPT will connect from various origins
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    return app


app = create_app()


# =============================================================================
# MCP Protocol Endpoint
# =============================================================================


class MCPRequest(BaseModel):
    """MCP JSON-RPC request."""

    jsonrpc: str = "2.0"
    id: int | str | None = None
    method: str
    params: dict[str, Any] | None = None


class MCPResponse(BaseModel):
    """MCP JSON-RPC response."""

    jsonrpc: str = "2.0"
    id: int | str | None = None
    result: Any | None = None
    error: dict[str, Any] | None = None


@app.post("/mcp")
async def mcp_endpoint(
    request: MCPRequest,
    user: dict[str, object] = Depends(verify_auth),  # noqa: B008
) -> MCPResponse:
    """
    MCP protocol endpoint for ChatGPT Apps SDK.

    Handles JSON-RPC style requests:
    - tools/list: List available tools
    - tools/call: Execute a tool
    """
    settings = get_settings()
    web_ui_url = settings.web_ui_url

    logger.info(f"MCP request: method={request.method} user={user.get('user_id')}")

    try:
        if request.method == "tools/list":
            # Return tool definitions
            tools = [
                {
                    "name": "glia.get_progress_summary",
                    "description": (
                        "Get study progress summary showing reviews, time spent, streak, "
                        "weakest concepts, and recommended next actions."
                    ),
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "timeframe": {
                                "type": "string",
                                "enum": ["today", "7d", "30d"],
                                "description": "Time period to summarize",
                            },
                            "deckIds": {
                                "type": "array",
                                "items": {"type": "integer"},
                                "description": "Optional deck IDs to filter by",
                            },
                        },
                        "required": ["timeframe"],
                    },
                },
                {
                    "name": "glia.list_mistake_clusters",
                    "description": (
                        "List clusters of similar mistakes from recent study sessions. "
                        "Identifies patterns to help fix knowledge gaps."
                    ),
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "timeframe": {
                                "type": "string",
                                "enum": ["7d", "30d"],
                                "description": "Time period to analyze",
                            },
                            "limit": {
                                "type": "integer",
                                "minimum": 1,
                                "maximum": 20,
                                "description": "Maximum clusters to return",
                            },
                        },
                        "required": ["timeframe"],
                    },
                },
                {
                    "name": "glia.create_mission_proposals",
                    "description": (
                        "Create personalized study mission proposals. "
                        "Generates 2-4 options based on time, focus, mood, and difficulty."
                    ),
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "timeBudgetMin": {
                                "type": "integer",
                                "minimum": 5,
                                "maximum": 480,
                                "description": "Available study time in minutes",
                            },
                            "focusTags": {
                                "type": "array",
                                "items": {"type": "string"},
                                "description": "Optional tags to focus on",
                            },
                            "mood": {
                                "type": "string",
                                "enum": ["chill", "locked_in"],
                                "description": "User's energy level",
                            },
                            "difficulty": {
                                "type": "string",
                                "enum": ["mixed", "hard"],
                                "description": "Desired difficulty",
                            },
                        },
                        "required": ["timeBudgetMin"],
                    },
                },
                {
                    "name": "glia.commit_mission",
                    "description": (
                        "⚠️ WRITE ACTION: Start a selected mission. "
                        "Creates a tracked run. Requires user confirmation."
                    ),
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "proposalId": {
                                "type": "string",
                                "description": "ID of the proposal to commit",
                            },
                        },
                        "required": ["proposalId"],
                    },
                },
                {
                    "name": "glia.get_concept_graph",
                    "description": (
                        "Get concept/knowledge graph showing topic relationships "
                        "and mastery levels."
                    ),
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "scope": {
                                "type": "string",
                                "enum": ["focus", "full"],
                                "description": "Graph scope",
                            },
                            "focusTags": {
                                "type": "array",
                                "items": {"type": "string"},
                                "description": "Tags for focus scope",
                            },
                        },
                        "required": ["scope"],
                    },
                },
            ]
            return MCPResponse(id=request.id, result={"tools": tools})

        elif request.method == "tools/call":
            # Execute a tool
            params = request.params or {}
            tool_name = params.get("name")
            arguments = params.get("arguments", {})

            if not tool_name:
                return MCPResponse(
                    id=request.id,
                    error={"code": -32602, "message": "Missing tool name"},
                )

            # Route to appropriate tool
            if tool_name == "glia.get_progress_summary":
                result = get_progress_summary(
                    timeframe=arguments["timeframe"],
                    deck_ids=arguments.get("deckIds"),
                    web_ui_url=web_ui_url,
                )
            elif tool_name == "glia.list_mistake_clusters":
                result = list_mistake_clusters(
                    timeframe=arguments["timeframe"],
                    limit=arguments.get("limit"),
                    web_ui_url=web_ui_url,
                )
            elif tool_name == "glia.create_mission_proposals":
                result = create_mission_proposals(
                    time_budget_min=arguments["timeBudgetMin"],
                    focus_tags=arguments.get("focusTags"),
                    mood=arguments.get("mood"),
                    difficulty=arguments.get("difficulty"),
                    web_ui_url=web_ui_url,
                )
            elif tool_name == "glia.commit_mission":
                result = commit_mission_tool(
                    proposal_id=arguments["proposalId"],
                    web_ui_url=web_ui_url,
                )
            elif tool_name == "glia.get_concept_graph":
                result = get_concept_graph(
                    scope=arguments["scope"],
                    focus_tags=arguments.get("focusTags"),
                    web_ui_url=web_ui_url,
                )
            else:
                return MCPResponse(
                    id=request.id,
                    error={"code": -32601, "message": f"Unknown tool: {tool_name}"},
                )

            return MCPResponse(id=request.id, result=result)

        else:
            return MCPResponse(
                id=request.id,
                error={"code": -32601, "message": f"Unknown method: {request.method}"},
            )

    except KeyError as e:
        return MCPResponse(
            id=request.id,
            error={"code": -32602, "message": f"Missing required parameter: {e}"},
        )
    except Exception as e:
        logger.exception("MCP request failed")
        return MCPResponse(
            id=request.id,
            error={"code": -32603, "message": str(e)},
        )


# =============================================================================
# Health & Info Endpoints
# =============================================================================


@app.get("/health")
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok", "service": "glia-coach-mcp"}


@app.get("/")
async def root() -> dict[str, Any]:
    """Root endpoint with service info."""
    settings = get_settings()
    return {
        "name": "Glia Coach MCP Server",
        "version": "0.1.0",
        "mcp_endpoint": "/mcp",
        "auth_mode": settings.auth_mode,
        "web_ui_url": settings.web_ui_url,
    }


# =============================================================================
# OAuth 2.1 Endpoints (scaffolding)
# =============================================================================


@app.get("/.well-known/oauth-authorization-server")
async def oauth_metadata() -> dict[str, Any]:
    """OAuth 2.1 Authorization Server Metadata (RFC 8414).

    Required for ChatGPT Apps SDK OAuth flow.
    """
    settings = get_settings()
    base_url = f"http://{settings.server_host}:{settings.server_port}"

    return {
        "issuer": settings.oauth_issuer or base_url,
        "authorization_endpoint": f"{base_url}/oauth/authorize",
        "token_endpoint": f"{base_url}/oauth/token",
        "registration_endpoint": f"{base_url}/oauth/register",
        "scopes_supported": ["read", "write"],
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
    }


@app.get("/.well-known/oauth-protected-resource")
async def protected_resource_metadata() -> dict[str, Any]:
    """OAuth 2.1 Protected Resource Metadata (RFC 9728).

    Required for ChatGPT Apps SDK to discover authorization requirements.
    """
    settings = get_settings()
    base_url = f"http://{settings.server_host}:{settings.server_port}"

    return {
        "resource": f"{base_url}/mcp",
        "authorization_servers": [settings.oauth_issuer or base_url],
        "scopes_supported": ["read", "write"],
    }


# OAuth endpoints would be implemented here for production
# @app.get("/oauth/authorize")
# @app.post("/oauth/token")
# @app.post("/oauth/register")
