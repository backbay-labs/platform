terraform {
  required_version = ">= 1.6.0"

  backend "s3" {
    bucket       = "backbay-tf-dev"
    key          = "platform-dev/cluster/terraform.tfstate"
    region       = "us-east-1"
    use_lockfile = true
  }

  required_providers {
    aws = {
      source = "hashicorp/aws"
      # terraform-aws-modules/eks v20.x is not yet compatible with aws provider v6.
      version = ">= 5.0.0, < 6.0.0"
    }
  }
}
