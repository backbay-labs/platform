from __future__ import annotations

import json
import time
import uuid
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


def new_trace_id() -> str:
    return f"tr_{uuid.uuid4().hex[:12]}"


class InvocationState(BaseModel):
    model_config = ConfigDict(extra="forbid")

    predicates: dict[str, bool] = Field(default_factory=dict)
    snapshot: dict[str, Any] = Field(default_factory=dict)


class InvocationCallFrame(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skill_id: str
    started_at: str
    completed_at: str | None = None
    reason: str | None = None


class InvocationExecution(BaseModel):
    model_config = ConfigDict(extra="forbid")

    started_at: str
    completed_at: str | None = None
    duration_ms: int | None = None
    call_stack: list[InvocationCallFrame] = Field(default_factory=list)


class InvocationDelta(BaseModel):
    model_config = ConfigDict(extra="forbid")

    predicates_changed: list[str] = Field(default_factory=list)
    files_added: list[str] = Field(default_factory=list)
    files_modified: list[str] = Field(default_factory=list)
    files_deleted: list[str] = Field(default_factory=list)


class GateResultSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    passed: bool
    blocking_failures: list[str] = Field(default_factory=list)
    gate_scores: dict[str, float] = Field(default_factory=dict)


class InvocationTrace(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal["cyntra.invocation-trace.v1"] = "cyntra.invocation-trace.v1"
    trace_id: str
    skill_id: str
    skill_version: str
    workcell_id: str | None = None
    issue_id: str | None = None

    pre_state: InvocationState = Field(default_factory=InvocationState)
    execution: InvocationExecution
    post_state: InvocationState = Field(default_factory=InvocationState)
    delta: InvocationDelta = Field(default_factory=InvocationDelta)

    gate_result: GateResultSummary | None = None
    repair_attempts: int = 0


@dataclass(frozen=True)
class TraceRecorder:
    """
    Append-only recorder for InvocationTrace artifacts.

    By default, writes newline-delimited JSON to `invocation_traces.jsonl`.
    """

    output_dir: Path
    filename: str = "invocation_traces.jsonl"

    def append(self, trace: InvocationTrace) -> Path:
        self.output_dir.mkdir(parents=True, exist_ok=True)
        out_path = self.output_dir / self.filename
        with out_path.open("a", encoding="utf-8") as f:
            f.write(trace.model_dump_json())
            f.write("\n")
        return out_path

    def append_to_memory_db(self, trace: InvocationTrace, *, session_id: str) -> None:
        from cyntra.cognition.memory.database import MemoryDB

        db = MemoryDB()
        db.add_observation(
            observation_id=trace.trace_id,
            session_id=session_id,
            obs_type="skill.invocation_trace",
            concept=trace.skill_id,
            content=json.dumps(trace.model_dump(), sort_keys=True),
            tool_name="skill-trace",
        )


def ingest_invocation_traces_jsonl(
    trace_path: Path,
    *,
    db: Any,
    session_id: str,
    tool_name: str = "psn.invocation_trace",
    record_maturity: bool = True,
) -> dict[str, int]:
    """
    Ingest InvocationTrace JSONL artifacts into a MemoryDB session.

    Used by both workcell ingestion and repo-level canary runs.
    """
    import sqlite3

    if not trace_path.exists():
        return {"ingested": 0, "skipped": 0}

    ingested = 0
    skipped = 0

    with trace_path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                trace = InvocationTrace.model_validate_json(line)
            except Exception:
                skipped += 1
                continue

            passed: bool | None = None
            if trace.gate_result is not None:
                passed = bool(trace.gate_result.passed)
            elif isinstance(trace.post_state.snapshot, dict) and "success" in trace.post_state.snapshot:
                passed = bool(trace.post_state.snapshot.get("success"))

            content = f"PSN InvocationTrace: {trace.skill_id}"
            if passed is True:
                content += " (passed)"
            elif passed is False:
                content += " (failed)"

            try:
                db.add_observation(
                    observation_id=trace.trace_id,
                    session_id=session_id,
                    obs_type="skill.invocation_trace",
                    concept=trace.skill_id,
                    content=content,
                    tool_name=tool_name,
                    tool_args=trace.model_dump(),
                    outcome="pass" if passed is True else ("fail" if passed is False else None),
                    importance="info",
                )
                ingested += 1
            except sqlite3.IntegrityError:
                skipped += 1

            if record_maturity and passed is not None:
                try:
                    db.record_skill_maturity(trace.skill_id, passed=passed)
                except Exception:
                    pass

    return {"ingested": ingested, "skipped": skipped}


@contextmanager
def record_invocation(
    *,
    recorder: TraceRecorder | None,
    skill_id: str,
    skill_version: str,
    workcell_id: str | None = None,
    issue_id: str | None = None,
    pre_snapshot: dict[str, Any] | None = None,
) -> Any:
    """
    Context manager to record an invocation trace with minimal boilerplate.

    On exception, re-raises after writing the trace with whatever post-state
    is available.
    """
    started_at = datetime.now(UTC)
    started_ns = time.perf_counter_ns()

    trace = InvocationTrace(
        trace_id=new_trace_id(),
        skill_id=skill_id,
        skill_version=skill_version,
        workcell_id=workcell_id,
        issue_id=issue_id,
        pre_state=InvocationState(snapshot=pre_snapshot or {}),
        execution=InvocationExecution(started_at=started_at.isoformat()),
    )

    try:
        yield trace
    finally:
        completed_at = datetime.now(UTC)
        duration_ms = int((time.perf_counter_ns() - started_ns) / 1_000_000)
        trace.execution.completed_at = completed_at.isoformat()
        trace.execution.duration_ms = duration_ms
        if recorder is not None:
            recorder.append(trace)
