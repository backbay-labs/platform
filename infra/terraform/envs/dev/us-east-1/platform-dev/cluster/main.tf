module "eks_cluster" {
  source = "../../../../../modules/aws-eks-cluster"

  cluster_name       = var.cluster_name
  kubernetes_version = var.kubernetes_version
  az_count           = var.az_count
  vpc_cidr           = var.vpc_cidr
  single_nat_gateway = var.single_nat_gateway

  cluster_endpoint_public_access_cidrs = var.cluster_endpoint_public_access_cidrs

  cpu_instance_types = var.cpu_instance_types
  gpu_instance_types = var.gpu_instance_types

  cpu_min_size     = var.cpu_min_size
  cpu_max_size     = var.cpu_max_size
  cpu_desired_size = var.cpu_desired_size

  gpu_min_size     = var.gpu_min_size
  gpu_max_size     = var.gpu_max_size
  gpu_desired_size = var.gpu_desired_size

  tags = var.tags
}

module "infra_alerts" {
  source = "../../../../../modules/aws-autoscaling-alerts"

  name_prefix         = var.cluster_name
  email_subscriptions = var.alert_email_subscriptions
  tags                = var.tags
}

resource "aws_route53_zone" "private_platform" {
  count = var.manage_private_dns_zone ? 1 : 0

  name    = trimsuffix(var.private_dns_zone_name, ".")
  comment = var.private_dns_zone_comment

  vpc {
    vpc_id     = module.eks_cluster.vpc_id
    vpc_region = var.region
  }

  tags = merge(var.tags, {
    Name        = trimsuffix(var.private_dns_zone_name, ".")
    Environment = "dev"
    Cluster     = var.cluster_name
    ManagedBy   = "terraform"
  })
}
