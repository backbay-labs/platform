locals {
  network_tags = merge(var.tags, {
    Environment = "dev"
    Cluster     = var.cluster_name
    ManagedBy   = "terraform"
  })
}

# Looked up so the Service Gateway can target "All <region> Services in
# Oracle Services Network" without hard-coding an OCID per region.
data "oci_core_services" "all_oci_services" {
  filter {
    name   = "name"
    values = ["All .* Services In Oracle Services Network"]
    regex  = true
  }
}

# -- VCN ----------------------------------------------------------------------

resource "oci_core_vcn" "main" {
  compartment_id = local.compartment_ocid
  cidr_blocks    = [var.vcn_cidr]
  display_name   = "${var.cluster_name}-vcn"
  dns_label      = var.vcn_dns_label
  freeform_tags  = local.network_tags
}

# -- Gateways -----------------------------------------------------------------

resource "oci_core_internet_gateway" "this" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-igw"
  enabled        = true
  freeform_tags  = local.network_tags
}

resource "oci_core_nat_gateway" "this" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-nat"
  freeform_tags  = local.network_tags
}

resource "oci_core_service_gateway" "this" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-sgw"
  freeform_tags  = local.network_tags

  services {
    service_id = data.oci_core_services.all_oci_services.services[0].id
  }
}

# -- Route tables -------------------------------------------------------------

resource "oci_core_route_table" "public" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-rt-public"
  freeform_tags  = local.network_tags

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.this.id
  }
}

resource "oci_core_route_table" "private" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-rt-private"
  freeform_tags  = local.network_tags

  # Private subnets reach the public internet via NAT...
  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_nat_gateway.this.id
  }

  # ...but reach OCI services (Object Storage, OKE, etc.) directly via SGW
  # so traffic stays on the Oracle backbone (no NAT cost, lower latency).
  route_rules {
    destination       = data.oci_core_services.all_oci_services.services[0].cidr_block
    destination_type  = "SERVICE_CIDR_BLOCK"
    network_entity_id = oci_core_service_gateway.this.id
  }
}

# -- Subnets ------------------------------------------------------------------
#
# Topology:
#   api    public  /28  Kubernetes API endpoint (control plane LB)
#   nodes  private /24  Worker nodes
#   lb     public  /24  Service-type LoadBalancer ingress

resource "oci_core_subnet" "api" {
  compartment_id    = local.compartment_ocid
  vcn_id            = oci_core_vcn.main.id
  cidr_block        = var.api_subnet_cidr
  display_name      = "${var.cluster_name}-api"
  dns_label         = "api"
  route_table_id    = oci_core_route_table.public.id
  security_list_ids = [oci_core_security_list.api.id]
  freeform_tags     = local.network_tags
}

resource "oci_core_subnet" "nodes" {
  compartment_id             = local.compartment_ocid
  vcn_id                     = oci_core_vcn.main.id
  cidr_block                 = var.nodes_subnet_cidr
  display_name               = "${var.cluster_name}-nodes"
  dns_label                  = "nodes"
  prohibit_public_ip_on_vnic = true
  route_table_id             = oci_core_route_table.private.id
  security_list_ids          = [oci_core_security_list.nodes.id]
  freeform_tags              = local.network_tags
}

resource "oci_core_subnet" "lb" {
  compartment_id    = local.compartment_ocid
  vcn_id            = oci_core_vcn.main.id
  cidr_block        = var.lb_subnet_cidr
  display_name      = "${var.cluster_name}-lb"
  dns_label         = "lb"
  route_table_id    = oci_core_route_table.public.id
  security_list_ids = [oci_core_security_list.lb.id]
  freeform_tags     = local.network_tags
}
