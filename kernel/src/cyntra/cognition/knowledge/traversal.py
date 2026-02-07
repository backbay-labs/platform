"""Knowledge Graph traversal utilities.

Provides high-level query functions that traverse the graph
to answer questions the kernel cares about:

- What strategy should I use for this context?
- What alternatives exist if a mechanism failed?
- How confident am I in a mechanism for a given context?
- Where are the gaps in my knowledge?
"""

from __future__ import annotations

from dataclasses import dataclass

from cyntra.cognition.knowledge.graph import (
    EdgeType,
    KnowledgeGraph,
    KnowledgeNode,
    NodeType,
)


@dataclass
class StrategyResult:
    """A recommended strategy with supporting mechanisms."""

    strategy_node: KnowledgeNode
    mechanisms: list[KnowledgeNode]
    context_match_score: float = 0.0
    aggregate_confidence: float = 0.0


@dataclass
class GapInfo:
    """A knowledge gap: a mechanism with high connectivity but low confidence."""

    node: KnowledgeNode
    edge_count: int = 0
    confidence: float = 0.0
    reason: str = ""


class KnowledgeTraversal:
    """High-level traversal queries over a loaded ``KnowledgeGraph``."""

    def __init__(self, graph: KnowledgeGraph) -> None:
        self._graph = graph

    # ------------------------------------------------------------------
    # query_strategy
    # ------------------------------------------------------------------

    def query_strategy(self, context_node_ids: list[str]) -> list[StrategyResult]:
        """Find strategies that are effective in the given context.

        Algorithm:
        1. For each context node, follow EFFECTIVE_IN edges *incoming* to find
           mechanisms that are effective in that context.
        2. For each mechanism, follow COMPOSES_INTO edges to find strategies.
        3. Rank strategies by how many context dimensions they cover and
           the aggregate confidence of their component mechanisms.

        Args:
            context_node_ids: IDs of context nodes describing the current
                              situation (e.g. domain, dk_size, toolchain).

        Returns:
            Strategies sorted by descending relevance.
        """
        # Step 1: mechanisms effective in given context
        mechanism_scores: dict[str, float] = {}
        for ctx_id in context_node_ids:
            # Incoming EFFECTIVE_IN edges point from mechanism -> context
            edges = self._graph.get_edges(target_id=ctx_id, edge_type=EdgeType.EFFECTIVE_IN)
            for edge in edges:
                mech = self._graph.get_node(edge.source_id)
                if mech and mech.node_type == NodeType.MECHANISM:
                    score = edge.weight * mech.confidence
                    mechanism_scores[mech.id] = mechanism_scores.get(mech.id, 0.0) + score

        if not mechanism_scores:
            return []

        # Step 2: strategies composed from these mechanisms
        strategy_map: dict[str, list[KnowledgeNode]] = {}
        for mech_id in mechanism_scores:
            # COMPOSES_INTO: mechanism -> strategy
            edges = self._graph.get_edges(source_id=mech_id, edge_type=EdgeType.COMPOSES_INTO)
            for edge in edges:
                strat = self._graph.get_node(edge.target_id)
                if strat and strat.node_type == NodeType.STRATEGY:
                    mech_node = self._graph.get_node(mech_id)
                    if mech_node:
                        strategy_map.setdefault(strat.id, []).append(mech_node)

        # Step 3: score and rank
        results: list[StrategyResult] = []
        for strat_id, mechs in strategy_map.items():
            strat_node = self._graph.get_node(strat_id)
            if not strat_node:
                continue

            context_match = sum(mechanism_scores.get(m.id, 0.0) for m in mechs)
            agg_confidence = (
                sum(m.confidence for m in mechs) / len(mechs) if mechs else 0.0
            )

            results.append(
                StrategyResult(
                    strategy_node=strat_node,
                    mechanisms=mechs,
                    context_match_score=context_match,
                    aggregate_confidence=agg_confidence,
                )
            )

        results.sort(key=lambda r: r.context_match_score, reverse=True)
        return results

    # ------------------------------------------------------------------
    # find_alternatives
    # ------------------------------------------------------------------

    def find_alternatives(self, failed_mechanism_id: str) -> list[KnowledgeNode]:
        """Find mechanisms that could replace a failed one.

        Traversal:
        1. Follow CONFLICTS_WITH edges (bidirectional) to find mutually
           exclusive mechanisms -- these are direct alternatives.
        2. Follow GENERALIZES_TO edges *incoming* to find sibling instances
           of the same generalisation (other specific implementations).
        3. Deduplicate and return sorted by confidence descending.

        Args:
            failed_mechanism_id: ID of the mechanism that failed.

        Returns:
            Alternative mechanisms sorted by confidence.
        """
        alternatives: dict[str, KnowledgeNode] = {}

        # Direct CONFLICTS_WITH (bidirectional)
        for direction in ("outgoing", "incoming"):
            for node in self._graph.neighbors(
                failed_mechanism_id,
                edge_type=EdgeType.CONFLICTS_WITH,
                direction=direction,
            ):
                if node.id != failed_mechanism_id:
                    alternatives[node.id] = node

        # Siblings via shared generalisation
        generalises_to = self._graph.neighbors(
            failed_mechanism_id,
            edge_type=EdgeType.GENERALIZES_TO,
            direction="outgoing",
        )
        for parent in generalises_to:
            siblings = self._graph.neighbors(
                parent.id,
                edge_type=EdgeType.GENERALIZES_TO,
                direction="incoming",
            )
            for sibling in siblings:
                if sibling.id != failed_mechanism_id:
                    alternatives[sibling.id] = sibling

        return sorted(alternatives.values(), key=lambda n: n.confidence, reverse=True)

    # ------------------------------------------------------------------
    # get_confidence
    # ------------------------------------------------------------------

    def get_confidence(
        self,
        mechanism_id: str,
        context: dict[str, str] | None = None,
    ) -> float:
        """Aggregate confidence for a mechanism, optionally scoped to context.

        Without context: returns the node's base confidence.

        With context (e.g. ``{"domain": "kernel", "dk_size": "M"}``):
        1. Find observations linked to this mechanism via INSTANCE_OF.
        2. Filter observations that share context nodes matching the dict.
        3. Weighted average of matching observation confidences.
        4. Fall back to node base confidence if no observations match.

        Args:
            mechanism_id: The mechanism node ID.
            context: Optional dict of context dimension -> value to scope.

        Returns:
            Confidence as a float in [0, 1].
        """
        mech = self._graph.get_node(mechanism_id)
        if mech is None:
            return 0.0

        if not context:
            return mech.confidence

        # Find observations that are INSTANCE_OF this mechanism
        observations = self._graph.neighbors(
            mechanism_id,
            edge_type=EdgeType.INSTANCE_OF,
            direction="incoming",
        )
        if not observations:
            return mech.confidence

        # Build set of context node names we're looking for
        context_names = {f"{k}:{v}" for k, v in context.items()}

        matched_confidences: list[float] = []
        for obs in observations:
            if obs.node_type != NodeType.OBSERVATION:
                continue
            # Check if observation is EFFECTIVE_IN a matching context
            obs_contexts = self._graph.neighbors(
                obs.id,
                edge_type=EdgeType.EFFECTIVE_IN,
                direction="outgoing",
            )
            obs_context_names = {n.name for n in obs_contexts}
            overlap = context_names & obs_context_names
            if overlap:
                matched_confidences.append(obs.confidence)

        if not matched_confidences:
            return mech.confidence

        return sum(matched_confidences) / len(matched_confidences)

    # ------------------------------------------------------------------
    # find_gaps
    # ------------------------------------------------------------------

    def find_gaps(
        self,
        min_edges: int = 2,
        max_confidence: float = 0.5,
    ) -> list[GapInfo]:
        """Find knowledge gaps: well-connected nodes with low confidence.

        These are good candidates for investigation because the kernel
        depends on them (high connectivity) but doesn't know enough about
        them yet (low confidence).

        Args:
            min_edges: Minimum total edge count to qualify.
            max_confidence: Maximum confidence to qualify as a gap.

        Returns:
            Gaps sorted by edge count descending (highest leverage first).
        """
        gaps: list[GapInfo] = []

        for node in self._graph.get_nodes_by_type(NodeType.MECHANISM):
            out_count = len(self._graph.get_edges(source_id=node.id))
            in_count = len(self._graph.get_edges(target_id=node.id))
            total = out_count + in_count

            if total >= min_edges and node.confidence <= max_confidence:
                gaps.append(
                    GapInfo(
                        node=node,
                        edge_count=total,
                        confidence=node.confidence,
                        reason=(
                            f"{total} edges but only {node.confidence:.0%} confidence"
                        ),
                    )
                )

        gaps.sort(key=lambda g: g.edge_count, reverse=True)
        return gaps
