terraform {
  required_version = ">= 1.6.0"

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
