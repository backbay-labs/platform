#!/usr/bin/env python3
"""
Context Compressor Skill

Compress verbose historical context into dense, actionable summaries.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _estimate_tokens(text: str) -> int:
    """Rough token estimate (4 chars per token)."""
    return len(text) // 4


def _compress_run_logs(paths: list[Path], target_tokens: int, preserve: list[str]) -> dict:
    """Compress run logs into summary."""
    runs = []
    errors = []
    tool_chains = []
    file_changes = Counter()

    for path in paths:
        if not path.exists():
            continue

        # Try to load run summary or telemetry
        for filename in ["summary.json", "telemetry.jsonl", "proof.json"]:
            f = path / filename if path.is_dir() else path
            if f.exists():
                try:
                    data = json.loads(f.read_text().split("\n")[0])  # First line for jsonl
                    runs.append(data)
                    if data.get("error") or not data.get("success", True):
                        errors.append({"run": path.name, "error": data.get("error", "unknown")})
                    if "tool_calls" in data:
                        tool_chains.append(data["tool_calls"][:5])
                    for fc in data.get("file_changes", []):
                        file_changes[fc] += 1
                except (json.JSONDecodeError, OSError):
                    pass

    # Build summary
    passed = sum(1 for r in runs if r.get("success", True))
    total = len(runs)

    sections = [f"## Recent Runs Summary ({total} runs, {passed} passed)\n"]

    if errors and "errors" in preserve:
        sections.append("### Failures")
        for e in errors[:5]:
            sections.append(f"- {e['run']}: {e['error'][:80]}")

    if tool_chains and "tool_calls" in preserve:
        sections.append("\n### Tool Patterns")
        chain_counts = Counter(tuple(tc) for tc in tool_chains)
        for chain, count in chain_counts.most_common(3):
            sections.append(f"- {' -> '.join(chain)}: {count}x")

    if file_changes and "file_changes" in preserve:
        sections.append("\n### Files Most Modified")
        for f, count in file_changes.most_common(5):
            sections.append(f"- {f} ({count} runs)")

    return {
        "text": "\n".join(sections),
        "original_tokens": sum(_estimate_tokens(json.dumps(r)) for r in runs),
        "preserved": {"errors": len(errors), "tool_chains": len(tool_chains)},
    }


def execute(
    source_type: str,
    source_paths: list[str],
    target_tokens: int = 500,
    preserve_priority: list[str] | None = None,
    compression_level: str = "medium",
) -> dict[str, Any]:
    """
    Compress context into dense summary.

    Args:
        source_type: Type of content (run_logs, conversations, telemetry, rollouts)
        source_paths: Paths to source files/directories
        target_tokens: Target compressed size
        preserve_priority: Content types to preserve
        compression_level: How aggressively to compress

    Returns:
        dict with compressed_context, compression_ratio, preserved_items
    """
    preserve = preserve_priority or ["errors", "tool_calls", "outcomes"]

    paths = [Path(p) if Path(p).is_absolute() else repo_root / p for p in source_paths]

    if source_type == "run_logs":
        result = _compress_run_logs(paths, target_tokens, preserve)
    elif source_type == "conversations":
        # Placeholder for conversation compression
        result = {
            "text": "## Conversation Summary\n\nNo conversations processed.",
            "original_tokens": 0,
            "preserved": {},
        }
    elif source_type == "telemetry":
        result = {
            "text": "## Telemetry Summary\n\nNo telemetry processed.",
            "original_tokens": 0,
            "preserved": {},
        }
    elif source_type == "rollouts":
        result = _compress_run_logs(paths, target_tokens, preserve)  # Similar structure
    else:
        return {"success": False, "error": f"Unknown source_type: {source_type}"}

    compressed_tokens = _estimate_tokens(result["text"])
    original_tokens = max(result["original_tokens"], 1)

    return {
        "success": True,
        "compressed_context": result["text"],
        "compression_ratio": round(original_tokens / max(compressed_tokens, 1), 1),
        "preserved_items": result["preserved"],
        "dropped_items": {"details": "Verbose logs omitted"},
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--source-type", required=True)
    parser.add_argument("--source-paths", nargs="+", required=True)
    parser.add_argument("--target-tokens", type=int, default=500)
    args = parser.parse_args()
    result = execute(args.source_type, args.source_paths, args.target_tokens)
    print(json.dumps(result, indent=2))
