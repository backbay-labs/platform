# Public DNS zone managed by external-dns.
#
# Once applied, OCI returns a set of nameservers in the zone outputs. To
# actually resolve dev.backbay.io.* on the internet, you must update the
# NS records at backbay.io's registrar to point at those nameservers.
# Until that delegation is in place, external-dns will create records in
# OCI DNS but they won't be reachable from outside.
#
# Match scope to where the records are answered from:
#   GLOBAL  — internet-facing, served by Oracle's anycast NS fleet
#   PRIVATE — only resolvable inside an OCI VCN view (no internet)

resource "oci_dns_zone" "platform" {
  compartment_id = local.compartment_ocid
  name           = var.dns_zone_name
  zone_type      = "PRIMARY"
  scope          = "GLOBAL"
  freeform_tags  = local.network_tags
}

output "dns_zone_id" {
  value = oci_dns_zone.platform.id
}

output "dns_zone_nameservers" {
  description = "Set the registrar's NS records for the zone to these to delegate the zone to OCI DNS."
  value       = [for ns in oci_dns_zone.platform.nameservers : ns.hostname]
}
