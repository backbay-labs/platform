#!/usr/bin/env python3
"""
Memory Consolidator Skill

Compress observations and patterns into memory blocks.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _generate_block_id(content: str) -> str:
    """Generate deterministic block ID from content."""
    return hashlib.sha256(content.encode()).hexdigest()[:12]


def _load_existing_blocks(memory_path: Path) -> dict[str, dict]:
    """Load existing memory blocks."""
    blocks = {}
    if memory_path.exists():
        for f in memory_path.glob("*.json"):
            try:
                data = json.loads(f.read_text())
                blocks[f.stem] = data
            except (json.JSONDecodeError, OSError):
                pass
    return blocks


def execute(
    memory_path: str,
    patterns: list[dict[str, Any]],
    confidence_threshold: float = 0.7,
) -> dict[str, Any]:
    """
    Consolidate patterns into memory blocks.

    Args:
        memory_path: Path to memory store directory
        patterns: Patterns from pattern-extractor
        confidence_threshold: Minimum confidence for block creation

    Returns:
        dict with blocks_created, blocks_updated, blocks_pruned
    """
    path = Path(memory_path)
    if not path.is_absolute():
        path = repo_root / path

    path.mkdir(parents=True, exist_ok=True)

    existing = _load_existing_blocks(path)
    blocks_created = []
    blocks_updated = []
    blocks_pruned = []

    for pattern in patterns:
        confidence = pattern.get("confidence", 0.5)
        if confidence < confidence_threshold:
            continue

        # Generate block content
        content = json.dumps(pattern, sort_keys=True)
        block_id = _generate_block_id(content)

        block_data = {
            "id": block_id,
            "type": pattern.get("type", "pattern"),
            "content": pattern,
            "confidence": confidence,
            "created_at": datetime.now(UTC).isoformat(),
            "updated_at": datetime.now(UTC).isoformat(),
            "usage_count": 0,
        }

        block_path = path / f"{block_id}.json"

        if block_id in existing:
            # Update existing block
            old_data = existing[block_id]
            block_data["created_at"] = old_data.get("created_at", block_data["created_at"])
            block_data["usage_count"] = old_data.get("usage_count", 0)
            blocks_updated.append(block_id)
        else:
            blocks_created.append(block_id)

        block_path.write_text(json.dumps(block_data, indent=2))

    # Prune low-confidence blocks that weren't updated
    for block_id, block_data in existing.items():
        if (
            block_data.get("confidence", 0) < confidence_threshold * 0.5
            and block_data.get("usage_count", 0) < 2
        ):
            block_path = path / f"{block_id}.json"
            if block_path.exists():
                block_path.unlink()
                blocks_pruned.append(block_id)

    return {
        "success": True,
        "blocks_created": blocks_created,
        "blocks_updated": blocks_updated,
        "blocks_pruned": blocks_pruned,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--memory-path", required=True)
    parser.add_argument("--patterns-json", required=True)
    parser.add_argument("--confidence-threshold", type=float, default=0.7)
    args = parser.parse_args()
    patterns = json.loads(args.patterns_json)
    result = execute(args.memory_path, patterns, args.confidence_threshold)
    print(json.dumps(result, indent=2))
