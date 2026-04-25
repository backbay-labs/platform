terraform {
  required_version = ">= 1.6.0"

  # OCI Object Storage via S3 compat. Bucket: backbay-tf-dev (versioning on).
  # Auth via AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY env vars (an OCI
  # Customer Secret Key on the developer's user). See repo .env.
  backend "s3" {
    bucket = "backbay-tf-dev"
    key    = "platform-dev/cluster/terraform.tfstate"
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
  }
}
