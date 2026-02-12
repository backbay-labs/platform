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

output "private_dns_zone_id" {
  value       = try(aws_route53_zone.private_platform[0].zone_id, null)
  description = "Private Route53 hosted zone ID for internal service hostnames."
}

output "private_dns_zone_name" {
  value       = try(aws_route53_zone.private_platform[0].name, null)
  description = "Private Route53 hosted zone name for internal service hostnames."
}
