output "origin_bff_secret_arn" {
  description = "ARN of the Origin BFF secret in AWS Secrets Manager."
  value       = aws_secretsmanager_secret.origin_bff.arn
}

output "origin_agents_api_secret_arn" {
  description = "ARN of the Origin Agents API secret in AWS Secrets Manager."
  value       = aws_secretsmanager_secret.origin_agents_api.arn
}

output "origin_redis_secret_arn" {
  description = "ARN of the Origin Redis auth secret in AWS Secrets Manager."
  value       = aws_secretsmanager_secret.origin_redis.arn
}
