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

### Bootstrap keys (dev)

The checkpointer and witness require Ed25519 seeds stored as Kubernetes Secrets.

```bash
infra/scripts/aegisnet_bootstrap_keys.sh
```

## What’s missing (needs code)

The AegisNet docs describe additional Plane B services that are not yet implemented as k8s-ready services in this repo:

- **Checkpoint operator** (RFC6962-style Merkle log over `aegis.spine.envelope.*.v1`)
- **Witness signer / witness quorum**
- **Proof API** (inclusion + consistency proofs)

Suggested next services to add under `apps/aegis/services/`:

- `spine-checkpointer/` (subscribe to JetStream → append Merkle tree → publish checkpoints)
- `spine-witness/` (sign checkpoints + publish witness statements)
- `spine-proofs-api/` (serve proofs for auditors/clients)

Relevant specs:

- `docs/specs/cyntra-aegisnet-range-cluster.md`
- `docs/specs/cyntra-aegis-spine.md`
- `docs/specs/cyntra-aegis-trust-infrastructure.md`
