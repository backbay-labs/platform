# Quality Gates & Verification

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

| Name | Type | Blocking Default | Owner | Description | Source |
|---|---|---|---|---|---|
| backbay-qa | code | True | backbay | Backbay Imperium QA + visual checks |  |
| backbay-test | code | True | backbay | Backbay Imperium tests |  |
| build | code | True | kernel | Build/compile step |  |
| lint | code | True | kernel | Lint/style checks |  |
| test | code | True | kernel | Run project tests |  |
| typecheck | code | True | kernel | Static type checking |  |
| max-diff-size | diff-check | True | kernel | Block diffs that exceed size thresholds |  |
| secret-detection | diff-check | True | kernel | Scan changed files for likely secrets |  |
| fab-godot | fab | True | fab | Validate Godot integration |  |
| fab-playability | fab | True | fab | Run playability/playtest gate |  |
| fab-realism | fab | True | fab | Run Fab realism critics |  |
| architecture_realism_v001 | fab-config | True | fab | Fab gate config architecture_realism_v001.yaml | fab/gates/architecture_realism_v001.yaml |
| car_realism_v001 | fab-config | True | fab | Fab gate config car_realism_v001.yaml | fab/gates/car_realism_v001.yaml |
| furniture_realism_v001 | fab-config | True | fab | Fab gate config furniture_realism_v001.yaml | fab/gates/furniture_realism_v001.yaml |
| gameplay_playability_dungeon_v001 | fab-config | True | fab | Fab gate config gameplay_playability_dungeon_v001.yaml | fab/gates/gameplay_playability_dungeon_v001.yaml |
| gameplay_playability_forest_v001 | fab-config | True | fab | Fab gate config gameplay_playability_forest_v001.yaml | fab/gates/gameplay_playability_forest_v001.yaml |
| gameplay_playability_gothic_v001 | fab-config | True | fab | Fab gate config gameplay_playability_gothic_v001.yaml | fab/gates/gameplay_playability_gothic_v001.yaml |
| gameplay_playability_mock_v001 | fab-config | True | fab | Fab gate config gameplay_playability_mock_v001.yaml | fab/gates/gameplay_playability_mock_v001.yaml |
| gameplay_playability_scifi_v001 | fab-config | True | fab | Fab gate config gameplay_playability_scifi_v001.yaml | fab/gates/gameplay_playability_scifi_v001.yaml |
| gameplay_playability_v001 | fab-config | True | fab | Fab gate config gameplay_playability_v001.yaml | fab/gates/gameplay_playability_v001.yaml |
| gameplay_playability_visual_mock_v001 | fab-config | True | fab | Fab gate config gameplay_playability_visual_mock_v001.yaml | fab/gates/gameplay_playability_visual_mock_v001.yaml |
| godot_integration_desktop_v001 | fab-config | True | fab | Fab gate config godot_integration_desktop_v001.yaml | fab/gates/godot_integration_desktop_v001.yaml |
| godot_integration_v001 | fab-config | True | fab | Fab gate config godot_integration_v001.yaml | fab/gates/godot_integration_v001.yaml |
| godot_performance_v001 | fab-config | True | fab | Fab gate config godot_performance_v001.yaml | fab/gates/godot_performance_v001.yaml |
| hero_video_quality | fab-config | True | fab | Fab gate config hero_video_quality.yaml | fab/gates/hero_video_quality.yaml |
| interior_library_v001 | fab-config | True | fab | Fab gate config interior_library_v001.yaml | fab/gates/interior_library_v001.yaml |
| interior_realism_v001 | fab-config | True | fab | Fab gate config interior_realism_v001.yaml | fab/gates/interior_realism_v001.yaml |
| material_quality_v001 | fab-config | True | fab | Fab gate config material_quality_v001.yaml | fab/gates/material_quality_v001.yaml |
| mesh_gen_quality_v001 | fab-config | True | fab | Fab gate config mesh_gen_quality_v001.yaml | fab/gates/mesh_gen_quality_v001.yaml |
| physics_stability_v001 | fab-config | True | fab | Fab gate config physics_stability_v001.yaml | fab/gates/physics_stability_v001.yaml |
| theme_adherence_v001 | fab-config | True | fab | Fab gate config theme_adherence_v001.yaml | fab/gates/theme_adherence_v001.yaml |
| ui_aesthetic_v001 | fab-config | True | fab | Fab gate config ui_aesthetic_v001.yaml | fab/gates/ui_aesthetic_v001.yaml |
| visual_sanity_v001 | fab-config | True | fab | Fab gate config visual_sanity_v001.yaml | fab/gates/visual_sanity_v001.yaml |
| world_model_v001 | fab-config | True | fab | Fab gate config world_model_v001.yaml | fab/gates/world_model_v001.yaml |
| forbidden_paths | policy | True | kernel | Forbidden path modification check |  |
| psn-maturity-lockdown | policy | True | psn | Block edits to mature skills without override tag |  |
| drill-score | provider | True | range | Range/drill scoring gate |  |
| workbench-score | provider | True | workbench | Workbench scoring gate |  |
| psn-skill-tests | psn | True | psn | Strict example tests for modified PSN skills |  |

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
