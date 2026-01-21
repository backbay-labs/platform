variable "region" {
  type        = string
  description = "AWS region to deploy into."
  default     = "us-east-1"
}

variable "ecr_repo_name" {
  type        = string
  description = "ECR repository name for AegisNet."
  default     = "aegisnet"
}

variable "github_repo" {
  type        = string
  description = "GitHub repo in <owner>/<name> form allowed to push images."
  default     = "ConnorWhelan11/cyntra"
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

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default     = {}
}

