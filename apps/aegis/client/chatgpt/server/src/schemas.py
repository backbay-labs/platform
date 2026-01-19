"""Pydantic schemas for Glia Coach MCP tools.

These define the input/output contracts for each tool.
structuredContent goes to the model; _meta is widget-only.
"""

from typing import Literal

from pydantic import BaseModel, Field

# =============================================================================
# Common Types
# =============================================================================


class WeakConcept(BaseModel):
    """A concept the user is struggling with."""

    tag: str = Field(description="Topic/concept tag identifier")
    score: float = Field(description="Performance score (0-1, lower = weaker)")
    evidence: str = Field(description="Brief explanation of why this is weak")


class CallToAction(BaseModel):
    """A recommended next action for the user."""

    label: str = Field(description="Human-readable button label")
    action: str = Field(description="Action type (e.g., 'create_mission')")
    args: dict[str, object] = Field(default_factory=dict, description="Action arguments")


class MissionStep(BaseModel):
    """A single step within a mission."""

    label: str = Field(description="Step description")
    min: int = Field(description="Estimated minutes for this step")
    kind: Literal["drill", "review", "reflect"] = Field(description="Type of activity")


class MissionProposal(BaseModel):
    """A proposed study mission."""

    id: str = Field(description="Unique proposal identifier")
    title: str = Field(description="Mission title")
    duration_min: int = Field(alias="durationMin", description="Total duration in minutes")
    steps: list[MissionStep] = Field(description="Ordered list of mission steps")
    why_this: str = Field(alias="whyThis", description="Why this mission fits the user")


class MistakeCluster(BaseModel):
    """A cluster of similar mistakes."""

    id: str = Field(description="Cluster identifier")
    title: str = Field(description="Cluster title/theme")
    count: int = Field(description="Number of mistakes in cluster")
    summary: str = Field(description="Brief explanation of the pattern")


# =============================================================================
# Tool 1: glia.get_progress_summary
# =============================================================================


class GetProgressSummaryInput(BaseModel):
    """Input schema for get_progress_summary tool."""

    timeframe: Literal["today", "7d", "30d"] = Field(description="Time period to summarize")
    deck_ids: list[int] | None = Field(
        default=None, alias="deckIds", description="Optional deck IDs to filter by"
    )


class ProgressStats(BaseModel):
    """Study statistics for a time period."""

    reviews: int = Field(description="Number of cards reviewed")
    minutes: int = Field(description="Total study time in minutes")
    streak_days: int = Field(alias="streakDays", description="Current streak in days")


class GetProgressSummaryOutput(BaseModel):
    """structuredContent for get_progress_summary."""

    headline: str = Field(description="One-line summary")
    stats: ProgressStats = Field(description="Key statistics")
    weakest: list[WeakConcept] = Field(description="Weakest concepts (max 5)")
    recommended_next: list[CallToAction] = Field(
        alias="recommendedNext", description="Recommended actions (max 3)"
    )


class GetProgressSummaryMeta(BaseModel):
    """_meta payload for get_progress_summary (widget-only)."""

    chart_data: list[dict[str, object]] = Field(
        alias="chartData", description="Daily review counts for charts"
    )
    score_distribution: dict[str, int] = Field(
        alias="scoreDistribution", description="Score bucket distribution"
    )
    all_tags: list[str] = Field(alias="allTags", description="All available tags")


# =============================================================================
# Tool 2: glia.list_mistake_clusters
# =============================================================================


class ListMistakeClustersInput(BaseModel):
    """Input schema for list_mistake_clusters tool."""

    timeframe: Literal["7d", "30d"] = Field(description="Time period to analyze")
    limit: int | None = Field(default=10, description="Max clusters to return")


class ListMistakeClustersOutput(BaseModel):
    """structuredContent for list_mistake_clusters."""

    clusters: list[MistakeCluster] = Field(description="Mistake clusters (max 10)")


class SampleCard(BaseModel):
    """A sample card from a mistake cluster."""

    card_id: str = Field(alias="cardId")
    question: str
    answer: str
    last_mistake_at: str = Field(alias="lastMistakeAt")


class ListMistakeClustersMeta(BaseModel):
    """_meta payload for list_mistake_clusters (widget-only)."""

    sample_cards: dict[str, list[SampleCard]] = Field(
        alias="sampleCards", description="Sample cards per cluster ID"
    )


# =============================================================================
# Tool 3: glia.create_mission_proposals
# =============================================================================


class CreateMissionProposalsInput(BaseModel):
    """Input schema for create_mission_proposals tool."""

    time_budget_min: int = Field(
        alias="timeBudgetMin", ge=5, le=480, description="Available time in minutes"
    )
    focus_tags: list[str] | None = Field(
        default=None, alias="focusTags", description="Tags to focus on"
    )
    mood: Literal["chill", "locked_in"] | None = Field(
        default=None, description="User's current mood/energy"
    )
    difficulty: Literal["mixed", "hard"] | None = Field(
        default="mixed", description="Desired difficulty level"
    )


class CreateMissionProposalsOutput(BaseModel):
    """structuredContent for create_mission_proposals."""

    proposals: list[MissionProposal] = Field(description="Mission proposals (2-4)")


class CreateMissionProposalsMeta(BaseModel):
    """_meta payload for create_mission_proposals (widget-only)."""

    user_context: dict[str, object] = Field(
        alias="userContext", description="Additional context about user state"
    )


# =============================================================================
# Tool 4: glia.commit_mission (write action)
# =============================================================================


class CommitMissionInput(BaseModel):
    """Input schema for commit_mission tool."""

    proposal_id: str = Field(alias="proposalId", description="ID of the selected proposal")


class CommitMissionOutput(BaseModel):
    """structuredContent for commit_mission."""

    run_id: str = Field(alias="runId", description="Created mission run ID")
    started_at: int = Field(alias="startedAt", description="Unix timestamp of start")


# =============================================================================
# Tool 5: glia.get_concept_graph (optional)
# =============================================================================


class GetConceptGraphInput(BaseModel):
    """Input schema for get_concept_graph tool."""

    scope: Literal["focus", "full"] = Field(description="Graph scope")
    focus_tags: list[str] | None = Field(
        default=None, alias="focusTags", description="Tags to focus on"
    )


class GraphNode(BaseModel):
    """A node in the concept graph."""

    id: str
    label: str
    score: float
    review_count: int = Field(alias="reviewCount")


class GraphEdge(BaseModel):
    """An edge in the concept graph."""

    source: str
    target: str
    weight: float


class GetConceptGraphOutput(BaseModel):
    """structuredContent for get_concept_graph."""

    summary: str = Field(description="Brief summary of the graph state")
    node_count: int = Field(alias="nodeCount")
    edge_count: int = Field(alias="edgeCount")
    strongest_concept: str = Field(alias="strongestConcept")
    weakest_concept: str = Field(alias="weakestConcept")


class GetConceptGraphMeta(BaseModel):
    """_meta payload for get_concept_graph (widget-only)."""

    nodes: list[GraphNode]
    edges: list[GraphEdge]
