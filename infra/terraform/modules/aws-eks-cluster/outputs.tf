output "cluster_name" {
  value       = module.eks.cluster_name
  description = "EKS cluster name."
}

output "cluster_endpoint" {
  value       = module.eks.cluster_endpoint
  description = "EKS cluster API server endpoint."
}

output "vpc_id" {
  value       = module.vpc.vpc_id
  description = "VPC ID used by the EKS cluster."
}

output "private_subnet_ids" {
  value       = module.vpc.private_subnets
  description = "Private subnet IDs used by cluster and node groups."
}
