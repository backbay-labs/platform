from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal


@dataclass(frozen=True)
class TopicStoreConfig:
    """
    SQLite store configuration.

    Defaults to the repo-local Cyntra memory DB so topics can accumulate
    across runs, but can be overridden for per-run isolation in tests.
    """

    db_path: Path = Path(".cyntra/memory/cyntra-mem.db")
    sqlite_timeout_seconds: float = 30.0


@dataclass(frozen=True)
class TopicEmbeddingConfig:
    """
    Embedding configuration.

    "auto" attempts VectorOps and falls back to deterministic hash embeddings.
    """

    provider: Literal["auto", "vector_ops", "hash"] = "auto"
    hash_dim: int = 256
    vector_model_name: str = "nomic-ai/nomic-embed-text-v1.5"
    use_openai: bool = False
    openai_model: str = "text-embedding-3-small"


@dataclass(frozen=True)
class TopicClusteringConfig:
    """Online clustering heuristics."""

    assign_threshold: float = 0.35
    max_keywords: int = 8
    max_label_chars: int = 80


@dataclass(frozen=True)
class TopicWeightsConfig:
    """
    Convert topic mastery → curriculum weights.

    Higher weight => scenario more likely to be sampled.
    """

    novelty_weight: float = 1.4
    mastery_weight: float = 1.0
    coverage_weight: float = 0.5
    max_scenario_weight: float = 3.0
    min_cluster_attempts_for_mastery: int = 3


@dataclass(frozen=True)
class TopicSystemConfig:
    store: TopicStoreConfig = field(default_factory=TopicStoreConfig)
    embedding: TopicEmbeddingConfig = field(default_factory=TopicEmbeddingConfig)
    clustering: TopicClusteringConfig = field(default_factory=TopicClusteringConfig)
    weights: TopicWeightsConfig = field(default_factory=TopicWeightsConfig)

