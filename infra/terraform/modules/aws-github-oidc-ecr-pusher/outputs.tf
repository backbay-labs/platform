output "role_arn" {
  description = "IAM role ARN to assume from GitHub Actions."
  value       = aws_iam_role.this.arn
}

output "oidc_provider_arn" {
  description = "GitHub Actions OIDC provider ARN."
  value       = aws_iam_openid_connect_provider.github.arn
}

