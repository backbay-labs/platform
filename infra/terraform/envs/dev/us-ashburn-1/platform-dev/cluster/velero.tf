# Velero backup target on OCI Object Storage.
#
# Velero's S3 plugin (velero-plugin-for-aws) talks to OCI's S3-compatible
# endpoint, so we just need:
#   1. A bucket for the backups.
#   2. A Customer Secret Key for the user that runs Velero — separate from
#      the one terraform-tfstate uses, so rotating one doesn't take down
#      backups (or vice versa).
#
# OCI users cap at 2 active CSKs. With this plus the tfstate one we're at
# the limit; a third use case would need a dedicated service user.

data "oci_objectstorage_namespace" "this" {
  compartment_id = local.compartment_ocid
}

resource "oci_objectstorage_bucket" "velero" {
  compartment_id = local.compartment_ocid
  namespace      = data.oci_objectstorage_namespace.this.namespace
  name           = "${var.cluster_name}-velero"
  versioning     = "Enabled"
  freeform_tags  = local.network_tags
}

resource "oci_identity_customer_secret_key" "velero" {
  user_id      = var.csk_user_ocid
  display_name = "${var.cluster_name}-velero"
}

output "velero_bucket_name" {
  value = oci_objectstorage_bucket.velero.name
}

output "velero_objectstorage_namespace" {
  value = data.oci_objectstorage_namespace.this.namespace
}

output "velero_objectstorage_endpoint" {
  description = "S3-compatible endpoint for Velero's velero-plugin-for-aws config."
  value       = "https://${data.oci_objectstorage_namespace.this.namespace}.compat.objectstorage.${var.region}.oraclecloud.com"
}

output "velero_access_key_id" {
  description = "AWS_ACCESS_KEY_ID equivalent (OCI Customer Secret Key id) for Velero."
  value       = oci_identity_customer_secret_key.velero.id
  sensitive   = true
}

output "velero_secret_access_key" {
  description = "AWS_SECRET_ACCESS_KEY equivalent for Velero."
  value       = oci_identity_customer_secret_key.velero.key
  sensitive   = true
}
