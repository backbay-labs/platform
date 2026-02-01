#!/usr/bin/env python3
"""
PSN Backlog Builder Skill

Scan MemoryDB for failing InvocationTraces and create Beads issues.
"""

from __future__ import annotations

import json
import sqlite3
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _load_watermark(watermark_path: Path) -> dict:
    """Load processing watermark."""
    if watermark_path.exists():
        try:
            return json.loads(watermark_path.read_text())
        except (json.JSONDecodeError, OSError):
            pass
    return {"last_processed_id": 0, "last_run": None}


def _save_watermark(watermark_path: Path, watermark: dict):
    """Save processing watermark."""
    watermark_path.parent.mkdir(parents=True, exist_ok=True)
    watermark_path.write_text(json.dumps(watermark, indent=2))


def _cluster_failures(failures: list[dict]) -> dict[str, list[dict]]:
    """Cluster failures by skill ID."""
    clusters = defaultdict(list)
    for f in failures:
        skill_id = f.get("skill_id", "unknown")
        clusters[skill_id].append(f)
    return dict(clusters)


def _create_issue_payload(skill_id: str, failures: list[dict]) -> dict:
    """Create a Beads issue payload for skill repair."""
    error_summary = failures[0].get("error", "Unknown error")[:200]

    return {
        "title": f"[PSN Repair] {skill_id}: {error_summary}",
        "body": f"""## Skill Failure Report

**Skill ID:** {skill_id}
**Failure Count:** {len(failures)}
**First Seen:** {failures[0].get("timestamp", "unknown")}

### Error Summary
```
{error_summary}
```

### Repair Instructions
1. Review the skill implementation
2. Check example tests
3. Fix identified issues
4. Verify with canary run
""",
        "labels": ["psn-repair", f"skill:{skill_id}", "dk_size:s"],
    }


def execute(
    limit: int = 500,
    max_issues: int = 10,
    max_issues_per_category_per_day: int = 3,
    max_clusters_per_skill: int = 2,
    min_cluster_size: int = 1,
    dry_run: bool = False,
    bootstrap_from_latest: bool = True,
    memory_db_path: str = ".cyntra/memory/cyntra-mem.db",
    watermark_path: str = ".cyntra/sleeptime/psn_backlog_watermark.json",
) -> dict[str, Any]:
    """
    Build backlog from failing traces.

    Args:
        limit: Maximum failing traces to scan
        max_issues: Maximum issues to create per run
        max_issues_per_category_per_day: Daily cap per category
        max_clusters_per_skill: Max clusters per skill per run
        min_cluster_size: Min failures for an issue
        dry_run: If true, don't create issues
        memory_db_path: Path to MemoryDB
        watermark_path: Path to watermark JSON

    Returns:
        dict with issues_created, issues_planned, failures_processed
    """
    db_path = Path(memory_db_path)
    if not db_path.is_absolute():
        db_path = repo_root / db_path

    wm_path = Path(watermark_path)
    if not wm_path.is_absolute():
        wm_path = repo_root / wm_path

    watermark = _load_watermark(wm_path)

    if not db_path.exists():
        return {
            "success": True,
            "issues_created": [],
            "issues_planned": [],
            "issues_skipped": 0,
            "failures_processed": 0,
            "warning": "MemoryDB not found",
        }

    # Query failing traces
    try:
        conn = sqlite3.connect(str(db_path))
        cursor = conn.cursor()

        # Bootstrap safety: if we've never run before, avoid minting a flood of
        # stale issues from historical traces.
        if bootstrap_from_latest and watermark.get("last_processed_id", 0) == 0 and not watermark.get("last_run"):
            cursor.execute("SELECT COALESCE(MAX(id), 0) FROM invocation_traces")
            max_id = int(cursor.fetchone()[0] or 0)
            if max_id > 0:
                watermark["last_processed_id"] = max_id
                watermark["last_run"] = datetime.now(UTC).isoformat()
                _save_watermark(wm_path, watermark)
                conn.close()
                return {
                    "success": True,
                    "issues_created": [],
                    "issues_planned": [],
                    "issues_skipped": 0,
                    "failures_processed": 0,
                    "bootstrapped": True,
                    "last_processed_id": max_id,
                }

        cursor.execute(
            """
            SELECT id, skill_id, error, timestamp
            FROM invocation_traces
            WHERE success = 0 AND id > ?
            ORDER BY id ASC
            LIMIT ?
            """,
            (watermark.get("last_processed_id", 0), limit),
        )

        rows = cursor.fetchall()
        conn.close()

    except sqlite3.Error as e:
        return {"success": False, "error": f"Database error: {e}"}

    failures = [{"id": r[0], "skill_id": r[1], "error": r[2], "timestamp": r[3]} for r in rows]

    if not failures:
        return {
            "success": True,
            "issues_created": [],
            "issues_planned": [],
            "issues_skipped": 0,
            "failures_processed": 0,
        }

    # Cluster and create issues
    clusters = _cluster_failures(failures)
    issues_created = []
    issues_planned = []
    issues_skipped = 0

    for skill_id, skill_failures in list(clusters.items())[:max_issues]:
        if len(skill_failures) < min_cluster_size:
            issues_skipped += 1
            continue

        payload = _create_issue_payload(skill_id, skill_failures)

        if dry_run:
            issues_planned.append(payload)
        else:
            # Write to beads
            beads_path = repo_root / ".beads" / "issues.jsonl"
            beads_path.parent.mkdir(parents=True, exist_ok=True)

            issue_record = {
                "id": f"psn-repair-{skill_id.replace(':', '-')}-{datetime.now().strftime('%Y%m%d%H%M%S')}",
                **payload,
            }

            with open(beads_path, "a") as f:
                f.write(json.dumps(issue_record) + "\n")

            issues_created.append(issue_record["id"])

    # Update watermark
    if failures and not dry_run:
        watermark["last_processed_id"] = max(f["id"] for f in failures)
        watermark["last_run"] = datetime.now(UTC).isoformat()
        _save_watermark(wm_path, watermark)

    return {
        "success": True,
        "issues_created": issues_created,
        "issues_planned": issues_planned,
        "issues_skipped": issues_skipped,
        "failures_processed": len(failures),
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=500)
    parser.add_argument("--max-issues", type=int, default=10)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    result = execute(limit=args.limit, max_issues=args.max_issues, dry_run=args.dry_run)
    print(json.dumps(result, indent=2))
