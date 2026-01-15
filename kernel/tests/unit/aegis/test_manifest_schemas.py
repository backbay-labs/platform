from __future__ import annotations

import json
from pathlib import Path

import jsonschema

from cyntra.trust.aegis.schemas import (
    load_range_match_manifest_schema,
    load_scorecard_schema,
    load_workbench_challenge_manifest_schema,
)


FIXTURES_ROOT = Path(__file__).resolve().parents[2] / "fixtures" / "aegis"


def _load_fixture(name: str) -> dict:
    return json.loads((FIXTURES_ROOT / name).read_text())


def test_range_match_manifest_schema() -> None:
    payload = _load_fixture("range_match_manifest.json")

    jsonschema.validate(instance=payload, schema=load_range_match_manifest_schema())


def test_workbench_challenge_manifest_schema() -> None:
    payload = _load_fixture("workbench_challenge_manifest.json")

    jsonschema.validate(instance=payload, schema=load_workbench_challenge_manifest_schema())


def test_scorecard_schema() -> None:
    payload = _load_fixture("scorecard.json")

    jsonschema.validate(instance=payload, schema=load_scorecard_schema())
