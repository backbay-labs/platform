# Deprecated

This was an initial scaffold. The repo now uses a modular layout:

- Terraform modules + environments: `infra/terraform/`
- Argo CD apps + per-cluster overlays: `infra/gitops/`

Start here:

- `infra/README.md`
- Example dev cluster env: `infra/terraform/envs/dev/us-east-1/platform-dev/`
