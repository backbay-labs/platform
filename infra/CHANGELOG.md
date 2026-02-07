# Infrastructure Changelog

All notable infrastructure changes are documented here.

## [2026-01-24] - platform-dev cluster teardown

### Destroyed
- **EKS cluster** `platform-dev` (us-east-1)
  - Kubernetes 1.29 control plane
  - CPU node group: 2x m6i.large (min=2, max=6)
  - GPU node group: g5.xlarge (min=0, max=2, desired=0)
- **VPC** `10.40.0.0/16`
  - 3 public subnets
  - 3 private subnets
  - NAT Gateway + Elastic IP
  - Internet Gateway
- **ArgoCD** (Helm release v2.10.7)
  - argocd namespace
  - Root app-of-apps pointing to `infra/gitops/clusters/dev/us-east-1/platform-dev`
- **CloudWatch** log group `/aws/eks/platform-dev/cluster`
- **KMS** key for cluster encryption
- **SNS** topic `platform-dev-infra-alerts` + EventBridge rule
- **IAM** roles for cluster, node groups
- **Security groups** for cluster and nodes

### Retained
- **ECR repositories** (5 repos in `registry/` stack)
  - aegisnet
  - backbay-bff
  - backbay-play-session-gateway
  - backbay-openrct2-adapter
  - backbay-bbdoom-adapter
- **GitHub OIDC role** for CI image pushes

### Cost savings
| Resource | Monthly |
|----------|---------|
| EKS control plane | $72 |
| NAT Gateway | $32 |
| EC2 nodes (2x m6i.large) | $140 |
| **Total** | **~$244/month** |

### Reason
Cost reduction - cluster not actively needed.

### To recreate
```bash
cd infra/terraform/envs/dev/us-east-1/platform-dev/cluster
terraform init && terraform apply

cd ../gitops
terraform apply -var="git_repo_url=$(git remote get-url origin)" -var="git_target_revision=main"
```

---

## [2026-01-20] - Initial platform-dev cluster

### Added
- EKS cluster `platform-dev` with CPU/GPU node groups
- VPC with public/private subnets, single NAT gateway
- ArgoCD bootstrap with app-of-apps pattern
- ECR repositories for container images
- GitHub Actions OIDC for image push
- Auto Scaling failure alerts (SNS + EventBridge)
