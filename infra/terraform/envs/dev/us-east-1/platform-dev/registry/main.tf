locals {
  ecr_repos = {
    aegisnet                     = "aegisnet"
    backbay-bff                  = "backbay-bff"
    backbay-play-session-gateway = "backbay-play-session-gateway"
    backbay-openrct2-adapter     = "backbay-openrct2-adapter"
    backbay-bbdoom-adapter       = "backbay-bbdoom-adapter"
  }
}

module "ecr_repos" {
  source   = "../../../../../modules/aws-ecr-repo"
  for_each = local.ecr_repos

  name = each.value

  # Immutable tags: use sha-<gitsha> only.
  image_tag_mutability = "IMMUTABLE"

  tags = var.tags
}

module "github_actions_ecr_pusher" {
  source = "../../../../../modules/aws-github-oidc-ecr-pusher"

  role_name           = var.github_role_name
  ecr_repository_arns = [for repo in module.ecr_repos : repo.repository_arn]
  github_subjects = [
    "repo:${var.github_repo}:ref:refs/heads/${var.github_branch}",
  ]

  tags = var.tags
}
