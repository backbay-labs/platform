terraform {
  required_version = ">= 1.6.0"

  backend "s3" {
    bucket       = "backbay-tf-dev"
    key          = "platform-dev/gitops/terraform.tfstate"
    region       = "us-east-1"
    use_lockfile = true
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.0.0, < 6.0.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = ">= 2.25.0"
    }
    helm = {
      source = "hashicorp/helm"
      # Provider v3 switches `kubernetes { ... }` to an attribute; pin v2 for now.
      version = ">= 2.12.0, < 3.0.0"
    }
  }
}
