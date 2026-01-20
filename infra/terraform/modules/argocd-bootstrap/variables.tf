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
  description = "Repo path for the app-of-apps kustomization."
}

variable "repo_basic_auth" {
  type = object({
    username = string
    password = string
  })
  description = "Optional basic auth for accessing git_repo_url (e.g., GitHub PAT as password)."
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

variable "argocd_apps_chart_version" {
  type        = string
  description = "argocd-apps Helm chart version (used to create the root Application)."
  default     = "2.0.4"
}

variable "argocd_server_service_type" {
  type        = string
  description = "Kubernetes Service type for argocd-server (LoadBalancer|ClusterIP|NodePort)."
  default     = "LoadBalancer"
}
