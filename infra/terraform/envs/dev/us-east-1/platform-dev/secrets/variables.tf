variable "region" {
  type        = string
  description = "AWS region to deploy into."
  default     = "us-east-1"
}

variable "cluster_name" {
  type        = string
  description = "EKS cluster name (used as secret path prefix)."
  default     = "platform-dev"
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default     = {}
}
