"""Tests for building the compositional knowledge graph from attributions."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

from cyntra.cognition.dynamics.transition_db import TransitionDB
from cyntra.cognition.knowledge.builder import update_knowledge_graph_from_attributions
from cyntra.cognition.knowledge.graph import EdgeType, KnowledgeGraph, NodeType


def test_builder_ingests_success_attributions(tmp_path: Path) -> None:
    db_path = tmp_path / "cyntra.db"
    db = TransitionDB(db_path)
    try:
        db.conn.execute(
            "INSERT OR IGNORE INTO mechanism_tags (id, parent_id, name, description) VALUES (?, ?, ?, ?)",
            (
                "VERIFICATION/INCREMENTAL_VERIFY",
                "VERIFICATION",
                "Incremental Verify",
                "Run checks after small changes",
            ),
        )
        db.conn.execute(
            """
            INSERT INTO attributed_observations (
                run_id, issue_id, outcome, proximal_cause, structural_cause,
                mechanism_tags, confidence, evidence, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "run-1",
                "1",
                "success",
                "pytest after each edit",
                "incremental verification",
                json.dumps(["VERIFICATION/INCREMENTAL_VERIFY"]),
                0.8,
                json.dumps(
                    {
                        "toolchain": "codex",
                        "job_type": "code",
                        "tags": ["dk_size:M", "dk_risk:medium"],
                    }
                ),
                datetime.now(UTC).isoformat(),
            ),
        )
        db.conn.execute(
            """
            INSERT INTO attributed_observations (
                run_id, issue_id, outcome, proximal_cause, structural_cause,
                mechanism_tags, confidence, evidence, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "run-2",
                "2",
                "failure",
                "gate failed",
                "not effective",
                json.dumps(["VERIFICATION/INCREMENTAL_VERIFY"]),
                0.9,
                json.dumps({"toolchain": "codex", "job_type": "code"}),
                datetime.now(UTC).isoformat(),
            ),
        )
        db.conn.commit()
    finally:
        db.close()

    result = update_knowledge_graph_from_attributions(db_path=db_path)
    assert result.rows_scanned >= 2
    assert result.rows_ingested == 1

    tdb = TransitionDB(db_path)
    try:
        graph = KnowledgeGraph(tdb.conn)
        graph.load()
        mech = graph.get_node("mech:VERIFICATION/INCREMENTAL_VERIFY")
        assert mech is not None
        assert mech.node_type == NodeType.MECHANISM

        strat = graph.get_node("strat:VERIFICATION/INCREMENTAL_VERIFY")
        assert strat is not None
        assert strat.node_type == NodeType.STRATEGY

        ctx_names = {n.name for n in graph.get_nodes_by_type(NodeType.CONTEXT)}
        assert "domain:code" in ctx_names
        assert "dk_size:M" in ctx_names
        assert "dk_risk:medium" in ctx_names
        assert "toolchain:codex" in ctx_names

        # Mechanism should be effective in at least one context.
        ctx_id = "ctx:domain:code"
        edges = graph.get_edges(source_id=mech.id, target_id=ctx_id, edge_type=EdgeType.EFFECTIVE_IN)
        assert edges

        # Mechanism composes into a strategy scaffold.
        composes = graph.get_edges(source_id=mech.id, target_id=strat.id, edge_type=EdgeType.COMPOSES_INTO)
        assert composes
    finally:
        tdb.close()

