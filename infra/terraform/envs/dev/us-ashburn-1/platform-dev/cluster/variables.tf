variable "region" {
  type        = string
  description = "OCI region to deploy into."
  default     = "us-ashburn-1"
}

variable "oci_config_profile" {
  type        = string
  description = "Profile name in ~/.oci/config used for authentication."
  default     = "DEFAULT"
}

variable "tenancy_ocid" {
  type        = string
  description = "Tenancy OCID. Also used as the root compartment OCID."
}

variable "csk_user_ocid" {
  type        = string
  description = "User OCID that Customer Secret Keys (e.g., for Velero S3-compat auth) are created on. Use a dedicated service user for production; in dev this is typically the developer's user."
}

variable "compartment_ocid" {
  type        = string
  description = "Compartment OCID where resources will be created. Defaults to the root (tenancy) compartment when null."
  default     = null
}

variable "cluster_name" {
  type        = string
  description = "OKE cluster name; used as a prefix for networking resources."
  default     = "platform-dev"
}

variable "tags" {
  type        = map(string)
  description = "Freeform tags applied to OCI resources."
  default     = {}
}

variable "dns_zone_name" {
  type        = string
  description = "Public DNS zone managed by external-dns. Requires NS delegation at the registrar before records resolve from the internet."
  default     = "dev.backbay.io"
}

# -- Networking ---------------------------------------------------------------

variable "vcn_cidr" {
  type        = string
  description = "VCN CIDR block."
  default     = "10.40.0.0/16"
}

variable "vcn_dns_label" {
  type        = string
  description = "DNS label for the VCN (1-15 alphanumeric chars). Used for internal DNS like <host>.<subnet>.<vcn>.oraclevcn.com."
  default     = "platformdev"
}

variable "api_subnet_cidr" {
  type        = string
  description = "CIDR for the public OKE API endpoint subnet."
  default     = "10.40.0.0/28"
}

variable "nodes_subnet_cidr" {
  type        = string
  description = "CIDR for the private worker nodes subnet."
  default     = "10.40.10.0/24"
}

variable "lb_subnet_cidr" {
  type        = string
  description = "CIDR for the public service load-balancer subnet."
  default     = "10.40.20.0/24"
}

variable "cluster_endpoint_public_access_cidrs" {
  type        = list(string)
  description = "CIDRs allowed to reach the public Kubernetes API endpoint on TCP 6443. Restrict for production."
  default     = ["0.0.0.0/0"]
}

# -- OKE cluster --------------------------------------------------------------

variable "kubernetes_version" {
  type        = string
  description = "OKE Kubernetes version. List options with: oci ce cluster-options get --cluster-option-id all"
  default     = "v1.34.2"
}

variable "cluster_type" {
  type        = string
  description = "OKE cluster tier. BASIC_CLUSTER is free; ENHANCED_CLUSTER (~$0.10/hr) adds add-ons UI, workload identity, virtual nodes, and 99.95% SLA."
  default     = "BASIC_CLUSTER"
  validation {
    condition     = contains(["BASIC_CLUSTER", "ENHANCED_CLUSTER"], var.cluster_type)
    error_message = "cluster_type must be BASIC_CLUSTER or ENHANCED_CLUSTER."
  }
}

variable "cni_type" {
  type        = string
  description = "Pod network CNI. FLANNEL_OVERLAY is simpler; OCI_VCN_IP_NATIVE gives pods VCN-native IPs but requires a pod subnet (not provisioned here)."
  default     = "FLANNEL_OVERLAY"
}

variable "pods_cidr" {
  type        = string
  description = "CIDR for Pod IPs (Flannel overlay). Must not overlap with the VCN."
  default     = "10.244.0.0/16"
}

variable "services_cidr" {
  type        = string
  description = "CIDR for ClusterIP services. Must not overlap with the VCN or pods_cidr."
  default     = "10.96.0.0/16"
}

# -- Default node pool --------------------------------------------------------

variable "node_shape" {
  type        = string
  description = "Compute shape for worker nodes. OKE-supported flexible shapes include E3.Flex/E5.Flex (AMD x86, paid) and A1.Flex/A2.Flex (Ampere ARM, Always Free). E4 is not OKE-supported. List shapes per cluster with: oci ce node-pool-options get --node-pool-option-id <cluster-id> --query 'data.shapes'"
  default     = "VM.Standard.E5.Flex"
}

variable "node_ocpus" {
  type        = number
  description = "OCPUs per worker node."
  default     = 2
}

variable "node_memory_in_gbs" {
  type        = number
  description = "Memory per worker node in GB."
  default     = 16
}

variable "node_pool_size" {
  type        = number
  description = "Number of worker nodes in the default node pool."
  default     = 4
}

variable "node_image_id" {
  type        = string
  description = "Override OKE worker image OCID. Leave null to auto-resolve based on kubernetes_version and node_shape."
  default     = null
}

variable "node_ssh_public_key_path" {
  type        = string
  description = "Path to an SSH public key file to install on worker nodes (e.g., ~/.ssh/id_ed25519.pub). Leave null to disable SSH."
  default     = null
}
