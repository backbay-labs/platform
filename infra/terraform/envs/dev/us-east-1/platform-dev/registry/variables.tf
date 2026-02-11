variable "region" {
  type        = string
  description = "AWS region to deploy into."
  default     = "us-east-1"
}

variable "github_repo" {
  type        = string
  description = "GitHub repo in <owner>/<name> form allowed to push images."
  default     = "backbay-labs/platform"
}

variable "github_branch" {
  type        = string
  description = "Git branch allowed to push images."
  default     = "main"
}

variable "github_role_name" {
  type        = string
  description = "IAM role name for GitHub Actions to push to ECR."
  default     = "cyntra-github-actions-ecr"
}

variable "cluster_name" {
  type        = string
  description = "EKS cluster name that Helm smoke workflows should target."
  default     = "platform-dev"
}

variable "helm_github_repo" {
  type        = string
  description = "GitHub repo in <owner>/<name> form allowed to run Helm smoke workflows."
  default     = "backbay-labs/clawdstrike"
}

variable "helm_github_branch" {
  type        = string
  description = "Git branch allowed to assume the Helm smoke role for non-PR events."
  default     = "main"
}

variable "helm_github_role_name" {
  type        = string
  description = "IAM role name for GitHub Actions Helm smoke/resilience workflows."
  default     = "clawdstrike-github-actions-eks"
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default     = {}
}
