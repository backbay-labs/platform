# glia-dev (dev/us-east-1)

## Deploy order

1) EKS cluster:

```bash
cd infra/terraform/envs/dev/us-east-1/glia-dev/cluster
terraform init
terraform apply
aws eks update-kubeconfig --region us-east-1 --name glia-dev
kubectl get nodes -o wide
```

2) Container registry (ECR) + GitHub Actions push role (OIDC):

```bash
cd infra/terraform/envs/dev/us-east-1/glia-dev/registry
terraform init
terraform apply
```

3) Argo CD bootstrap (root app-of-apps):

```bash
cd infra/terraform/envs/dev/us-east-1/glia-dev/gitops
terraform init
terraform apply -var="git_repo_url=$(git remote get-url origin)" -var="git_target_revision=main"
kubectl -n argocd get svc argocd-server
kubectl -n argocd get applications
```

## Common issues

- If the root app shows `app path does not exist`, the repo/branch you pointed Argo at does not include `infra/gitops/clusters/dev/us-east-1/glia-dev` yet.
- If the repo is private, add an Argo CD repo secret in `argocd` (label `argocd.argoproj.io/secret-type=repository`).

## Quotas + alerts

- Quota sanity check: `infra/scripts/check_aws_quotas.sh us-east-1`
- Infra alerts: `cluster` env creates an SNS topic wired to Auto Scaling launch failures (quota/capacity). Add emails via `alert_email_subscriptions` and re-apply `cluster/` (email confirmation required).
