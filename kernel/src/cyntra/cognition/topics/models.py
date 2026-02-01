from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any


def utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


@dataclass(frozen=True)
class TopicRunContext:
    run_id: str
    generation: int
    genome_id: str
    scenario_id: str
    domain: str
    passed: bool | None = None
    score: float | None = None
    cost_usd: float | None = None
    tokens_used: int | None = None
    duration_ms: int | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    # Research + discovery signals (best-effort, extracted from telemetry).
    research_actions_total: int = 0
    docs_actions_total: int = 0
    error_events_total: int = 0


@dataclass(frozen=True)
class TopicCandidate:
    candidate_id: str
    domain: str
    source_type: str
    source_ref: str
    text: str
    keywords: list[str]
    created_at: str
    context: TopicRunContext


@dataclass(frozen=True)
class TopicCluster:
    cluster_id: str
    domain: str
    embed_model: str
    embed_dim: int
    label: str
    keywords: list[str]
    centroid: list[float]
    size: int
    status: str
    created_at: str
    updated_at: str


@dataclass(frozen=True)
class TopicAssignment:
    candidate_id: str
    cluster_id: str
    similarity: float
    snapshot_id: str | None
    assigned_at: str


@dataclass(frozen=True)
class TopicClusterStats:
    cluster_id: str
    attempts: int
    passes: int
    pass_rate: float
    avg_cost_usd: float | None = None
    avg_tokens_used: float | None = None
    avg_research_actions_total: float | None = None
    avg_docs_actions_total: float | None = None
    avg_error_events_total: float | None = None
