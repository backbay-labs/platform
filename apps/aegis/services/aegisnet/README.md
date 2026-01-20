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
