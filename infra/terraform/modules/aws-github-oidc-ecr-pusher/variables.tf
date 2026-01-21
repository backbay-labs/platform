variable "role_name" {
  type        = string
  description = "IAM role name to create."
}

variable "github_subjects" {
  type        = list(string)
  description = "Allowed GitHub OIDC subject claims (token.actions.githubusercontent.com:sub)."
}

variable "ecr_repository_arn" {
  type        = string
  description = "ECR repository ARN the role can push to."
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default     = {}
}

