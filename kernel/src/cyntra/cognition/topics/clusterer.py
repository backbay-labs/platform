from __future__ import annotations

import math
import uuid
from datetime import UTC, datetime

from cyntra.cognition.topics.config import TopicClusteringConfig
from cyntra.cognition.topics.embedding import TopicEmbedder
from cyntra.cognition.topics.models import TopicAssignment, TopicCandidate, TopicCluster
from cyntra.cognition.topics.store import TopicStore


def _utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a <= 0 or norm_b <= 0:
        return 0.0
    return dot / (norm_a * norm_b)


def _normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    if norm <= 0:
        return vec
    return [x / norm for x in vec]


def _weighted_centroid(old: list[float], old_size: int, new: list[float]) -> list[float]:
    if not old or old_size <= 0:
        return _normalize(list(new))
    denom = float(old_size + 1)
    blended = [((old[i] * old_size) + new[i]) / denom for i in range(min(len(old), len(new)))]
    # Preserve dimensionality if vectors mismatch (defensive)
    if len(new) > len(blended):
        blended.extend(new[len(blended):])
    return _normalize(blended)


def _truncate_label(text: str, max_chars: int) -> str:
    t = " ".join((text or "").strip().split())
    if len(t) <= max_chars:
        return t
    return t[: max(0, max_chars - 1)].rstrip() + "…"


class TopicClusterer:
    """Online clustering for topic candidates."""

    def __init__(
        self,
        *,
        store: TopicStore,
        embedder: TopicEmbedder,
        config: TopicClusteringConfig | None = None,
    ):
        self.store = store
        self.embedder = embedder
        self.config = config or TopicClusteringConfig()

    def ingest_candidate(
        self,
        candidate: TopicCandidate,
        *,
        snapshot_id: str | None = None,
    ) -> tuple[str, float]:
        embedding = self.embedder.embed(candidate.text)
        emb_info = self.embedder.info()

        cluster_id, similarity = self._assign(
            domain=candidate.domain,
            embedding=embedding,
            embed_model=emb_info.model_id,
            candidate_text=candidate.text,
            candidate_keywords=candidate.keywords,
        )

        # Persist candidate + assignment
        self.store.insert_candidate(
            candidate,
            embedding=embedding,
            embed_model=emb_info.model_id,
            embed_dim=emb_info.dim or len(embedding),
        )

        self.store.insert_assignment(
            TopicAssignment(
                candidate_id=candidate.candidate_id,
                cluster_id=cluster_id,
                similarity=similarity,
                snapshot_id=snapshot_id,
                assigned_at=_utc_now_iso(),
            )
        )

        # Update cluster centroid/size
        cluster = self.store.get_cluster(cluster_id)
        if cluster is not None:
            label = cluster.label
            keywords = cluster.keywords
            if (not label or label == "topic") and candidate.source_type == "scenario":
                label = _truncate_label(candidate_label_hint(text_hint=candidate.text), self.config.max_label_chars)
            if not keywords and candidate.keywords:
                keywords = list(candidate.keywords)

            updated = TopicCluster(
                cluster_id=cluster.cluster_id,
                domain=cluster.domain,
                embed_model=cluster.embed_model,
                embed_dim=cluster.embed_dim,
                label=label,
                keywords=keywords,
                centroid=_weighted_centroid(cluster.centroid, cluster.size, embedding),
                size=int(cluster.size + 1),
                status=cluster.status,
                created_at=cluster.created_at,
                updated_at=_utc_now_iso(),
            )
            self.store.upsert_cluster(updated)

        return cluster_id, similarity

    def find_best_cluster(
        self,
        *,
        domain: str,
        embedding: list[float],
    ) -> tuple[TopicCluster | None, float]:
        emb_info = self.embedder.info()
        clusters = self.store.list_clusters(domain=domain, embed_model=emb_info.model_id)
        best: TopicCluster | None = None
        best_sim = 0.0
        for c in clusters:
            sim = _cosine_similarity(embedding, c.centroid)
            if sim > best_sim:
                best_sim = sim
                best = c
        return best, best_sim

    def _assign(
        self,
        *,
        domain: str,
        embedding: list[float],
        embed_model: str,
        candidate_text: str,
        candidate_keywords: list[str],
    ) -> tuple[str, float]:
        clusters = self.store.list_clusters(domain=domain, embed_model=embed_model)
        best_cluster: TopicCluster | None = None
        best_sim = 0.0
        for c in clusters:
            sim = _cosine_similarity(embedding, c.centroid)
            if sim > best_sim:
                best_sim = sim
                best_cluster = c

        if best_cluster is None or best_sim < self.config.assign_threshold:
            cluster_id = f"tc_{domain}_{uuid.uuid4().hex[:12]}"
            now = _utc_now_iso()
            label = _truncate_label(candidate_label_hint(text_hint=candidate_text), self.config.max_label_chars)
            # A newly created cluster will be immediately updated by ingest_candidate after insert,
            # but needs to exist for assignment writes.
            new_cluster = TopicCluster(
                cluster_id=cluster_id,
                domain=domain,
                embed_model=embed_model,
                embed_dim=len(embedding),
                label=label,
                keywords=list(candidate_keywords or []),
                centroid=_normalize(list(embedding)),
                size=0,
                status="active",
                created_at=now,
                updated_at=now,
            )
            self.store.upsert_cluster(new_cluster)
            return cluster_id, 0.0

        return best_cluster.cluster_id, best_sim


def candidate_label_hint(*, text_hint: str) -> str:
    hint = " ".join((text_hint or "").strip().split())
    if ":" in hint:
        head = hint.split(":", 1)[0].strip()
        if head:
            return head
    words = hint.split()
    return " ".join(words[:6]) if words else "topic"
