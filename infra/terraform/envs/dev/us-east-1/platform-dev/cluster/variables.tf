variable "region" {
  type        = string
  description = "AWS region to deploy into."
  default     = "us-east-1"
}

variable "cluster_name" {
  type        = string
  description = "EKS cluster name."
  default     = "platform-dev"
}

variable "kubernetes_version" {
  type        = string
  description = "EKS Kubernetes version."
  default     = "1.34"
}

variable "az_count" {
  type        = number
  description = "Number of AZs to span (2-3 recommended)."
  default     = 3
}

variable "vpc_cidr" {
  type        = string
  description = "VPC CIDR block."
  default     = "10.40.0.0/16"
}

variable "single_nat_gateway" {
  type        = bool
  description = "Use a single NAT gateway to reduce cost (recommended for dev)."
  default     = true
}

variable "cluster_endpoint_public_access_cidrs" {
  type        = list(string)
  description = "CIDRs allowed to access the EKS public API endpoint (restrict to your IP)."
  default     = ["0.0.0.0/0"]
}

variable "cpu_instance_types" {
  type        = list(string)
  description = "Instance types for CPU node group."
  default     = ["m6i.large"]
}

variable "gpu_instance_types" {
  type        = list(string)
  description = "Instance types for GPU node group."
  default     = ["g5.xlarge"]
}

variable "cpu_min_size" {
  type        = number
  description = "Min size for CPU node group."
  default     = 2
}

variable "cpu_max_size" {
  type        = number
  description = "Max size for CPU node group."
  default     = 6
}

variable "cpu_desired_size" {
  type        = number
  description = "Desired size for CPU node group."
  default     = 4
}

variable "gpu_min_size" {
  type        = number
  description = "Min size for GPU node group."
  default     = 0
}

variable "gpu_max_size" {
  type        = number
  description = "Max size for GPU node group."
  default     = 2
}

variable "gpu_desired_size" {
  type        = number
  description = "Desired size for GPU node group."
  default     = 0
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default     = {}
}

variable "alert_email_subscriptions" {
  type        = list(string)
  description = "Email addresses to subscribe to infra alerts (Auto Scaling launch failures)."
  default     = []
}

variable "manage_private_dns_zone" {
  type        = bool
  description = "Whether Terraform manages the private DNS zone used by internal ingress records."
  default     = true
}

variable "private_dns_zone_name" {
  type        = string
  description = "Private Route53 zone name associated with the cluster VPC."
  default     = "dev.backbay.industries"
}

variable "private_dns_zone_comment" {
  type        = string
  description = "Comment attached to the private Route53 zone."
  default     = "platform-dev private zone"
}
