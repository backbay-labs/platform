# Inference Runtime POC: Ray Serve LLM vs Dynamo (v0.1)

**Status:** Draft  
**Owner:** Platform  
**Date:** 2026-01-25  
**Scope:** Single-cluster, multi-tenant, dual-stack evaluation

---

## 1) Objective

Decide whether to adopt NVIDIA Dynamo, stay on Ray Serve LLM, or run both behind a runtime-agnostic gateway. The goal is to compare **throughput**, **tail latency**, and **operational complexity** under identical workloads.

---

## 2) Constraints

- Single Kubernetes cluster (for now)
- Multi-tenant requirements enforced at the edge
- Dual-stack (Ray Serve + Dynamo) from day one
- Only Aegis-verified models are eligible for the marketplace path

---

## 3) Success Criteria

Primary (must meet):
- p99 latency improvement ≥ 20% **or** throughput improvement ≥ 25% at the same GPU class
- Error rate < 0.5% under steady-state load
- No crashes/restarts during a 60-minute soak

Secondary:
- Lower operational overhead (fewer components, simpler on-call)
- Faster cold-start to first response

---

## 4) Fairness Controls

- Same model weights and tokenizer
- Same quantization and engine settings
- Same context length and max tokens
- Same GPU type and node class
- Identical request mix and concurrency profile
- Warm-up before measurement

---

## 5) Test Matrix

| Scenario | Prompt Profile | Output Tokens | Concurrency | Duration |
| --- | --- | --- | --- | --- |
| chat-short | 1–2 short turns | 128 | 25 VUs | 10m |
| chat-long | 1 long prompt | 512 | 10 VUs | 10m |
| mixed | 80% short / 20% long | 128–512 | 25 VUs | 15m |
| soak | representative mix | 128–512 | 25 VUs | 60m |

---

## 6) Procedure

1. Deploy Ray Serve LLM endpoint and Dynamo endpoint in the same cluster.
2. Register the target models in the Aegis model registry (`artifact_pointer` with `artifact_kind=model_release`).
3. Run warm-up traffic for 5 minutes.
4. Execute the benchmark harness for each scenario.
5. Capture metrics and logs for analysis.

---

## 7) Metrics to Record

Request-level:
- End-to-end latency (p50/p95/p99)
- Error rate (non-2xx)
- Tokens/sec and tokens/request (if returned)

System-level:
- GPU utilization, memory usage
- Queue depth, autoscaler events
- Pod restarts and OOMs

---

## 8) Decision Rubric

- **Dynamo wins**: Meets primary criteria and does not increase ops burden materially.
- **Ray Serve wins**: Meets or exceeds Dynamo metrics or is materially simpler to run.
- **Run both**: Split workloads by routing hints if results are mixed.

---

## 9) Artifacts to Produce

- Benchmark results JSON
- Dashboard screenshots (latency + throughput)
- Deployment config snapshots for both runtimes
- Final decision memo

---

## 10) Next Actions

- Select 1–2 production-like models to test
- Confirm GPU class and node pool sizes
- Run the benchmark harness (`benchmarks/inference-runtime-poc/`)
