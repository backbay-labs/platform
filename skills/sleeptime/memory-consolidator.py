#!/usr/bin/env python3
"""
Memory Consolidator Skill

Converts extracted patterns into simple memory block artifacts on disk.
"""

from __future__ import annotations

import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _block_id_from_pattern(pattern: dict[str, Any]) -> str:
    raw = json.dumps(pattern, sort_keys=True, default=str)
    return "mb_" + hashlib.sha256(raw.encode("utf-8", errors="ignore")).hexdigest()[:12]


def execute(
    memory_path: str,
    patterns: list[dict[str, Any]],
    confidence_threshold: float = 0.7,
) -> dict[str, Any]:
    root = Path(memory_path)
    root.mkdir(parents=True, exist_ok=True)

    created: list[str] = []
    updated: list[str] = []
    pruned: list[str] = []

    for p in patterns:
        if not isinstance(p, dict):
            continue
        confidence = p.get("confidence")
        try:
            conf_f = float(confidence) if confidence is not None else 1.0
        except Exception:
            conf_f = 1.0
        if conf_f < float(confidence_threshold):
            continue

        block_id = _block_id_from_pattern(p)
        out_path = root / f"{block_id}.json"

        payload = {
            "schema_version": "cyntra.memory_block.v1",
            "block_id": block_id,
            "created_at": datetime.now(UTC).isoformat(),
            "pattern": p,
        }

        if out_path.exists():
            updated.append(block_id)
        else:
            created.append(block_id)

        out_path.write_text(json.dumps(payload, indent=2, sort_keys=True), encoding="utf-8")

    return {
        "success": True,
        "blocks_created": created,
        "blocks_updated": updated,
        "blocks_pruned": pruned,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Consolidate patterns into memory blocks")
    parser.add_argument("--memory-path", required=True)
    parser.add_argument("--patterns", required=True, help="JSON array of patterns")
    parser.add_argument("--threshold", type=float, default=0.7)
    args = parser.parse_args()

    try:
        patterns = json.loads(args.patterns)
    except Exception:
        patterns = []

    result = execute(memory_path=args.memory_path, patterns=patterns, confidence_threshold=args.threshold)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

