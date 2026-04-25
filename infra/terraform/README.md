# Terraform Environments

Terraform is split into:

- `infra/terraform/modules/*` reusable building blocks
- `infra/terraform/envs/*` the only directories you `terraform apply`

State lives in OCI Object Storage (S3-compat). Auth is provided via env vars
sourced from repo `.env`:

- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` — an OCI Customer Secret Key.
- `AWS_REQUEST_CHECKSUM_CALCULATION=when_required` and
  `AWS_RESPONSE_CHECKSUM_VALIDATION=when_required` — disables aws-sdk-go-v2's
  default CRC32 trailers, which OCI's S3 compat layer rejects.

```bash
set -a; source .env; set +a
```

## Bring up the dev cluster (OCI / us-ashburn-1)

Provision OKE + networking + IAM:

```bash
cd infra/terraform/envs/dev/us-ashburn-1/platform-dev/cluster
terraform init
terraform apply

oci ce cluster create-kubeconfig \
  --cluster-id "$(terraform output -raw cluster_id)" \
  --file $HOME/.kube/config \
  --region us-ashburn-1 \
  --token-version 2.0.0 \
  --kube-endpoint PUBLIC_ENDPOINT
kubectl get nodes -o wide
```

Bootstrap Argo CD + root app-of-apps:

```bash
cd ../gitops
terraform init
terraform apply

# Private repo? Argo CD needs repo credentials. Add the secret manually:
kubectl create secret generic repo-credentials -n argocd \
  --from-literal=url=https://github.com/<org>/<repo>.git \
  --from-literal=username=x-access-token \
  --from-literal=password=<GH_PAT>
kubectl label secret repo-credentials -n argocd \
  argocd.argoproj.io/secret-type=repository

kubectl -n argocd port-forward svc/argocd-server 8080:443
```

Initial admin password:

```bash
kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath='{.data.password}' | base64 -d; echo
```

## Adding a new cluster

Copy the example env folder and change defaults:

```
infra/terraform/envs/<env>/<region>/<cluster>/
```

Then create a matching GitOps overlay at:

```
infra/gitops/clusters/<env>/<region>/<cluster>/kustomization.yaml
```

referencing only the platform/workload apps that should run there.

## Teardown

Destroy in **reverse order** (gitops → cluster). The bucket holding tfstate
should normally be kept; remove it explicitly only when retiring an
environment.

```bash
cd infra/terraform/envs/dev/us-ashburn-1/platform-dev/gitops
terraform destroy

cd ../cluster
terraform destroy
```
