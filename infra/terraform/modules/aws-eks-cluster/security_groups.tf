// Cilium WireGuard (transparent encryption) uses UDP/51871 between nodes.
// In platform-dev we have a mix of security groups attached to workers:
// - EKS-managed node SG on managed node groups
// - EKS cluster primary SG on some Karpenter-provisioned nodes
//
// Codify the required ingress rules so encrypted pod networking does not depend
// on manual SG edits.

resource "aws_security_group_rule" "node_wireguard_ingress_self" {
  type              = "ingress"
  security_group_id = module.eks.node_security_group_id

  protocol  = "udp"
  from_port = 51871
  to_port   = 51871

  # Use explicit SG->SG reference (instead of `self = true`) so we can import
  # existing rules without forcing replacement in state reconciliation.
  source_security_group_id = module.eks.node_security_group_id
  description              = "Cilium WireGuard encrypted traffic between worker nodes"
}

resource "aws_security_group_rule" "node_wireguard_ingress_from_cluster_primary" {
  type              = "ingress"
  security_group_id = module.eks.node_security_group_id

  protocol  = "udp"
  from_port = 51871
  to_port   = 51871

  source_security_group_id = module.eks.cluster_primary_security_group_id
  description              = "Cilium WireGuard encrypted traffic from cluster primary SG"
}

resource "aws_security_group_rule" "cluster_primary_wireguard_ingress_from_node_sg" {
  type              = "ingress"
  security_group_id = module.eks.cluster_primary_security_group_id

  protocol  = "udp"
  from_port = 51871
  to_port   = 51871

  source_security_group_id = module.eks.node_security_group_id
  description              = "Cilium WireGuard encrypted traffic from node SG"
}
