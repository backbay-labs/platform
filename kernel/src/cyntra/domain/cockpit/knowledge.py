"""
Knowledge Injector - Manages knowledge injection for cockpits.

Handles:
- Static file loading with priorities
- Dynamic knowledge sources
- Token budget management
- Injection strategies
"""

from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.domain.cockpit.schema_v2 import (
    DynamicKnowledge,
    GeneratedKnowledge,
    InjectionStrategy,
    KnowledgeConfig,
    KnowledgeSource,
    StaticKnowledge,
)

logger = structlog.get_logger()


def count_tokens(text: str) -> int:
    """Estimate token count for text (rough approximation)."""
    # ~4 characters per token on average
    return len(text) // 4


def truncate_to_tokens(text: str, max_tokens: int) -> str:
    """Truncate text to approximately max_tokens."""
    max_chars = max_tokens * 4
    if len(text) <= max_chars:
        return text

    # Try to truncate at a paragraph boundary
    truncated = text[:max_chars]
    last_para = truncated.rfind("\n\n")
    if last_para > max_chars * 0.7:
        truncated = truncated[:last_para]

    return truncated + "\n\n[... truncated ...]"


@dataclass
class KnowledgeItem:
    """A single piece of knowledge."""

    id: str
    content: str
    source: str  # static, dynamic, generated
    priority: int = 50
    tokens: int = 0
    path: str | None = None
    timestamp: float = field(default_factory=time.time)

    def __post_init__(self):
        if self.tokens == 0:
            self.tokens = count_tokens(self.content)


@dataclass
class InjectedKnowledge:
    """Result of knowledge injection."""

    items: list[KnowledgeItem] = field(default_factory=list)
    total_tokens: int = 0
    budget: int = 0
    strategy: InjectionStrategy = InjectionStrategy.PRIORITY_THEN_RECENCY

    def to_context(self) -> str:
        """Convert to context string for agent."""
        if not self.items:
            return ""

        sections = []
        for item in self.items:
            header = f"## {item.id}"
            if item.path:
                header += f" ({item.path})"
            sections.append(f"{header}\n\n{item.content}")

        return "\n\n---\n\n".join(sections)

    def get_summary(self) -> str:
        """Get summary of injected knowledge."""
        lines = [
            f"Total: {self.total_tokens}/{self.budget} tokens",
            f"Items: {len(self.items)}",
            f"Strategy: {self.strategy.value}",
            "",
            "Sources:",
        ]
        for item in self.items[:5]:
            lines.append(f"  - {item.id}: {item.tokens} tokens")
        if len(self.items) > 5:
            lines.append(f"  - ... and {len(self.items) - 5} more")
        return "\n".join(lines)


# Knowledge generators
KnowledgeGenerator = Callable[[Path, dict], str]
_generators: dict[str, KnowledgeGenerator] = {}


def register_knowledge_generator(
    name: str,
) -> Callable[[KnowledgeGenerator], KnowledgeGenerator]:
    """Register a knowledge generator."""

    def decorator(fn: KnowledgeGenerator) -> KnowledgeGenerator:
        _generators[name] = fn
        return fn

    return decorator


# Cache for generated knowledge
_generation_cache: dict[str, tuple[float, str]] = {}


class KnowledgeInjector:
    """
    Manages knowledge injection for cockpit sessions.

    Handles loading knowledge from multiple sources with
    token budget management and various injection strategies.
    """

    def __init__(self, repo_root: Path):
        self.repo_root = repo_root

    def inject(
        self,
        config: KnowledgeConfig,
        task_context: dict[str, Any] | None = None,
    ) -> InjectedKnowledge:
        """
        Inject knowledge based on configuration.

        Args:
            config: Knowledge configuration
            task_context: Optional task context for dynamic retrieval

        Returns:
            InjectedKnowledge with all loaded items
        """
        result = InjectedKnowledge(
            budget=config.total_budget,
            strategy=config.strategy,
        )

        # Collect all knowledge items
        items: list[KnowledgeItem] = []

        # Load static knowledge
        for static in config.static:
            item = self._load_static(static)
            if item:
                items.append(item)

        # Load dynamic knowledge
        for dynamic in config.dynamic:
            dynamic_items = self._load_dynamic(dynamic)
            items.extend(dynamic_items)

        # Load generated knowledge
        for generated in config.generated:
            item = self._load_generated(generated)
            if item:
                items.append(item)

        # Apply injection strategy
        result.items = self._apply_strategy(items, config)

        # Calculate total tokens
        result.total_tokens = sum(item.tokens for item in result.items)

        logger.info(
            "knowledge_injected",
            items=len(result.items),
            total_tokens=result.total_tokens,
            budget=config.total_budget,
            strategy=config.strategy.value,
        )

        return result

    def _load_static(self, config: StaticKnowledge) -> KnowledgeItem | None:
        """Load a static knowledge file."""
        path = self.repo_root / config.path
        if not path.exists():
            logger.warning("static_knowledge_not_found", path=config.path)
            return None

        try:
            content = path.read_text(encoding="utf-8")
            content = truncate_to_tokens(content, config.max_tokens)

            return KnowledgeItem(
                id=path.stem,
                content=content,
                source="static",
                priority=config.priority,
                path=config.path,
            )
        except Exception as e:
            logger.error(
                "static_knowledge_load_failed",
                path=config.path,
                error=str(e),
            )
            return None

    def _load_dynamic(self, config: DynamicKnowledge) -> list[KnowledgeItem]:
        """Load dynamic knowledge from source."""
        items = []

        if config.source == KnowledgeSource.LEARNED_CONTEXT:
            items = self._load_learned_context(config)
        elif config.source == KnowledgeSource.CODEBASE_INDEX:
            items = self._load_codebase_index(config)
        elif config.source == KnowledgeSource.SEMANTIC_SEARCH:
            items = self._load_semantic_search(config)

        return items

    def _load_learned_context(
        self, config: DynamicKnowledge
    ) -> list[KnowledgeItem]:
        """Load from learned context directories."""
        items = []
        budget_per_path = config.max_tokens // max(len(config.paths), 1)

        for path_str in config.paths:
            path = self.repo_root / path_str
            if not path.exists():
                continue

            # Load markdown files from directory
            md_files = sorted(path.glob("*.md"), key=lambda p: p.stat().st_mtime, reverse=True)

            tokens_used = 0
            for md_file in md_files:
                if tokens_used >= budget_per_path:
                    break

                try:
                    content = md_file.read_text(encoding="utf-8")
                    remaining_budget = budget_per_path - tokens_used
                    content = truncate_to_tokens(content, remaining_budget)

                    item = KnowledgeItem(
                        id=f"learned/{md_file.stem}",
                        content=content,
                        source="learned_context",
                        priority=40,  # Lower than static
                        path=str(md_file.relative_to(self.repo_root)),
                        timestamp=md_file.stat().st_mtime,
                    )
                    items.append(item)
                    tokens_used += item.tokens
                except Exception as e:
                    logger.warning(
                        "learned_context_load_failed",
                        path=str(md_file),
                        error=str(e),
                    )

        return items

    def _load_codebase_index(
        self, config: DynamicKnowledge
    ) -> list[KnowledgeItem]:
        """Load from codebase index (placeholder)."""
        # TODO: Integrate with actual codebase indexing
        logger.debug("codebase_index_not_implemented")
        return []

    def _load_semantic_search(
        self, config: DynamicKnowledge
    ) -> list[KnowledgeItem]:
        """Load from semantic search (placeholder)."""
        # TODO: Integrate with semantic search
        logger.debug("semantic_search_not_implemented")
        return []

    def _load_generated(self, config: GeneratedKnowledge) -> KnowledgeItem | None:
        """Load generated knowledge."""
        # Check cache
        cache_key = f"{config.generator}:{hashlib.md5(str(config.args).encode()).hexdigest()}"
        if cache_key in _generation_cache:
            cached_time, cached_content = _generation_cache[cache_key]
            if time.time() - cached_time < config.cache_ttl:
                return KnowledgeItem(
                    id=f"generated/{config.id}",
                    content=cached_content,
                    source="generated",
                    priority=30,  # Lower priority
                )

        # Find generator
        generator = _generators.get(config.generator)
        if not generator:
            # Try loading from scope generators
            from cyntra.domain.cockpit.scope import _virtual_generators

            generator = _virtual_generators.get(config.generator)

        if not generator:
            logger.warning(
                "knowledge_generator_not_found",
                generator=config.generator,
            )
            return None

        try:
            content = generator(self.repo_root, config.args)

            # Cache result
            _generation_cache[cache_key] = (time.time(), content)

            return KnowledgeItem(
                id=f"generated/{config.id}",
                content=content,
                source="generated",
                priority=30,
            )
        except Exception as e:
            logger.error(
                "knowledge_generation_failed",
                generator=config.generator,
                error=str(e),
            )
            return None

    def _apply_strategy(
        self,
        items: list[KnowledgeItem],
        config: KnowledgeConfig,
    ) -> list[KnowledgeItem]:
        """Apply injection strategy to select items within budget."""
        if not items:
            return []

        budget = config.total_budget
        selected: list[KnowledgeItem] = []
        tokens_used = 0

        if config.strategy == InjectionStrategy.PRIORITY_THEN_RECENCY:
            # Sort by priority (desc), then recency (desc)
            sorted_items = sorted(
                items,
                key=lambda x: (-x.priority, -x.timestamp),
            )

            for item in sorted_items:
                if tokens_used + item.tokens <= budget:
                    selected.append(item)
                    tokens_used += item.tokens

        elif config.strategy == InjectionStrategy.ROUND_ROBIN:
            # Group by source, take one from each in rotation
            by_source: dict[str, list[KnowledgeItem]] = {}
            for item in items:
                by_source.setdefault(item.source, []).append(item)

            # Sort each group by priority
            for source in by_source:
                by_source[source].sort(key=lambda x: -x.priority)

            # Round robin
            while True:
                added = False
                for source in ["static", "dynamic", "generated"]:
                    if source in by_source and by_source[source]:
                        item = by_source[source].pop(0)
                        if tokens_used + item.tokens <= budget:
                            selected.append(item)
                            tokens_used += item.tokens
                            added = True
                if not added:
                    break

        elif config.strategy == InjectionStrategy.SEMANTIC:
            # TODO: Implement semantic relevance ranking
            # For now, fall back to priority
            sorted_items = sorted(items, key=lambda x: -x.priority)
            for item in sorted_items:
                if tokens_used + item.tokens <= budget:
                    selected.append(item)
                    tokens_used += item.tokens

        return selected

    def clear_cache(self) -> None:
        """Clear the generation cache."""
        _generation_cache.clear()
        logger.info("knowledge_cache_cleared")
