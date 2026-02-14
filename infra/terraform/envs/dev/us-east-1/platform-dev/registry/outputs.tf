output "repository_urls" {
  description = "ECR repository URLs by name."
  value = merge(
    { for k, v in module.ecr_repos : k => v.repository_url },
    { for k, v in module.ecr_repos_mutable : k => v.repository_url },
  )
}

output "github_actions_role_arn" {
  description = "IAM role ARN GitHub Actions should assume (OIDC) to push images to ECR."
  value       = module.github_actions_ecr_pusher.role_arn
}

output "helm_github_actions_role_arn" {
  description = "IAM role ARN GitHub Actions should assume (OIDC) for Helm EKS smoke/resilience workflows."
  value       = aws_iam_role.github_actions_helm_smoke.arn
}
