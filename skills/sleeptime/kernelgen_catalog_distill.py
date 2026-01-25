#!/usr/bin/env python3
"""
KernelGen Catalog Distill

Summarizes catalog entries into structured signals for memory injection.
"""
from __future__ import annotations

import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def execute(
    catalog_path: str = ".cyntra/learned_context/kernelgen/catalog.json",
    max_entries: int = 40,
    max_sections: int = 6,
) -> dict[str, Any]:
    path = Path(catalog_path)
    if not path.exists():
        return {
            "success": False,
            "error": f"Catalog not found: {catalog_path}",
        }

    data = json.loads(path.read_text(encoding="utf-8"))
    entries = data.get("entries", [])

    section_counts = Counter(e.get("section", "General") for e in entries)
    top_sections = [s for s, _ in section_counts.most_common(max_sections)]

    distilled_entries: list[dict[str, Any]] = []
    for entry in entries:
        section = entry.get("section", "General")
        if top_sections and section not in top_sections:
            continue
        title = entry.get("title", "")
        url = entry.get("url", "")
        if not title:
            continue
        distilled_entries.append(
            {
                "signature": f"{title} ({section})",
                "frequency": 1,
                "confidence": 0.6,
                "source_url": url,
                "section": section,
            }
        )
        if len(distilled_entries) >= max_entries:
            break

    summary = {
        "entry_count": len(entries),
        "top_sections": top_sections,
        "generated_at": _now_iso(),
    }

    return {
        "success": True,
        "summary": summary,
        "entries": distilled_entries,
        "section_counts": dict(section_counts),
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Distill KernelGen catalog")
    parser.add_argument("--catalog-path", default=".cyntra/learned_context/kernelgen/catalog.json")
    parser.add_argument("--max-entries", type=int, default=40)
    parser.add_argument("--max-sections", type=int, default=6)
    args = parser.parse_args()

    result = execute(
        catalog_path=args.catalog_path,
        max_entries=args.max_entries,
        max_sections=args.max_sections,
    )
    print(json.dumps(result, indent=2))
