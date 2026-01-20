terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source = "hashicorp/aws"
      # terraform-aws-modules/eks v20.x is not yet compatible with aws provider v6.
      version = ">= 5.0.0, < 6.0.0"
    }
  }
}
