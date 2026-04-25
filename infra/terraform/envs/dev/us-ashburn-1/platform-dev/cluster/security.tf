# OKE security-list rules. These mirror the rule set Oracle's "Quick Create"
# wizard installs for a public-API / private-workers / public-LB cluster, so
# adding the OKE cluster on top requires no additional network plumbing.
#
# Path-MTU discovery rules (ICMP type 3 code 4) are required for Pod-to-Pod
# traffic to behave correctly across subnets.

# -- API endpoint subnet ------------------------------------------------------

resource "oci_core_security_list" "api" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-api-sl"
  freeform_tags  = local.network_tags

  # Egress -------------------------------------------------------------------

  # Talk to OCI services via Service Gateway (image pulls, OKE control plane).
  egress_security_rules {
    description      = "OCI services (via SGW)"
    protocol         = "6" # TCP
    destination      = data.oci_core_services.all_oci_services.services[0].cidr_block
    destination_type = "SERVICE_CIDR_BLOCK"
    stateless        = false
    tcp_options {
      min = 443
      max = 443
    }
  }

  # Reach worker nodes on any port (kubelet, NodePort, etc.).
  egress_security_rules {
    description = "All TCP to worker subnet"
    protocol    = "6"
    destination = var.nodes_subnet_cidr
    stateless   = false
  }

  # Path-MTU discovery to workers.
  egress_security_rules {
    description = "Path-MTU discovery to workers"
    protocol    = "1" # ICMP
    destination = var.nodes_subnet_cidr
    stateless   = false
    icmp_options {
      type = 3
      code = 4
    }
  }

  # Ingress ------------------------------------------------------------------

  # Public access to the Kubernetes API. Restrict via cluster_endpoint_public_access_cidrs.
  dynamic "ingress_security_rules" {
    for_each = toset(var.cluster_endpoint_public_access_cidrs)
    content {
      description = "kube-apiserver from ${ingress_security_rules.value}"
      protocol    = "6"
      source      = ingress_security_rules.value
      stateless   = false
      tcp_options {
        min = 6443
        max = 6443
      }
    }
  }

  # Workers calling the API server.
  ingress_security_rules {
    description = "kube-apiserver from workers"
    protocol    = "6"
    source      = var.nodes_subnet_cidr
    stateless   = false
    tcp_options {
      min = 6443
      max = 6443
    }
  }

  # Workers calling the OKE control-plane on the private port.
  ingress_security_rules {
    description = "OKE control-plane from workers"
    protocol    = "6"
    source      = var.nodes_subnet_cidr
    stateless   = false
    tcp_options {
      min = 12250
      max = 12250
    }
  }

  # Path-MTU discovery from workers.
  ingress_security_rules {
    description = "Path-MTU discovery from workers"
    protocol    = "1"
    source      = var.nodes_subnet_cidr
    stateless   = false
    icmp_options {
      type = 3
      code = 4
    }
  }
}

# -- Worker nodes subnet ------------------------------------------------------

resource "oci_core_security_list" "nodes" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-nodes-sl"
  freeform_tags  = local.network_tags

  # Egress -------------------------------------------------------------------

  # Intra-VCN any-protocol (Pod-to-Pod, intra-cluster).
  egress_security_rules {
    description = "All protocols within VCN"
    protocol    = "all"
    destination = var.vcn_cidr
    stateless   = false
  }

  # OCI services via SGW (OCIR pulls, Object Storage, OKE registration).
  egress_security_rules {
    description      = "OCI services (via SGW)"
    protocol         = "6"
    destination      = data.oci_core_services.all_oci_services.services[0].cidr_block
    destination_type = "SERVICE_CIDR_BLOCK"
    stateless        = false
  }

  # Internet egress (image pulls from Docker Hub, package mirrors, etc.).
  egress_security_rules {
    description = "Internet egress (via NAT)"
    protocol    = "all"
    destination = "0.0.0.0/0"
    stateless   = false
  }

  # Ingress ------------------------------------------------------------------

  # Intra-VCN any-protocol.
  ingress_security_rules {
    description = "All protocols within VCN"
    protocol    = "all"
    source      = var.vcn_cidr
    stateless   = false
  }

  # Path-MTU discovery from anywhere.
  ingress_security_rules {
    description = "Path-MTU discovery"
    protocol    = "1"
    source      = "0.0.0.0/0"
    stateless   = false
    icmp_options {
      type = 3
      code = 4
    }
  }

  # API endpoint reaching kubelet / health probes.
  ingress_security_rules {
    description = "Kubelet from API subnet"
    protocol    = "6"
    source      = var.api_subnet_cidr
    stateless   = false
    tcp_options {
      min = 10250
      max = 10250
    }
  }

  # NodePort range from the LB subnet (so service-type LoadBalancer works).
  ingress_security_rules {
    description = "NodePorts from LB subnet"
    protocol    = "6"
    source      = var.lb_subnet_cidr
    stateless   = false
    tcp_options {
      min = 30000
      max = 32767
    }
  }
}

# -- Service load-balancer subnet --------------------------------------------

resource "oci_core_security_list" "lb" {
  compartment_id = local.compartment_ocid
  vcn_id         = oci_core_vcn.main.id
  display_name   = "${var.cluster_name}-lb-sl"
  freeform_tags  = local.network_tags

  # Egress: reach NodePorts on workers.
  egress_security_rules {
    description = "NodePorts to worker subnet"
    protocol    = "6"
    destination = var.nodes_subnet_cidr
    stateless   = false
    tcp_options {
      min = 30000
      max = 32767
    }
  }

  # Ingress: HTTP / HTTPS from the internet, plus path-MTU.
  ingress_security_rules {
    description = "HTTP from internet"
    protocol    = "6"
    source      = "0.0.0.0/0"
    stateless   = false
    tcp_options {
      min = 80
      max = 80
    }
  }

  ingress_security_rules {
    description = "HTTPS from internet"
    protocol    = "6"
    source      = "0.0.0.0/0"
    stateless   = false
    tcp_options {
      min = 443
      max = 443
    }
  }

  ingress_security_rules {
    description = "Path-MTU discovery"
    protocol    = "1"
    source      = "0.0.0.0/0"
    stateless   = false
    icmp_options {
      type = 3
      code = 4
    }
  }
}
