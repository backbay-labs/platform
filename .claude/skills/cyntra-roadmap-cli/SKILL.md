---
name: cyntra-roadmap-cli
description: |
  Command-line helper to navigate and sanity-check the Cyntra 3-phase roadmap.
  Prints phase checklists, reports whether key artifacts appear to exist, and
  outputs recommended commands/worktrees for executing the plan.
  
  Use when executing the Cyntra kernel roadmap.
metadata:
  version: "1.0.0"
  category: "development"
  priority: "high"
---

# Cyntra Roadmap Cli

Command-line helper to navigate and sanity-check the Cyntra 3-phase roadmap.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `command` | string | Yes | - | One of: plan, status, worktrees |
| `phase` | string | No | - | Optional: 1, 2, or 3 (limits output to that phase) |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `ok` | boolean | True if the command completed successfully |
| `message` | string | Human-readable summary |
| `phases` | object | Per-phase checklist/status payload |

## Usage

```bash
python scripts/cyntra-roadmap-cli.py [arguments]
```

---

*Generated from [`skills/development/cyntra-roadmap-cli.yaml`](../../skills/development/cyntra-roadmap-cli.yaml)*
