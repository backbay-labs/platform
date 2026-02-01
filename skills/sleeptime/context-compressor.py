#!/usr/bin/env python3
"""
Context Compressor Skill

Heuristic compressor for verbose text artifacts (logs, telemetry, rollouts).
This is a deterministic, local summarizer intended for safe background use.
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


def _read_path(path: Path, *, max_bytes: int = 200_000) -> str:
    if path.is_dir():
        parts: list[str] = []
        for child in sorted(path.rglob("*")):
            if not child.is_file():
                continue
            if child.suffix.lower() not in {".log", ".txt", ".json", ".jsonl", ".md"}:
                continue
            parts.append(_read_path(child, max_bytes=max_bytes))
            if sum(len(p) for p in parts) > max_bytes:
                break
        return "\n".join(p for p in parts if p).strip()
    try:
        data = path.read_text(encoding="utf-8", errors="ignore")
    except Exception:
        return ""
    return data[:max_bytes]


def _estimate_tokens(text: str) -> int:
    return max(1, int(len(text) / 4))


def execute(
    source_type: str,
    source_paths: list[str],
    target_tokens: int = 500,
    preserve_priority: list[str] | None = None,
    compression_level: str = "medium",
) -> dict[str, Any]:
    preserve_priority = list(preserve_priority or [])
    paths = [repo_root / p for p in source_paths if isinstance(p, str) and p.strip()]

    raw_chunks: list[str] = []
    for p in paths:
        if not p.exists():
            continue
        raw_chunks.append(_read_path(p))

    raw_text = "\n\n".join(c for c in raw_chunks if c).strip()
    original_tokens = _estimate_tokens(raw_text)

    kept_lines: list[str] = []
    dropped_lines = 0

    lines = raw_text.splitlines()
    for line in lines:
        low = line.lower()
        keep = False
        if "errors" in preserve_priority and ("error" in low or "exception" in low or "traceback" in low):
            keep = True
        if "outcomes" in preserve_priority and ("passed" in low or "failed" in low or "success" in low):
            keep = True
        if "tool_calls" in preserve_priority and ("tool" in low or "functions." in low):
            keep = True
        if keep:
            kept_lines.append(line)
        else:
            dropped_lines += 1

    if not kept_lines:
        kept_lines = lines[-200:] if len(lines) > 200 else lines

    compressed = "\n".join(kept_lines).strip()
    compressed_tokens = _estimate_tokens(compressed)

    while compressed_tokens > int(target_tokens) and kept_lines:
        kept_lines = kept_lines[: int(len(kept_lines) * 0.8)]
        compressed = "\n".join(kept_lines).strip()
        compressed_tokens = _estimate_tokens(compressed)

    ratio = (original_tokens / compressed_tokens) if compressed_tokens else 0.0

    header = [
        f"## Compressed Context ({source_type})",
        f"- sources: {len(paths)}",
        f"- compression_level: {compression_level}",
        f"- original_tokens_est: {original_tokens}",
        f"- compressed_tokens_est: {compressed_tokens}",
        "",
    ]

    return {
        "success": True,
        "compressed_context": "\n".join(header) + compressed,
        "compression_ratio": ratio,
        "preserved_items": {"lines_kept": len(kept_lines)},
        "dropped_items": {"lines_dropped": dropped_lines},
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Compress context")
    parser.add_argument("--type", dest="source_type", required=True)
    parser.add_argument("--path", action="append", dest="source_paths", required=True)
    parser.add_argument("--target-tokens", type=int, default=500)
    args = parser.parse_args()

    result = execute(source_type=args.source_type, source_paths=args.source_paths, target_tokens=args.target_tokens)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()

