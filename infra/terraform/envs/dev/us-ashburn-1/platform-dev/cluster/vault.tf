# OCI Vault for application secrets, consumed by external-secrets-operator.
#
# Uses the DEFAULT vault type (compartment-shared, free) rather than
# VIRTUAL_PRIVATE (~$1.50/hr dedicated HSM). DEFAULT keeps a 30-day pending
# delete state on destroy — heads up if you `terraform destroy` then
# immediately want to recreate with the same name.
#
# The master encryption key is intentionally NOT managed by terraform on
# this developer workstation: the key resource talks to the per-vault
# management endpoint (<vault>-management.kms.<region>.oraclecloud.com),
# which Tailscale's MagicDNS returns NXDOMAIN for. Since external-secrets
# only consumes secret values (the read path uses the regional secrets
# endpoint, not the per-vault management endpoint), it doesn't need the
# key OCID at all. The key was provisioned out-of-band via:
#   oci kms management key create \
#     --endpoint <vault management endpoint> \
#     --compartment-id <tenancy ocid> \
#     --display-name platform-dev-key \
#     --key-shape '{"algorithm":"AES","length":32}'
# Key OCID for the record:
#   ocid1.key.oc1.iad.eju62krvaadc6.abuwcljrr6jmdbr4svfbnpzyr65ocpz47hzdorodk5adfelnttm4ghgrhgqa

resource "oci_kms_vault" "platform" {
  compartment_id = local.compartment_ocid
  display_name   = "${var.cluster_name}-vault"
  vault_type     = "DEFAULT"
  freeform_tags  = local.network_tags
}

output "vault_id" {
  value = oci_kms_vault.platform.id
}

output "vault_management_endpoint" {
  value = oci_kms_vault.platform.management_endpoint
}
