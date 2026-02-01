#!/usr/bin/env python3
"""
Strategic Forgetter Skill

Prune outdated and low-value memories to maintain efficiency.
"""

from __future__ import annotations

import json
import shutil
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _parse_timestamp(ts: str) -> datetime:
    """Parse ISO timestamp."""
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return datetime.now(UTC)


def _calculate_value_score(block: dict, decay_rate: float, min_usage: int) -> float:
    """Calculate value score for a memory block."""
    usage = block.get("usage_count", 0)
    confidence = block.get("confidence", 0.5)

    # Age decay
    created = _parse_timestamp(block.get("created_at", ""))
    age_days = (datetime.now(UTC) - created).days
    age_factor = max(0, 1 - (age_days * decay_rate))

    # Usage factor
    usage_factor = min(1, usage / max(min_usage, 1))

    return confidence * age_factor * (0.5 + 0.5 * usage_factor)


def execute(
    memory_path: str,
    decay_rate: float = 0.1,
    min_usage: int = 2,
    max_age_days: int = 30,
) -> dict[str, Any]:
    """
    Prune low-value memories.

    Args:
        memory_path: Path to memory store directory
        decay_rate: Daily decay rate for unused blocks
        min_usage: Minimum usage count for retention
        max_age_days: Maximum age before mandatory review

    Returns:
        dict with pruned_blocks, archived_blocks, space_freed_kb
    """
    path = Path(memory_path)
    if not path.is_absolute():
        path = repo_root / path

    if not path.exists():
        return {
            "success": True,
            "pruned_blocks": [],
            "archived_blocks": [],
            "space_freed_kb": 0,
        }

    pruned_blocks = []
    archived_blocks = []
    space_freed = 0

    archive_dir = path / "archive"
    archive_dir.mkdir(exist_ok=True)

    for block_file in path.glob("*.json"):
        try:
            block = json.loads(block_file.read_text())
            block_id = block.get("id", block_file.stem)

            # Calculate value
            value = _calculate_value_score(block, decay_rate, min_usage)

            # Check age
            created = _parse_timestamp(block.get("created_at", ""))
            age_days = (datetime.now(UTC) - created).days

            file_size = block_file.stat().st_size

            # Prune very low value blocks
            if value < 0.1:
                block_file.unlink()
                pruned_blocks.append(block_id)
                space_freed += file_size

            # Archive old but potentially useful blocks
            elif age_days > max_age_days and value < 0.5:
                archive_path = archive_dir / block_file.name
                shutil.move(str(block_file), str(archive_path))
                archived_blocks.append(block_id)

        except (json.JSONDecodeError, OSError, shutil.Error):
            continue

    return {
        "success": True,
        "pruned_blocks": pruned_blocks,
        "archived_blocks": archived_blocks,
        "space_freed_kb": round(space_freed / 1024, 2),
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--memory-path", required=True)
    parser.add_argument("--decay-rate", type=float, default=0.1)
    parser.add_argument("--min-usage", type=int, default=2)
    parser.add_argument("--max-age-days", type=int, default=30)
    args = parser.parse_args()
    result = execute(args.memory_path, args.decay_rate, args.min_usage, args.max_age_days)
    print(json.dumps(result, indent=2))
