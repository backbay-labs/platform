output "cluster_name" {
  value       = module.eks_cluster.cluster_name
  description = "EKS cluster name."
}

output "cluster_endpoint" {
  value       = module.eks_cluster.cluster_endpoint
  description = "EKS cluster API server endpoint."
}

output "kubeconfig_command" {
  value       = "aws eks update-kubeconfig --region ${var.region} --name ${module.eks_cluster.cluster_name}"
  description = "Command to configure local kubeconfig."
}

output "infra_alerts_topic_arn" {
  value       = module.infra_alerts.topic_arn
  description = "SNS topic ARN for infra alerts (Auto Scaling launch failures)."
}
