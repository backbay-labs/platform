from __future__ import annotations

import json
import re
import uuid
from collections import Counter
from pathlib import Path
from typing import Any

from cyntra.eval.bench.schema import Scenario
from cyntra.cognition.topics.config import TopicClusteringConfig
from cyntra.cognition.topics.models import TopicCandidate, TopicRunContext, utc_now_iso


_TOKEN_RE = re.compile(r"[a-zA-Z0-9_]{2,}")


def _tokens(text: str) -> list[str]:
    return [t.lower() for t in _TOKEN_RE.findall(text or "")]


def extract_keywords(text: str, *, max_keywords: int) -> list[str]:
    counts = Counter(_tokens(text))
    return [w for w, _ in counts.most_common(max_keywords)]


def _first_line(text: str, *, max_chars: int = 160) -> str:
    t = (text or "").strip().splitlines()[0] if (text or "").strip() else ""
    t = " ".join(t.split())
    return t[:max_chars]


def scenario_topic_candidate(
    scenario: Scenario,
    *,
    context: TopicRunContext,
    config: TopicClusteringConfig,
) -> TopicCandidate:
    prompt_line = _first_line(scenario.task.prompt)
    text = f"{scenario.name}: {prompt_line}".strip(": ").strip()
    keywords = extract_keywords(text, max_keywords=config.max_keywords)
    return TopicCandidate(
        candidate_id=f"cand_{uuid.uuid4().hex[:16]}",
        domain=context.domain,
        source_type="scenario",
        source_ref=scenario.id,
        text=text,
        keywords=keywords,
        created_at=utc_now_iso(),
        context=context,
    )


def gate_failure_candidates(
    archive_dir: Path,
    *,
    context: TopicRunContext,
    config: TopicClusteringConfig,
) -> list[TopicCandidate]:
    candidates: list[TopicCandidate] = []

    rollout_path = archive_dir / "rollout.json"
    proof_path = archive_dir / "proof.json"

    gates: dict[str, bool] = {}

    if rollout_path.exists():
        try:
            rollout = json.loads(rollout_path.read_text(encoding="utf-8"))
            verification = (rollout.get("outcomes") or {}).get("verification") or {}
            gates_obj = verification.get("gates") if isinstance(verification, dict) else None
            if isinstance(gates_obj, dict):
                for name, result in gates_obj.items():
                    if isinstance(result, dict):
                        gates[str(name)] = bool(result.get("passed", False))
        except Exception:
            pass

    if not gates and proof_path.exists():
        try:
            proof = json.loads(proof_path.read_text(encoding="utf-8"))
            verification = proof.get("verification")
            if isinstance(verification, dict):
                gates_obj = verification.get("gates")
                if isinstance(gates_obj, dict):
                    for name, result in gates_obj.items():
                        if isinstance(result, dict):
                            gates[str(name)] = bool(result.get("passed", False))
        except Exception:
            pass

    for gate_name, passed in gates.items():
        if passed:
            continue
        text = f"gate_failed: {gate_name}"
        candidates.append(
            TopicCandidate(
                candidate_id=f"cand_{uuid.uuid4().hex[:16]}",
                domain=context.domain,
                source_type="gate_failure",
                source_ref=gate_name,
                text=text,
                keywords=extract_keywords(text, max_keywords=config.max_keywords),
                created_at=utc_now_iso(),
                context=context,
            )
        )

    return candidates


def _iter_invocation_trace_files(archive_dir: Path) -> list[Path]:
    candidates = [
        archive_dir / "logs" / "psn" / "invocation_traces.jsonl",
        archive_dir / "invocation_traces.jsonl",
        archive_dir / "logs" / "invocation_traces.jsonl",
    ]
    return [p for p in candidates if p.exists()]


def skill_candidates(
    archive_dir: Path,
    *,
    context: TopicRunContext,
    config: TopicClusteringConfig,
    max_skills: int = 50,
) -> list[TopicCandidate]:
    skill_ids: set[str] = set()

    for path in _iter_invocation_trace_files(archive_dir):
        try:
            for line in path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    raw = json.loads(line)
                except Exception:
                    continue
                sid = raw.get("skill_id")
                if isinstance(sid, str) and sid:
                    skill_ids.add(sid)
                if len(skill_ids) >= max_skills:
                    break
        except Exception:
            continue

    out: list[TopicCandidate] = []
    for sid in sorted(skill_ids):
        text = f"skill_used: {sid}"
        out.append(
            TopicCandidate(
                candidate_id=f"cand_{uuid.uuid4().hex[:16]}",
                domain=context.domain,
                source_type="skill",
                source_ref=sid,
                text=text,
                keywords=extract_keywords(text, max_keywords=config.max_keywords),
                created_at=utc_now_iso(),
                context=context,
            )
        )
    return out

