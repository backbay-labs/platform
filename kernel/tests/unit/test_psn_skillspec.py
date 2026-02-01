from __future__ import annotations

import json
from pathlib import Path

from cyntra.domain.skills.maturity import SkillMaturity, SkillMaturityStore
from cyntra.domain.skills.registry import SkillRegistry
from cyntra.domain.skills.spec import load_skill_spec
from cyntra.domain.skills.trace import TraceRecorder, record_invocation


def test_load_skill_spec_parses_existing_yaml() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    yaml_path = repo_root / "skills" / "development" / "analyze-diff.yaml"
    spec = load_skill_spec(yaml_path)
    assert spec.name == "analyze-diff"
    assert spec.category == "development"
    assert spec.skill_id == "development:analyze-diff"


def test_skill_registry_loads_all_skills() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    registry = SkillRegistry(skills_root=repo_root / "skills")
    registry.load()
    skill_ids = registry.all_skill_ids()
    assert "development:analyze-diff" in skill_ids
    assert len(skill_ids) >= 50


def test_record_invocation_writes_jsonl(tmp_path: Path) -> None:
    recorder = TraceRecorder(tmp_path)
    with record_invocation(
        recorder=recorder,
        skill_id="development:analyze-diff",
        skill_version="1.0.0",
        pre_snapshot={"hello": "world"},
    ) as trace:
        trace.post_state.snapshot["ok"] = True

    out_path = tmp_path / "invocation_traces.jsonl"
    line = out_path.read_text(encoding="utf-8").strip().splitlines()[-1]
    payload = json.loads(line)
    assert payload["schema_version"] == "cyntra.invocation-trace.v1"
    assert payload["skill_id"] == "development:analyze-diff"
    assert payload["pre_state"]["snapshot"]["hello"] == "world"
    assert payload["post_state"]["snapshot"]["ok"] is True


def test_skill_maturity_store_records_results(tmp_path: Path) -> None:
    store = SkillMaturityStore(path=tmp_path / "maturity.json")
    store.record_result("development:analyze-diff", passed=True)
    store.record_result("development:analyze-diff", passed=False)

    maturity = store.load()["development:analyze-diff"]
    assert maturity.successes == 1
    assert maturity.failures == 1


def test_skill_maturity_score_is_uncertainty_aware() -> None:
    low_data = SkillMaturity(successes=1, failures=0)
    high_data = SkillMaturity(successes=100, failures=0)
    assert high_data.score() > low_data.score()
