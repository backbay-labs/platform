module "argocd" {
  source = "../../../../../modules/argocd-bootstrap"

  git_repo_url        = var.git_repo_url
  git_target_revision = var.git_target_revision
  gitops_path         = var.gitops_path

  repo_basic_auth          = var.repo_basic_auth
  repo_basic_auth_revision = var.repo_basic_auth_revision

  root_app_name = var.root_app_name

  argocd_namespace           = var.argocd_namespace
  argocd_chart_version       = var.argocd_chart_version
  argocd_server_service_type = var.argocd_server_service_type
}
