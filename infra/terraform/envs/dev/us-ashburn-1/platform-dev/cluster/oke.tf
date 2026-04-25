locals {
  # Normalize the k8s version once. Image source_name strings include the
  # version without the leading "v", e.g. "...OKE-1.34.2-...".
  k8s_version_numeric = replace(var.kubernetes_version, "v", "")

  # ARM (Ampere) shapes need an aarch64 image; x86 shapes need the default.
  is_arm_node_shape = can(regex("\\.(A1|A2)\\.", var.node_shape))
}

# OKE-prepared Oracle Linux images keyed to the chosen k8s version + arch.
data "oci_containerengine_node_pool_option" "node_pool_options" {
  node_pool_option_id = "all"
  compartment_id      = local.compartment_ocid
}

locals {
  # Image source_name examples:
  #   Oracle-Linux-8.10-2026.02.28-0-OKE-1.34.2-1392          <- standard x86
  #   Oracle-Linux-8.10-aarch64-2026.02.28-0-OKE-1.34.2-1392  <- ARM (A1.Flex)
  #   Oracle-Linux-8.10-Gen2-GPU-2026.02.28-0-OKE-1.34.2-1392 <- GPU shapes only
  matching_oke_images = [
    for src in data.oci_containerengine_node_pool_option.node_pool_options.sources :
    src
    if length(regexall("Oracle-Linux-8\\.", src.source_name)) > 0
    && length(regexall("OKE-${local.k8s_version_numeric}-", src.source_name)) > 0
    && (
      local.is_arm_node_shape
      ? length(regexall("aarch64", src.source_name)) > 0
      : length(regexall("aarch64|GPU", src.source_name)) == 0
    )
  ]

  resolved_node_image_id = coalesce(
    var.node_image_id,
    try(local.matching_oke_images[0].image_id, null),
  )
}

# -- Cluster ------------------------------------------------------------------

resource "oci_containerengine_cluster" "this" {
  compartment_id     = local.compartment_ocid
  vcn_id             = oci_core_vcn.main.id
  kubernetes_version = var.kubernetes_version
  name               = var.cluster_name
  type               = var.cluster_type # BASIC_CLUSTER (free) or ENHANCED_CLUSTER

  endpoint_config {
    is_public_ip_enabled = true
    subnet_id            = oci_core_subnet.api.id
  }

  options {
    service_lb_subnet_ids = [oci_core_subnet.lb.id]

    add_ons {
      is_kubernetes_dashboard_enabled = false
      is_tiller_enabled               = false
    }

    kubernetes_network_config {
      pods_cidr     = var.pods_cidr
      services_cidr = var.services_cidr
    }
  }

  cluster_pod_network_options {
    cni_type = var.cni_type
  }

  freeform_tags = local.network_tags

  lifecycle {
    precondition {
      condition     = local.resolved_node_image_id != null
      error_message = "No OKE-prepared image matched kubernetes_version=${var.kubernetes_version} and node_shape=${var.node_shape}. Set var.node_image_id explicitly, or check available versions with: oci ce cluster-options get --cluster-option-id all"
    }
  }
}

# -- Default node pool --------------------------------------------------------
#
# Sized for the OCI Always Free tier on A1.Flex (Ampere ARM):
#   2 nodes x 2 OCPU x 12 GB = 4 OCPU + 24 GB total = at the free-tier cap.
#
# Caveat: container images must be multi-arch or ARM-native to schedule.
# To switch to x86, set node_shape = "VM.Standard.E4.Flex" (paid).

resource "oci_containerengine_node_pool" "default" {
  cluster_id         = oci_containerengine_cluster.this.id
  compartment_id     = local.compartment_ocid
  kubernetes_version = var.kubernetes_version
  name               = "${var.cluster_name}-default"
  node_shape         = var.node_shape

  node_shape_config {
    ocpus         = var.node_ocpus
    memory_in_gbs = var.node_memory_in_gbs
  }

  node_config_details {
    size = var.node_pool_size

    dynamic "placement_configs" {
      for_each = data.oci_identity_availability_domains.ads.availability_domains
      content {
        availability_domain = placement_configs.value.name
        subnet_id           = oci_core_subnet.nodes.id
      }
    }

    freeform_tags = local.network_tags
  }

  # Tag every node with workload=cpu so the existing app yamls
  # (cert-manager, metrics-server, reloader, ...) schedule on autoscaled
  # nodes too, not just the ones we labeled by hand at bring-up.
  initial_node_labels {
    key   = "workload"
    value = "cpu"
  }

  node_source_details {
    image_id    = local.resolved_node_image_id
    source_type = "IMAGE"
  }

  # Provide an SSH public key path (e.g., "~/.ssh/id_ed25519.pub") to enable
  # node SSH for debugging. Leave null to disable.
  node_metadata = var.node_ssh_public_key_path == null ? {} : {
    ssh_authorized_keys = file(pathexpand(var.node_ssh_public_key_path))
  }

  freeform_tags = local.network_tags

  # cluster-autoscaler updates this resource's size attribute directly via
  # the OCI API. Without this, every terraform plan would re-pin the size
  # back to var.node_pool_size and fight the autoscaler.
  lifecycle {
    ignore_changes = [node_config_details[0].size]
  }
}
