# Aegis Inference Broker (v0.1)

**Status:** Draft  
**Audience:** infra, platform, marketplace  
**Scope:** Runtime-agnostic gateway that routes to Ray Serve or Dynamo using Aegis-verified registry data.

---

## 1) Goals

- OpenAI-compatible request surface
- Route by **verified** model metadata
- Multi-tenant aware, with per-tenant overrides
- Dual-stack backend support with health-based fallback

---

## 2) Inputs

- `model` (required)
- `tenant_id` (from JWT claims or `x-tenant-id`)
- Optional routing hints from request headers (SLO, region)

---

## 3) Decision Flow

1. Authenticate tenant at the edge (OIDC/JWT).
2. Fetch model metadata from the Aegis model registry.
3. Verify model is Aegis-approved and not revoked.
4. Build candidate backend list from `backend_support`.
5. Apply policy overrides (tenant/model/canary).
6. Enforce constraints from `routing_hints` (GPU class, region).
7. Select backend, fallback on health failure.

---

## 4) Policy Config

Policy is a static config layered over registry data.

- Defaults (preferred backend, fallback order)
- Per-tenant overrides
- Per-model overrides
- Canary weights for progressive rollout

Example config lives at:
`infra/ops/inference-runtime-poc/broker-policy.example.yaml`

---

## 5) Failure Modes

- Model missing or unverified → 404
- No backend matches constraints → 503 with retry-after
- Backend unhealthy → failover to next candidate

---

## 6) Observability

- Per-request routing decision log (model, tenant, backend, reason)
- Metrics: latency, error rate, backend selection rate, fallback rate
