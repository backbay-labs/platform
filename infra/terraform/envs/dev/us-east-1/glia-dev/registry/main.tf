module "aegisnet_repo" {
  source = "../../../../../modules/aws-ecr-repo"

  name = var.ecr_repo_name

  # Immutable tags: use sha-<gitsha> only.
  image_tag_mutability = "IMMUTABLE"

  tags = var.tags
}

module "github_actions_ecr_pusher" {
  source = "../../../../../modules/aws-github-oidc-ecr-pusher"

  role_name          = var.github_role_name
  ecr_repository_arn = module.aegisnet_repo.repository_arn
  github_subjects = [
    "repo:${var.github_repo}:ref:refs/heads/${var.github_branch}",
  ]

  tags = var.tags
}

