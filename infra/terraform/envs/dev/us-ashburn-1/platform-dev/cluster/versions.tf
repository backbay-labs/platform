terraform {
  required_version = ">= 1.6.0"

  # Local state for now; switch to an OCI Object Storage backend once the
  # bucket exists. Example backend config to drop in later:
  #
  #   backend "s3" {
  #     bucket                      = "backbay-tf-dev"
  #     key                         = "platform-dev/cluster/terraform.tfstate"
  #     region                      = "us-ashburn-1"
  #     endpoints = {
  #       s3 = "https://<namespace>.compat.objectstorage.us-ashburn-1.oraclecloud.com"
  #     }
  #     skip_credentials_validation = true
  #     skip_region_validation      = true
  #     skip_metadata_api_check     = true
  #     skip_requesting_account_id  = true
  #     use_path_style              = true
  #   }

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 6.0"
    }
  }
}
