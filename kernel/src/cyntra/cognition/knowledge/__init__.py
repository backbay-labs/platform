"""Compositional Knowledge Graph for structured cross-task learning.

Replaces flat markdown memory files with a graph of typed nodes and edges
that supports compositional reasoning about mechanisms, strategies, and context.

Sub-modules:
    graph       SQLite-backed node/edge storage with in-memory cache
    traversal   Query utilities (strategy lookup, alternatives, gaps)
    injection   Graph-based context injection for agent prompts
"""

from cyntra.cognition.knowledge.graph import (
    EdgeType,
    KnowledgeEdge,
    KnowledgeGraph,
    KnowledgeNode,
    NodeType,
)
from cyntra.cognition.knowledge.injection import KnowledgeInjector
from cyntra.cognition.knowledge.traversal import KnowledgeTraversal

__all__ = [
    "EdgeType",
    "KnowledgeEdge",
    "KnowledgeGraph",
    "KnowledgeInjector",
    "KnowledgeNode",
    "KnowledgeTraversal",
    "NodeType",
]
