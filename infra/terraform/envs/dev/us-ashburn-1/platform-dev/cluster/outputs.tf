output "tenancy_name" {
  description = "Friendly name of the authenticated tenancy."
  value       = data.oci_identity_tenancy.current.name
}

output "home_region" {
  description = "Tenancy home region key."
  value       = data.oci_identity_tenancy.current.home_region_key
}

output "availability_domains" {
  description = "Availability domain names in the active region."
  value       = [for ad in data.oci_identity_availability_domains.ads.availability_domains : ad.name]
}

output "compartment_ocid" {
  description = "Compartment OCID resources are created in."
  value       = local.compartment_ocid
}

# -- Networking ---------------------------------------------------------------

output "vcn_id" {
  description = "VCN OCID."
  value       = oci_core_vcn.main.id
}

output "vcn_cidr" {
  description = "VCN CIDR block."
  value       = var.vcn_cidr
}

output "subnet_ids" {
  description = "Subnet OCIDs by role."
  value = {
    api   = oci_core_subnet.api.id
    nodes = oci_core_subnet.nodes.id
    lb    = oci_core_subnet.lb.id
  }
}

output "internet_gateway_id" {
  value = oci_core_internet_gateway.this.id
}

output "nat_gateway_id" {
  value = oci_core_nat_gateway.this.id
}

output "service_gateway_id" {
  value = oci_core_service_gateway.this.id
}

# -- OKE ----------------------------------------------------------------------

output "cluster_id" {
  description = "OKE cluster OCID."
  value       = oci_containerengine_cluster.this.id
}

output "cluster_kubernetes_version" {
  value = oci_containerengine_cluster.this.kubernetes_version
}

output "cluster_public_endpoint" {
  description = "Public Kubernetes API endpoint."
  value       = try(oci_containerengine_cluster.this.endpoints[0].public_endpoint, null)
}

output "node_pool_id" {
  value = oci_containerengine_node_pool.default.id
}

output "node_image_id" {
  description = "Resolved OKE worker image OCID."
  value       = local.resolved_node_image_id
}

output "kubeconfig_command" {
  description = "Command to merge a kubeconfig for the new cluster into ~/.kube/config."
  value       = "oci ce cluster create-kubeconfig --cluster-id ${oci_containerengine_cluster.this.id} --file $HOME/.kube/config --region ${var.region} --token-version 2.0.0 --kube-endpoint PUBLIC_ENDPOINT"
}
