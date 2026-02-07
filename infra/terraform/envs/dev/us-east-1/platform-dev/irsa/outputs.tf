output "aws_lbc_role_arn" {
  value       = module.aws_lbc.role_arn
  description = "IAM role ARN for the AWS Load Balancer Controller."
}

output "external_dns_role_arn" {
  value       = module.external_dns.role_arn
  description = "IAM role ARN for External DNS."
}

output "external_secrets_role_arn" {
  value       = module.external_secrets.role_arn
  description = "IAM role ARN for External Secrets."
}

output "karpenter_role_arn" {
  value       = module.karpenter.role_arn
  description = "IAM role ARN for the Karpenter controller."
}

output "karpenter_node_role_arn" {
  value       = aws_iam_role.karpenter_node.arn
  description = "IAM role ARN for Karpenter-launched nodes."
}

output "karpenter_node_instance_profile_name" {
  value       = aws_iam_instance_profile.karpenter_node.name
  description = "Instance profile name for Karpenter nodes."
}

output "karpenter_interruption_queue_name" {
  value       = aws_sqs_queue.karpenter_interruption.name
  description = "SQS queue name for Karpenter interruption events."
}

output "velero_role_arn" {
  value       = module.velero.role_arn
  description = "IAM role ARN for Velero."
}

output "velero_bucket_name" {
  value       = aws_s3_bucket.velero.id
  description = "S3 bucket name for Velero backups."
}
