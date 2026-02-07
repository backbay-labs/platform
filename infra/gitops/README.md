# GitOps (Argo CD)

This repo uses the **app-of-apps** pattern:

- A single **root Application** (created by Terraform) points at a cluster overlay in `infra/gitops/clusters/...`.
- That overlay creates one **Application per platform addon / workload** from `infra/gitops/apps/...`.

## Structure

```
infra/gitops/
  apps/
    platform/    # Argo Applications that install cluster add-ons (Helm charts, operators)
    workloads/   # Argo Applications for workloads (may reference manifests in ./workloads)
  workloads/     # K8s manifests referenced by workload Applications
  clusters/       # per-cluster “selection” overlays (root app targets one of these)
```

## Example cluster overlay

`infra/gitops/clusters/dev/us-east-1/platform-dev/kustomization.yaml` selects which apps run in that cluster.

Note: Argo CD is configured with `--load-restrictor LoadRestrictionsNone` so cluster overlays can
reference shared app definitions under `infra/gitops/apps/...`.

## Common gotchas

- **Root app path missing**: if Argo shows `app path does not exist`, the repo/branch you pointed Argo at does not include the `infra/gitops/clusters/...` overlay yet.
- **Private repo auth**: create a repository secret in `argocd` (label `argocd.argoproj.io/secret-type=repository`) or wire credentials via your secrets system.
