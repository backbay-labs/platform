---
name: kernelgen-benchmark
description: |
  Benchmark kernel performance using proof.json artifacts from recent runs.
  Computes quality, speed, and cost metrics and flags regressions.
  
  Use when working on sleeptime tasks.
metadata:
  version: "1.0.0"
  category: "sleeptime"
  priority: "medium"
---

# Kernelgen Benchmark

Benchmark kernel performance using proof.json artifacts from recent runs.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `archives_dir` | string | No | .cyntra/archives | Archives directory containing proof.json files |
| `baseline_path` | string | No | .cyntra/state/kernelgen_metrics.json | Where to store baseline metrics |
| `max_runs` | integer | No | 50 | Maximum runs to sample |
| `since_days` | integer | No | 30 | Only include runs within N days |
| `quality_drop_threshold` | number | No | 0.05 | Regression threshold for quality score |
| `speed_regression_ratio` | number | No | 0.2 | Regression ratio for avg duration |
| `cost_regression_ratio` | number | No | 0.2 | Regression ratio for avg cost |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `metrics` | object | Aggregated metrics |
| `regression` | boolean | Whether regression detected |
| `regression_reasons` | array | Reasons for regression |
| `baseline_path` | string | Path to baseline metrics file |

## Usage

```bash
python scripts/kernelgen_benchmark.py [arguments]
```

---

*Generated from [`skills/sleeptime/kernelgen-benchmark.yaml`](../../skills/sleeptime/kernelgen-benchmark.yaml)*
