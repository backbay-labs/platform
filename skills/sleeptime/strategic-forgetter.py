#!/usr/bin/env python3
"""
Strategic Forgetter Skill

Prune/Archive old memory artifacts to keep the memory store bounded.
"""

from __future__ import annotations

import json
import shutil
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    memory_path: str,
    decay_rate: float = 0.1,
    min_usage: int = 2,
    max_age_days: int = 30,
) -> dict[str, Any]:
    root = Path(memory_path)
    if not root.exists():
        return {"success": True, "pruned_blocks": [], "archived_blocks": [], "space_freed_kb": 0.0}

    archive_dir = root / ".archive"
    archive_dir.mkdir(parents=True, exist_ok=True)

    cutoff = datetime.now(UTC) - timedelta(days=int(max_age_days))
    archived: list[str] = []
    pruned: list[str] = []
    bytes_moved = 0

    for p in sorted(root.glob("**/*")):
        if not p.is_file():
            continue
        if archive_dir in p.parents:
            continue
        if p.suffix.lower() not in {".md", ".json"}:
            continue
        try:
            mtime = datetime.fromtimestamp(p.stat().st_mtime, tz=UTC)
        except Exception:
            continue
        if mtime > cutoff:
            continue

        dst = archive_dir / p.name
        try:
            bytes_moved += p.stat().st_size
        except Exception:
            pass
        try:
            shutil.move(str(p), str(dst))
            archived.append(p.stem)
        except Exception:
            continue

    return {
        "success": True,
        "pruned_blocks": pruned,
        "archived_blocks": archived,
        "space_freed_kb": bytes_moved / 1024.0,
        "decay_rate": float(decay_rate),
        "min_usage": int(min_usage),
        "max_age_days": int(max_age_days),
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Prune/archive memory artifacts")
    parser.add_argument("--memory-path", required=True)
    parser.add_argument("--max-age-days", type=int, default=30)
    args = parser.parse_args()

    result = execute(memory_path=args.memory_path, max_age_days=args.max_age_days)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

