#!/usr/bin/env python3
"""
Schema Roundtrip Test Skill

Validates that JSON schemas can be loaded and round-tripped through JSON
serialization without semantic changes.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(schema_dir: str = "kernel/schemas/cyntra") -> dict[str, Any]:
    root = repo_root / schema_dir
    if not root.exists():
        return {"success": False, "error": f"Schema dir not found: {root}"}

    results: list[dict[str, Any]] = []
    failures: list[str] = []

    for path in sorted(root.rglob("*.json")):
        rel = str(path.relative_to(repo_root))
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            dumped = json.dumps(raw, sort_keys=True)
            reloaded = json.loads(dumped)
            passed = raw == reloaded
            results.append({"schema": rel, "passed": passed})
            if not passed:
                failures.append(rel)
        except Exception as e:
            results.append({"schema": rel, "passed": False, "error": str(e)})
            failures.append(rel)

    all_passed = len(failures) == 0
    return {
        "success": True,
        "all_passed": all_passed,
        "results": results,
        "failures": failures,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Schema roundtrip test")
    parser.add_argument("--schema-dir", default="kernel/schemas/cyntra")
    args = parser.parse_args()
    result = execute(schema_dir=args.schema_dir)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") and result.get("all_passed") else 1)


if __name__ == "__main__":
    main()

