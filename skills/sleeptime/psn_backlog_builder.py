"""
PSN Backlog Builder - Turn failing InvocationTraces into repair issues.

Scans the Cyntra MemoryDB for failed `skill.invocation_trace` observations and
creates Beads issues tagged for PSN repair routing.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml


def _default_repo_root() -> Path:
    # repo_root/skills/sleeptime/psn_backlog_builder.py -> repo_root
    return Path(__file__).resolve().parents[2]


def _sha256_8(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()[:8]


def _read_json(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    return data if isinstance(data, dict) else None


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    tmp.replace(path)


def _parse_skill_paths(repo_root: Path, skill_id: str) -> dict[str, str]:
    """
    Best-effort: resolve skill YAML + implementation paths from repo root.
    """
    out: dict[str, str] = {"skill_id": skill_id}
    if ":" not in skill_id:
        return out
    category, name = skill_id.split(":", 1)
    yaml_path = repo_root / "skills" / category / f"{name}.yaml"
    out["yaml_path"] = str(yaml_path)

    try:
        data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    except Exception:
        return out
    if not isinstance(data, dict):
        return out
    impl = data.get("implementation")
    if isinstance(impl, dict) and isinstance(impl.get("path"), str):
        out["impl_path"] = str(yaml_path.parent / impl["path"])
    return out


def _extract_error_signature(trace: dict[str, Any]) -> str:
    post = trace.get("post_state")
    snapshot: dict[str, Any] = {}
    if isinstance(post, dict):
        snap = post.get("snapshot")
        if isinstance(snap, dict):
            snapshot = snap

    sig = snapshot.get("error_signature")
    if isinstance(sig, str) and sig.strip():
        return sig.strip()

    error_type = snapshot.get("error_type")
    error = snapshot.get("error")
    if isinstance(error_type, str) or isinstance(error, str):
        et = str(error_type or "").strip()
        msg = str(error or "").strip().splitlines()[0] if error else ""
        raw = f"{et}:{msg}".strip(":")
        return raw[:240] if raw else "unknown"

    return "unknown"


@dataclass(frozen=True)
class FailureItem:
    trace_id: str
    skill_id: str
    created_at: str
    error_signature: str
    workcell_id: str | None = None
    issue_id: str | None = None


def _query_failed_traces(
    db_path: Path,
    *,
    since_created_at: str | None,
    limit: int,
) -> list[FailureItem]:
    if not db_path.exists():
        return []

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        query = (
            "SELECT id, concept, created_at, tool_args "
            "FROM observations "
            "WHERE type = ? AND outcome = ?"
        )
        params: list[Any] = ["skill.invocation_trace", "fail"]
        if since_created_at:
            query += " AND created_at > ?"
            params.append(since_created_at)
        query += " ORDER BY created_at ASC LIMIT ?"
        params.append(limit)

        rows = conn.execute(query, params).fetchall()
    finally:
        conn.close()

    items: list[FailureItem] = []
    for row in rows:
        tool_args_raw = row["tool_args"]
        trace: dict[str, Any] = {}
        if isinstance(tool_args_raw, str) and tool_args_raw.strip():
            try:
                trace = json.loads(tool_args_raw)
            except Exception:
                trace = {}

        items.append(
            FailureItem(
                trace_id=str(row["id"]),
                skill_id=str(row["concept"] or ""),
                created_at=str(row["created_at"] or ""),
                error_signature=_extract_error_signature(trace),
                workcell_id=str(trace.get("workcell_id")) if trace.get("workcell_id") else None,
                issue_id=str(trace.get("issue_id")) if trace.get("issue_id") else None,
            )
        )

    return items


def execute(
    limit: int = 500,
    max_issues: int = 10,
    max_issues_per_category_per_day: int = 3,
    max_clusters_per_skill: int = 2,
    min_cluster_size: int = 1,
    dry_run: bool = False,
    *,
    memory_db_path: str = ".cyntra/memory/cyntra-mem.db",
    watermark_path: str = ".cyntra/sleeptime/psn_backlog_watermark.json",
) -> dict[str, Any]:
    repo_root = _default_repo_root()
    db_path = repo_root / memory_db_path
    watermark_key = "psn.backlog.last_created_at"

    try:
        from cyntra.memory.database import MemoryDB
    except Exception as e:  # pragma: no cover
        raise RuntimeError(f"PSN backlog builder requires cyntra.memory.database: {e}") from e

    db = MemoryDB(db_path)
    try:
        since_created_at = db.get_state_value(watermark_key)
        if not since_created_at:
            # One-time best-effort migration from legacy JSON watermark.
            legacy = _read_json(repo_root / watermark_path) or {}
            legacy_created_at = legacy.get("last_created_at")
            if isinstance(legacy_created_at, str) and legacy_created_at:
                since_created_at = legacy_created_at
                db.set_state_value(watermark_key, legacy_created_at)

        failures = _query_failed_traces(db_path, since_created_at=since_created_at, limit=limit)
        if not failures:
            return {
                "success": True,
                "dry_run": dry_run,
                "db_path": str(db_path),
                "watermark_key": watermark_key,
                "since_created_at": since_created_at,
                "failures_processed": 0,
                "issues_created": [],
                "issues_planned": [],
                "issues_skipped": 0,
            }

        failures_by_cluster: dict[tuple[str, str], list[FailureItem]] = {}
        newest_created_at = since_created_at or ""
        for item in failures:
            failures_by_cluster.setdefault((item.skill_id, item.error_signature), []).append(item)
            if item.created_at and item.created_at > newest_created_at:
                newest_created_at = item.created_at

        try:
            from cyntra.state.manager import StateManager
        except Exception as e:  # pragma: no cover
            raise RuntimeError(f"PSN backlog builder requires cyntra.state.manager: {e}") from e

        state = StateManager(repo_root=repo_root)
        graph = state.load_graph()

        active_issues = [
            i for i in graph.issues if i.status in {"open", "ready", "in_progress", "blocked"}
        ]

        def has_open_issue_with_tags(required: set[str]) -> bool:
            for issue in active_issues:
                tags = set(issue.tags or [])
                if required.issubset(tags):
                    return True
            return False

        maturity_tag_by_skill: dict[str, bool] = {}
        try:
            from cyntra.skills.maturity import SkillMaturity

            for (skill_id, _) in failures_by_cluster.keys():
                if skill_id in maturity_tag_by_skill:
                    continue
                rows = db.get_skill_maturity(skill_id=skill_id, limit=1)
                if not rows:
                    continue
                entry = SkillMaturity(
                    successes=int(rows[0].get("successes") or 0),
                    failures=int(rows[0].get("failures") or 0),
                )
                try:
                    maturity_tag_by_skill[skill_id] = bool(entry.is_mature())
                except Exception:
                    maturity_tag_by_skill[skill_id] = False
        except Exception:
            maturity_tag_by_skill = {}

        today = datetime.now(timezone.utc).strftime("%Y%m%d")
        created_issue_ids: list[str] = []
        created_by_skill: dict[str, int] = {}
        planned_issues: list[dict[str, Any]] = []
        skipped = 0

        def cluster_sort_key(item: tuple[tuple[str, str], list[FailureItem]]) -> tuple[int, str, str]:
            (skill_id, sig), traces = item
            return (-len(traces), skill_id, sig)

        for (skill_id, error_sig), items in sorted(failures_by_cluster.items(), key=cluster_sort_key):
            if len(created_issue_ids) >= max_issues:
                break

            if not skill_id:
                skipped += 1
                continue
            if len(items) < max(1, int(min_cluster_size)):
                skipped += 1
                continue

            created_by_skill.setdefault(skill_id, 0)
            if created_by_skill[skill_id] >= max(1, int(max_clusters_per_skill)):
                skipped += 1
                continue

            fingerprint = _sha256_8(f"{skill_id}|{error_sig}")
            fingerprint_tag = f"psn:fingerprint:{fingerprint}"

            required_tags = {"psn:repair-skill", fingerprint_tag}
            if has_open_issue_with_tags(required_tags):
                skipped += 1
                continue

            category = skill_id.split(":", 1)[0]
            daily_key = f"psn.backlog.created:{today}:{category}"
            try:
                daily_count_raw = db.get_state_value(daily_key)
                daily_count = int(daily_count_raw) if daily_count_raw is not None else 0
            except Exception:
                daily_count = 0

            if daily_count >= max(0, int(max_issues_per_category_per_day)):
                skipped += 1
                continue

            error_tag = f"psn:error:{_sha256_8(error_sig)}"
            paths = _parse_skill_paths(repo_root, skill_id)

            title = f"PSN: Repair skill {skill_id} ({fingerprint})"
            sig_preview = error_sig if len(error_sig) <= 180 else error_sig[:177] + "..."

            samples = items[-5:] if len(items) > 5 else items
            sample_lines = []
            for s in samples:
                suffix = ""
                if s.workcell_id or s.issue_id:
                    suffix = f" (workcell={s.workcell_id or '-'}, issue={s.issue_id or '-'})"
                sample_lines.append(f"- {s.created_at} {s.trace_id}{suffix}")

            desc = "\n".join(
                [
                    "Auto-created from failing `skill.invocation_trace` observations.",
                    "",
                    f"- skill_id: {skill_id}",
                    f"- fingerprint: {fingerprint}",
                    f"- error_signature: {sig_preview}",
                    f"- failures_seen: {len(items)}",
                    "",
                    "- skill_files:",
                    f"  - yaml: {paths.get('yaml_path', '')}",
                    f"  - impl: {paths.get('impl_path', '')}",
                    "",
                    "- sample_traces:",
                    *sample_lines,
                    "",
                    "Next steps:",
                    f"- Inspect failures: `cyntra skills traces ls --skill-id {skill_id} --outcome fail`",
                    f"- View trace payload: `cyntra skills traces show <trace_id>`",
                    f"- Run locally: `cyntra skills run {skill_id} --inputs-json '{{}}'` (adjust inputs)",
                    f"- Add/repair examples: `cyntra skills test {skill_id} --strict`",
                ]
            )

            tags = [
                "psn:repair-skill",
                fingerprint_tag,
                f"psn:skill:{skill_id.replace(':', '-')}",
                f"psn:category:{category}",
                error_tag,
            ]
            if maturity_tag_by_skill.get(skill_id):
                tags.append("psn:allow-mature-skill-edit")

            if dry_run:
                planned_issues.append(
                    {
                        "title": title,
                        "skill_id": skill_id,
                        "fingerprint": fingerprint,
                        "error_signature": sig_preview,
                        "failures_seen": len(items),
                        "tags": tags,
                    }
                )
                created_issue_ids.append("dry_run")
                created_by_skill[skill_id] += 1
                continue

            issue_id = state.create_issue(title=title, description=desc, priority="P1", tags=tags)
            if not issue_id:
                skipped += 1
                continue

            state.update_issue(
                issue_id,
                dk_risk="high",
                dk_size="S",
                dk_max_attempts="3",
            )
            created_issue_ids.append(issue_id)
            created_by_skill[skill_id] += 1
            try:
                db.increment_state_counter(daily_key, delta=1)
            except Exception:
                pass

        if not dry_run:
            try:
                db.set_state_value(watermark_key, newest_created_at)
            except Exception:
                pass

        return {
            "success": True,
            "dry_run": dry_run,
            "db_path": str(db_path),
            "watermark_key": watermark_key,
            "since_created_at": since_created_at,
            "failures_processed": len(failures),
            "issues_created": created_issue_ids if not dry_run else [],
            "issues_planned": planned_issues if dry_run else [],
            "issues_skipped": skipped,
        }
    finally:
        try:
            db.close()
        except Exception:
            pass


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Build PSN repair backlog from failing InvocationTraces")
    parser.add_argument("--limit", type=int, default=500)
    parser.add_argument("--max-issues", type=int, default=10)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--db", dest="memory_db_path", default=".cyntra/memory/cyntra-mem.db")
    parser.add_argument("--watermark", dest="watermark_path", default=".cyntra/sleeptime/psn_backlog_watermark.json")
    args = parser.parse_args()

    result = execute(
        limit=args.limit,
        max_issues=args.max_issues,
        dry_run=args.dry_run,
        memory_db_path=args.memory_db_path,
        watermark_path=args.watermark_path,
    )
    print(json.dumps(result, indent=2))
