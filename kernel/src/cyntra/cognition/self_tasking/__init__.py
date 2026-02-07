"""
Self-Tasking - Generative gap analysis and bead synthesis.

The kernel generates its own beads by:
1. Analyzing signals from learning subsystems to identify capability gaps
2. Synthesizing ready beads for each actionable gap
3. Appending beads to .beads/issues.jsonl (capped at 3 per cycle)

Self-generated beads carry ``dk_source: "kernel"`` tag and are
restricted to ``dk_risk:low`` or ``dk_risk:medium``.
"""

from cyntra.cognition.self_tasking.bead_synthesizer import BeadSynthesizer
from cyntra.cognition.self_tasking.gap_analyzer import Gap, GapAnalyzer, GapType

__all__ = [
    "BeadSynthesizer",
    "Gap",
    "GapAnalyzer",
    "GapType",
]
