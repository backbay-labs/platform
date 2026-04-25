locals {
  compartment_ocid = coalesce(var.compartment_ocid, var.tenancy_ocid)
}

# Validation-only data sources. These prove the provider can authenticate
# and that the chosen region is reachable, without provisioning any
# billable resources. They will stay useful once the OKE module is added.

data "oci_identity_tenancy" "current" {
  tenancy_id = var.tenancy_ocid
}

data "oci_identity_availability_domains" "ads" {
  compartment_id = local.compartment_ocid
}
