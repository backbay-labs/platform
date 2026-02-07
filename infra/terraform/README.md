# Terraform Environments

Terraform is split into:

- `infra/terraform/modules/*` reusable building blocks
- `infra/terraform/envs/*` the only directories you `terraform apply`

## Example: bring up a dev cluster + Argo CD (AWS)

Provision EKS:

```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/cluster
terraform init
terraform apply

aws eks update-kubeconfig --region us-east-1 --name platform-dev
kubectl get nodes -o wide
```

Create the ECR repo + GitHub Actions OIDC role (for pushing images):

```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/registry
terraform init
terraform apply
```

Bootstrap Argo CD + root app-of-apps:

```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/gitops
terraform init
terraform apply \
  -var="git_repo_url=$(git remote get-url origin)" \
  -var="git_target_revision=main"

kubectl -n argocd get svc argocd-server
kubectl -n argocd get applications
```

### Notes (private repos + monorepos)

- If `git_repo_url` is a private repo, Argo CD needs repo credentials. The quick/manual option is a secret in `argocd`:
  - `kubectl -n argocd create secret generic repo-credentials --from-literal=url=... --from-literal=username=x-access-token --from-literal=password=...`
  - `kubectl -n argocd label secret repo-credentials argocd.argoproj.io/secret-type=repository`
- Terraform can also create the repo secret via `repo_basic_auth` in the `gitops/` env; bump `repo_basic_auth_revision` when rotating credentials.
- If the repo you point at does **not** contain `infra/gitops/clusters/<env>/<region>/<cluster>`, the root app will stay in `ComparisonError` (`app path does not exist`). Commit/push your `infra/gitops` changes first (or point at a branch that has them).
- This Argo CD bootstrap currently sets repo-server `--allow-oob-symlinks` and disables git submodules to make monorepos work. Prefer a dedicated GitOps repo long-term.

## Adding a new cluster

Copy the example env folder and change defaults:

```
infra/terraform/envs/<env>/<region>/<cluster>/
```

Then set the GitOps root path (`gitops_path`) to the matching folder in `infra/gitops/clusters/...`.

## Teardown (destroy cluster)

Destroy in **reverse order** (gitops -> cluster). Keep registry unless you want to lose images.

```bash
# 1. Destroy ArgoCD (cleans up managed workloads)
cd infra/terraform/envs/dev/us-east-1/platform-dev/gitops
terraform destroy -var="git_repo_url=$(git remote get-url origin)" -var="git_target_revision=main"

# 2. Destroy EKS cluster
cd ../cluster
terraform destroy
```

See `infra/terraform/envs/dev/us-east-1/platform-dev/README.md` for cost breakdown.

## Quota + alerts

- Quick quota check: `infra/scripts/check_aws_quotas.sh us-east-1`
- Infra alerts (Auto Scaling launch failures) are wired to an SNS topic output from the cluster env. Add email subscribers by setting `alert_email_subscriptions` in `infra/terraform/envs/dev/us-east-1/platform-dev/cluster` and re-applying.
