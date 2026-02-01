from __future__ import annotations

import json
import sqlite3
from array import array
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from cyntra.cognition.topics.config import TopicStoreConfig
from cyntra.cognition.topics.models import (
    TopicAssignment,
    TopicCandidate,
    TopicCluster,
    TopicClusterStats,
)


def _utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _pack_vector(vec: list[float]) -> bytes:
    return array("f", [float(x) for x in vec]).tobytes()


def _unpack_vector(blob: bytes) -> list[float]:
    arr = array("f")
    arr.frombytes(blob)
    return list(arr)


class TopicStore:
    """SQLite-backed persistence for topic candidates and clusters."""

    def __init__(self, *, config: TopicStoreConfig | None = None):
        self.config = config or TopicStoreConfig()
        self.db_path = Path(self.config.db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._conn: sqlite3.Connection | None = None
        self._init_db()

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def _get_conn(self) -> sqlite3.Connection:
        if self._conn is None:
            self._conn = sqlite3.connect(
                self.db_path,
                timeout=float(self.config.sqlite_timeout_seconds),
            )
            self._conn.row_factory = sqlite3.Row
            self._conn.execute("PRAGMA journal_mode=WAL;")
            self._conn.execute("PRAGMA synchronous=NORMAL;")
        return self._conn

    def _init_db(self) -> None:
        conn = self._get_conn()
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS topic_candidates (
                candidate_id TEXT PRIMARY KEY,
                domain TEXT NOT NULL,
                source_type TEXT NOT NULL,
                source_ref TEXT NOT NULL,
                text TEXT NOT NULL,
                keywords_json TEXT,
                created_at TEXT NOT NULL,

                run_id TEXT NOT NULL,
                generation INTEGER NOT NULL,
                genome_id TEXT NOT NULL,
                scenario_id TEXT NOT NULL,
                passed INTEGER,
                score REAL,
                cost_usd REAL,
                tokens_used INTEGER,
                duration_ms INTEGER,
                research_actions_total INTEGER NOT NULL DEFAULT 0,
                docs_actions_total INTEGER NOT NULL DEFAULT 0,
                error_events_total INTEGER NOT NULL DEFAULT 0,
                metadata_json TEXT,

                embed_model TEXT NOT NULL,
                embed_dim INTEGER NOT NULL,
                embedding BLOB
            );

            CREATE INDEX IF NOT EXISTS idx_topic_candidates_run
              ON topic_candidates(run_id, generation, domain, source_type);
            CREATE INDEX IF NOT EXISTS idx_topic_candidates_scenario
              ON topic_candidates(run_id, scenario_id);

            CREATE TABLE IF NOT EXISTS topic_clusters (
                cluster_id TEXT PRIMARY KEY,
                domain TEXT NOT NULL,
                embed_model TEXT NOT NULL,
                embed_dim INTEGER NOT NULL,
                label TEXT NOT NULL,
                keywords_json TEXT,
                centroid BLOB NOT NULL,
                size INTEGER NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_topic_clusters_domain
              ON topic_clusters(domain, status);

            CREATE TABLE IF NOT EXISTS topic_assignments (
                candidate_id TEXT NOT NULL,
                cluster_id TEXT NOT NULL,
                similarity REAL NOT NULL,
                snapshot_id TEXT,
                assigned_at TEXT NOT NULL,
                PRIMARY KEY (candidate_id),
                FOREIGN KEY (candidate_id) REFERENCES topic_candidates(candidate_id),
                FOREIGN KEY (cluster_id) REFERENCES topic_clusters(cluster_id)
            );

            CREATE INDEX IF NOT EXISTS idx_topic_assignments_cluster
              ON topic_assignments(cluster_id);

            CREATE TABLE IF NOT EXISTS topic_snapshots (
                snapshot_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                generation INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                config_json TEXT,
                embed_model TEXT NOT NULL,
                embed_dim INTEGER NOT NULL
            );
        """)
        self._ensure_candidate_columns(conn)
        conn.commit()

    def _ensure_candidate_columns(self, conn: sqlite3.Connection) -> None:
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(topic_candidates)").fetchall()}
        additions = {
            "research_actions_total": "research_actions_total INTEGER NOT NULL DEFAULT 0",
            "docs_actions_total": "docs_actions_total INTEGER NOT NULL DEFAULT 0",
            "error_events_total": "error_events_total INTEGER NOT NULL DEFAULT 0",
        }
        for name, ddl in additions.items():
            if name in cols:
                continue
            try:
                conn.execute(f"ALTER TABLE topic_candidates ADD COLUMN {ddl}")
            except Exception:
                # Best-effort; avoid blocking the kernel on schema drift.
                pass

    def upsert_snapshot(
        self,
        *,
        snapshot_id: str,
        run_id: str,
        generation: int,
        embed_model: str,
        embed_dim: int,
        config: dict[str, Any] | None = None,
    ) -> None:
        conn = self._get_conn()
        conn.execute(
            """
            INSERT INTO topic_snapshots (snapshot_id, run_id, generation, created_at, config_json, embed_model, embed_dim)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(snapshot_id) DO UPDATE SET
              config_json=excluded.config_json,
              embed_model=excluded.embed_model,
              embed_dim=excluded.embed_dim
            """,
            (
                snapshot_id,
                run_id,
                int(generation),
                _utc_now_iso(),
                json.dumps(config or {}, sort_keys=True),
                embed_model,
                int(embed_dim),
            ),
        )
        conn.commit()

    def insert_candidate(
        self,
        candidate: TopicCandidate,
        *,
        embedding: list[float],
        embed_model: str,
        embed_dim: int,
    ) -> None:
        conn = self._get_conn()
        ctx = candidate.context
        conn.execute(
            """
            INSERT OR REPLACE INTO topic_candidates (
              candidate_id, domain, source_type, source_ref, text, keywords_json, created_at,
              run_id, generation, genome_id, scenario_id, passed, score, cost_usd, tokens_used, duration_ms,
              research_actions_total, docs_actions_total, error_events_total, metadata_json,
              embed_model, embed_dim, embedding
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                candidate.candidate_id,
                candidate.domain,
                candidate.source_type,
                candidate.source_ref,
                candidate.text,
                json.dumps(candidate.keywords, ensure_ascii=False),
                candidate.created_at,
                ctx.run_id,
                int(ctx.generation),
                ctx.genome_id,
                ctx.scenario_id,
                (1 if ctx.passed else 0) if ctx.passed is not None else None,
                float(ctx.score) if ctx.score is not None else None,
                float(ctx.cost_usd) if ctx.cost_usd is not None else None,
                int(ctx.tokens_used) if ctx.tokens_used is not None else None,
                int(ctx.duration_ms) if ctx.duration_ms is not None else None,
                int(ctx.research_actions_total),
                int(ctx.docs_actions_total),
                int(ctx.error_events_total),
                json.dumps(ctx.metadata or {}, sort_keys=True),
                embed_model,
                int(embed_dim),
                _pack_vector(embedding),
            ),
        )
        conn.commit()

    def insert_assignment(self, assignment: TopicAssignment) -> None:
        conn = self._get_conn()
        conn.execute(
            """
            INSERT OR REPLACE INTO topic_assignments
              (candidate_id, cluster_id, similarity, snapshot_id, assigned_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                assignment.candidate_id,
                assignment.cluster_id,
                float(assignment.similarity),
                assignment.snapshot_id,
                assignment.assigned_at,
            ),
        )
        conn.commit()

    def list_clusters(
        self,
        *,
        domain: str,
        embed_model: str | None = None,
        status: str = "active",
    ) -> list[TopicCluster]:
        conn = self._get_conn()
        params: list[Any] = [domain, status]
        sql = """
            SELECT * FROM topic_clusters
            WHERE domain = ? AND status = ?
        """
        if embed_model is not None:
            sql += " AND embed_model = ?"
            params.append(embed_model)
        sql += " ORDER BY updated_at DESC"

        rows = conn.execute(sql, params).fetchall()
        clusters: list[TopicCluster] = []
        for row in rows:
            clusters.append(
                TopicCluster(
                    cluster_id=str(row["cluster_id"]),
                    domain=str(row["domain"]),
                    embed_model=str(row["embed_model"]),
                    embed_dim=int(row["embed_dim"] or 0),
                    label=str(row["label"]),
                    keywords=json.loads(row["keywords_json"] or "[]"),
                    centroid=_unpack_vector(row["centroid"]),
                    size=int(row["size"] or 0),
                    status=str(row["status"]),
                    created_at=str(row["created_at"]),
                    updated_at=str(row["updated_at"]),
                )
            )
        return clusters

    def get_cluster(self, cluster_id: str) -> TopicCluster | None:
        conn = self._get_conn()
        row = conn.execute(
            "SELECT * FROM topic_clusters WHERE cluster_id = ?",
            (cluster_id,),
        ).fetchone()
        if not row:
            return None
        return TopicCluster(
            cluster_id=str(row["cluster_id"]),
            domain=str(row["domain"]),
            embed_model=str(row["embed_model"]),
            embed_dim=int(row["embed_dim"] or 0),
            label=str(row["label"]),
            keywords=json.loads(row["keywords_json"] or "[]"),
            centroid=_unpack_vector(row["centroid"]),
            size=int(row["size"] or 0),
            status=str(row["status"]),
            created_at=str(row["created_at"]),
            updated_at=str(row["updated_at"]),
        )

    def upsert_cluster(self, cluster: TopicCluster) -> None:
        conn = self._get_conn()
        conn.execute(
            """
            INSERT INTO topic_clusters (
              cluster_id, domain, embed_model, embed_dim, label, keywords_json,
              centroid, size, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(cluster_id) DO UPDATE SET
              label=excluded.label,
              keywords_json=excluded.keywords_json,
              centroid=excluded.centroid,
              size=excluded.size,
              status=excluded.status,
              updated_at=excluded.updated_at
            """,
            (
                cluster.cluster_id,
                cluster.domain,
                cluster.embed_model,
                int(cluster.embed_dim),
                cluster.label,
                json.dumps(cluster.keywords, ensure_ascii=False),
                _pack_vector(cluster.centroid),
                int(cluster.size),
                cluster.status,
                cluster.created_at,
                cluster.updated_at,
            ),
        )
        conn.commit()

    def cluster_stats(
        self,
        *,
        run_id: str,
        domain: str,
        source_type: str = "scenario",
    ) -> dict[str, TopicClusterStats]:
        conn = self._get_conn()
        rows = conn.execute(
            """
            SELECT
              a.cluster_id AS cluster_id,
              COUNT(*) AS attempts,
              SUM(CASE WHEN c.passed = 1 THEN 1 ELSE 0 END) AS passes,
              AVG(c.cost_usd) AS avg_cost_usd,
              AVG(c.tokens_used) AS avg_tokens_used,
              AVG(c.research_actions_total) AS avg_research_actions_total,
              AVG(c.docs_actions_total) AS avg_docs_actions_total,
              AVG(c.error_events_total) AS avg_error_events_total
            FROM topic_assignments a
            JOIN topic_candidates c ON c.candidate_id = a.candidate_id
            WHERE c.run_id = ? AND c.domain = ? AND c.source_type = ? AND c.passed IS NOT NULL
            GROUP BY a.cluster_id
            """,
            (run_id, domain, source_type),
        ).fetchall()

        out: dict[str, TopicClusterStats] = {}
        for row in rows:
            attempts = int(row["attempts"] or 0)
            passes = int(row["passes"] or 0)
            pass_rate = (passes / attempts) if attempts > 0 else 0.0
            out[str(row["cluster_id"])] = TopicClusterStats(
                cluster_id=str(row["cluster_id"]),
                attempts=attempts,
                passes=passes,
                pass_rate=pass_rate,
                avg_cost_usd=float(row["avg_cost_usd"]) if row["avg_cost_usd"] is not None else None,
                avg_tokens_used=float(row["avg_tokens_used"]) if row["avg_tokens_used"] is not None else None,
                avg_research_actions_total=float(row["avg_research_actions_total"])
                if row["avg_research_actions_total"] is not None
                else None,
                avg_docs_actions_total=float(row["avg_docs_actions_total"])
                if row["avg_docs_actions_total"] is not None
                else None,
                avg_error_events_total=float(row["avg_error_events_total"])
                if row["avg_error_events_total"] is not None
                else None,
            )
        return out
