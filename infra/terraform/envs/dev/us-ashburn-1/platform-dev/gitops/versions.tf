terraform {
  required_version = ">= 1.6.0"

  backend "s3" {
    bucket = "backbay-tf-dev"
    key    = "platform-dev/gitops/terraform.tfstate"
    region = "us-ashburn-1"

    endpoints = {
      s3 = "https://idsyv4k1f5hj.compat.objectstorage.us-ashburn-1.oraclecloud.com"
    }

    skip_credentials_validation = true
    skip_region_validation      = true
    skip_metadata_api_check     = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
    use_path_style              = true
  }

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 6.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = ">= 2.25.0"
    }
    helm = {
      source = "hashicorp/helm"
      # Pin v2: provider v3 changes the `kubernetes { ... }` block to an attribute.
      version = ">= 2.12.0, < 3.0.0"
    }
  }
}
