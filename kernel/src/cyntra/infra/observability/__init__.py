"""
Observability - Logging, events, and audit trail.

Modules:
    events        - Structured event logging
    history       - Run history queries
    stats         - Statistics and metrics
    swarm_summary - Aggregate events into visualization primitives
"""

from cyntra.infra.observability.events import Event, EventEmitter, EventReader, EventType
from cyntra.infra.observability.swarm_summary import (
    ExemplarTraceRef,
    FunnelGroup,
    LatencyEnvelope,
    OutlierBeacon,
    SwarmEpisode,
    SwarmSummaryBuilder,
    SwarmWaypointState,
    WorkCategories,
    build_swarm_summary,
)

__all__ = [
    # Events
    "Event",
    "EventType",
    "EventEmitter",
    "EventReader",
    # SwarmSummary
    "LatencyEnvelope",
    "WorkCategories",
    "SwarmEpisode",
    "FunnelGroup",
    "OutlierBeacon",
    "ExemplarTraceRef",
    "SwarmWaypointState",
    "SwarmSummaryBuilder",
    "build_swarm_summary",
]
