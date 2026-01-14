# GPU Pool and ML Dependency Execution (Cockpit Share)

## Summary

Cyntra needs a scalable way to run ML-heavy steps (fab critics, mesh/material
generation, ComfyUI, video/vision models) without requiring every workstation to
install GPU dependencies. This spec proposes a GPU pool shared across cockpits,
with quota-based scheduling, image profiles for ML dependencies, and a new
provider that routes GPU-required work to pooled GPU workers.

Primary outcome: any manifest that requests GPU or a named ML profile is routed
to a pooled GPU worker, with cockpit-level fair share, while preserving Cyntra
run artifacts, receipts, and policy telemetry.

## Goals

- Provide scalable GPU execution for ML dependencies (torch, CLIP, ComfyUI).
- Allocate GPU capacity by cockpit with fair-share and hard quotas.
- Keep existing routing and manifest patterns (ExecutionCapabilities, prefer_gpu).
- Preserve run artifacts, ledger events, and receipts across GPU execution.
- Support multiple GPU backends (Modal, RunPod, Ray cluster, local).

## Non-goals

- Replacing existing provider architecture (local, modal, ray).
- Building a full Kubernetes scheduler.
- Requiring GPU for all fab steps (CPU is still valid for many stages).
- Tight coupling to a single GPU vendor or host.

## Constraints and Current State

- Providers already declare capabilities in `cyntra.providers.capabilities`.
- Routing is done by `cyntra.providers.router.ProviderRouter`.
- ML workloads exist in fab critics and material/mesh generation.
- RunPod tooling exists for GPU pods (`cyntra.fab.runpod_manager`,
  `cyntra.mcp.runpod_tools`).
- Modal provider supports GPU and custom images.
- Cockpit config exists but has no resource allocation fields yet.
- We need to plug in new GPU backends based on user integration
  (RunPod, Akash, Ray, Dagster, custom VM/API).

## Design Options (Explored)

### Option A: GPU Pool Provider + Central Pool Manager
Pros:
- Clear separation between control plane (pool manager) and data plane (workers).
- Cockpit quota and fairness can be enforced in one place.
- Multi-backend support is straightforward (Modal/RunPod/Ray).
Cons:
- Requires new service and API for leases.

### Option B: Direct Provider Routing Only (Modal/RunPod)
Pros:
- Minimal new infrastructure.
- Reuses existing providers.
Cons:
- No cockpit-level quotas or fair share.
- Hard to prewarm ML dependencies and reuse caches.

### Option C: ML Microservices (Critics-as-a-Service)
Pros:
- Very fast for repeated ML steps, strong cache reuse.
- Simplifies job execution to HTTP calls.
Cons:
- Less general; not suitable for arbitrary GPU tasks.

## Final Design (Synthesized)

Adopt Option A as the backbone, and allow Option C as an optimization later.
The kernel routes GPU-required steps to a new `gpu-pool` provider. The provider
requests a GPU lease from a pool manager, selects an ML dependency profile, and
executes the job on a GPU worker. Cockpits receive quota-based fair share.

```
Cockpit -> Kernel -> ProviderRouter -> gpu-pool provider
                              |           |
                              |           -> GPU Pool Manager (leases)
                              |                |
                              |                -> GPU Worker (pod/node)
                              |
                              -> local/modal/ray (non-GPU or fallback)
```

## Architecture

### 1) GPU Pool Manager (control plane)

Responsibilities:
- Track GPU inventory by backend (Modal, RunPod, Ray, local).
- Enforce cockpit quotas (max concurrent, GPU-hours).
- Allocate and revoke GPU leases.
- Expose metrics (utilization, queue time, failures).
- Select a backend dynamically based on available integrations and policy.

Suggested API (internal or service):
- `POST /gpu/leases` -> allocate lease by cockpit + profile
- `POST /gpu/leases/{id}/release` -> free lease
- `POST /gpu/leases/{id}/heartbeat` -> extend/refresh lease TTL
- `POST /gpu/leases/{id}/fail` -> mark worker failure + trigger cleanup
- `GET /gpu/pools` -> capacity + usage
- `GET /gpu/leases` -> active leases
- `GET /gpu/backends` -> enabled backends + health
- `GET /gpu/profiles` -> ML profile registry

Lease fields:
- lease_id, cockpit_id, profile_id, gpu_type, gpu_count
- expires_at, started_at, worker_id, backend
- metadata: run_id, manifest_id

Lease request (example):
```
POST /gpu/leases
{
  "cockpit_id": "fab-studio",
  "profile_id": "fab-critics",
  "gpu_type": "A10G",
  "gpu_count": 1,
  "backend_hint": "runpod",
  "ttl_seconds": 3600,
  "priority": 5,
  "metadata": { "run_id": "run_123", "manifest_id": "man_456" }
}
```

Lease response (example):
```
{
  "lease_id": "lease_abc",
  "state": "ready",
  "backend": "runpod",
  "worker": {
    "id": "worker_123",
    "endpoint": "ssh://...",
    "artifacts_uri": "s3://..."
  },
  "expires_at": "2025-02-01T00:00:00Z"
}
```

Lease lifecycle (state machine):
```
requested -> queued -> provisioning -> ready -> running -> completed
                   |             |          |
                   |             |          +-> failed
                   |             +-> failed
                   +-> cancelled

ready/running can also -> expired (TTL) or cancelled (user).
completed is terminal; failed/cancelled/expired trigger cleanup.
```

### 2) GPU Pool Provider (kernel provider)

New provider: `cyntra.providers.gpu_pool.provider.GPUPoolProvider`.

Behavior:
- Receives a manifest with `requirements.gpu=True` or `runtime.ml_profile`.
- Requests a lease from GPU Pool Manager.
- Stages inputs (repo/workcell, assets, model weights) to the worker.
- Executes the manifest entrypoint or toolchain command in a GPU container.
- Streams logs and returns artifacts to the run directory.
- Releases the lease on completion.

### 3) GPU Worker (data plane)

GPU worker is a pod/VM running a lightweight "runner" agent:
- Accepts a JobSpec (command, image, env vars, mounts).
- Runs inside an isolated container with GPU access.
- Writes outputs to an artifact store (or streams back).
- Supports per-profile caches (model weights, CLIP models, ComfyUI checkpoints).

Workers can be backed by any registered backend adapter:
- RunPod pods (existing RunPodManager).
- Akash leases (new adapter).
- Modal jobs (image-based; no long-running worker, but API wrapper).
- Ray cluster workers (on-prem or shared clusters).
- Dagster/Argo/etc. (job-based backends; API wrapper).
- Custom VM/API integrations (user-provided adapter).

### 4) ML Dependency Profiles

Add a profile registry for GPU images and dependency sets.
Profiles map to container images plus GPU requirements.

Example (`config/ml_profiles.yaml`):
```
profiles:
  fab-critics:
    image: ghcr.io/glia-fab/fab-critics:2025.02
    gpu_types: ["A10G", "A100", "H100"]
    gpu_count: 1
    vram_gb: 16
    caches:
      - /cache/torch
      - /cache/hf
  comfyui:
    image: ghcr.io/glia-fab/comfyui:2025.02
    gpu_types: ["A10G", "A100", "H100"]
    gpu_count: 1
    vram_gb: 24
```

Manifests select profiles via `runtime.ml_profile` (new field) or explicit
`runtime.image` (existing field). Profiles are backend-agnostic; the
backend adapter maps profiles to its own image/volume formats.

### 5) Backend Adapter Registry (pluggable integrations)

Define a backend adapter interface in the pool manager:

```
adapter:
  id: runpod
  capabilities: [gpu, volumes, spot]
  methods:
    - list_capacity()
    - request_worker(profile, gpu_type, gpu_count, ttl)
    - release_worker(worker_id)
    - health_check(worker_id)
```

Adapters are loaded based on user integrations (config + secrets).
If an adapter is missing or unhealthy, it is excluded from scheduling.

#### Akash adapter (config schema + credentials)

Akash integration needs wallet credentials plus deployment placement hints.
The adapter should support either SDK or `akash` CLI underneath.

Example config:
```
gpu_pool:
  backends:
    akash:
      enabled: true
      priority: 2
      chain_id: "akashnet-2"
      rpc_endpoint: "https://rpc.akashnet.net:443"
      grpc_endpoint: "https://grpc.akashnet.net:443"
      key_source: "env"            # env|file|keychain
      key_name: "cyntra-gpu"       # local wallet key name (if using CLI)
      key_path: "/secrets/akash.key"  # optional key file
      wallet_address: "akash1..."
      deployment:
        region: "us-west"
        provider: ""               # optional provider pin
        max_price_uakt: 150000     # price cap per block
        min_vram_gb: 16
        gpu_vendor: "nvidia"
        cpu_cores: 8
        memory_gb: 32
        storage_gb: 100
        ttl_seconds: 7200
      image_registry:
        default: "ghcr.io/glia-fab/fab-critics:2025.02"
      ssh:
        public_key_path: "/secrets/akash.pub"
```

Required credentials (one of):
- `key_name` + local keyring (CLI auth)
- `key_path` (encrypted key file)
- `wallet_mnemonic_env` (env var with mnemonic, least preferred)

Adapter interface expectations:
- `list_capacity()` -> available GPU SKUs + pricing
- `request_worker(profile, gpu_type, gpu_count, ttl)` -> lease + worker endpoint
- `release_worker(worker_id)` -> terminate lease/close deployment
- `health_check(worker_id)` -> liveness + GPU metrics
- `estimate_cost(profile, ttl)` -> optional cost preview

### 6) Cockpit GPU Share

Extend cockpit config with resource allocation:

```
resources:
  gpu_pool: fab-default
  gpu_share: 0.2          # proportional fair share
  max_concurrent: 2
  max_gpu_hours_per_day: 8
  priority: 5             # higher wins in contention
  gpu_backends: ["runpod", "akash"]   # allowed backends for this cockpit
  gpu_backend_policy: "cheapest"      # cheapest|fastest|balanced|pinned
```

Pool manager enforces the allocation when granting leases.

### 7) Scheduling and Fair Share

Suggested policy:
- Weighted fair queuing by cockpit.
- Hard caps by `max_concurrent` and `max_gpu_hours_per_day`.
- Idle capacity can be borrowed by others.
- Queue timeouts return a structured failure that the router can retry
  or fall back to CPU (if allowed).
- Backend selection policy order:
  1) Cockpit pin (if provided and healthy)
  2) Cockpit allowlist (if provided)
  3) Global backend priority list
  4) Cost/latency heuristics (cheapest or fastest)

### 8) Artifact and Run Directory Flow

1) Provider creates `.cyntra/runs/<run_id>` locally.
2) Stages required inputs to GPU worker.
3) Worker writes outputs to artifact store and returns manifest of outputs.
4) Provider merges outputs into local run dir and writes receipts.

## Data Model Updates

### Manifest (runtime)

Add optional fields:
- `runtime.ml_profile: str` (links to ML profile registry)
- `requirements.gpu: bool` (already supported in ExecutionCapabilities)
- `requirements.gpu_types: list[str]` (already supported)
- `runtime.gpu_backend_hint: str` (optional pin, overrides routing if allowed)

### Cockpit schema

Add `resources` block (see example above) to `cockpit.yaml`.

### Kernel config

Add `gpu_pool` section to `.cyntra/config.yaml`:
```
gpu_pool:
  manager_url: http://localhost:7332
  backends:
    runpod: { enabled: true, priority: 1 }
    akash: { enabled: true, priority: 2 }
    modal: { enabled: false, priority: 3 }
    ray: { enabled: false, priority: 4 }
  pools:
    - id: fab-default
      backends: ["runpod", "akash"]
      min_idle: 1
      max_size: 8
```

## Security and Policy

- All GPU executions emit ledger events (StepStarted/Completed).
- Aegis shields enforce network and filesystem policies.
- Pool manager records lease decisions for audit.
- Optional: GPU workers run with egress allowlists.

## Observability

Expose metrics:
- Pool utilization by backend and GPU type.
- Queue time, lease time, failure rate.
- Per-cockpit GPU hours and concurrency.
- Cache hit rate for ML profiles.

## Rollout Plan

Phase 0 (1-2 weeks):
- Add ml_profile field to manifest (schema + runtime).
- Add GPUPoolProvider skeleton and config plumbing.

Phase 1 (2-4 weeks):
- Implement pool manager with in-memory state.
- Integrate RunPod backend and basic lease API.
- Add Akash adapter scaffolding (lease create/release, capacity).
- Cockpit resource config + enforcement.

Phase 2 (4-6 weeks):
- Add Modal and Ray backends.
- Add backend selection policy and per-cockpit allowlists.
- Add cache mounts and image registry.
- UI panel for cockpit GPU usage.

Phase 3 (6-8 weeks):
- Introduce critics-as-a-service for the hottest ML paths.
- Add budget-aware scheduling (cost caps).

## Open Questions

- Which GPU backend is the first-class pool target (RunPod vs Modal)?
- Do we require pre-warmed workers for fab critics?
- How strict should GPU determinism be (seed-only vs strict env)?
- What is the acceptable queue timeout for cockpit workloads?
