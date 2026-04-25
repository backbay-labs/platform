provider "oci" {
  config_file_profile = var.oci_config_profile
  region              = var.region
}

# Pull the cluster's kube_config so we can wire kubernetes/helm providers.
# Token generation is deferred to the `oci` CLI via an exec block — that way
# Terraform always uses a fresh token rather than baking one into state.
data "oci_containerengine_cluster_kube_config" "this" {
  cluster_id    = var.cluster_id
  endpoint      = "PUBLIC_ENDPOINT"
  token_version = "2.0.0"
}

locals {
  kube_config      = yamldecode(data.oci_containerengine_cluster_kube_config.this.content)
  cluster_endpoint = local.kube_config.clusters[0].cluster.server
  cluster_ca_data  = local.kube_config.clusters[0].cluster["certificate-authority-data"]

  oci_token_args = [
    "ce", "cluster", "generate-token",
    "--cluster-id", var.cluster_id,
    "--region", var.region,
  ]
}

provider "kubernetes" {
  host                   = local.cluster_endpoint
  cluster_ca_certificate = base64decode(local.cluster_ca_data)

  exec {
    api_version = "client.authentication.k8s.io/v1beta1"
    command     = "oci"
    args        = local.oci_token_args
  }
}

provider "helm" {
  kubernetes {
    host                   = local.cluster_endpoint
    cluster_ca_certificate = base64decode(local.cluster_ca_data)

    exec {
      api_version = "client.authentication.k8s.io/v1beta1"
      command     = "oci"
      args        = local.oci_token_args
    }
  }
}
