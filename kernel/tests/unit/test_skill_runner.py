from __future__ import annotations

import json
from pathlib import Path

from cyntra.domain.skills.registry import SkillRegistry
from cyntra.domain.skills.runner import SkillRunner
from cyntra.domain.skills.trace import TraceRecorder


def test_skill_runner_runs_execute_and_records_trace(tmp_path: Path) -> None:
    repo_root = Path(__file__).resolve().parents[3]
    registry = SkillRegistry(skills_root=repo_root / "skills")
    registry.load(strict=True)
    runner = SkillRunner(registry=registry)

    diff = "diff --git a/foo.py b/foo.py\n@@ -0,0 +1 @@\n+print('debug')\n"
    recorder = TraceRecorder(tmp_path)
    result = runner.run(
        "development:analyze-diff",
        inputs={"diff": diff, "review_depth": "quick"},
        recorder=recorder,
        raise_on_error=True,
    )

    assert result.success is True
    assert isinstance(result.output, dict)

    out_path = tmp_path / "invocation_traces.jsonl"
    payload = json.loads(out_path.read_text(encoding="utf-8").splitlines()[-1])
    assert payload["skill_id"] == "development:analyze-diff"
    assert payload["gate_result"]["passed"] is True


def test_skill_runner_returns_error_details_when_unimplemented(tmp_path: Path) -> None:
    skills_root = tmp_path / "skills"
    (skills_root / "sleeptime").mkdir(parents=True, exist_ok=True)
    (skills_root / "sleeptime" / "unimplemented.yaml").write_text(
        "\n".join(
            [
                "name: unimplemented",
                "version: 1.0.0",
                "description: test stub",
                "category: sleeptime",
                "priority: low",
                "phase: 0",
                "",
                "inputs: []",
                "outputs: []",
                "",
                "implementation:",
                "  type: python",
                "  path: unimplemented.py",
            ]
        ),
        encoding="utf-8",
    )

    registry = SkillRegistry(skills_root=skills_root)
    registry.load(strict=True)
    runner = SkillRunner(registry=registry)

    recorder = TraceRecorder(tmp_path)
    result = runner.run(
        "sleeptime:unimplemented",
        inputs={},
        recorder=recorder,
        raise_on_error=False,
    )

    assert result.success is False
    assert result.error_type == "SkillRunnerError"
    assert "missing implementation file" in (result.error or "").lower()
