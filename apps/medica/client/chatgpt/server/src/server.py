"""Glia Coach MCP Server.

Implements the MCP protocol for ChatGPT Apps SDK integration.
Exposes tools for study progress, mistake analysis, and mission planning.
"""

import logging
from typing import Any

from mcp.server import Server  # type: ignore[import-not-found]
from mcp.server.stdio import stdio_server  # type: ignore[import-not-found]
from mcp.types import TextContent, Tool  # type: ignore[import-not-found]

from .config import get_settings
from .tools import (
    commit_mission_tool,
    create_mission_proposals,
    get_concept_graph,
    get_progress_summary,
    list_mistake_clusters,
)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create MCP server instance
server = Server("glia-coach")


@server.list_tools()  # type: ignore[misc]
async def list_tools() -> list[Tool]:
    """List available tools for ChatGPT."""
    return [
        Tool(
            name="glia.get_progress_summary",
            description=(
                "Get study progress summary showing reviews, time spent, streak, "
                "weakest concepts, and recommended next actions. "
                "Use to understand the user's current study state."
            ),
            inputSchema={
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
        ),
        Tool(
            name="glia.list_mistake_clusters",
            description=(
                "List clusters of similar mistakes from recent study sessions. "
                "Each cluster groups related errors with pattern explanations. "
                "Use to help users identify and fix systematic knowledge gaps."
            ),
            inputSchema={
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
                        "description": "Maximum clusters to return (default 10)",
                    },
                },
                "required": ["timeframe"],
            },
        ),
        Tool(
            name="glia.create_mission_proposals",
            description=(
                "Create personalized study mission proposals. "
                "Generates 2-4 options based on available time, focus areas, "
                "mood, and difficulty preference. User should pick one to start."
            ),
            inputSchema={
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
                        "description": "User's current energy level",
                    },
                    "difficulty": {
                        "type": "string",
                        "enum": ["mixed", "hard"],
                        "description": "Desired difficulty level",
                    },
                },
                "required": ["timeBudgetMin"],
            },
        ),
        Tool(
            name="glia.commit_mission",
            description=(
                "⚠️ WRITE ACTION: Commit and start a selected mission. "
                "Creates a tracked mission run. Requires user confirmation. "
                "proposal_id must come from a previous create_mission_proposals call."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "proposalId": {
                        "type": "string",
                        "description": "ID of the proposal to commit",
                    },
                },
                "required": ["proposalId"],
            },
        ),
        Tool(
            name="glia.get_concept_graph",
            description=(
                "Get the user's concept/knowledge graph showing relationships "
                "between studied topics and mastery levels. "
                "Use 'focus' scope for specific tags, 'full' for everything."
            ),
            inputSchema={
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
                        "description": "Tags to include when scope is 'focus'",
                    },
                },
                "required": ["scope"],
            },
        ),
    ]


@server.call_tool()  # type: ignore[misc]
async def call_tool(name: str, arguments: dict[str, Any]) -> list[TextContent]:
    """Handle tool calls from ChatGPT."""
    settings = get_settings()
    web_ui_url = settings.web_ui_url

    logger.info(f"Tool called: {name} with args: {arguments}")

    try:
        if name == "glia.get_progress_summary":
            result = get_progress_summary(
                timeframe=arguments["timeframe"],
                deck_ids=arguments.get("deckIds"),
                web_ui_url=web_ui_url,
            )
        elif name == "glia.list_mistake_clusters":
            result = list_mistake_clusters(
                timeframe=arguments["timeframe"],
                limit=arguments.get("limit"),
                web_ui_url=web_ui_url,
            )
        elif name == "glia.create_mission_proposals":
            result = create_mission_proposals(
                time_budget_min=arguments["timeBudgetMin"],
                focus_tags=arguments.get("focusTags"),
                mood=arguments.get("mood"),
                difficulty=arguments.get("difficulty"),
                web_ui_url=web_ui_url,
            )
        elif name == "glia.commit_mission":
            result = commit_mission_tool(
                proposal_id=arguments["proposalId"],
                web_ui_url=web_ui_url,
            )
        elif name == "glia.get_concept_graph":
            result = get_concept_graph(
                scope=arguments["scope"],
                focus_tags=arguments.get("focusTags"),
                web_ui_url=web_ui_url,
            )
        else:
            result = {
                "structuredContent": {
                    "error": "UNKNOWN_TOOL",
                    "message": f"Unknown tool: {name}",
                }
            }

        # Format response for MCP
        import json

        return [TextContent(type="text", text=json.dumps(result))]

    except Exception as e:
        logger.exception(f"Tool error: {name}")
        import json

        error_result = {
            "structuredContent": {
                "error": "TOOL_ERROR",
                "message": str(e),
            }
        }
        return [TextContent(type="text", text=json.dumps(error_result))]


async def main() -> None:
    """Run the MCP server."""
    settings = get_settings()
    logger.info(f"Starting Glia Coach MCP Server (auth_mode={settings.auth_mode})")

    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            server.create_initialization_options(),
        )


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
