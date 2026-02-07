"""
Gap Analyzer - Synthesizes signals from learning subsystems into capability gaps.

Detects six gap types by querying the DomainProfileStore, attribution engine,
knowledge graph, and policy learner:

    SKILL          Domain profile shows <50% success rate
    UNDERSTANDING  Attribution engine cannot explain a repeated failure mode
    TRANSFER       Pattern works in domain A but is untested in domain B
    TOOLCHAIN      High variance in toolchain performance for a task shape
    FRONTIER       Evolution Pareto frontier has sparse regions
    INFRASTRUCTURE Quality gate flakiness detected
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from enum import Enum
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from cyntra.cognition.attribution.engine import AttributionEngine
    from cyntra.cognition.knowledge.graph import KnowledgeGraph
    from cyntra.cognition.knowledge.traversal import KnowledgeTraversal
    from cyntra.cognition.strategy.profiles import DomainProfileStore
    from cyntra.core.topology.policy_learner import PolicyLearner

logger = logging.getLogger(__name__)


class GapType(str, Enum):
    """Types of capability gaps the kernel can detect."""

    SKILL = "skill"
    UNDERSTANDING = "understanding"
    TRANSFER = "transfer"
    TOOLCHAIN = "toolchain"
    FRONTIER = "frontier"
    INFRASTRUCTURE = "infrastructure"


# Severity ordering used for sorting (lower index = more severe)
_SEVERITY_ORDER = ["critical", "high", "medium", "low"]


@dataclass
class Gap:
    """A detected capability gap with evidence and suggested remediation."""

    gap_type: GapType
    severity: str  # critical, high, medium, low
    title: str
    description: str
    evidence: dict[str, Any] = field(default_factory=dict)
    suggested_bead_template: str = ""  # topology template name
    suggested_tags: list[str] = field(default_factory=list)
    suggested_risk: str = "low"  # dk_risk for the generated bead
    suggested_size: str = "M"  # dk_size for the generated bead
    domain: str = "general"
    dedup_key: str = ""  # for deduplication

    def __post_init__(self) -> None:
        if not self.dedup_key:
            self.dedup_key = f"{self.gap_type.value}:{self.domain}:{self.title[:60]}"

    @property
    def severity_rank(self) -> int:
        """Numeric severity for sorting (0 = most severe)."""
        try:
            return _SEVERITY_ORDER.index(self.severity)
        except ValueError:
            return len(_SEVERITY_ORDER)


class GapAnalyzer:
    """
    Synthesizes signals from all learning subsystems into prioritized gaps.

    Each detector is optional; if a subsystem is not available the
    corresponding gap types are silently skipped.
    """

    def __init__(
        self,
        profile_store: DomainProfileStore | None = None,
        attribution_engine: AttributionEngine | None = None,
        knowledge_graph: KnowledgeGraph | None = None,
        knowledge_traversal: KnowledgeTraversal | None = None,
        policy_learner: PolicyLearner | None = None,
        *,
        skill_success_threshold: float = 0.5,
        toolchain_variance_threshold: float = 0.3,
        max_gaps: int = 20,
    ) -> None:
        self._profiles = profile_store
        self._attribution = attribution_engine
        self._kg = knowledge_graph
        self._traversal = knowledge_traversal
        self._learner = policy_learner

        self._skill_threshold = skill_success_threshold
        self._toolchain_var_threshold = toolchain_variance_threshold
        self._max_gaps = max_gaps

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def analyze(self) -> list[Gap]:
        """Run all gap detectors, deduplicate, and return prioritized list."""
        gaps: list[Gap] = []

        gaps.extend(self._detect_skill_gaps())
        gaps.extend(self._detect_understanding_gaps())
        gaps.extend(self._detect_transfer_gaps())
        gaps.extend(self._detect_toolchain_gaps())
        gaps.extend(self._detect_infrastructure_gaps())

        # Deduplicate by dedup_key
        seen: set[str] = set()
        unique: list[Gap] = []
        for gap in gaps:
            if gap.dedup_key not in seen:
                seen.add(gap.dedup_key)
                unique.append(gap)

        # Sort: severity first, then by evidence count descending
        unique.sort(key=lambda g: (g.severity_rank, -len(g.evidence)))

        result = unique[: self._max_gaps]
        logger.info("Gap analysis: %d gaps detected (%d unique)", len(gaps), len(result))
        return result

    # ------------------------------------------------------------------
    # Skill gaps
    # ------------------------------------------------------------------

    def _detect_skill_gaps(self) -> list[Gap]:
        """DomainProfile success_rate < threshold."""
        if self._profiles is None:
            return []

        gaps: list[Gap] = []
        for profile in self._profiles.all_profiles():
            if profile.total_runs < 3:
                continue
            if profile.success_rate >= self._skill_threshold:
                continue

            severity = "high" if profile.success_rate < 0.25 else "medium"
            gaps.append(Gap(
                gap_type=GapType.SKILL,
                severity=severity,
                title=f"Low success rate for {profile.domain}/{profile.issue_type}",
                description=(
                    f"Domain '{profile.domain}' issue type '{profile.issue_type}' "
                    f"has {profile.success_rate:.0%} success rate over "
                    f"{profile.total_runs} runs."
                ),
                evidence={
                    "domain": profile.domain,
                    "issue_type": profile.issue_type,
                    "success_rate": profile.success_rate,
                    "total_runs": profile.total_runs,
                    "preferred_toolchain": profile.preferred_toolchain,
                    "toolchain_rates": profile.toolchain_success_rates,
                },
                suggested_bead_template="fix-verify",
                suggested_tags=[
                    f"domain:{profile.domain}",
                    f"issue_type:{profile.issue_type}",
                    "dk_source:kernel",
                    "gap:skill",
                ],
                suggested_risk="medium",
                suggested_size="M",
                domain=profile.domain,
            ))
        return gaps

    # ------------------------------------------------------------------
    # Understanding gaps
    # ------------------------------------------------------------------

    def _detect_understanding_gaps(self) -> list[Gap]:
        """Attribution engine: repeated failure modes with no structural cause."""
        if self._attribution is None or self._attribution.db_path is None:
            return []

        gaps: list[Gap] = []
        try:
            from cyntra.cognition.dynamics.transition_db import TransitionDB

            db = TransitionDB(self._attribution.db_path)
            rows = db.conn.execute(
                """
                SELECT mechanism_tags, COUNT(*) as cnt, outcome,
                       GROUP_CONCAT(DISTINCT issue_id) as issues
                FROM attributed_observations
                WHERE outcome = 'failure'
                  AND (structural_cause IS NULL OR structural_cause = '')
                GROUP BY mechanism_tags
                HAVING cnt >= 2
                ORDER BY cnt DESC
                LIMIT 10
                """
            ).fetchall()

            for row in rows:
                tags_str = row["mechanism_tags"] or "[]"
                count = row["cnt"]
                issues = (row["issues"] or "").split(",")

                import json
                try:
                    tags = json.loads(tags_str)
                except (json.JSONDecodeError, TypeError):
                    tags = [tags_str]

                severity = "high" if count >= 5 else "medium"
                tag_label = ", ".join(tags[:3]) if tags else "unknown"

                gaps.append(Gap(
                    gap_type=GapType.UNDERSTANDING,
                    severity=severity,
                    title=f"Unexplained failure mode: {tag_label}",
                    description=(
                        f"Failure mechanism [{tag_label}] has occurred {count} times "
                        f"without a structural cause attribution. "
                        f"Affected issues: {', '.join(issues[:5])}"
                    ),
                    evidence={
                        "mechanism_tags": tags,
                        "occurrence_count": count,
                        "affected_issues": issues[:10],
                    },
                    suggested_bead_template="research-implement",
                    suggested_tags=[
                        "dk_source:kernel",
                        "gap:understanding",
                        *[f"mechanism:{t}" for t in tags[:3]],
                    ],
                    suggested_risk="medium",
                    suggested_size="M",
                ))
        except Exception:
            logger.debug("Understanding gap detection failed", exc_info=True)

        return gaps

    # ------------------------------------------------------------------
    # Transfer gaps
    # ------------------------------------------------------------------

    def _detect_transfer_gaps(self) -> list[Gap]:
        """Knowledge graph: patterns effective in domain A but untested in B."""
        if self._kg is None or self._traversal is None:
            return []

        gaps: list[Gap] = []
        try:
            from cyntra.cognition.knowledge.graph import EdgeType, NodeType

            mechanisms = self._kg.get_nodes_by_type(NodeType.MECHANISM)
            contexts = self._kg.get_nodes_by_type(NodeType.CONTEXT)

            # Group contexts by dimension (domain:X, dk_size:Y, etc.)
            domain_contexts = [c for c in contexts if c.name.startswith("domain:")]

            for mech in mechanisms:
                if mech.confidence < 0.6:
                    continue  # only transfer well-understood mechanisms

                # Find domains where this mechanism is effective
                effective_edges = self._kg.get_edges(
                    source_id=mech.id, edge_type=EdgeType.EFFECTIVE_IN
                )
                effective_domains = set()
                for edge in effective_edges:
                    target = self._kg.get_node(edge.target_id)
                    if target and target.name.startswith("domain:"):
                        effective_domains.add(target.name)

                if not effective_domains or len(effective_domains) >= len(domain_contexts):
                    continue  # effective everywhere or nowhere

                # Find domains where it's NOT tested
                all_domains = {c.name for c in domain_contexts}
                untested = all_domains - effective_domains

                if untested:
                    gaps.append(Gap(
                        gap_type=GapType.TRANSFER,
                        severity="low",
                        title=f"Transfer opportunity: {mech.name}",
                        description=(
                            f"Mechanism '{mech.name}' works in "
                            f"{', '.join(sorted(effective_domains))} but is untested in "
                            f"{', '.join(sorted(untested))}."
                        ),
                        evidence={
                            "mechanism_id": mech.id,
                            "mechanism_name": mech.name,
                            "effective_in": sorted(effective_domains),
                            "untested_in": sorted(untested),
                            "confidence": mech.confidence,
                        },
                        suggested_bead_template="research-implement",
                        suggested_tags=[
                            "dk_source:kernel",
                            "gap:transfer",
                            f"mechanism:{mech.name}",
                        ],
                        suggested_risk="low",
                        suggested_size="S",
                    ))
        except Exception:
            logger.debug("Transfer gap detection failed", exc_info=True)

        return gaps

    # ------------------------------------------------------------------
    # Toolchain gaps
    # ------------------------------------------------------------------

    def _detect_toolchain_gaps(self) -> list[Gap]:
        """High variance in toolchain success rates for a domain+type."""
        if self._profiles is None:
            return []

        gaps: list[Gap] = []
        for profile in self._profiles.all_profiles():
            if profile.total_runs < 5:
                continue
            rates = list(profile.toolchain_success_rates.values())
            if len(rates) < 2:
                continue

            mean = sum(rates) / len(rates)
            variance = sum((r - mean) ** 2 for r in rates) / len(rates)
            std_dev = variance ** 0.5

            if std_dev < self._toolchain_var_threshold:
                continue

            # Find best and worst toolchain
            sorted_tc = sorted(
                profile.toolchain_success_rates.items(),
                key=lambda x: x[1],
            )
            worst_tc, worst_rate = sorted_tc[0]
            best_tc, best_rate = sorted_tc[-1]

            gaps.append(Gap(
                gap_type=GapType.TOOLCHAIN,
                severity="medium",
                title=f"Toolchain variance for {profile.domain}/{profile.issue_type}",
                description=(
                    f"High toolchain variance (std={std_dev:.2f}) for "
                    f"'{profile.domain}/{profile.issue_type}': "
                    f"best={best_tc} ({best_rate:.0%}), "
                    f"worst={worst_tc} ({worst_rate:.0%})."
                ),
                evidence={
                    "domain": profile.domain,
                    "issue_type": profile.issue_type,
                    "toolchain_rates": profile.toolchain_success_rates,
                    "std_dev": std_dev,
                    "best_toolchain": best_tc,
                    "worst_toolchain": worst_tc,
                },
                suggested_bead_template="fix-verify",
                suggested_tags=[
                    f"domain:{profile.domain}",
                    "dk_source:kernel",
                    "gap:toolchain",
                ],
                suggested_risk="low",
                suggested_size="S",
                domain=profile.domain,
            ))
        return gaps

    # ------------------------------------------------------------------
    # Infrastructure gaps
    # ------------------------------------------------------------------

    def _detect_infrastructure_gaps(self) -> list[Gap]:
        """Detect flaky gates from domain profiles or attribution data."""
        if self._profiles is None:
            return []

        gaps: list[Gap] = []
        for profile in self._profiles.all_profiles():
            if profile.total_runs < 5:
                continue
            # A low gate pass rate with moderate success rate suggests flaky gates
            if (
                profile.avg_gate_pass_rate > 0.0
                and profile.avg_gate_pass_rate < 0.6
                and profile.success_rate > 0.3
            ):
                gaps.append(Gap(
                    gap_type=GapType.INFRASTRUCTURE,
                    severity="low",
                    title=f"Gate flakiness for {profile.domain}/{profile.issue_type}",
                    description=(
                        f"Average gate pass rate {profile.avg_gate_pass_rate:.0%} is low "
                        f"despite {profile.success_rate:.0%} task success rate, "
                        f"suggesting flaky quality gates for "
                        f"'{profile.domain}/{profile.issue_type}'."
                    ),
                    evidence={
                        "domain": profile.domain,
                        "issue_type": profile.issue_type,
                        "gate_pass_rate": profile.avg_gate_pass_rate,
                        "success_rate": profile.success_rate,
                        "total_runs": profile.total_runs,
                    },
                    suggested_bead_template="fix-verify",
                    suggested_tags=[
                        f"domain:{profile.domain}",
                        "dk_source:kernel",
                        "gap:infrastructure",
                    ],
                    suggested_risk="low",
                    suggested_size="S",
                    domain=profile.domain,
                ))
        return gaps
