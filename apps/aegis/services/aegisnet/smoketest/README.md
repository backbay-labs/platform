# AegisNet Smoke Test (Kubernetes)

This smoke test validates the **currently-deployed AegisNet primitives**:

- **NATS + JetStream** (Plane B backbone)
- **SPIRE / SPIFFE** workload identity (Workload API via CSI socket)

It is designed to be:

- **Reproducible** (same manifests + pinned images)
- **Self-contained** (runs as Kubernetes Jobs)
- **Safe** (creates and deletes a temporary JetStream stream/consumer)

## Run (recommended)

From the repo root:

```bash
infra/scripts/aegisnet_smoketest.sh
```

This will:

1) Create/update the `aegisnet-smoketest` namespace
2) Run two Jobs:
   - `nats-jetstream-smoketest`
   - `spire-workloadapi-smoketest`
3) Print job logs

## Run (manual)

```bash
kubectl apply -k apps/aegis/services/aegisnet/smoketest
kubectl -n aegisnet-smoketest wait --for=condition=complete job/nats-jetstream-smoketest --timeout=300s
kubectl -n aegisnet-smoketest wait --for=condition=complete job/spire-workloadapi-smoketest --timeout=180s

kubectl -n aegisnet-smoketest logs job/nats-jetstream-smoketest
kubectl -n aegisnet-smoketest logs job/spire-workloadapi-smoketest
```

## What “pass” looks like

- NATS job prints `NATS JetStream smoke test OK`
- SPIRE job prints a `SPIFFE ID:` line similar to:
  - `spiffe://aegis.local/ns/aegisnet-smoketest/sa/aegisnet-smoketest`

## Cleanup

```bash
kubectl delete -k apps/aegis/services/aegisnet/smoketest
```
