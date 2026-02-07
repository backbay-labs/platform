"""Knowledge graph builder.

Populates the compositional knowledge graph from the causal attribution table
(``attributed_observations``). This turns attribution into *usable* context:

- MECHANISM nodes for mechanism_tags
- OBSERVATION nodes for individual attributions (success + synthesis)
- CONTEXT nodes for domain/toolchain/dk_* dimensions
- STRATEGY nodes (initially one per mechanism tag) to unblock strategy lookup

The goal is to make the knowledge graph non-theater:
it should influence prompts and self-tasking immediately.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable

import structlog

from cyntra.cognition.dynamics.transition_db import TransitionDB
from cyntra.cognition.knowledge.graph import EdgeType, KnowledgeGraph, NodeType

logger = structlog.get_logger(__name__)


@dataclass(frozen=True)
class KnowledgeBuildResult:
    """Summary of a builder run."""

    rows_scanned: int
    rows_ingested: int
    nodes_added: int
    edges_added: int
    edges_updated: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "rows_scanned": self.rows_scanned,
            "rows_ingested": self.rows_ingested,
            "nodes_added": self.nodes_added,
            "edges_added": self.edges_added,
            "edges_updated": self.edges_updated,
        }


def _safe_json_loads(value: str | None) -> Any:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return None


def _is_positive_outcome(outcome: str) -> bool:
    # "success" comes from history-ingester; synthesis rows use "synthesis:*".
    return outcome == "success" or outcome.startswith("synthesis:")


def _extract_tag_context(tags: Iterable[str]) -> dict[str, str]:
    ctx: dict[str, str] = {}
    for tag in tags:
        if not isinstance(tag, str) or ":" not in tag:
            continue
        key, _, value = tag.partition(":")
        key = key.strip().lower()
        value = value.strip()
        if not value:
            continue
        if key in ("domain", "dk_size", "dk_risk"):
            ctx[key] = value
    return ctx


def _context_node_name(*, domain: str | None, dk_size: str | None, dk_risk: str | None, toolchain: str | None) -> list[str]:
    names: list[str] = []
    if domain:
        names.append(f"domain:{domain}")
    if dk_size:
        names.append(f"dk_size:{dk_size}")
    if dk_risk:
        names.append(f"dk_risk:{dk_risk}")
    if toolchain:
        names.append(f"toolchain:{toolchain}")
    return names


def update_knowledge_graph_from_attributions(
    *,
    db_path: Path,
    since_timestamp: str | None = None,
    max_rows: int = 2000,
) -> KnowledgeBuildResult:
    """Ingest attributed observations into the knowledge graph.

    Args:
        db_path: Path to ``.cyntra/dynamics/cyntra.db``.
        since_timestamp: Optional ISO timestamp (created_at) to filter.
        max_rows: Safety cap on rows processed in one invocation.
    """
    tdb = TransitionDB(db_path)
    try:
        graph = KnowledgeGraph(tdb.conn)
        graph.load()

        params: list[Any] = []
        where = ""
        if isinstance(since_timestamp, str) and since_timestamp.strip():
            where = "WHERE created_at > ?"
            params.append(since_timestamp.strip())

        rows = tdb.conn.execute(
            f"""
            SELECT id, run_id, issue_id, outcome, proximal_cause, structural_cause,
                   mechanism_tags, confidence, evidence, created_at
            FROM attributed_observations
            {where}
            ORDER BY id ASC
            LIMIT ?
            """,
            (*params, int(max_rows)),
        ).fetchall()

        # Load taxonomy descriptions when present (seeded by AttributionEngine).
        tag_meta: dict[str, dict[str, str]] = {}
        try:
            for row in tdb.conn.execute("SELECT id, name, description FROM mechanism_tags").fetchall():
                tag_id = row["id"]
                if isinstance(tag_id, str) and tag_id:
                    tag_meta[tag_id] = {
                        "name": row["name"] or "",
                        "description": row["description"] or "",
                    }
        except Exception:
            tag_meta = {}

        nodes_added = 0
        edges_added = 0
        edges_updated = 0
        rows_ingested = 0

        def ensure_node(
            node_id: str,
            node_type: NodeType,
            name: str,
            *,
            description: str = "",
            confidence: float = 0.5,
            metadata: dict[str, Any] | None = None,
        ) -> None:
            nonlocal nodes_added
            existing = graph.get_node(node_id)
            if existing is None:
                graph.add_node(
                    node_type,
                    name,
                    description=description,
                    confidence=confidence,
                    metadata=metadata,
                    node_id=node_id,
                )
                nodes_added += 1
                return

            new_conf = max(float(existing.confidence or 0.0), float(confidence or 0.0))
            new_desc = existing.description
            if description and not (existing.description or "").strip():
                new_desc = description

            meta_update = metadata or {}
            if new_conf != existing.confidence or new_desc != existing.description or meta_update:
                graph.update_node(
                    node_id,
                    confidence=new_conf,
                    description=new_desc,
                    metadata=meta_update if meta_update else None,
                )

        def upsert_edge(
            source_id: str,
            target_id: str,
            edge_type: EdgeType,
            *,
            weight: float,
            metadata: dict[str, Any] | None = None,
        ) -> None:
            nonlocal edges_added, edges_updated
            existing = graph.get_edges(source_id=source_id, target_id=target_id, edge_type=edge_type)
            if existing:
                edge = existing[0]
                new_weight = max(float(edge.weight or 0.0), float(weight or 0.0))
                new_count = int(edge.evidence_count or 0) + 1
                edge.weight = new_weight
                edge.evidence_count = new_count
                if metadata:
                    edge.metadata.update(metadata)
                tdb.conn.execute(
                    "UPDATE kg_edges SET weight = ?, evidence_count = ?, metadata = ? WHERE id = ?",
                    (
                        new_weight,
                        new_count,
                        json.dumps(edge.metadata, sort_keys=True, separators=(",", ":")),
                        edge.id,
                    ),
                )
                tdb.conn.commit()
                edges_updated += 1
                return

            graph.add_edge(
                source_id,
                target_id,
                edge_type,
                weight=weight,
                evidence_count=1,
                metadata=metadata,
            )
            edges_added += 1

        for row in rows:
            outcome = str(row["outcome"] or "unknown")
            if not _is_positive_outcome(outcome):
                continue

            mech_raw = _safe_json_loads(row["mechanism_tags"])
            mechanism_tags = [t for t in mech_raw if isinstance(t, str) and t.strip()] if isinstance(mech_raw, list) else []
            if not mechanism_tags:
                continue

            confidence = float(row["confidence"] or 0.5)
            evidence = _safe_json_loads(row["evidence"])
            evidence_dict = evidence if isinstance(evidence, dict) else {}

            tags = evidence_dict.get("tags")
            tag_list = [t for t in tags if isinstance(t, str) and t.strip()] if isinstance(tags, list) else []
            tag_ctx = _extract_tag_context(tag_list)

            toolchain = evidence_dict.get("toolchain")
            toolchain = str(toolchain) if isinstance(toolchain, str) and toolchain.strip() else None

            domain = tag_ctx.get("domain")
            if not domain:
                job_type = evidence_dict.get("job_type")
                if isinstance(job_type, str) and job_type.strip():
                    try:
                        from cyntra.infra.prompts.runtime import detect_domain

                        domain = detect_domain(job_type.strip())
                    except Exception:
                        domain = None

            ctx_names = _context_node_name(
                domain=domain,
                dk_size=tag_ctx.get("dk_size"),
                dk_risk=tag_ctx.get("dk_risk"),
                toolchain=toolchain,
            )

            context_node_ids: list[str] = []
            for name in ctx_names:
                node_id = f"ctx:{name}"
                ensure_node(
                    node_id,
                    NodeType.CONTEXT,
                    name,
                    description="",
                    confidence=0.8,
                )
                context_node_ids.append(node_id)

            # Observation node (1:1 with attribution row).
            obs_id = f"obs:{row['id']}"
            obs_name = str(row["structural_cause"] or row["proximal_cause"] or outcome)[:120]
            ensure_node(
                obs_id,
                NodeType.OBSERVATION,
                obs_name or f"attribution:{row['id']}",
                description=str(row["proximal_cause"] or "")[:500],
                confidence=confidence,
                metadata={
                    "run_id": row["run_id"],
                    "issue_id": row["issue_id"],
                    "outcome": outcome,
                    "created_at": row["created_at"],
                },
            )

            for tag_id in mechanism_tags:
                meta = tag_meta.get(tag_id) or {}
                mech_id = f"mech:{tag_id}"
                ensure_node(
                    mech_id,
                    NodeType.MECHANISM,
                    tag_id,
                    description=str(meta.get("description") or ""),
                    confidence=confidence,
                    metadata={"taxonomy_name": meta.get("name", "")} if meta else None,
                )

                # Minimal strategy scaffold: one strategy per mechanism.
                strat_id = f"strat:{tag_id}"
                ensure_node(
                    strat_id,
                    NodeType.STRATEGY,
                    tag_id,
                    description=str(meta.get("name") or meta.get("description") or ""),
                    confidence=confidence,
                )
                upsert_edge(
                    mech_id,
                    strat_id,
                    EdgeType.COMPOSES_INTO,
                    weight=1.0,
                    metadata={"source": "attribution"},
                )

                # Observation is an instance of this mechanism.
                upsert_edge(
                    obs_id,
                    mech_id,
                    EdgeType.INSTANCE_OF,
                    weight=confidence,
                    metadata={"source": "attribution", "attribution_id": row["id"]},
                )

                # Context: mechanisms effective in this context.
                for ctx_id in context_node_ids:
                    upsert_edge(
                        mech_id,
                        ctx_id,
                        EdgeType.EFFECTIVE_IN,
                        weight=confidence,
                        metadata={"source": "attribution"},
                    )
                    upsert_edge(
                        obs_id,
                        ctx_id,
                        EdgeType.EFFECTIVE_IN,
                        weight=confidence,
                        metadata={"source": "attribution"},
                    )

                # Optional: strategy preferred by toolchain.
                if toolchain:
                    ctx_tool = f"ctx:toolchain:{toolchain}"
                    upsert_edge(
                        strat_id,
                        ctx_tool,
                        EdgeType.PREFERRED_BY,
                        weight=confidence,
                        metadata={"source": "attribution"},
                    )

            rows_ingested += 1

        logger.info(
            "Knowledge graph updated",
            rows_scanned=len(rows),
            rows_ingested=rows_ingested,
            nodes_added=nodes_added,
            edges_added=edges_added,
            edges_updated=edges_updated,
        )
        return KnowledgeBuildResult(
            rows_scanned=len(rows),
            rows_ingested=rows_ingested,
            nodes_added=nodes_added,
            edges_added=edges_added,
            edges_updated=edges_updated,
        )
    finally:
        tdb.close()

