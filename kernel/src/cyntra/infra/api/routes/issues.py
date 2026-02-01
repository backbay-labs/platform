"""
Issues CRUD endpoints for Beads work graph.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field

from cyntra.infra.api.server import get_state_manager

router = APIRouter()


class CreateIssueRequest(BaseModel):
    """Request body for creating an issue."""

    title: str = Field(..., min_length=1, max_length=500)
    description: str | None = Field(None, max_length=10000)
    priority: str = Field("P2", pattern=r"^P[0-4]$")
    tags: list[str] = Field(default_factory=list)
    dk_risk: str | None = Field(None, pattern=r"^(low|medium|high|critical)$")
    dk_size: str | None = Field(None, pattern=r"^(xs|s|m|l|xl)$")
    dk_tool_hint: str | None = None
    acceptance_criteria: list[str] = Field(default_factory=list)
    context_files: list[str] = Field(default_factory=list)


class UpdateIssueRequest(BaseModel):
    """Request body for updating an issue."""

    title: str | None = Field(None, min_length=1, max_length=500)
    description: str | None = Field(None, max_length=10000)
    status: str | None = Field(None, pattern=r"^(open|ready|in_progress|done|blocked)$")
    priority: str | None = Field(None, pattern=r"^P[0-4]$")
    tags: list[str] | None = None
    dk_risk: str | None = None
    dk_size: str | None = None
    dk_tool_hint: str | None = None


class IssueResponse(BaseModel):
    """Response model for an issue."""

    id: str
    title: str
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    tags: list[str] = Field(default_factory=list)
    dk_priority: str | None = None
    dk_risk: str | None = None
    dk_size: str | None = None
    dk_tool_hint: str | None = None
    created: str | None = None
    updated: str | None = None


@router.get("")
async def list_issues(
    status: str | None = Query(None, description="Filter by status"),
    tags: list[str] | None = Query(None, description="Filter by tags"),
    priority: str | None = Query(None, description="Filter by priority"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> list[dict[str, Any]]:
    """
    List all issues from the Beads work graph.

    Supports filtering by status, tags, and priority.
    """
    state_manager = get_state_manager()
    graph = state_manager.load_graph()

    issues = graph.issues

    # Apply filters
    if status:
        issues = [i for i in issues if i.status == status]

    if tags:
        # Issue must have all specified tags
        tags_set = set(tags)
        issues = [i for i in issues if tags_set.issubset(set(i.tags or []))]

    if priority:
        issues = [i for i in issues if i.dk_priority == priority]

    # Apply pagination
    issues = issues[offset : offset + limit]

    return [issue.to_dict() for issue in issues]


@router.get("/{issue_id}")
async def get_issue(issue_id: str) -> dict[str, Any]:
    """
    Get a specific issue by ID.

    Returns 404 if the issue is not found.
    """
    state_manager = get_state_manager()
    graph = state_manager.load_graph()

    issue = graph.get_issue(issue_id)
    if not issue:
        raise HTTPException(status_code=404, detail=f"Issue {issue_id} not found")

    return issue.to_dict()


@router.post("", status_code=201)
async def create_issue(request: CreateIssueRequest) -> dict[str, Any]:
    """
    Create a new issue in the Beads work graph.

    Returns the created issue with its assigned ID.
    """
    state_manager = get_state_manager()

    issue_id = state_manager.create_issue(
        title=request.title,
        description=request.description,
        priority=request.priority,
        tags=request.tags,
    )

    if not issue_id:
        raise HTTPException(status_code=500, detail="Failed to create issue")

    # Reload to get full issue data
    graph = state_manager.load_graph()
    issue = graph.get_issue(issue_id)

    if not issue:
        raise HTTPException(status_code=500, detail="Issue created but not found")

    return issue.to_dict()


@router.patch("/{issue_id}")
async def update_issue(issue_id: str, request: UpdateIssueRequest) -> dict[str, Any]:
    """
    Update an existing issue.

    Only provided fields will be updated.
    """
    state_manager = get_state_manager()
    graph = state_manager.load_graph()

    issue = graph.get_issue(issue_id)
    if not issue:
        raise HTTPException(status_code=404, detail=f"Issue {issue_id} not found")

    # Update status if provided
    if request.status:
        success = state_manager.update_issue_status(issue_id, request.status)
        if not success:
            raise HTTPException(status_code=500, detail="Failed to update issue status")

    # Reload to get updated data
    graph = state_manager.load_graph()
    issue = graph.get_issue(issue_id)

    return issue.to_dict()


@router.delete("/{issue_id}", status_code=204, response_class=Response)
async def delete_issue(issue_id: str) -> Response:
    """
    Delete an issue from the work graph.

    Note: This marks the issue as archived rather than permanently deleting.
    """
    state_manager = get_state_manager()
    graph = state_manager.load_graph()

    issue = graph.get_issue(issue_id)
    if not issue:
        raise HTTPException(status_code=404, detail=f"Issue {issue_id} not found")

    # Archive the issue by setting status to "archived"
    success = state_manager.update_issue_status(issue_id, "archived")
    if not success:
        raise HTTPException(status_code=500, detail="Failed to archive issue")

    return Response(status_code=204)
