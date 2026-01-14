# Cyntra AegisNet Range Cluster (AWS Backend, Provider-Agnostic Ops) v0.1

**Status:** Draft RFC (implementation-ready)  
**Version:** 0.1.0  
**Date:** 2026-01-13  
**Audience:** Aegis OS / AegisNet contributors, infra/security engineers  

**Related**
- `docs/specs/cyntra-aegis-spine.md` (Plane B subjects; checkpoints; witness signing)
- `docs/specs/cyntra-canonical-json.md` (CCJ v1 / RFC 8785 canonicalization)
- `docs/specs/cyntra-aegis-local-vault.md` (Firecracker overlay-as-root boot mechanics)
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (host enforcement posture)

---

## 0. Executive Summary

This document specifies a **reproducible, security-first test cluster** for validating:

1. **Aegis OS** on worker nodes (policy enforcement + tamper-evident ledger) with **Firecracker workcells from day 1**, and
2. **AegisNet Plane B** (regional backbone) using a **3-node NATS + JetStream** cluster and a **checkpoint operator** implementing the **RFC 6962** Merkle log + witness signing described in `cyntra-aegis-spine.md`.

The cluster is provisioned on **AWS via Terraform** for convenience, but **operations are provider-agnostic**:

- all control-plane traffic runs over **WireGuard (Plane C)**,
- all access is **SSH over WireGuard** using **short-lived SSH certificates**, signed by an **SSH CA** on the WireGuard hub,
- no AWS-specific management services (SSM/EICE/CloudWatch) are required for core operation.

**Default AWS region:** `us-east-2` (fallback to `us-east-1` if capacity/quota blocks bare-metal workers).

---

## 1. Goals / Non-Goals

### 1.1 Goals (v0.1)

- **Firecracker on day 1:** 3 workers run `aegis-microvm-supervisor` and spawn Firecracker workcells (`/dev/kvm` required).
- **Plane C (WireGuard) from day 1:** a sealed overlay network for ops traffic and service-to-service auth boundaries.
- **Plane B (NATS) from day 1:** 3-node NATS + JetStream with:
  - NKeys + JWT authn/authz,
  - subject taxonomy aligned to `cyntra-aegis-spine.md`,
  - replayable streams for `aegis.spine.envelope.*.v1`.
- **Checkpoint operator from day 1:** CT-style Merkle log (RFC 6962) + witness co-signing + proof serving.
- **Portable ops:** a “works anywhere” control plane: WireGuard + SSH CA + Ansible.

### 1.2 Non-goals (v0.1)

- Public permissionless Plane A (libp2p) deployment on the open internet.
- Multi-region federation.
- Production-grade HSM-backed signing (acceptable future phase).
- A fully-fledged “Attack Range” cyber environment; this cluster focuses on Aegis OS + AegisNet primitives.

---

## 2. Roles and Node Types

### 2.1 Node roles

| Role | Count | Placement | Purpose |
|------|------:|----------|---------|
| `wg-hub` | 1 | Public subnet | WireGuard hub, SSH CA signer, bootstrap join service |
| `sheriff-a/b/c` | 3 | Private subnets (3 AZs) | NATS+JetStream, checkpoint operator, witness signer(s) |
| `worker-1/2/3` | 3 | Private subnets (3 AZs) | Aegis OS + Firecracker workcells + ledger |

### 2.2 Services per role (minimum)

**`wg-hub`**
- WireGuard hub (`wg0`)
- SSH CA signer toolchain (OpenSSH CA)
- Join service (one-time enrollment of node WireGuard public keys)

**`sheriff-*`**
- `nats-server` (JetStream enabled)
- checkpoint operator (active + optional standby)
- witness signer (co-located for v0.1)

**`worker-*`**
- `aegis-daemon`
- `aegis-microvm-supervisor`
- `firecracker`

---

## 3. Security Model and Invariants

### 3.1 Baseline access model

**Invariant A: no public SSH on any node.**  
SSH listens only on the WireGuard interface (`wg0`).

**Invariant B: the only public ingress is WireGuard UDP on `wg-hub`.**  
Default port: `51820/udp`. Restrict source CIDRs to your operator IP(s).

**Invariant C: SSH access uses short-lived certificates.**  
Nodes trust an SSH CA public key. Operators obtain time-bounded certs (15–60m) signed by `wg-hub`.

### 3.2 Why not SSM / cloud-managed access?

SSM/EICE are excellent for AWS hardening, but this cluster is designed to be **portable across clouds and bare-metal**. WireGuard + SSH CA provides:
- provider-agnostic access,
- explicit membership control,
- simple auditability (CA signing log + sshd logs),
- minimized exposed surface area.

### 3.3 Threats prioritized

- Unauthorized access via exposed management ports → mitigated by “WireGuard-only” + no public SSH.
- Credential reuse / static long-lived keys → mitigated by short-lived SSH certs.
- Lateral movement via permissive east/west traffic → mitigated by SG allowlists + binding services to `wg0`.
- NATS misconfig leading to broad pub/sub → mitigated by NKeys/JWT authz + envelope verification at consumers.
- Supply chain drift → mitigated by pinned OS images (recommended), and explicit package sources.

---

## 4. Networking

### 4.1 WireGuard (Plane C) address plan

Use a dedicated RFC1918 range **not overlapping** common home networks:

- Overlay CIDR: `10.66.0.0/24`
- `wg-hub`: `10.66.0.1`
- `sheriff-a/b/c`: `10.66.0.10-12`
- `worker-1..3`: `10.66.0.20-22`
- operators: `10.66.0.100+`

### 4.2 Service binding rule (normative)

All internal services (NATS, checkpoint operator, witness signer, Aegis RPC) **MUST bind to `wg0`** and/or `10.66.0.0/24`.

### 4.3 AWS security groups (minimum)

- `wg-hub-sg`
  - inbound: `51820/udp` from operator CIDRs only
  - inbound: join-service TCP port (private IP only) from node SGs
  - outbound: as required (ideally limited during provisioning; see §8.4)
- `cluster-private-sg` (sheriffs/workers)
  - inbound: allow from `wg-hub-sg` and within the SG only (VPC-private)
  - no public inbound rules

**Note:** Even though WireGuard encrypts and authenticates, SGs still provide a blast-radius reduction boundary if a node is compromised.

---

## 5. Bootstrap and Lifecycle

### 5.1 Bootstrap prerequisites (operator workstation)

- WireGuard installed locally.
- SSH keypair for the operator (recommended: Ed25519; optionally hardware-backed `ed25519-sk`).
- Operator WireGuard public key provided at provisioning time (to enroll operator as a peer on `wg-hub`).

### 5.2 Enrollment (join service)

Because sheriffs/workers are in private subnets, they must bootstrap WireGuard membership using a one-time join flow.

**Inputs per node**
- `join_token` (single use; short TTL)
- node role (`sheriff` / `worker`)
- desired WireGuard IP (or let hub allocate)

**Join protocol (v0.1)**
1. node generates WireGuard keypair locally on first boot
2. node sends `{join_token, node_id, role, wg_public_key}` to `wg-hub` join endpoint over VPC-private network
3. `wg-hub` validates token and:
   - assigns overlay IP
   - adds peer via `wg set`
   - returns minimal peer config (hub endpoint, allowed IPs, keepalive)
4. node brings up `wg0`
5. node firewall locks down SSH to `wg0` only

**Operational hardening**
- Join service MUST be disabled after initial bootstrap.
- Join tokens MUST NOT be re-used; any reuse triggers an incident.

### 5.3 SSH CA model (v0.1)

`wg-hub` holds an **OpenSSH user CA keypair**.

Nodes are configured with:
- `TrustedUserCAKeys /etc/ssh/trusted_user_ca.pub`
- `AuthorizedPrincipalsFile /etc/ssh/auth_principals/%u`
- `PasswordAuthentication no`
- `PermitRootLogin no`

**Certificate issuance**
- Operator requests a cert from `wg-hub` by SSHing to `wg-hub` over WireGuard and running a signing command (manual v0.1).
- TTL: 15–60 minutes.
- Principals: `ops`, `cyntra`, `aegis-admin` (keep small).

**Audit**
- `wg-hub` logs every signing event (who, principal(s), TTL, serial).
- Nodes log sshd auth and remote command execution.

---

## 6. Plane B: NATS + JetStream (3-node)

### 6.1 Required properties

- NATS listens only on `10.66.0.10-12`
- TLS enabled
- NKeys operator/account with JWT auth
- JetStream enabled with replication factor = 3 for critical streams

### 6.2 Subject taxonomy (normative)

Use the spine subject taxonomy from `docs/specs/cyntra-aegis-spine.md`:
- `aegis.spine.envelope.<fact_kind>.v1`
- `aegis.spine.heads.v1`
- `aegis.spine.sync.request.v1` / `aegis.spine.sync.response.v1`
- `aegis.spine.proof.inclusion.v1` / `aegis.spine.proof.consistency.v1`

### 6.3 Capability → subject mapping

Capability scopes MUST map onto NATS subject permissions at the edge (and also be enforced by envelope verification in consumers).

See §6.3.2 in `docs/specs/cyntra-aegis-spine.md`.

---

## 7. Checkpoint Operator + Witnesses (v0.1)

### 7.1 Responsibilities

- Subscribe to `aegis.spine.envelope.*.v1` via JetStream.
- Extract `envelope_hash` bytes (32B) as leaves.
- Maintain an append-only Merkle tree (RFC 6962).
- Emit checkpoint statement + witness signatures (domain separated).
- Serve:
  - inclusion proofs
  - consistency proofs

### 7.2 Normative algorithms

The operator MUST implement exactly the algorithms and formats in:
- `docs/specs/cyntra-aegis-spine.md` (RFC 6962 leaf/node hashing, checkpoint statement hashing via CCJ v1, witness signing message).

### 7.3 Proof serving (portable default)

v0.1 SHOULD serve proofs over **NATS request/reply** on the `aegis.spine.proof.*.v1` subjects.

HTTP endpoints are optional and MUST bind only to `wg0`.

---

## 8. Aegis OS + Firecracker Workers (Day 1)

### 8.1 KVM requirement

Workers MUST provide `/dev/kvm`. On AWS, this typically requires **bare-metal instances** for workers.

### 8.2 Firecracker boot model

Workers MUST follow the ALV overlay-as-root boot mechanics described in:
- `docs/specs/cyntra-aegis-local-vault.md`

In particular:
- `initrd_path` required for Backend A overlayfs-root
- base rootfs is `is_read_only=true`
- optional overlay drive attached as writable ext4 (or tmpfs in initramfs for ephemeral)

### 8.3 Workcell network mode (v0.1 default)

Default: **isolated**. Workcells communicate to the host only via vsock.

Rationale:
- easiest to prove containment
- reduces network attack surface during bring-up

### 8.4 Provisioning and egress

To keep the platform provider-agnostic:
- Prefer baking images with required packages (NixOS flake / pinned builds).
- If runtime downloads are needed, constrain egress using Aegis policy + firewall during provisioning, then tighten after bootstrap.

---

## 9. Validation: “Definition of Done” (v0.1)

### 9.1 Connectivity
- Operator joins WireGuard and can reach all nodes at `10.66.0.0/24`.
- No node exposes SSH publicly; SSH works only via `wg0`.

### 9.2 SSH CA
- Operator obtains a short-lived cert from `wg-hub`.
- Operator can SSH to sheriffs/workers using certs; cert expiration is enforced.

### 9.3 NATS
- 3-node cluster healthy; JetStream stream exists for `aegis.spine.envelope.*.v1`.
- Publish/subscribe permissions match the intended capability scopes.

### 9.4 Envelopes + checkpoints
- A node publishes a signed envelope; a consumer validates CCJ hash + signature.
- Checkpoint operator produces a checkpoint and witness signatures.
- A client verifies:
  - inclusion proof for a known envelope hash at a checkpoint,
  - consistency proof between successive checkpoints.

### 9.5 Firecracker
- Each worker can boot a Firecracker microVM.
- A “policy violation” drill results in:
  - containment action,
  - ledger entry,
  - incident/revocation/policy envelope (as applicable) published to NATS.

---

## 10. Portability Notes (works anywhere)

This architecture ports to any IaaS that provides:
- VMs with private networking
- 1 public gateway VM (for WireGuard hub)
- KVM-capable workers (bare-metal or nested virt supported)

To port:
- Replace Terraform AWS module with another backend (GCP/Azure/Hetzner/Bare-metal PXE).
- Keep the same WireGuard address plan, SSH CA model, Ansible roles, and NATS/checkpoint services.

---

## 11. Phase 2 (recommended follow-ups)

- Plane A (libp2p) + NATS↔libp2p bridge with default-deny disclosure.
- Separate witness nodes from sheriffs (independent failure domains).
- Hardware-backed keys for witness and SSH CA (YubiHSM / TPM).
- Automated SSH cert issuance endpoint on `wg-hub` (remove manual signing).
- Add a minimal “range drill runner” to exercise Aegis OS invariants continuously.

