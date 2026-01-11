#!/usr/bin/env python3
"""
PSN Skill Canary

Runs skill example tests and persists InvocationTraces to the repo MemoryDB so
`sleeptime:psn-backlog-builder` can mint sharded PSN issues from failures.

Backbone skills are run in strict mode (no runnable examples is a failure).
"""

from __future__ import annotations

import json
import sqlite3
import sys
import uuid
from dataclasses import asdict
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _parse_iso8601(value: str) -> datetime | None:
    raw = (value or "").strip()
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except Exception:
        return None


def _now() -> datetime:
    return datetime.now(UTC)


def _build_run_id(now: datetime) -> str:
    return f"psn-canary-{now.strftime('%Y%m%d-%H%M%S')}"


def _record_synthetic_failure(
    *,
    db: Any,
    session_id: str,
    run_id: str,
    skill_id: str,
    skill_version: str,
    reason: str,
    error_signature: str,
) -> str | None:
    try:
        from cyntra.skills.trace import (
            GateResultSummary,
            InvocationDelta,
            InvocationExecution,
            InvocationState,
            InvocationTrace,
            new_trace_id,
        )
    except Exception:
        return None

    now_iso = _now().isoformat()
    trace_id = new_trace_id()

    trace = InvocationTrace(
        trace_id=trace_id,
        skill_id=skill_id,
        skill_version=skill_version,
        workcell_id=run_id,
        issue_id=None,
        pre_state=InvocationState(snapshot={"canary": True, "reason": reason}),
        execution=InvocationExecution(
            started_at=now_iso,
            completed_at=now_iso,
            duration_ms=0,
            call_stack=[],
        ),
        post_state=InvocationState(
            snapshot={
                "success": False,
                "error_type": "CanaryError",
                "error": reason,
                "error_signature": error_signature,
            }
        ),
        delta=InvocationDelta(),
        gate_result=GateResultSummary(passed=False, blocking_failures=["canary"], gate_scores={}),
        repair_attempts=0,
    )

    try:
        db.add_observation(
            observation_id=trace_id,
            session_id=session_id,
            obs_type="skill.invocation_trace",
            concept=skill_id,
            content=f"PSN Canary: {skill_id} (failed)",
            tool_name="psn.canary",
            tool_args=trace.model_dump(),
            outcome="fail",
            importance="info",
        )
    except sqlite3.IntegrityError:
        return None

    try:
        db.record_skill_maturity(skill_id, passed=False)
    except Exception:
        pass

    return trace_id


def execute(
    min_interval_hours: int = 24,
    backbone_skill_ids: list[str] | None = None,
    include_non_backbone: bool = False,
    max_non_backbone_skills: int = 0,
    exclude_skill_ids: list[str] | None = None,
    memory_db_path: str = ".cyntra/memory/cyntra-mem.db",
) -> dict[str, Any]:
    try:
        from cyntra.memory.database import MemoryDB
        from cyntra.skills.registry import SkillRegistry
        from cyntra.skills.runner import SkillRunner
        from cyntra.skills.testing import run_skill_example_tests
        from cyntra.skills.trace import TraceRecorder, ingest_invocation_traces_jsonl
    except Exception as e:  # pragma: no cover
        return {"success": False, "error": f"PSN canary import failure: {e}"}

    backbone_skill_ids = list(backbone_skill_ids or [])
    exclude_skill_ids = list(exclude_skill_ids or [])
    now = _now()

    db_path = repo_root / memory_db_path
    db = MemoryDB(db_path)

    session_id = f"ses_{uuid.uuid4().hex[:12]}"
    run_id = _build_run_id(now)

    try:
        last_raw = db.get_state_value("psn.canary.last_run_at")
        last_dt = _parse_iso8601(str(last_raw)) if last_raw is not None else None
        if last_dt is not None and int(min_interval_hours) > 0:
            if now - last_dt < timedelta(hours=int(min_interval_hours)):
                return {
                    "success": True,
                    "skipped": True,
                    "reason": "min_interval_hours not elapsed",
                    "last_run_at": last_dt.isoformat(),
                    "run_id": run_id,
                    "session_id": None,
                    "backbone_results": [],
                    "non_backbone_results": [],
                    "failures_total": 0,
                    "traces_ingested": 0,
                    "synthetic_failures": 0,
                }

        db.create_session(
            session_id=session_id,
            workcell_id=run_id,
            issue_id=None,
            domain="psn",
            job_type="psn_canary",
            toolchain="internal",
        )

        registry = SkillRegistry(skills_root=repo_root / "skills")
        registry.load(strict=True)
        runner = SkillRunner(registry=registry)

        available = set(registry.all_skill_ids())
        backbone_set = set(backbone_skill_ids)
        exclude_set = set(exclude_skill_ids)
        exclude_set.add("sleeptime:psn-skill-canary")

        backbone_targets = [sid for sid in backbone_skill_ids if sid in available and sid not in exclude_set]
        missing_backbone = sorted(backbone_set - available)

        non_backbone_targets: list[str] = []
        if include_non_backbone:
            candidates: list[str] = []
            for sid in registry.all_skill_ids():
                if sid in backbone_set or sid in exclude_set:
                    continue
                spec = registry.get(sid)
                if spec is None or not spec.examples:
                    continue
                candidates.append(sid)
            non_backbone_targets = candidates
            if int(max_non_backbone_skills) > 0:
                non_backbone_targets = non_backbone_targets[: int(max_non_backbone_skills)]

        output_dir = repo_root / ".cyntra" / "logs" / "psn" / "canary" / run_id
        recorder = TraceRecorder(output_dir)

        backbone_results = []
        non_backbone_results = []
        failures_total = 0
        synthetic_failures = 0

        no_runnable_backbone: list[str] = []

        for skill_id in backbone_targets:
            res = run_skill_example_tests(
                skill_id,
                registry=registry,
                runner=runner,
                recorder=recorder,
                strict=True,
                workcell_id=run_id,
                issue_id=None,
            )
            backbone_results.append(asdict(res))
            failures_total += res.failed
            if res.runnable == 0:
                no_runnable_backbone.append(skill_id)

        for skill_id in non_backbone_targets:
            res = run_skill_example_tests(
                skill_id,
                registry=registry,
                runner=runner,
                recorder=recorder,
                strict=False,
                workcell_id=run_id,
                issue_id=None,
            )
            non_backbone_results.append(asdict(res))
            failures_total += res.failed

        trace_path = output_dir / recorder.filename
        counts = ingest_invocation_traces_jsonl(
            trace_path,
            db=db,
            session_id=session_id,
            tool_name="psn.canary",
            record_maturity=True,
        )

        for skill_id in no_runnable_backbone:
            try:
                version = registry.require(skill_id).version
            except Exception:
                version = "unknown"
            trace_id = _record_synthetic_failure(
                db=db,
                session_id=session_id,
                run_id=run_id,
                skill_id=skill_id,
                skill_version=version,
                reason="No runnable examples (strict mode)",
                error_signature="CanaryError:no-runnable-examples",
            )
            if trace_id is not None:
                synthetic_failures += 1

        if missing_backbone:
            for skill_id in missing_backbone:
                trace_id = _record_synthetic_failure(
                    db=db,
                    session_id=session_id,
                    run_id=run_id,
                    skill_id=skill_id,
                    skill_version="unknown",
                    reason="Backbone skill missing from registry",
                    error_signature="CanaryError:missing-backbone-skill",
                )
                if trace_id is not None:
                    synthetic_failures += 1

        db.set_state_value("psn.canary.last_run_at", now.isoformat())
        db.end_session(session_id, status="completed" if failures_total == 0 else "failed")

        return {
            "success": True,
            "skipped": False,
            "run_id": run_id,
            "session_id": session_id,
            "backbone_results": backbone_results,
            "non_backbone_results": non_backbone_results,
            "failures_total": failures_total,
            "traces_ingested": int(counts.get("ingested", 0)),
            "synthetic_failures": synthetic_failures,
        }
    except Exception as e:
        try:
            db.end_session(session_id, status="failed")
        except Exception:
            pass
        return {"success": False, "error": str(e), "run_id": run_id, "session_id": session_id}
    finally:
        try:
            db.close()
        except Exception:
            pass


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="PSN skill canary")
    parser.add_argument("--min-interval-hours", type=int, default=24)
    parser.add_argument("--include-non-backbone", action="store_true")
    parser.add_argument("--max-non-backbone-skills", type=int, default=0)
    parser.add_argument("--db", dest="memory_db_path", default=".cyntra/memory/cyntra-mem.db")
    args = parser.parse_args()

    result = execute(
        min_interval_hours=args.min_interval_hours,
        include_non_backbone=args.include_non_backbone,
        max_non_backbone_skills=args.max_non_backbone_skills,
        memory_db_path=args.memory_db_path,
    )
    print(json.dumps(result, indent=2, sort_keys=True, default=str))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()
