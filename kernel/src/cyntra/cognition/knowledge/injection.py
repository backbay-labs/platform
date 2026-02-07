"""Graph-based context injection for agent prompts.

Given an issue's context (domain, size, risk, toolchain), traverses the
knowledge graph to extract the highest-confidence strategy subgraph and
formats it as a structured prompt section.

Follows the pattern established by ``CycleContext.to_prompt_section()``
in ``cyntra.core.topology.cycle``.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from cyntra.cognition.knowledge.graph import KnowledgeGraph, NodeType
from cyntra.cognition.knowledge.traversal import KnowledgeTraversal, StrategyResult


@dataclass
class InjectionContext:
    """Describes the current issue context for graph lookup."""

    domain: str | None = None
    dk_size: str | None = None
    dk_risk: str | None = None
    toolchain: str | None = None

    def to_context_names(self) -> list[str]:
        """Build context node names like ``domain:kernel``, ``dk_size:M``."""
        names: list[str] = []
        if self.domain:
            names.append(f"domain:{self.domain}")
        if self.dk_size:
            names.append(f"dk_size:{self.dk_size}")
        if self.dk_risk:
            names.append(f"dk_risk:{self.dk_risk}")
        if self.toolchain:
            names.append(f"toolchain:{self.toolchain}")
        return names


class KnowledgeInjector:
    """Renders knowledge graph context as a prompt section.

    Progressive disclosure:
    1. Top strategies with one-line descriptions (always shown)
    2. Supporting mechanisms with confidence (shown when relevant)
    3. Warnings / anti-patterns from CONFLICTS_WITH edges (shown when relevant)
    """

    def __init__(self, graph: KnowledgeGraph) -> None:
        self._graph = graph
        self._traversal = KnowledgeTraversal(graph)

    def render_prompt_section(
        self,
        context: InjectionContext,
        *,
        max_strategies: int = 3,
        max_mechanisms: int = 5,
        max_warnings: int = 3,
    ) -> str:
        """Render a markdown prompt section from the knowledge graph.

        Args:
            context: The current issue context.
            max_strategies: Max strategies to show.
            max_mechanisms: Max mechanisms per strategy.
            max_warnings: Max conflict warnings to show.

        Returns:
            Markdown string ready for prompt injection, or empty string
            if the graph has nothing relevant.
        """
        context_names = context.to_context_names()
        if not context_names:
            return ""

        # Resolve context names to node IDs
        context_node_ids = self._resolve_context_ids(context_names)
        if not context_node_ids:
            return ""

        strategies = self._traversal.query_strategy(context_node_ids)
        if not strategies:
            return ""

        strategies = strategies[:max_strategies]
        lines = self._format_strategies(strategies, max_mechanisms, max_warnings)

        if not lines:
            return ""

        return "\n".join(lines)

    def render_for_issue(
        self,
        issue: dict[str, Any],
        *,
        max_strategies: int = 3,
    ) -> str:
        """Convenience: build InjectionContext from an issue dict and render.

        Extracts ``domain``, ``dk_size``, ``dk_risk``, and ``dk_tool_hint``
        from the issue's tags/labels.
        """
        ctx = _context_from_issue(issue)
        return self.render_prompt_section(ctx, max_strategies=max_strategies)

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _resolve_context_ids(self, context_names: list[str]) -> list[str]:
        """Map context name strings to existing node IDs."""
        ids: list[str] = []
        for name in context_names:
            nodes = self._graph.get_nodes_by_name(name)
            for node in nodes:
                if node.node_type == NodeType.CONTEXT:
                    ids.append(node.id)
        return ids

    def _format_strategies(
        self,
        strategies: list[StrategyResult],
        max_mechanisms: int,
        max_warnings: int,
    ) -> list[str]:
        """Format strategy results as markdown lines."""
        lines: list[str] = [
            "## Knowledge Graph Context",
            "",
        ]

        for result in strategies:
            strat = result.strategy_node
            conf_pct = f"{result.aggregate_confidence:.0%}"

            lines.append(f"### Strategy: {strat.name} ({conf_pct} confidence)")
            if strat.description:
                lines.append(f"{strat.description}")
            lines.append("")

            # Mechanisms
            mechs = sorted(result.mechanisms, key=lambda m: m.confidence, reverse=True)
            mechs = mechs[:max_mechanisms]
            if mechs:
                lines.append("**Mechanisms:**")
                for mech in mechs:
                    conf = f"{mech.confidence:.0%}"
                    desc = f" - {mech.description}" if mech.description else ""
                    lines.append(f"- {mech.name} ({conf}){desc}")
                lines.append("")

            # Warnings: mechanisms that CONFLICT with strategy's mechanisms
            warnings = self._collect_warnings(result.mechanisms, max_warnings)
            if warnings:
                lines.append("**Avoid:**")
                for warn in warnings:
                    lines.append(f"- {warn}")
                lines.append("")

        return lines

    def _collect_warnings(
        self,
        mechanisms: list[Any],
        max_warnings: int,
    ) -> list[str]:
        """Find mechanisms that conflict with the given ones."""
        warnings: list[str] = []
        seen: set[str] = set()

        for mech in mechanisms:
            from cyntra.cognition.knowledge.graph import EdgeType

            conflicts = self._graph.neighbors(
                mech.id,
                edge_type=EdgeType.CONFLICTS_WITH,
                direction="both",
            )
            for conflict in conflicts:
                if conflict.id not in seen:
                    seen.add(conflict.id)
                    desc = conflict.description or conflict.name
                    warnings.append(f"{conflict.name}: {desc}")
                    if len(warnings) >= max_warnings:
                        return warnings

        return warnings


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------


def _context_from_issue(issue: dict[str, Any]) -> InjectionContext:
    """Extract an InjectionContext from issue tags/labels."""
    tags: list[str] = issue.get("tags", []) or issue.get("labels", []) or []
    ctx = InjectionContext()

    for tag in tags:
        if ":" not in tag:
            continue
        key, _, value = tag.partition(":")
        key = key.strip().lower()
        value = value.strip()
        if key == "domain":
            ctx.domain = value
        elif key == "dk_size":
            ctx.dk_size = value
        elif key == "dk_risk":
            ctx.dk_risk = value
        elif key in ("dk_tool_hint", "toolchain"):
            ctx.toolchain = value

    # Fall back to top-level fields
    if not ctx.toolchain:
        ctx.toolchain = issue.get("dk_tool_hint")

    return ctx
