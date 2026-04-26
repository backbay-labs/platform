# vcpkg binary cache bucket for the Chio C++ SDK family.
#
# The vcpkg overlay registry itself lives in a separate private git repo
# (see infra/gitops/manifests/chio-registry/README.md). What this file
# provisions is the OCI Object Storage bucket vcpkg consumers point at
# via VCPKG_BINARY_SOURCES=clear;x-aws,s3://chio-vcpkg-cache/...,readwrite
# combined with the AWS_ENDPOINT_URL_S3 / region / CSK env vars below.
#
# IMPORTANT: this bucket reuses the velero Customer Secret Key for S3-
# compatible auth. OCI users cap at 2 active CSKs; the existing terraform
# already burns one for tfstate and one for velero. Both vcpkg-cache
# clients (CI, developer workstations) authenticate as the velero user.
# This is acceptable for a sandbox where there is no real isolation
# between platform-dev workloads. If a separate CSK is needed for the
# vcpkg cache, provision a dedicated service user first and bind a third
# oci_identity_customer_secret_key to it.
#
# The data.oci_objectstorage_namespace.this data source is declared in
# velero.tf and is reused here.

resource "oci_objectstorage_bucket" "chio_vcpkg_cache" {
  compartment_id = local.compartment_ocid
  namespace      = data.oci_objectstorage_namespace.this.namespace
  name           = "chio-vcpkg-cache"
  versioning     = "Disabled"
  freeform_tags  = local.network_tags
}

output "chio_vcpkg_cache_bucket_name" {
  description = "OCI Object Storage bucket name for the vcpkg binary cache."
  value       = oci_objectstorage_bucket.chio_vcpkg_cache.name
}

output "chio_vcpkg_cache_objectstorage_namespace" {
  description = "OCI Object Storage namespace for the vcpkg cache (same as velero)."
  value       = data.oci_objectstorage_namespace.this.namespace
}

output "chio_vcpkg_cache_endpoint" {
  description = "S3-compatible endpoint vcpkg consumers set as AWS_ENDPOINT_URL_S3."
  value       = "https://${data.oci_objectstorage_namespace.this.namespace}.compat.objectstorage.${var.region}.oraclecloud.com"
}

output "chio_vcpkg_cache_region" {
  description = "OCI region the bucket lives in. Set as AWS_DEFAULT_REGION on consumers."
  value       = var.region
}

output "chio_vcpkg_cache_vcpkg_binary_sources" {
  description = "Drop-in value for VCPKG_BINARY_SOURCES."
  value       = "clear;x-aws,s3://${oci_objectstorage_bucket.chio_vcpkg_cache.name}/cache,readwrite"
}
