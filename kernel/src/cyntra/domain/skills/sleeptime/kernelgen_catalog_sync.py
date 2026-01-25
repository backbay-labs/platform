#!/usr/bin/env python3
"""
KernelGen Catalog Sync

Fetches the awesome-LLM-driven-kernel-generation README, parses entries,
and stores a normalized catalog under .cyntra/learned_context/kernelgen/.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

DEFAULT_SOURCE_URL = "https://github.com/flagos-ai/awesome-LLM-driven-kernel-generation"
DEFAULT_README_URL = (
    "https://raw.githubusercontent.com/flagos-ai/awesome-LLM-driven-kernel-generation/main/README.md"
)

_LINK_RE = re.compile(r"^\s*[-*+]\s+\[([^\]]+)\]\((https?://[^)]+)\)(.*)$")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _fetch_markdown(url: str, timeout_seconds: int) -> tuple[str, dict[str, str]]:
    request = Request(url, headers={"User-Agent": "CyntraKernelGen/1.0"})
    with urlopen(request, timeout=timeout_seconds) as response:
        raw = response.read()
        text = raw.decode("utf-8", errors="replace")
        headers = {k.lower(): v for k, v in response.headers.items()}
    return text, headers


def _parse_entries(markdown: str) -> tuple[list[dict[str, Any]], dict[str, int]]:
    entries: list[dict[str, Any]] = []
    section_counts: dict[str, int] = {}
    current_section = "General"

    for line in markdown.splitlines():
        stripped = line.strip()
        if stripped.startswith("## "):
            current_section = stripped[3:].strip() or "General"
            continue

        match = _LINK_RE.match(line)
        if not match:
            continue

        title = match.group(1).strip()
        url = match.group(2).strip()
        trailing = match.group(3).strip()
        description = ""
        if trailing:
            description = trailing.lstrip("-:–— ").strip()

        entry = {
            "title": title,
            "url": url,
            "section": current_section,
        }
        if description:
            entry["description"] = description

        entries.append(entry)
        section_counts[current_section] = section_counts.get(current_section, 0) + 1

    return entries, section_counts


def execute(
    source_url: str = DEFAULT_SOURCE_URL,
    readme_url: str = DEFAULT_README_URL,
    output_dir: str = ".cyntra/learned_context/kernelgen",
    max_entries: int = 500,
    force_refresh: bool = False,
    timeout_seconds: int = 20,
) -> dict[str, Any]:
    """Fetch and store the KernelGen catalog."""
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    catalog_path = output_path / "catalog.json"
    markdown_path = output_path / "catalog.md"
    state_path = output_path / "catalog_state.json"

    try:
        markdown, headers = _fetch_markdown(readme_url, timeout_seconds)
    except (HTTPError, URLError) as exc:
        return {
            "success": False,
            "error": f"Failed to fetch README: {exc}",
        }

    content_sha = hashlib.sha256(markdown.encode("utf-8", errors="ignore")).hexdigest()
    entries, section_counts = _parse_entries(markdown)

    if max_entries and len(entries) > max_entries:
        entries = entries[:max_entries]

    updated = True
    if catalog_path.exists() and not force_refresh:
        try:
            existing = json.loads(catalog_path.read_text(encoding="utf-8"))
            if existing.get("content_sha256") == content_sha:
                updated = False
        except (json.JSONDecodeError, OSError):
            updated = True

    if updated or force_refresh:
        catalog = {
            "source_url": source_url,
            "readme_url": readme_url,
            "fetched_at": _now_iso(),
            "content_sha256": content_sha,
            "etag": headers.get("etag"),
            "last_modified": headers.get("last-modified"),
            "entries": entries,
            "section_counts": section_counts,
        }
        catalog_path.write_text(json.dumps(catalog, indent=2), encoding="utf-8")
        markdown_path.write_text(markdown, encoding="utf-8")

    state = {
        "last_checked": _now_iso(),
        "content_sha256": content_sha,
        "etag": headers.get("etag"),
        "last_modified": headers.get("last-modified"),
        "updated": updated,
    }
    state_path.write_text(json.dumps(state, indent=2), encoding="utf-8")

    return {
        "success": True,
        "updated": updated,
        "entry_count": len(entries),
        "sections": section_counts,
        "catalog_path": str(catalog_path),
        "markdown_path": str(markdown_path),
        "state_path": str(state_path),
        "content_sha256": content_sha,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Sync KernelGen catalog")
    parser.add_argument("--source-url", default=DEFAULT_SOURCE_URL)
    parser.add_argument("--readme-url", default=DEFAULT_README_URL)
    parser.add_argument("--output-dir", default=".cyntra/learned_context/kernelgen")
    parser.add_argument("--max-entries", type=int, default=500)
    parser.add_argument("--force-refresh", action="store_true")
    parser.add_argument("--timeout-seconds", type=int, default=20)
    args = parser.parse_args()

    result = execute(
        source_url=args.source_url,
        readme_url=args.readme_url,
        output_dir=args.output_dir,
        max_entries=args.max_entries,
        force_refresh=args.force_refresh,
        timeout_seconds=args.timeout_seconds,
    )
    print(json.dumps(result, indent=2))
