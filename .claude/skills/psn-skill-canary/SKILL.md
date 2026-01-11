---
name: psn-skill-canary
description: |
  Scheduled canary for PSN: run skill example tests, persist InvocationTraces to MemoryDB,
  and surface failures for backlog minting.
  
  Use when working on sleeptime tasks.
metadata:
  version: "1.0.0"
  category: "sleeptime"
  priority: "high"
---

# Psn Skill Canary

Scheduled canary for PSN: run skill example tests, persist InvocationTraces to MemoryDB,

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `min_interval_hours` | integer | No | 24 | Minimum hours between canary runs (0 = always run) |
| `backbone_skill_ids` | array | No | `['development:analyze-diff', 'development:explain-failure', 'sleeptime:history-ingester', 'sleeptime:pattern-distiller', 'sleeptime:trap-detector', 'sleeptime:memory-block-writer', 'sleeptime:psn-backlog-builder']` | Skill IDs treated as backbone (strict example tests) |
| `include_non_backbone` | boolean | No | false | If true, also run non-backbone skills (non-strict) |
| `max_non_backbone_skills` | integer | No | 0 | Optional cap on non-backbone skills tested (0 = no cap) |
| `exclude_skill_ids` | array | No | `['development:visual-qa']` | Skill IDs to never execute in canary (unsafe/heavy examples) |
| `memory_db_path` | string | No | .cyntra/memory/cyntra-mem.db | MemoryDB path (relative to repo root) |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | True if canary completed (even if failures were found) |
| `skipped` | boolean | True if canary skipped due to min_interval_hours |
| `run_id` | string | Canary run identifier (workcell_id for MemoryDB session) |
| `session_id` | string | MemoryDB session ID used for trace ingestion |
| `backbone_results` | array | Per-backbone skill test results |
| `non_backbone_results` | array | Per-non-backbone skill test results |
| `failures_total` | integer | Total failed examples across tested skills |
| `traces_ingested` | integer | Number of InvocationTrace rows ingested into MemoryDB |
| `synthetic_failures` | integer | Synthetic failures recorded (e.g. no runnable examples in backbone) |

## Usage

```bash
python scripts/psn_skill_canary.py [arguments]
```

## Examples

### Run backbone canary immediately

**Inputs:**
```yaml
include_non_backbone: false
min_interval_hours: 0
```

---

*Generated from [`skills/sleeptime/psn-skill-canary.yaml`](../../skills/sleeptime/psn-skill-canary.yaml)*
