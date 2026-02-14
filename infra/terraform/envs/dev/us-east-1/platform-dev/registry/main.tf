locals {
  ecr_repos = {
    aegisnet                     = "aegisnet"
    backbay-bff                  = "backbay-bff"
    backbay-play-session-gateway = "backbay-play-session-gateway"
    backbay-openrct2-adapter     = "backbay-openrct2-adapter"
    backbay-bbdoom-adapter       = "backbay-bbdoom-adapter"
  }

  # Origin repos use MUTABLE tags (deployments reference :latest).
  ecr_repos_mutable = {
    origin-bff        = "origin-bff"
    origin-agents-api = "origin-agents-api"
  }
}

data "aws_caller_identity" "current" {}

module "ecr_repos" {
  source   = "../../../../../modules/aws-ecr-repo"
  for_each = local.ecr_repos

  name = each.value

  # Immutable tags: use sha-<gitsha> only.
  image_tag_mutability = "IMMUTABLE"

  tags = var.tags
}

module "ecr_repos_mutable" {
  source   = "../../../../../modules/aws-ecr-repo"
  for_each = local.ecr_repos_mutable

  name = each.value

  image_tag_mutability = "MUTABLE"

  tags = var.tags
}

data "aws_iam_policy_document" "helm_smoke_assume_role" {
  statement {
    sid     = "GitHubActionsOidc"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [module.github_actions_ecr_pusher.oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "repo:${var.helm_github_repo}:ref:refs/heads/${var.helm_github_branch}",
        "repo:${var.helm_github_repo}:pull_request",
      ]
    }
  }
}

resource "aws_iam_role" "github_actions_helm_smoke" {
  name               = var.helm_github_role_name
  assume_role_policy = data.aws_iam_policy_document.helm_smoke_assume_role.json
  tags               = var.tags
}

data "aws_iam_policy_document" "helm_smoke_policy" {
  statement {
    sid = "EksDescribeCluster"
    actions = [
      "eks:DescribeCluster",
    ]
    resources = [
      "arn:aws:eks:${var.region}:${data.aws_caller_identity.current.account_id}:cluster/${var.cluster_name}",
    ]
  }
}

resource "aws_iam_role_policy" "github_actions_helm_smoke" {
  name   = "${var.helm_github_role_name}-eks"
  role   = aws_iam_role.github_actions_helm_smoke.id
  policy = data.aws_iam_policy_document.helm_smoke_policy.json
}

resource "aws_eks_access_entry" "github_actions_helm_smoke" {
  cluster_name  = var.cluster_name
  principal_arn = aws_iam_role.github_actions_helm_smoke.arn
  type          = "STANDARD"
}

resource "aws_eks_access_policy_association" "github_actions_helm_smoke_admin" {
  cluster_name  = var.cluster_name
  principal_arn = aws_iam_role.github_actions_helm_smoke.arn
  policy_arn    = "arn:aws:eks::aws:cluster-access-policy/AmazonEKSClusterAdminPolicy"

  access_scope {
    type = "cluster"
  }
}

module "github_actions_ecr_pusher" {
  source = "../../../../../modules/aws-github-oidc-ecr-pusher"

  role_name           = var.github_role_name
  ecr_repository_arns = concat(
    [for repo in module.ecr_repos : repo.repository_arn],
    [for repo in module.ecr_repos_mutable : repo.repository_arn],
  )
  github_subjects = [
    "repo:${var.github_repo}:ref:refs/heads/${var.github_branch}",
    "repo:backbay-labs/origin:ref:refs/heads/main",
  ]

  tags = var.tags
}

# Grant the ECR pusher role EKS access so CI can restart deployments
# after pushing new images.

data "aws_iam_policy_document" "ecr_pusher_eks" {
  statement {
    sid = "EksDescribeCluster"
    actions = [
      "eks:DescribeCluster",
    ]
    resources = [
      "arn:aws:eks:${var.region}:${data.aws_caller_identity.current.account_id}:cluster/${var.cluster_name}",
    ]
  }
}

resource "aws_iam_role_policy" "ecr_pusher_eks" {
  name   = "${var.github_role_name}-eks"
  role   = var.github_role_name
  policy = data.aws_iam_policy_document.ecr_pusher_eks.json
}

resource "aws_eks_access_entry" "ecr_pusher" {
  cluster_name  = var.cluster_name
  principal_arn = module.github_actions_ecr_pusher.role_arn
  type          = "STANDARD"
}

resource "aws_eks_access_policy_association" "ecr_pusher_admin" {
  cluster_name  = var.cluster_name
  principal_arn = module.github_actions_ecr_pusher.role_arn
  policy_arn    = "arn:aws:eks::aws:cluster-access-policy/AmazonEKSClusterAdminPolicy"

  access_scope {
    type = "cluster"
  }
}
