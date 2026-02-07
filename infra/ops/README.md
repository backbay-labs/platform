# Ops: EKS + Argo CD + Ray + AegisNet

This is the day-2 runbook for the AWS EKS clusters managed under `infra/`.

## Prereqs (local)

- `aws` authenticated to the target account/role
- `kubectl`
- `terraform` (for infra changes)

Optional:
- `argocd` CLI (nice-to-have)

## Connect to a cluster

Example: `platform-dev` in `us-east-1`

```bash
aws eks update-kubeconfig --region us-east-1 --name platform-dev
kubectl config current-context
kubectl get nodes -o wide
```

## Argo CD (GitOps)

### Access the UI/API

```bash
kubectl -n argocd get svc argocd-server -o wide
```

If you don’t want a public LoadBalancer, port-forward instead:

```bash
kubectl -n argocd port-forward svc/argocd-server 8080:443
```

### Get initial admin password

```bash
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d && echo
```

### List apps / force refresh

```bash
kubectl -n argocd get applications
kubectl -n argocd patch application root --type merge -p '{"metadata":{"annotations":{"argocd.argoproj.io/refresh":"hard"}}}'
```

### Private repo auth (GitHub)

Argo CD needs credentials to fetch private repos. Two supported options:

1) **Manual secret** (quick):

```bash
kubectl -n argocd create secret generic repo-credentials \
  --from-literal=url="https://github.com/<org>/<repo>.git" \
  --from-literal=username="x-access-token" \
  --from-literal=password="<github_pat>" \
  --type=Opaque
kubectl -n argocd label secret repo-credentials argocd.argoproj.io/secret-type=repository
```

2) **Terraform** (repeatable): set `repo_basic_auth` in `infra/terraform/envs/*/*/*/gitops/`.
If you rotate the PAT, bump `repo_basic_auth_revision` to force an update.

### Root app stuck in `ComparisonError`

Common causes:

- `app path does not exist`: the `git_target_revision` Argo is tracking does not include the folder in `spec.source.path` (commit/push or point to the right branch).
- `authentication required`: missing repo credentials.

## Ray (KubeRay)

### Check operator + clusters

```bash
kubectl -n ray-system get pods
kubectl -n ray get rayclusters.ray.io
kubectl -n ray get pods -o wide
```

### Ray dashboard (port-forward)

```bash
kubectl -n ray port-forward svc/verl-ray-head-svc 8265:8265
```

Then open `http://localhost:8265`.

### Scaling (CPU/GPU)

- Ray config lives under `infra/gitops/workloads/` and is applied via Argo CD.
- CPU-only clusters should keep GPU workers at `replicas: 0` until GPU quotas are approved and GPU nodes exist.

## AegisNet primitives

Currently deployed “Plane B” building blocks:

- NATS + JetStream (`aegisnet` namespace)
- SPIRE (workload identity; `spire-system` namespace)

```bash
kubectl -n aegisnet get pods
kubectl -n spire-system get pods
```

### Smoke test

```bash
infra/scripts/aegisnet_smoketest.sh
```

### AegisNet services + E2E smoke test

#### Images (ECR)

AegisNet runs from AWS ECR:

- `419659069643.dkr.ecr.us-east-1.amazonaws.com/aegisnet:sha-…`

The `sha-…` tags are pushed by GitHub Actions (`.github/workflows/aegisnet-image.yml`).

For EKS on EC2 node groups, **image pulls use the node IAM role** (not pod identity/IRSA).
If you see `ImagePullBackOff` for ECR, check:

- ECR repo exists (Terraform env: `infra/terraform/envs/dev/us-east-1/platform-dev/registry/`)
- the referenced `sha-…` tag has been pushed by CI
- nodes can reach ECR (NAT/VPC endpoints) and have `AmazonEC2ContainerRegistryReadOnly`

Bootstrap dev keys (required for checkpointer + witness):

```bash
infra/scripts/aegisnet_bootstrap_keys.sh
```

Run the end-to-end smoke test (publish → checkpoint → proof verify):

```bash
infra/scripts/aegisnet_smoketest_v2.sh
```

## Quotas + capacity (AWS)

### Quick quota check

```bash
infra/scripts/check_aws_quotas.sh us-east-1
```

If the GPU quota is still `0`, GPU node groups cannot scale until AWS approves the EC2 quota increase.

### Infra alerts (quota/capacity symptoms)

The cluster Terraform env installs an EventBridge rule for Auto Scaling launch failures and sends them to an SNS topic.

To add email alerts:

- Set `alert_email_subscriptions` in `infra/terraform/envs/<env>/<region>/<cluster>/cluster/`
- `terraform apply`
- Confirm the email subscription (AWS sends a confirmation email)

## Where to change things

- EKS/VPC/node groups: `infra/terraform/envs/<env>/<region>/<cluster>/cluster/`
- Argo CD bootstrap/root app: `infra/terraform/envs/<env>/<region>/<cluster>/gitops/`
- What runs in a cluster (app-of-apps): `infra/gitops/clusters/<env>/<region>/<cluster>/kustomization.yaml`
- Platform addons: `infra/gitops/apps/platform/`
- Workloads: `infra/gitops/apps/workloads/` + `infra/gitops/workloads/`

## Monitoring + alerts

The dev cluster installs `kube-prometheus-stack` in the `monitoring` namespace via Argo CD.

### Prometheus Operator CRDs

We **do not** let Argo/Helm apply Prometheus Operator CRDs because client-side apply adds a
huge `kubectl.kubernetes.io/last-applied-configuration` annotation and can trip the 256KiB
Kubernetes annotation limit.

If you see errors like:
- `metadata.annotations: Too long`
- `no matches for kind "Prometheus" in version "monitoring.coreos.com/v1"`

Install/upgrade the CRDs once with server-side apply:

```bash
infra/scripts/monitoring_install_prom_operator_crds.sh
kubectl -n argocd annotate application root argocd.argoproj.io/refresh=hard --overwrite
```

```bash
kubectl -n monitoring get pods
kubectl -n monitoring get svc
```

Port-forward Grafana (service name depends on Helm release; list services first):

```bash
kubectl -n monitoring get svc | rg grafana
kubectl -n monitoring port-forward svc/<grafana-service> 3000:80
```

### AegisNet alerts

Alert rules + a synthetic SPIRE issuance probe live in:

- `apps/aegis/services/aegisnet/observability/prometheusrule.yaml`
- `apps/aegis/services/aegisnet/observability/cronjob-spire-probe.yaml`
