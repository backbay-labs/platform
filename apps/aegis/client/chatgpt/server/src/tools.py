"""MCP Tool definitions for Glia Coach.

Each tool returns a dict with:
- structuredContent: model-visible output (concise)
- _meta: widget-only data (can be large)
- _ui: UI template reference for ChatGPT to render
"""

from typing import Any, Literal

from .mock_data import (
    commit_mission,
    generate_concept_graph,
    generate_mission_proposals,
    generate_mistake_clusters,
    generate_progress_summary,
    get_proposal,
    store_proposals,
)
from .schemas import (
    CommitMissionOutput,
    CreateMissionProposalsInput,
    GetConceptGraphInput,
    GetProgressSummaryInput,
    ListMistakeClustersInput,
)


def get_progress_summary(
    timeframe: Literal["today", "7d", "30d"],
    deck_ids: list[int] | None = None,
    web_ui_url: str = "http://localhost:5173",
) -> dict[str, Any]:
    """
    Get study progress summary for a time period.

    Shows key stats, weakest concepts, and recommended next actions.
    The model can use this to understand the user's current state
    and suggest relevant study activities.

    Args:
        timeframe: Time period to summarize ("today", "7d", or "30d")
        deck_ids: Optional list of deck IDs to filter by
        web_ui_url: Base URL for the web UI bundle

    Returns:
        Tool response with structuredContent, _meta, and _ui
    """
    # Validate input
    _input = GetProgressSummaryInput(timeframe=timeframe, deckIds=deck_ids)

    # Generate data (mock for now, would call Glia API in production)
    output, meta = generate_progress_summary(_input.timeframe, _input.deck_ids)

    return {
        "structuredContent": output.model_dump(mode="json", by_alias=True),
        "_meta": meta.model_dump(mode="json", by_alias=True),
        "_ui": {
            "template": f"{web_ui_url}/progress-lens",
            "viewport": "inline",
        },
    }


def list_mistake_clusters(
    timeframe: Literal["7d", "30d"],
    limit: int | None = 10,
    web_ui_url: str = "http://localhost:5173",
) -> dict[str, Any]:
    """
    List clusters of similar mistakes from recent study sessions.

    Identifies patterns in errors to help users understand and fix
    systematic knowledge gaps. Each cluster groups related mistakes
    with a title and summary explanation.

    Args:
        timeframe: Time period to analyze ("7d" or "30d")
        limit: Maximum number of clusters to return (default 10)
        web_ui_url: Base URL for the web UI bundle

    Returns:
        Tool response with structuredContent, _meta, and _ui
    """
    # Validate input
    _input = ListMistakeClustersInput(timeframe=timeframe, limit=limit)

    # Generate data
    output, meta = generate_mistake_clusters(_input.timeframe, _input.limit or 10)

    return {
        "structuredContent": output.model_dump(mode="json", by_alias=True),
        "_meta": meta.model_dump(mode="json", by_alias=True),
        "_ui": {
            "template": f"{web_ui_url}/mistake-museum",
            "viewport": "inline",
        },
    }


def create_mission_proposals(
    time_budget_min: int,
    focus_tags: list[str] | None = None,
    mood: Literal["chill", "locked_in"] | None = None,
    difficulty: Literal["mixed", "hard"] | None = None,
    web_ui_url: str = "http://localhost:5173",
) -> dict[str, Any]:
    """
    Create personalized study mission proposals based on available time and preferences.

    Generates 2-4 mission options tailored to the user's time budget,
    focus areas, mood, and desired difficulty. Each proposal includes
    a sequence of steps with time estimates.

    Args:
        time_budget_min: Available study time in minutes (5-480)
        focus_tags: Optional tags to focus the missions on
        mood: User's current energy level ("chill" or "locked_in")
        difficulty: Desired difficulty ("mixed" or "hard")
        web_ui_url: Base URL for the web UI bundle

    Returns:
        Tool response with structuredContent, _meta, and _ui
    """
    # Validate input
    _input = CreateMissionProposalsInput(
        timeBudgetMin=time_budget_min,
        focusTags=focus_tags,
        mood=mood,
        difficulty=difficulty,
    )

    # Generate proposals
    output, meta = generate_mission_proposals(
        _input.time_budget_min,
        _input.focus_tags,
        _input.mood,
        _input.difficulty,
    )

    # Store proposals for later commit
    store_proposals(output.proposals)

    return {
        "structuredContent": output.model_dump(mode="json", by_alias=True),
        "_meta": meta.model_dump(mode="json", by_alias=True),
        "_ui": {
            "template": f"{web_ui_url}/mission-proposals",
            "viewport": "inline",
        },
    }


def commit_mission_tool(
    proposal_id: str,
    web_ui_url: str = "http://localhost:5173",
) -> dict[str, Any]:
    """
    Commit and start a selected mission proposal.

    ⚠️ WRITE ACTION: This creates a mission run that will be tracked.
    Requires explicit user confirmation before execution.

    The proposal must have been previously generated via create_mission_proposals.
    Once committed, the mission timer starts and progress will be recorded.

    Args:
        proposal_id: ID of the proposal to commit (from create_mission_proposals)
        web_ui_url: Base URL for the web UI bundle

    Returns:
        Tool response with run ID and start timestamp
    """
    # Validate proposal exists
    proposal = get_proposal(proposal_id)
    if proposal is None:
        return {
            "structuredContent": {
                "error": "PROPOSAL_NOT_FOUND",
                "message": f"Proposal '{proposal_id}' not found. Please generate new proposals.",
            },
            "_meta": {},
        }

    # Commit the mission (would write to DB in production)
    run_id, started_at = commit_mission(proposal_id)

    output = CommitMissionOutput(runId=run_id, startedAt=started_at)

    return {
        "structuredContent": output.model_dump(mode="json", by_alias=True),
        "_meta": {
            "proposal": proposal.model_dump(mode="json", by_alias=True),
        },
        "_ui": {
            "template": f"{web_ui_url}/mission-run",
            "viewport": "fullscreen",
        },
    }


def get_concept_graph(
    scope: Literal["focus", "full"],
    focus_tags: list[str] | None = None,
    web_ui_url: str = "http://localhost:5173",
) -> dict[str, Any]:
    """
    Get the user's concept/knowledge graph.

    Shows relationships between studied concepts and their mastery levels.
    Use "focus" scope for a subset of tags, "full" for the complete graph.

    Args:
        scope: Graph scope ("focus" for filtered, "full" for all)
        focus_tags: Tags to include when scope is "focus"
        web_ui_url: Base URL for the web UI bundle

    Returns:
        Tool response with graph summary and full node/edge data in _meta
    """
    # Validate input
    _input = GetConceptGraphInput(scope=scope, focusTags=focus_tags)

    # Generate graph
    output, meta = generate_concept_graph(_input.scope, _input.focus_tags)

    return {
        "structuredContent": output.model_dump(mode="json", by_alias=True),
        "_meta": meta.model_dump(mode="json", by_alias=True),
        "_ui": {
            "template": f"{web_ui_url}/concept-graph",
            "viewport": "inline",
        },
    }
