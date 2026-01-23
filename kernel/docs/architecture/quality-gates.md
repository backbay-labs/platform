# Quality Gates & Verification

## Overview

Quality gates are checks recorded in `proof.json` and used by the kernel to decide whether
workcell output is acceptable. Gates can be **blocking** (must pass) or **informational**
(failures are recorded but do not block).

The canonical list of known gates lives in:

```
kernel/src/cyntra/core/gates/registry.py
```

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
  "blocking_failures": []
}
```

## Related docs

- `kernel/docs/architecture/workcell-contract.md`
- `kernel/schemas/manifest.schema.json`

