variable "region" {
  type        = string
  description = "AWS region."
  default     = "us-east-1"
}

variable "cluster_name" {
  type        = string
  description = "EKS cluster name."
  default     = "platform-dev"
}

variable "oidc_provider_arn" {
  type        = string
  description = "ARN of the EKS OIDC provider."
  default     = "arn:aws:iam::398351901373:oidc-provider/oidc.eks.us-east-1.amazonaws.com/id/EB605DDD438779215F3D7EFF5786CF66"
}

variable "oidc_issuer_url" {
  type        = string
  description = "OIDC issuer host (without https://)."
  default     = "oidc.eks.us-east-1.amazonaws.com/id/EB605DDD438779215F3D7EFF5786CF66"
}

variable "vpc_id" {
  type        = string
  description = "VPC ID for the EKS cluster."
  default     = "vpc-0aa63cdd20b669fb6"
}

variable "subnet_ids" {
  type        = list(string)
  description = "Subnet IDs for Karpenter node placement."
  default = [
    "subnet-0f44e2501cf125f20",
    "subnet-055b05682aa739707",
    "subnet-08781ffeb4fdd5930",
  ]
}

variable "cluster_security_group_id" {
  type        = string
  description = "Cluster security group ID."
  default     = "sg-02feefad972726605"
}

variable "cpu_node_role_name" {
  type        = string
  description = "IAM role name of the existing CPU managed node group."
  default     = "platform-dev-cpu-eks-node-group-20260207040959694700000001"
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default = {
    Environment = "dev"
    ManagedBy   = "terraform"
    Cluster     = "platform-dev"
  }
}
