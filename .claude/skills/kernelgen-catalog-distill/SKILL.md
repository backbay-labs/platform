---
name: kernelgen-catalog-distill
description: |
  Distill the KernelGen catalog into structured memory entries and summary stats.
  
  Use when working on sleeptime tasks.
metadata:
  version: "1.0.0"
  category: "sleeptime"
  priority: "medium"
---

# Kernelgen Catalog Distill

Distill the KernelGen catalog into structured memory entries and summary stats.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `catalog_path` | string | No | .cyntra/learned_context/kernelgen/catalog.json | Path to catalog.json |
| `max_entries` | integer | No | 40 | Maximum distilled entries to emit |
| `max_sections` | integer | No | 6 | Maximum sections to keep |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `summary` | object | Summary stats for the catalog |
| `entries` | array | Distilled entries for memory blocks |
| `section_counts` | object | Section counts |

## Usage

```bash
python scripts/kernelgen_catalog_distill.py [arguments]
```

---

*Generated from [`skills/sleeptime/kernelgen-catalog-distill.yaml`](../../skills/sleeptime/kernelgen-catalog-distill.yaml)*
