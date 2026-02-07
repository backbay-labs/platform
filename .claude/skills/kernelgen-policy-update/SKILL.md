---
name: kernelgen-policy-update
description: |
  Generate routing and priority overrides based on KernelGen metrics.
  
  Use when working on sleeptime tasks.
metadata:
  version: "1.0.0"
  category: "sleeptime"
  priority: "medium"
---

# Kernelgen Policy Update

Generate routing and priority overrides based on KernelGen metrics.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `metrics` | object | Yes | - | Output metrics from kernelgen-benchmark |
| `routing_overrides_path` | string | No | .cyntra/state/routing_overrides.json | Path to routing overrides JSON |
| `priority_weights_path` | string | No | .cyntra/learned_context/priority_weights.json | Path to priority weights JSON |
| `quality_floor` | number | No | 0.8 | Minimum acceptable quality score |
| `speed_target_ms` | integer | No | 900000 | Target average duration in ms |
| `cost_target_usd` | number | No | 1.0 | Target average cost in USD |
| `bias_scale` | number | No | 12.0 | Bias scale applied by router |
| `priority_tag` | string | No | kernelgen | Tag to weight in priority weights |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `routing_overrides_path` | string | Path to routing overrides JSON |
| `priority_weights_path` | string | Path to priority weights JSON |
| `toolchain_bias` | object | Toolchain bias map |
| `reasons` | array | Reasons for adjustments |

## Usage

```bash
python scripts/kernelgen_policy_update.py [arguments]
```

---

*Generated from [`skills/sleeptime/kernelgen-policy-update.yaml`](../../skills/sleeptime/kernelgen-policy-update.yaml)*
