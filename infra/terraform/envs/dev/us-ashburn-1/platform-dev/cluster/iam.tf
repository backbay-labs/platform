# Identity for cluster-autoscaler.
#
# cluster-autoscaler runs on worker nodes and authenticates to OCI as the
# instance it's running on (instance-principal auth). For that to work:
#   1. A Dynamic Group whose membership rule matches those instances.
#   2. An IAM Policy granting that group the verbs needed to scale node pools.
#
# This sidesteps OKE workload identity, which is Enhanced-Cluster-only
# (~$73/mo). Trade-off: every pod on those nodes inherits the same identity,
# so this scoping is appropriate for dev only.

resource "oci_identity_dynamic_group" "oke_workers" {
  # Dynamic groups live in the tenancy root regardless of compartment_id.
  compartment_id = var.tenancy_ocid
  name           = "${var.cluster_name}-workers"
  description    = "OKE worker instances for ${var.cluster_name}"

  # All compute instances in the compartment we deploy into. For dev that's
  # only the OKE workers; tighten to a tag match if other workloads land here.
  matching_rule = "ALL {instance.compartment.id = '${local.compartment_ocid}'}"

  freeform_tags = local.network_tags
}

resource "oci_identity_policy" "cluster_autoscaler" {
  compartment_id = var.tenancy_ocid
  name           = "${var.cluster_name}-cluster-autoscaler"
  description    = "Permissions for cluster-autoscaler running on ${var.cluster_name} workers"

  statements = [
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to manage cluster-node-pools in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to manage instance-family in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to use subnets in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to read virtual-network-family in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to use vnics in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to inspect compartments in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to read clusters in tenancy",
  ]

  freeform_tags = local.network_tags
}

# external-dns → OCI DNS. Manage records under any zone in the tenancy.
# Tighten to a target.dns-zone.id condition for production.
resource "oci_identity_policy" "external_dns" {
  compartment_id = var.tenancy_ocid
  name           = "${var.cluster_name}-external-dns"
  description    = "Permissions for external-dns running on ${var.cluster_name} workers"

  statements = [
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to use dns-zones in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to manage dns-records in tenancy",
  ]

  freeform_tags = local.network_tags
}

# external-secrets-operator → OCI Vault. Read-only on secret values; the
# operator never writes back, so no manage verbs.
resource "oci_identity_policy" "external_secrets" {
  compartment_id = var.tenancy_ocid
  name           = "${var.cluster_name}-external-secrets"
  description    = "Read access from ${var.cluster_name} workers to OCI Vault secrets"

  statements = [
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to read vaults in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to read secret-family in tenancy",
    "Allow dynamic-group ${oci_identity_dynamic_group.oke_workers.name} to use keys in tenancy",
  ]

  freeform_tags = local.network_tags
}
