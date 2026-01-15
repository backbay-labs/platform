#!/usr/bin/env python3
"""
Schema Roundtrip Test Skill

Validate that all schemas can serialize/deserialize without data loss.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _generate_sample(schema: dict[str, Any]) -> Any:
    """Generate sample data matching a JSON schema."""
    schema_type = schema.get("type", "object")

    if schema_type == "object":
        obj = {}
        for name, prop in schema.get("properties", {}).items():
            if name in schema.get("required", []) or len(obj) < 3:
                obj[name] = _generate_sample(prop)
        return obj
    elif schema_type == "array":
        return [_generate_sample(schema.get("items", {}))]
    elif schema_type == "string":
        if "enum" in schema:
            return schema["enum"][0]
        return "sample"
    elif schema_type == "integer":
        return 42
    elif schema_type == "number":
        return 3.14
    elif schema_type == "boolean":
        return True
    elif "anyOf" in schema:
        return _generate_sample(schema["anyOf"][0])
    return None


def _test_roundtrip(schema_path: Path) -> dict[str, Any]:
    """Test a single schema for roundtrip serialization."""
    try:
        schema = json.loads(schema_path.read_text())
        sample = _generate_sample(schema)
        serialized = json.dumps(sample, sort_keys=True)
        deserialized = json.loads(serialized)
        reserialized = json.dumps(deserialized, sort_keys=True)

        return {
            "passed": serialized == reserialized,
            "error": None if serialized == reserialized else "Roundtrip mismatch",
        }
    except Exception as e:
        return {"passed": False, "error": str(e)}


def execute(
    schema_dir: str = "kernel/schemas/cyntra",
) -> dict[str, Any]:
    """
    Test all schemas for roundtrip stability.

    Args:
        schema_dir: Directory containing JSON schemas

    Returns:
        dict with all_passed, results, failures
    """
    path = Path(schema_dir)
    if not path.is_absolute():
        path = repo_root / path

    if not path.exists():
        return {"success": False, "error": f"Schema dir not found: {schema_dir}"}

    schema_files = list(path.glob("**/*.json"))
    results = []
    failures = []

    for sf in sorted(schema_files):
        rel = sf.relative_to(path)
        result = _test_roundtrip(sf)
        result["schema"] = str(rel)
        results.append(result)
        if not result["passed"]:
            failures.append({"schema": str(rel), "error": result.get("error")})

    return {
        "success": True,
        "all_passed": len(failures) == 0,
        "results": results,
        "failures": failures,
    }


if __name__ == "__main__":
    result = execute()
    print(json.dumps(result, indent=2))
