from __future__ import annotations

import asyncio
import hashlib
import math
import re
from dataclasses import dataclass
from typing import Iterable

from cyntra.cognition.topics.config import TopicEmbeddingConfig


_TOKEN_RE = re.compile(r"[a-zA-Z0-9_]{2,}")
_STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "but",
    "by",
    "for",
    "from",
    "has",
    "have",
    "he",
    "her",
    "his",
    "i",
    "in",
    "is",
    "it",
    "its",
    "me",
    "of",
    "on",
    "or",
    "our",
    "she",
    "that",
    "the",
    "their",
    "them",
    "there",
    "they",
    "this",
    "to",
    "was",
    "we",
    "were",
    "with",
    "you",
    "your",
}


def _tokens(text: str) -> list[str]:
    return [
        t.lower()
        for t in _TOKEN_RE.findall(text or "")
        if t and t.lower() not in _STOPWORDS
    ]


def _normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    if norm <= 0:
        return vec
    return [x / norm for x in vec]


def hash_bow_embedding(text: str, *, dim: int) -> list[float]:
    """
    Deterministic hashed bag-of-words embedding.

    This is a lightweight fallback when sentence-transformers (or network APIs)
    are unavailable. Similarity is driven by token overlap and is stable across runs.
    """
    vec = [0.0] * int(dim)
    for tok in _tokens(text):
        h = hashlib.blake2b(tok.encode("utf-8"), digest_size=8).digest()
        n = int.from_bytes(h, "big", signed=False)
        idx = n % dim
        sign = 1.0 if ((n >> 8) & 1) else -1.0
        vec[idx] += sign
    return _normalize(vec)


@dataclass(frozen=True)
class EmbeddingInfo:
    model_id: str
    dim: int


class TopicEmbedder:
    """Embedding provider with deterministic fallback."""

    def __init__(self, config: TopicEmbeddingConfig):
        self.config = config
        self._mode = self._resolve_mode(config.provider)
        self._vector_ops = None

        if self._mode == "vector_ops":
            from cyntra.cognition.memory.vector_ops import VectorOps

            self._vector_ops = VectorOps(
                model_name=self.config.vector_model_name,
                use_openai=self.config.use_openai,
                openai_model=self.config.openai_model,
            )

    def _resolve_mode(self, provider: str) -> str:
        if provider in ("hash", "vector_ops"):
            return provider
        # auto: prefer VectorOps if dependencies are present, otherwise hash.
        try:
            import sentence_transformers  # noqa: F401
            from cyntra.cognition.memory.vector_ops import VectorOps  # noqa: F401

            return "vector_ops"
        except Exception:
            return "hash"

    def info(self) -> EmbeddingInfo:
        if self._mode == "vector_ops":
            provider = "openai" if self.config.use_openai else "st"
            model_id = f"vector_ops:{provider}:{self.config.openai_model if self.config.use_openai else self.config.vector_model_name}"
            if not self.config.use_openai:
                try:
                    from cyntra.cognition.memory.vector_ops import EMBEDDING_DIM

                    return EmbeddingInfo(model_id=model_id, dim=int(EMBEDDING_DIM))
                except Exception:
                    return EmbeddingInfo(model_id=model_id, dim=0)
            return EmbeddingInfo(model_id=model_id, dim=0)
        return EmbeddingInfo(model_id=f"hash_bow_v1:{self.config.hash_dim}", dim=self.config.hash_dim)

    def embed(self, text: str) -> list[float]:
        if self._mode != "vector_ops" or self._vector_ops is None:
            return hash_bow_embedding(text, dim=self.config.hash_dim)

        try:
            asyncio.get_running_loop()
            # In an active loop, avoid blocking sync calls; fall back deterministically.
            return hash_bow_embedding(text, dim=self.config.hash_dim)
        except RuntimeError:
            try:
                return asyncio.run(self._vector_ops.generate_embedding(text))
            except Exception:
                return hash_bow_embedding(text, dim=self.config.hash_dim)
        except Exception:
            return hash_bow_embedding(text, dim=self.config.hash_dim)

    def batch_embed(self, texts: Iterable[str]) -> list[list[float]]:
        items = list(texts)
        if not items:
            return []
        if self._mode != "vector_ops" or self._vector_ops is None:
            return [hash_bow_embedding(t, dim=self.config.hash_dim) for t in items]

        try:
            asyncio.get_running_loop()
            return [hash_bow_embedding(t, dim=self.config.hash_dim) for t in items]
        except RuntimeError:
            try:
                return asyncio.run(self._vector_ops.batch_embeddings(items))
            except Exception:
                return [hash_bow_embedding(t, dim=self.config.hash_dim) for t in items]
        except Exception:
            return [hash_bow_embedding(t, dim=self.config.hash_dim) for t in items]
