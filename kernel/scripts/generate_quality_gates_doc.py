#!/usr/bin/env python3
"""
Generate quality-gates.md from the gate registry.
"""

from __future__ import annotations

from pathlib import Path
from typing import Iterable

from cyntra.core.gates.registry import list_gate_registry


DOC_PATH = Path(__file__).resolve().parents[1] / "docs" / "architecture" / "quality-gates.md"


def _format_table(rows: Iterable[dict[str, str | bool | None]]) -> str:
    header = "| Name | Type | Blocking Default | Owner | Description | Source |"
    divider = "|---|---|---|---|---|---|"
    lines = [header, divider]
    for row in rows:
        lines.append(
            "| {name} | {gate_type} | {blocking_default} | {owner} | {description} | {source} |".format(
                name=row.get("name") or "",
                gate_type=row.get("gate_type") or "",
                blocking_default=str(row.get("blocking_default", "")),
                owner=row.get("owner") or "",
                description=row.get("description") or "",
                source=row.get("source") or "",
            )
        )
    return "\n".join(lines)


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    entries = list_gate_registry(repo_root)
    rows = [entry.to_dict() for entry in entries]
    rows.sort(key=lambda r: (str(r.get("gate_type")), str(r.get("name"))))

    content = """# Quality Gates & Verification

> Generated from `kernel/src/cyntra/core/gates/registry.py`. Do not edit by hand.
> Run `python kernel/scripts/generate_quality_gates_doc.py` to refresh.

## Overview

Quality gates are checks recorded in `proof.json` and used by the kernel to decide whether
workcell output is acceptable. Gates can be **blocking** (must pass) or **informational**
(failures are recorded but do not block).

## Where gates are configured

### Kernel defaults (`.cyntra/config.yaml`)

The kernel config sets **default code gates** that populate `manifest.json` when no overrides
are supplied:

```yaml
quality_gates:
  test_command: "pytest"
  typecheck_command: "mypy ."
  lint_command: "ruff check ."
  build_command: "python -m build" # optional; omitted when empty
  timeout_seconds: 300
  retry_flaky: 2
  parallel: true
  max_diff_lines: 2000
  max_diff_files: 100
  secret_detection: true
  secret_detection_scan_diff: true
  secret_detection_max_bytes: 200000
```

### Workcell manifest (`manifest.json`)

Each workcell can override or add gates via a `quality_gates` map. Values can be a string
command or a structured config:

```json
{
  "quality_gates": {
    "test": "pytest -q",
    "lint": {
      "command": "ruff check .",
      "timeout": 60,
      "retries": 1,
      "blocking": true
    },
    "max-diff-size": {
      "type": "diff-check",
      "max_lines": 2000,
      "max_files": 100
    },
    "secret-detection": {
      "type": "diff-check",
      "scan_diff": true
    },
    "coverage": {
      "command": "pytest --cov=src --cov-fail-under=80",
      "blocking": false,
      "paths": ["src/**", "tests/**"]
    }
  }
}
```

### Tag‑driven gates

The dispatcher adds gates based on tags (e.g. `gate:realism`, `gate:godot`, `gate:playability`)
for fab assets/worlds. See `kernel/src/cyntra/core/dispatcher/dispatcher.py`.

## Blocking semantics

Each gate result carries a `blocking` boolean:

- `blocking: true` → failures appear in `blocking_failures`
- `blocking: false` → failures are recorded but **do not** block

`verification.all_passed` is true when there are **no blocking failures**.

## Gate registry

__TABLE__

## Verification schema (excerpt)

```json
{
  "gates": {
    "test": {
      "passed": true,
      "blocking": true,
      "gate_type": "code",
      "duration_ms": 4523,
      "log_paths": [".workcells/wc-42/logs/test.log"]
    },
    "coverage": {
      "passed": false,
      "blocking": false,
      "gate_type": "code",
      "failure_summary": "coverage below threshold"
    }
  },
  "all_passed": true,
  "blocking_failures": [],
  "gate_summary": {
    "total": 2,
    "passed": 1,
    "failed": 1,
    "skipped": 0,
    "blocking_failed": 0,
    "informational_failed": 1,
    "flaky_detected": 0,
    "duration_ms": 4523,
    "by_type": {
      "code": {
        "total": 2,
        "passed": 1,
        "failed": 1,
        "skipped": 0,
        "blocking_failed": 0,
        "duration_ms": 4523
      }
    },
    "failed_blocking": [],
    "failed_informational": ["coverage"]
  }
}
```

## Related docs

- `kernel/docs/architecture/workcell-contract.md`
- `kernel/schemas/manifest.schema.json`
"""

    DOC_PATH.parent.mkdir(parents=True, exist_ok=True)
    DOC_PATH.write_text(content.replace("__TABLE__", _format_table(rows)))


if __name__ == "__main__":
    main()
