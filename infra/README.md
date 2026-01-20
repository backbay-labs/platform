# Infra Layout (Option B: modules + envs, apps + clusters)

This repo’s infra is organized to keep **platform building blocks** reusable while making
each **environment/cluster** explicit and easy to operate.

## Terraform

```
infra/terraform/
  modules/                 # reusable building blocks
    aws-eks-cluster/        # VPC + EKS + CPU/GPU nodegroups
    argocd-bootstrap/       # install Argo CD + create root app-of-apps
  envs/                    # “live” environments (what you apply)
    <env>/<region>/<cluster>/
      cluster/              # calls aws-eks-cluster
      gitops/               # calls argocd-bootstrap
```

## GitOps (Argo CD)

```
infra/gitops/
  apps/
    platform/               # cluster add-ons (kuberay, spire, nats, gpu plugin)
    workloads/              # workload Applications (ray-verl, etc)
  workloads/                # k8s manifests referenced by workload Applications
    ray-verl/
  clusters/
    <env>/<region>/<cluster>/  # app-of-apps kustomization selecting apps for that cluster
```

### Why this split?

- **Modules**: reusable, composable, versionable.
- **Envs**: one folder = one apply target (clear blast radius).
- **Apps**: reusable Argo Application definitions.
- **Clusters**: the “what runs here” selection layer (app-of-apps).

## Ops scripts

```
infra/scripts/
  check_aws_quotas.sh       # quick EC2 quota sanity checks (Standard + GPU)
```

## Runbooks

- Day-2 ops (connectivity, Argo, Ray, quotas): `infra/ops/README.md`
