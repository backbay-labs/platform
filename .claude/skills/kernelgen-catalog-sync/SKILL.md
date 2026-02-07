---
name: kernelgen-catalog-sync
description: |
  Sync and normalize the awesome-LLM-driven-kernel-generation catalog.
  Fetches README, parses entries, and stores a structured catalog for
  downstream distillation and policy updates.
  
  Use when working on sleeptime tasks.
metadata:
  version: "1.0.0"
  category: "sleeptime"
  priority: "medium"
---

# Kernelgen Catalog Sync

Sync and normalize the awesome-LLM-driven-kernel-generation catalog.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `source_url` | string | No | https://github.com/flagos-ai/awesome-LLM-driven-kernel-generation | Source repository URL |
| `readme_url` | string | No | https://raw.githubusercontent.com/flagos-ai/awesome-LLM-driven-kernel-generation/main/README.md | Raw README URL to fetch |
| `output_dir` | string | No | .cyntra/learned_context/kernelgen | Output directory for catalog assets |
| `max_entries` | integer | No | 500 | Maximum entries to retain |
| `force_refresh` | boolean | No | false | Force update even if content hash matches |
| `timeout_seconds` | integer | No | 20 | Network timeout in seconds |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `updated` | boolean | Whether catalog content changed |
| `entry_count` | integer | Number of entries parsed |
| `sections` | object | Section counts |
| `catalog_path` | string | Path to catalog.json |
| `markdown_path` | string | Path to catalog.md |
| `state_path` | string | Path to catalog_state.json |
| `content_sha256` | string | SHA256 of README content |

## Usage

```bash
python scripts/kernelgen_catalog_sync.py [arguments]
```

---

*Generated from [`skills/sleeptime/kernelgen-catalog-sync.yaml`](../../skills/sleeptime/kernelgen-catalog-sync.yaml)*
