---
name: psn-backlog-builder
description: |
  Scan MemoryDB for failing InvocationTraces and create Beads issues to repair skills.
  
  This is the core “self-improving skills” loop: failures → backlog → routed repairs.
  
  Use when working on sleeptime tasks.
metadata:
  version: "0.1.0"
  category: "sleeptime"
  priority: "high"
---

# Psn Backlog Builder

Scan MemoryDB for failing InvocationTraces and create Beads issues to repair skills.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `limit` | integer | No | 500 | Maximum failing traces to scan |
| `max_issues` | integer | No | 10 | Maximum Beads issues to create per run |
| `max_issues_per_category_per_day` | integer | No | 3 | Per-category daily cap on PSN repair issues |
| `max_clusters_per_skill` | integer | No | 2 | Maximum open clusters to create per skill per run |
| `min_cluster_size` | integer | No | 1 | Minimum failing traces required to open an issue for a cluster |
| `dry_run` | boolean | No | false | If true, do not create issues or advance watermark |
| `memory_db_path` | string | No | .cyntra/memory/cyntra-mem.db | MemoryDB path (relative to repo root) |
| `watermark_path` | string | No | .cyntra/sleeptime/psn_backlog_watermark.json | Legacy watermark JSON path (used only for one-time migration) |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `issues_created` | array | Issue IDs created |
| `issues_planned` | array | Planned issue payloads (dry-run only) |
| `issues_skipped` | integer | Clusters skipped due to existing issues/errors |
| `failures_processed` | integer | Failing traces processed from MemoryDB |

## Usage

```bash
python scripts/psn_backlog_builder.py [arguments]
```

## Examples

### Scan without creating issues

**Inputs:**
```yaml
dry_run: true
limit: 25
max_issues: 0
```

---

*Generated from [`skills/sleeptime/psn-backlog-builder.yaml`](../../skills/sleeptime/psn-backlog-builder.yaml)*
