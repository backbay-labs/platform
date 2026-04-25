variable "region" {
  type    = string
  default = "us-ashburn-1"
}

variable "oci_config_profile" {
  type    = string
  default = "DEFAULT"
}

variable "cluster_id" {
  type        = string
  description = "OCID of the OKE cluster (output cluster_id from the cluster env)."
}

variable "git_repo_url" {
  type        = string
  description = "Git repository URL Argo CD should sync from."
  default     = "https://github.com/backbay-labs/platform.git"
}

variable "git_target_revision" {
  type    = string
  default = "main"
}

variable "gitops_path" {
  type        = string
  description = "Repo path for the root app-of-apps kustomization."
  default     = "infra/gitops/clusters/dev/us-ashburn-1/platform-dev"
}

variable "repo_basic_auth" {
  type = object({
    username = string
    password = string
  })
  description = "Basic auth for git_repo_url (e.g., GitHub PAT). Set username='x-access-token', password=<PAT>."
  default     = null
  sensitive   = true
}

variable "repo_basic_auth_revision" {
  type        = number
  description = "Bump to force credential rotation."
  default     = 1
}

variable "root_app_name" {
  type    = string
  default = "root"
}

variable "argocd_namespace" {
  type    = string
  default = "argocd"
}

variable "argocd_chart_version" {
  type    = string
  default = "6.7.14"
}

variable "argocd_server_service_type" {
  type        = string
  description = "Service type for argocd-server. LoadBalancer provisions an OCI Network Load Balancer (~$18/mo); ClusterIP requires port-forward."
  default     = "ClusterIP"
}
