"""Knowledge Graph - SQLite-backed node/edge storage with in-memory cache.

The graph is small (hundreds to low thousands of nodes) so it lives entirely
in memory after loading from SQLite.  Writes flush to the database immediately.

Node types:
    MECHANISM   - A specific technique or approach (e.g. "incremental ruff fix")
    OBSERVATION - An empirical finding from a run (e.g. "mypy strict catches X")
    CONTEXT     - An execution context dimension (e.g. "dk_size:L", "domain:kernel")
    STRATEGY    - A composed plan built from mechanisms

Edge types:
    ENABLES        - source mechanism enables target mechanism
    CONFLICTS_WITH - source and target cannot coexist
    GENERALIZES_TO - source is a specific instance of target
    INSTANCE_OF    - source is an instance of target category
    EFFECTIVE_IN   - mechanism -> context it works well in
    PREFERRED_BY   - strategy preferred by a toolchain context
    COMPOSES_INTO  - mechanisms that compose into a strategy
"""

from __future__ import annotations

import json
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import Enum
from typing import Any

import structlog

logger = structlog.get_logger(__name__)


class NodeType(str, Enum):
    """Types of knowledge graph nodes."""

    MECHANISM = "mechanism"
    OBSERVATION = "observation"
    CONTEXT = "context"
    STRATEGY = "strategy"


class EdgeType(str, Enum):
    """Types of knowledge graph edges."""

    ENABLES = "enables"
    CONFLICTS_WITH = "conflicts_with"
    GENERALIZES_TO = "generalizes_to"
    INSTANCE_OF = "instance_of"
    EFFECTIVE_IN = "effective_in"
    PREFERRED_BY = "preferred_by"
    COMPOSES_INTO = "composes_into"


@dataclass
class KnowledgeNode:
    """A node in the knowledge graph."""

    id: str
    node_type: NodeType
    name: str
    description: str = ""
    confidence: float = 0.5
    metadata: dict[str, Any] = field(default_factory=dict)
    created_at: str = ""
    updated_at: str = ""

    def __post_init__(self) -> None:
        now = datetime.now(UTC).isoformat()
        if not self.created_at:
            self.created_at = now
        if not self.updated_at:
            self.updated_at = now


@dataclass
class KnowledgeEdge:
    """An edge in the knowledge graph."""

    id: int | None
    source_id: str
    target_id: str
    edge_type: EdgeType
    weight: float = 1.0
    evidence_count: int = 1
    metadata: dict[str, Any] = field(default_factory=dict)
    created_at: str = ""

    def __post_init__(self) -> None:
        if not self.created_at:
            self.created_at = datetime.now(UTC).isoformat()


class KnowledgeGraph:
    """SQLite-backed knowledge graph with in-memory cache.

    All reads come from the in-memory cache.  Writes go to both
    the cache and the SQLite database (via the TransitionDB connection).

    Usage::

        from cyntra.cognition.dynamics.transition_db import TransitionDB

        db = TransitionDB(Path(".cyntra/dynamics/cyntra.db"))
        graph = KnowledgeGraph(db.conn)
        graph.load()

        node = graph.add_node(NodeType.MECHANISM, "ruff-autofix", ...)
        graph.add_edge(node.id, ctx.id, EdgeType.EFFECTIVE_IN)
    """

    def __init__(self, conn: Any) -> None:
        """Initialise with an open sqlite3 connection (typically from TransitionDB).

        Args:
            conn: An ``sqlite3.Connection`` that already has the ``kg_nodes``
                  and ``kg_edges`` tables (created by ``TransitionDB._init_schema``).
        """
        self._conn = conn
        self._nodes: dict[str, KnowledgeNode] = {}
        self._edges: list[KnowledgeEdge] = []
        # Adjacency indexes for fast traversal
        self._outgoing: dict[str, list[KnowledgeEdge]] = {}
        self._incoming: dict[str, list[KnowledgeEdge]] = {}

    # ------------------------------------------------------------------
    # Bulk load / cache management
    # ------------------------------------------------------------------

    def load(self) -> None:
        """Load all nodes and edges from SQLite into the in-memory cache."""
        self._nodes.clear()
        self._edges.clear()
        self._outgoing.clear()
        self._incoming.clear()

        # Load nodes
        rows = self._conn.execute("SELECT * FROM kg_nodes").fetchall()
        for row in rows:
            node = KnowledgeNode(
                id=row["id"],
                node_type=NodeType(row["node_type"]),
                name=row["name"],
                description=row["description"] or "",
                confidence=row["confidence"],
                metadata=_parse_json(row["metadata"]),
                created_at=row["created_at"],
                updated_at=row["updated_at"],
            )
            self._nodes[node.id] = node

        # Load edges
        rows = self._conn.execute("SELECT * FROM kg_edges").fetchall()
        for row in rows:
            edge = KnowledgeEdge(
                id=row["id"],
                source_id=row["source_id"],
                target_id=row["target_id"],
                edge_type=EdgeType(row["edge_type"]),
                weight=row["weight"],
                evidence_count=row["evidence_count"],
                metadata=_parse_json(row["metadata"]),
                created_at=row["created_at"],
            )
            self._edges.append(edge)
            self._outgoing.setdefault(edge.source_id, []).append(edge)
            self._incoming.setdefault(edge.target_id, []).append(edge)

        logger.debug(
            "Knowledge graph loaded",
            nodes=len(self._nodes),
            edges=len(self._edges),
        )

    # ------------------------------------------------------------------
    # Node operations
    # ------------------------------------------------------------------

    def add_node(
        self,
        node_type: NodeType,
        name: str,
        *,
        description: str = "",
        confidence: float = 0.5,
        metadata: dict[str, Any] | None = None,
        node_id: str | None = None,
    ) -> KnowledgeNode:
        """Create a node and persist it.

        Returns the created ``KnowledgeNode``.
        """
        node = KnowledgeNode(
            id=node_id or str(uuid.uuid4()),
            node_type=node_type,
            name=name,
            description=description,
            confidence=confidence,
            metadata=metadata or {},
        )
        self._conn.execute(
            """
            INSERT OR REPLACE INTO kg_nodes
                (id, node_type, name, description, confidence, metadata, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                node.id,
                node.node_type.value,
                node.name,
                node.description,
                node.confidence,
                json.dumps(node.metadata, sort_keys=True, separators=(",", ":")),
                node.created_at,
                node.updated_at,
            ),
        )
        self._conn.commit()
        self._nodes[node.id] = node
        return node

    def get_node(self, node_id: str) -> KnowledgeNode | None:
        """Look up a node by ID from the in-memory cache."""
        return self._nodes.get(node_id)

    def get_nodes_by_type(self, node_type: NodeType) -> list[KnowledgeNode]:
        """Return all nodes of a given type."""
        return [n for n in self._nodes.values() if n.node_type == node_type]

    def get_nodes_by_name(self, name: str) -> list[KnowledgeNode]:
        """Return nodes whose name matches (case-insensitive)."""
        lower = name.lower()
        return [n for n in self._nodes.values() if n.name.lower() == lower]

    def update_node(
        self,
        node_id: str,
        *,
        confidence: float | None = None,
        description: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> KnowledgeNode | None:
        """Update mutable fields on an existing node."""
        node = self._nodes.get(node_id)
        if node is None:
            return None

        if confidence is not None:
            node.confidence = confidence
        if description is not None:
            node.description = description
        if metadata is not None:
            node.metadata.update(metadata)
        node.updated_at = datetime.now(UTC).isoformat()

        self._conn.execute(
            """
            UPDATE kg_nodes
            SET confidence = ?, description = ?, metadata = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                node.confidence,
                node.description,
                json.dumps(node.metadata, sort_keys=True, separators=(",", ":")),
                node.updated_at,
                node.id,
            ),
        )
        self._conn.commit()
        return node

    def remove_node(self, node_id: str) -> bool:
        """Delete a node and all its edges.  Returns True if the node existed."""
        if node_id not in self._nodes:
            return False

        # Remove edges touching this node
        self._edges = [
            e for e in self._edges
            if e.source_id != node_id and e.target_id != node_id
        ]
        self._outgoing.pop(node_id, None)
        self._incoming.pop(node_id, None)
        for adj in self._outgoing.values():
            adj[:] = [e for e in adj if e.target_id != node_id]
        for adj in self._incoming.values():
            adj[:] = [e for e in adj if e.source_id != node_id]

        del self._nodes[node_id]

        self._conn.execute("DELETE FROM kg_edges WHERE source_id = ? OR target_id = ?", (node_id, node_id))
        self._conn.execute("DELETE FROM kg_nodes WHERE id = ?", (node_id,))
        self._conn.commit()
        return True

    @property
    def node_count(self) -> int:
        return len(self._nodes)

    # ------------------------------------------------------------------
    # Edge operations
    # ------------------------------------------------------------------

    def add_edge(
        self,
        source_id: str,
        target_id: str,
        edge_type: EdgeType,
        *,
        weight: float = 1.0,
        evidence_count: int = 1,
        metadata: dict[str, Any] | None = None,
    ) -> KnowledgeEdge:
        """Create an edge and persist it.  Both endpoints must already exist."""
        if source_id not in self._nodes:
            raise ValueError(f"Source node {source_id!r} does not exist")
        if target_id not in self._nodes:
            raise ValueError(f"Target node {target_id!r} does not exist")

        now = datetime.now(UTC).isoformat()
        meta_json = json.dumps(metadata or {}, sort_keys=True, separators=(",", ":"))

        cursor = self._conn.execute(
            """
            INSERT INTO kg_edges
                (source_id, target_id, edge_type, weight, evidence_count, metadata, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (source_id, target_id, edge_type.value, weight, evidence_count, meta_json, now),
        )
        self._conn.commit()

        edge = KnowledgeEdge(
            id=cursor.lastrowid,
            source_id=source_id,
            target_id=target_id,
            edge_type=edge_type,
            weight=weight,
            evidence_count=evidence_count,
            metadata=metadata or {},
            created_at=now,
        )
        self._edges.append(edge)
        self._outgoing.setdefault(source_id, []).append(edge)
        self._incoming.setdefault(target_id, []).append(edge)
        return edge

    def get_edges(
        self,
        source_id: str | None = None,
        target_id: str | None = None,
        edge_type: EdgeType | None = None,
    ) -> list[KnowledgeEdge]:
        """Query edges with optional filters."""
        if source_id and not target_id and not edge_type:
            return list(self._outgoing.get(source_id, []))
        if target_id and not source_id and not edge_type:
            return list(self._incoming.get(target_id, []))

        result = self._edges
        if source_id:
            result = [e for e in result if e.source_id == source_id]
        if target_id:
            result = [e for e in result if e.target_id == target_id]
        if edge_type:
            result = [e for e in result if e.edge_type == edge_type]
        return result

    def increment_edge_evidence(self, edge_id: int, delta: int = 1) -> KnowledgeEdge | None:
        """Increment evidence_count on an edge."""
        for edge in self._edges:
            if edge.id == edge_id:
                edge.evidence_count += delta
                self._conn.execute(
                    "UPDATE kg_edges SET evidence_count = ? WHERE id = ?",
                    (edge.evidence_count, edge.id),
                )
                self._conn.commit()
                return edge
        return None

    def remove_edge(self, edge_id: int) -> bool:
        """Remove an edge by ID."""
        for i, edge in enumerate(self._edges):
            if edge.id == edge_id:
                self._edges.pop(i)
                out_list = self._outgoing.get(edge.source_id, [])
                out_list[:] = [e for e in out_list if e.id != edge_id]
                in_list = self._incoming.get(edge.target_id, [])
                in_list[:] = [e for e in in_list if e.id != edge_id]
                self._conn.execute("DELETE FROM kg_edges WHERE id = ?", (edge_id,))
                self._conn.commit()
                return True
        return False

    @property
    def edge_count(self) -> int:
        return len(self._edges)

    # ------------------------------------------------------------------
    # Neighbours
    # ------------------------------------------------------------------

    def neighbors(
        self,
        node_id: str,
        edge_type: EdgeType | None = None,
        direction: str = "outgoing",
    ) -> list[KnowledgeNode]:
        """Return neighbor nodes reachable via edges of the given type/direction."""
        if direction == "outgoing":
            edges = self._outgoing.get(node_id, [])
            if edge_type:
                edges = [e for e in edges if e.edge_type == edge_type]
            return [self._nodes[e.target_id] for e in edges if e.target_id in self._nodes]
        elif direction == "incoming":
            edges = self._incoming.get(node_id, [])
            if edge_type:
                edges = [e for e in edges if e.edge_type == edge_type]
            return [self._nodes[e.source_id] for e in edges if e.source_id in self._nodes]
        else:
            out = self.neighbors(node_id, edge_type, "outgoing")
            inc = self.neighbors(node_id, edge_type, "incoming")
            seen = {n.id for n in out}
            return out + [n for n in inc if n.id not in seen]

    # ------------------------------------------------------------------
    # Serialisation helpers
    # ------------------------------------------------------------------

    def to_dict(self) -> dict[str, Any]:
        """Serialise the full graph for debugging / export."""
        return {
            "nodes": [
                {
                    "id": n.id,
                    "node_type": n.node_type.value,
                    "name": n.name,
                    "description": n.description,
                    "confidence": n.confidence,
                    "metadata": n.metadata,
                }
                for n in self._nodes.values()
            ],
            "edges": [
                {
                    "id": e.id,
                    "source_id": e.source_id,
                    "target_id": e.target_id,
                    "edge_type": e.edge_type.value,
                    "weight": e.weight,
                    "evidence_count": e.evidence_count,
                }
                for e in self._edges
            ],
        }


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------


def _parse_json(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        result = json.loads(raw)
        return result if isinstance(result, dict) else {}
    except (json.JSONDecodeError, TypeError):
        return {}
