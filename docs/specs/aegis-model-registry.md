# Aegis‑Verified Model Registry (v0.1)

**Status:** Draft  
**Audience:** infra, platform, agents, marketplace  
**Scope:** Single‑cluster MVP that scales to multi‑cluster federation without redesign.

---

## 1) Goals / Non‑Goals

### Goals
- **Global + decentralized** registry semantics with **local‑first performance**.
- **Aegis‑verified publishing**: only models backed by valid envelopes + proofs appear in catalog.
- **Multi‑tenant**: per‑tenant visibility, quotas, and routing hints.
- **Dual‑stack** serving support from day one (Ray Serve + Dynamo).
- **Eventual consistency** across regions/clusters.

### Non‑Goals (v0.1)
- Cross‑cloud active‑active DB writes without event log.
- Full Plane‑A public mesh federation.
- HSM key custody requirements.

---

## 2) Architecture (MVP)

```
Tenant Publish  →  Aegis Envelope → NATS JetStream (Plane B) → Registry Consumer
                       │                                   │
                       └─ Proofs API / Witness (AegisNet)   └─ Postgres (materialized view)
                                                                  │
Broker / UI / API  ←──────────── Registry HTTP API (read) ─────────┘
```

### Components
- **Registry API**: HTTP service for reads and limited admin writes.
- **Verifier**: validates envelope hash, signature, capability scope, and inclusion proof.
- **JetStream Consumer**: durable subscription to `aegis.spine.*` stream.
- **Postgres**: materialized registry view (local, fast).

---

## 3) Aegis Integration

### 3.1 Envelope type
Reuse existing `artifact_pointer` facts to avoid new fact kinds. Model releases are encoded as **artifact pointers** with an explicit `artifact_kind`.

**Subject**
- `aegis.spine.envelope.artifact_pointer.v1`

**Fact payload (extension)**
```json
{
  "schema": "aegis.spine.fact.artifact_pointer.v1",
  "fact_id": "ap_…",
  "artifact_kind": "model_release",
  "artifact_hash": "0x…",
  "locations": [
    {"kind": "oci", "uri": "oci://registry.example.com/models/mistral:2026-01-24", "region": "us-east-1", "priority": 10}
  ],
  "model_release": {
    "tenant_id": "tenant_123",
    "model_id": "mistral-7b-instruct",
    "version": "2026-01-24",
    "backend_support": ["ray", "dynamo"],
    "preferred_backend": "dynamo",
    "size_class": "L",
    "license": "apache-2.0",
    "tags": ["instruct", "general"],
    "routing_hints": {
      "min_gpu": "A100",
      "min_mem_gb": 80,
      "supports_kv_cache": true
    }
  },
  "issued_at": "2026-01-24T00:00:00Z"
}
```

### 3.2 Verification requirements
1. **CCJ hash** of envelope payload.  
2. **Ed25519 signature** validity.  
3. **Capability scope** (e.g., `facts:publish:artifact_pointer`).  
4. **Inclusion proof** from AegisNet checkpointer + witness.

**Proof channels**
- NATS request/reply: `aegis.spine.proof.inclusion.v1`  
- HTTP: AegisNet `proofs-api` (preferred in MVP)

---

## 4) Data Model (Postgres)

### Tables (minimal)
- `models`  
  - `(tenant_id, model_id)` (pk), `latest_version`, `latest_published_at`, `size_class`, `license`, `tags`
- `model_versions`  
  - `(tenant_id, model_id, version)` pk  
  - `artifact_refs`, `backend_support`, `preferred_backend`, `routing_hints`, `envelope_hash`, `published_at`
- `tenant_visibility`  
  - `(tenant_id, owner_tenant_id, model_id)` pk, `visibility` (`public|private|shared`)
  - `tenant_id` = viewer tenant, `owner_tenant_id` = model owner
- `registry_events`  
  - `envelope_hash` pk, `subject`, `payload`, `verified_at`

### Idempotency
All inserts keyed by `envelope_hash` to support replay safely.

### Note on migrations (v0.1)
Runtime schema creation is acceptable for the MVP, but **must** move to explicit migrations before multi‑cluster federation.

---

## 5) API (MVP)

### Read
- `GET /v1/models` (filters: `tenant_id`, `tag`, `backend`, `size_class`)
- `GET /v1/models/{model_id}` (optional `tenant_id` query; required if ambiguous)
- `GET /v1/models/{model_id}/versions` (optional `tenant_id` query; required if ambiguous)

### Admin / Ops
- `POST /v1/rebuild` (replay JetStream stream from offset)
- `GET /v1/health`

**Note:** No direct model creation via HTTP in v0.1; all publishes must be Aegis‑verified envelopes.

---

## 6) Multi‑Tenant Rules

- **Tenant auth:** OIDC/JWT at edge (Okta now, swap‑able later).
- **Tenant publish:** must submit envelope to NATS with valid capability token.
- **Tenant view:** governed by `tenant_visibility` or envelope metadata.
- **Model ID scope:** `model_id` is **unique per tenant**. Registry keys are `(tenant_id, model_id, version)`.

---

## 7) Routing Policy (Broker)

Broker uses registry metadata to route:
- `preferred_backend` (default)
- `backend_support` (feasibility check)
- `routing_hints` (SLO, GPU constraints)

Fallback:
1. If preferred backend unavailable → other supported backend.
2. If both unavailable → 503 with retry‑after.

---

## 8) Federation Plan (v0.2+)

- **Regional Plane B** remains private and fast.
- **Bridge only verified envelopes** via Aegis gateway (NATS ⇄ libp2p).
- Other clusters subscribe and materialize locally.
- Conflict resolution: `version` monotonic + `published_at` tie‑break.

---

## 9) GitOps Layout (suggested)

**Platform (existing)**
- `infra/gitops/apps/platform/nats-jetstream.yaml`
- `infra/gitops/apps/platform/spire.yaml`

**Workloads (new)**
- `infra/gitops/apps/workloads/aegis-model-registry.yaml`
- `infra/gitops/apps/workloads/inference-broker.yaml`
- `infra/gitops/apps/workloads/dynamo-frontend.yaml` (if not already)
- `infra/gitops/apps/workloads/ray-serve.yaml` (existing Ray app can be reused)

---

## 10) MVP Checklist

- Registry service (read API + JetStream consumer)
- Envelope verifier with proofs‑api integration
- Postgres schema migration
- Broker integration (routing via registry metadata)
- ArgoCD app definitions
