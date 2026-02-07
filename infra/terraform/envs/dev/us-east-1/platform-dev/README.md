# platform-dev (dev/us-east-1)

## Deploy order

1) EKS cluster:

```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/cluster
terraform init
terraform apply
aws eks update-kubeconfig --region us-east-1 --name platform-dev
kubectl get nodes -o wide
```

2) Container registry (ECR) + GitHub Actions push role (OIDC):

```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/registry
terraform init
terraform apply
```

3) Argo CD bootstrap (root app-of-apps):

```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/gitops
terraform init
terraform apply -var="git_repo_url=$(git remote get-url origin)" -var="git_target_revision=main"
kubectl -n argocd get svc argocd-server
kubectl -n argocd get applications
```

## Common issues

- If the root app shows `app path does not exist`, the repo/branch you pointed Argo at does not include `infra/gitops/clusters/dev/us-east-1/platform-dev` yet.
- If the repo is private, add an Argo CD repo secret in `argocd` (label `argocd.argoproj.io/secret-type=repository`).

## Teardown (destroy cluster)

Destroy in reverse order to avoid orphaned resources:

```bash
# 1. Destroy ArgoCD first (cleans up managed workloads)
cd infra/terraform/envs/dev/us-east-1/platform-dev/gitops
terraform init
terraform destroy -var="git_repo_url=$(git remote get-url origin)" -var="git_target_revision=main"

# 2. Destroy EKS cluster (VPC, nodes, NAT gateway, etc.)
cd ../cluster
terraform init
terraform destroy
```

**Keep the registry** - ECR repos are cheap (pay only for stored images). Deleting them loses image history.

### Cost breakdown (what you save by tearing down)

| Resource | Monthly Cost |
|----------|--------------|
| EKS control plane | ~$72 |
| NAT Gateway | ~$32 + data transfer |
| m6i.large nodes (2x) | ~$140 |
| GPU nodes (if scaled) | ~$150/node |
| **Total** | **~$244/month** (base) |

## Quotas + alerts

- Quota sanity check: `infra/scripts/check_aws_quotas.sh us-east-1`
- Infra alerts: `cluster` env creates an SNS topic wired to Auto Scaling launch failures (quota/capacity). Add emails via `alert_email_subscriptions` and re-apply `cluster/` (email confirmation required).

## Current status

**Cluster: DESTROYED** (2026-01-24)

The platform-dev cluster was torn down to reduce costs. Registry (ECR repos) remains intact. To recreate, follow the Deploy order above.
