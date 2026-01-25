# AegisNet (Plane B) on Kubernetes

This is the starting point for running **AegisNet Plane B** primitives on k8s:

- **NATS + JetStream** as the regional backbone / replayable stream bus
- **SPIFFE/SPIRE** for workload identity (mTLS, rotation, trust domain)

Today, the deployable pieces are wired into the EKS GitOps scaffold:

- NATS JetStream: `infra/gitops/apps/platform/nats-jetstream.yaml`
- SPIRE: `infra/gitops/apps/platform/spire.yaml`

## Smoke test

Run the reproducible k8s smoke test:

- `apps/aegis/services/aegisnet/smoketest/README.md`
- `apps/aegis/services/aegisnet/smoketest-v2/README.md` (end-to-end)

## Services (MVP)

These are the minimal Plane‑B services needed to make the Spine log verifiable in-cluster:

- `apps/aegis/services/aegisnet/checkpointer/` (build Merkle roots + publish checkpoints)
- `apps/aegis/services/aegisnet/witness/` (co-sign checkpoint statements)
- `apps/aegis/services/aegisnet/proofs-api/` (serve inclusion proofs)
- `apps/aegis/services/aegisnet/observability/` (alerts + synthetic SPIRE probe)
- `apps/aegis/services/aegisnet/model-registry/` (Aegis‑verified model registry)

## Code

The services and CLI are implemented in Rust under:

- `crates/aegisnet/`
  - `aegisnet-checkpointer`
  - `aegisnet-witness`
  - `aegisnet-proofs-api`
  - `aegisnet-model-registry`
  - `aegisctl` (publish / verify / e2e)

## Images

Kubernetes deploys use AWS ECR images pinned to immutable tags:

- `419659069643.dkr.ecr.us-east-1.amazonaws.com/aegisnet:sha-…`
  - `sha-…` is the 7‑char Git commit hash built by `.github/workflows/aegisnet-image.yml`

### Bootstrap keys (dev)

The checkpointer and witness require Ed25519 seeds stored as Kubernetes Secrets.

```bash
infra/scripts/aegisnet_bootstrap_keys.sh
```

## Next hardening

MVP is intentionally minimal; good follow-ups once the loop is stable:

- witness quorum policy + key rotation
- consistency proofs between successive checkpoints
- consume envelopes from a JetStream stream (not direct subscribe) for stronger replay semantics
- enforce subject allowlists / ACLs (publish/subscribe) and bind to SPIFFE IDs
- persist leaf index + checkpoints to durable storage (S3/RDS) for recovery

Relevant specs:

- `docs/specs/cyntra-aegisnet-range-cluster.md`
- `docs/specs/cyntra-aegis-spine.md`
- `docs/specs/cyntra-aegis-trust-infrastructure.md`
