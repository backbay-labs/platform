from __future__ import annotations

import json
import sys

import jsonschema

from cyntra.trust.aegis.schemas import load_scorecard_schema
from cyntra.core.gates import workbench_score


def test_workbench_score_schema(tmp_path, monkeypatch) -> None:
    run_dir = tmp_path / "run_abc"
    run_dir.mkdir()

    submission = {
        "challenge_id": "arena_test",
        "tournament_id": "season_1",
        "flag_valid": True,
    }
    (run_dir / "submission.json").write_text(json.dumps(submission))

    monkeypatch.setattr(sys, "argv", ["workbench_score", str(run_dir)])
    exit_code = workbench_score.main()
    assert exit_code == 0

    output_path = run_dir / "workbench_score.json"
    payload = json.loads(output_path.read_text())

    jsonschema.validate(instance=payload, schema=load_scorecard_schema())
