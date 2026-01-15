"""
Status endpoints for Cyntra kernel health and statistics.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from cyntra.infra.api.server import get_config, get_event_reader, get_state_manager

router = APIRouter()


@router.get("/status")
async def get_status() -> dict[str, Any]:
    """
    Get kernel status and health information.

    Returns kernel configuration, issue counts, and event statistics.
    No authentication required - useful for health checks.
    """
    config = get_config()
    state_manager = get_state_manager()
    event_reader = get_event_reader()

    # Load current state
    graph = state_manager.load_graph()
    stats = event_reader.get_stats()

    # Count issues by status
    status_counts: dict[str, int] = {}
    for issue in graph.issues:
        status = issue.status or "unknown"
        status_counts[status] = status_counts.get(status, 0) + 1

    return {
        "healthy": True,
        "config_path": str(get_config),
        "issues": {
            "total": len(graph.issues),
            "by_status": status_counts,
        },
        "available_toolchains": list(config.toolchains.keys()) if hasattr(config, 'toolchains') else [],
        "stats": stats,
    }


@router.get("/health")
async def health_check() -> dict[str, str]:
    """
    Simple health check endpoint.

    Returns 200 OK if the server is running.
    """
    return {"status": "ok"}
