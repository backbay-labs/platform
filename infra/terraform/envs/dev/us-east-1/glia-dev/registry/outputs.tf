output "aegisnet_repository_url" {
  description = "ECR repo URL for AegisNet images."
  value       = module.aegisnet_repo.repository_url
}

output "github_actions_role_arn" {
  description = "IAM role ARN GitHub Actions should assume (OIDC) to push images to ECR."
  value       = module.github_actions_ecr_pusher.role_arn
}

