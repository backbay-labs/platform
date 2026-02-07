variable "region" {
  type        = string
  description = "AWS region containing the EKS cluster."
  default     = "us-east-1"
}

variable "cluster_name" {
  type        = string
  description = "EKS cluster name."
  default     = "platform-dev"
}

variable "git_repo_url" {
  type        = string
  description = "Git repository URL Argo CD should sync from (HTTPS or SSH)."
}

variable "git_target_revision" {
  type        = string
  description = "Git revision Argo CD should track (branch, tag, or commit)."
  default     = "main"
}

variable "gitops_path" {
  type        = string
  description = "Repo path for the root app-of-apps kustomization."
  default     = "infra/gitops/clusters/dev/us-east-1/platform-dev"
}

variable "repo_basic_auth" {
  type = object({
    username = string
    password = string
  })
  description = "Optional basic auth for accessing git_repo_url (e.g., GitHub PAT)."
  default     = null
  sensitive   = true
}

variable "repo_basic_auth_revision" {
  type        = number
  description = "Bump this number to force rotation of repo_basic_auth credentials."
  default     = 1
}

variable "root_app_name" {
  type        = string
  description = "Name of the root Argo CD Application."
  default     = "root"
}

variable "argocd_namespace" {
  type        = string
  description = "Namespace to install Argo CD into."
  default     = "argocd"
}

variable "argocd_chart_version" {
  type        = string
  description = "Argo CD Helm chart version."
  default     = "6.7.14"
}

variable "argocd_server_service_type" {
  type        = string
  description = "Kubernetes Service type for argocd-server (LoadBalancer|ClusterIP|NodePort)."
  default     = "LoadBalancer"
}
