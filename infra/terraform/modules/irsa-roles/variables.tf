variable "role_name" {
  type        = string
  description = "IAM role name."
}

variable "oidc_provider_arn" {
  type        = string
  description = "ARN of the EKS OIDC provider."
}

variable "oidc_issuer_url" {
  type        = string
  description = "OIDC issuer URL (without https:// prefix)."
}

variable "namespace" {
  type        = string
  description = "Kubernetes namespace for the service account."
}

variable "service_account" {
  type        = string
  description = "Kubernetes service account name."
}

variable "policy_json" {
  type        = string
  description = "IAM policy JSON document to attach to the role."
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to resources."
  default     = {}
}
