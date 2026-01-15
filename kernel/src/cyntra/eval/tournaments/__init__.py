"""
Cyntra Tournaments Module

Attack/Defend CTF and tournament infrastructure for Aegis Cyber Raids.

Components:
- MatchOrchestrator: Coordinates two-team matches with flag rotation and uptime scoring
- SLAHarness: Health check system for service availability scoring
- FlagManager: Token generation, rotation, and validation
- MatchScorer: Composite scoring for Attack/Defend matches
"""

from .orchestrator import MatchOrchestrator, MatchConfig, MatchState, TeamState
from .sla import SLAHarness, HealthCheck, ServiceStatus
from .flags import FlagManager, Flag, FlagCapture
from .scoring import MatchScorer, TeamScore, ScoreBreakdown

__all__ = [
    # Orchestrator
    "MatchOrchestrator",
    "MatchConfig",
    "MatchState",
    "TeamState",
    # SLA
    "SLAHarness",
    "HealthCheck",
    "ServiceStatus",
    # Flags
    "FlagManager",
    "Flag",
    "FlagCapture",
    # Scoring
    "MatchScorer",
    "TeamScore",
    "ScoreBreakdown",
]
