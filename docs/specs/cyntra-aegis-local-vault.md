# Cyntra Aegis Local Vault (Single-Host MicroVM Image Store) v1

**Status:** Draft RFC  
**Version:** 0.1.0  
**Date:** 2026-01-13  
**Audience:** Aegis OS / `aegis-daemon` / microVM runtime contributors

**Related:**
- `docs/specs/cyntra-aegis-net-design-axioms.md` (capability gating, compartmentalization, content-addressed vaults)
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (MicroVM workcells as preferred execution mode)
- `docs/specs/cyntra-aegis-spine.md` (artifact pointers; vault gateways; microVM isolation)
- `crates/aegis-daemon/src/microvm.rs` (MicroVM manager)
- `crates/aegis-microvm-supervisor/src/main.rs` (privileged Firecracker spawner)

---

## 0. Executive Summary

If 3FS is a **regional, trusted-cluster vault for big blobs**, the single-host analog for “one machine running tons of microVMs” is **not a distributed filesystem** — it’s a **copy-on-write (CoW) image store**:

- one **immutable, shared base** root image,
- many **thin, disposable per-VM overlays** (diffs),
- fast spawn and fast reset (delete the overlay, keep the base),
- strong integrity (signed base + content hashes), and
- tight policy integration (overlay lifecycle scoped to a run/capability).

**Decision (v1 default): Firecracker-only + ephemeral overlays.**

This spec defines the **Aegis Local Vault (ALV)**: a deterministic, verifiable image store optimized for Firecracker workcells on a single host. ALV v1 is designed around a shared read-only base plus disposable per-run overlays; persistent workcell roots are an opt-in future extension.

---

## 1. Goals and Non-Goals

### 1.1 Goals

- **Fast provisioning:** spawn many microVMs without copying full root filesystems.
- **Space efficiency:** base shared by default; overlays are small and cheap.
- **Determinism + integrity:** base images are content-addressed and signed; overlays are attributable to a `run_id`.
- **Operational reset:** “factory reset” for a workcell is deleting the overlay.
- **Policy tie-in:** overlays/volumes are created only with appropriate capability and are linked to run policy and ledger events.
- **Runtime alignment:** works with Firecracker’s block-device model; does not require exotic guest features in the common case.
- **Firecracker-first:** ALV v1 assumes Firecracker as the microVM runtime.

### 1.2 Non-Goals (v1)

- A multi-host shared filesystem (that’s a regional vault problem).
- “Global cache sharing” between unrelated runs by default (it’s a covert channel).
- Perfect dedupe of arbitrary overlay contents (optional future).
- Supporting every VM runtime equally (QEMU/mixed runtimes are optional).
- Persistent workcell root filesystems by default (ephemeral overlays are the baseline).

---

## 2. Conceptual Model

ALV manages three kinds of objects:

### 2.1 Base images (immutable)

A **Base Image** is a read-only OS+toolchain root used by many microVMs.

Properties:
- content-addressed (`base_hash = sha256(bytes)`),
- signed (Ed25519 or DSSE/in-toto compatible),
- versioned and pinned by policy (not “latest”),
- mountable as read-only.

### 2.2 Overlays (mutable diffs)

An **Overlay** is the writable layer for a single microVM/workcell/run.

Properties:
- created with a `run_id` and an overlay mode (`ephemeral` or `persistent`),
- stored as either a file-level upperdir (overlayfs) or block-level COW store,
- disposable by default.

### 2.3 Root assemblies (base + overlay)

A **Root Assembly** is the combination of:
- `base_image` (read-only lower),
- `overlay` (upper),
- optional additional volumes (scratch/cache/home),
exposed to the microVM as its root filesystem.

---

## 3. Storage Backends (Choose One, Keep Interfaces Stable)

ALV supports three backend patterns. The control plane SHOULD expose the same high-level operations regardless of backend:

- `create_overlay(run_id, base_hash, mode) -> overlay_id`
- `spawn_vm(workcell_id, base_hash, overlay_id, …) -> state`
- `destroy_overlay(overlay_id)`
- `seal_overlay(overlay_id) -> overlay_hash` (optional, for audit/export)

**ALV v1 baseline:** implement **Backend A** (shared RO base + per-run overlayfs) with **ephemeral overlays**. Backends B/C are explicitly deferred.

### 3.1 Backend A (recommended): Shared read-only base + per-VM overlayfs (guest-side)

**Pattern**
- Base root is a read-only filesystem image (preferably `squashfs`) shared by all microVMs.
- Each microVM has a writable upper layer (ext4), either:
  - guest tmpfs-backed (purely ephemeral), or
  - a sparse host file presented as a block device (persistent).
- The guest mounts overlayfs at boot:
  - `lowerdir=/lower` (base RO mount)
  - `upperdir=/upper` (writable)
  - `workdir=/work` (required by overlayfs)

**Why this is the closest “3FS-on-one-box”**
- immutable base + thin diffs by design,
- extremely fast “reset” (delete upper),
- no device-mapper plumbing on the host.

**Requirements**
- A guest initramfs or early init that performs the overlay mount and pivots root.
- Firecracker must attach two drives (base + upper) or the upper can be created inside the guest (tmpfs).

**Recommended default**
- Use this backend for **ephemeral workcells** and “lots of microVMs” workloads.

#### 3.1.1 Firecracker overlay boot mechanics (v1, normative)

ALV Backend A requires the **guest** to mount overlayfs as the real root. In Firecracker, that implies an initramfs.

**Firecracker configuration (host / supervisor)**
- `/boot-source` MUST set:
  - `kernel_image_path` = guest kernel
  - `initrd_path` = ALV overlay initramfs (required for Backend A)
  - `boot_args` SHOULD include console + panic policy (and MAY include ALV hints like device IDs)
- Guest kernel MUST include `CONFIG_OVERLAY_FS` and (if using squashfs bases) `CONFIG_SQUASHFS` (built-in or available early).
- `/drives/rootfs` MUST be:
  - `is_root_device=true`
  - `is_read_only=true` (base is immutable)
  - `path_on_host` pointing to the base image (`root.squashfs` or RO ext4)
- Optional `/drives/overlay` MAY be attached as a writable ext4 block device for upper/work (persistent or disk-backed ephemeral).
  - If omitted, upper/work SHOULD default to tmpfs inside the initramfs (ephemeral overlays).
  - v1 MAY assume `rootfs -> /dev/vda` and `overlay -> /dev/vdb` (stable attachment order); future versions SHOULD mount by label/UUID.

**Guest initramfs responsibilities**
1. Mount `proc`, `sysfs`, and a minimal `/dev` (devtmpfs).
2. Mount base device (typically `/dev/vda`) read-only at `/lower` (`-t squashfs -o ro`).
3. Create upper/work:
   - **Default (ephemeral):** mount `tmpfs` at `/overlay` and create `/overlay/upper` + `/overlay/work`.
   - **Optional (disk-backed):** mount `/dev/vdb` at `/overlay` and create `/overlay/upper` + `/overlay/work`.
4. Mount overlayfs at `/newroot`:
   - `lowerdir=/lower,upperdir=/overlay/upper,workdir=/overlay/work`
5. `switch_root` (or `pivot_root`) into `/newroot` and exec the real init (`/sbin/init`).

**Implications for this repo**
- Current `aegis-microvm-supervisor` defaults (`/boot-source` without `initrd_path`, and `is_read_only=false` rootfs) are incompatible with Backend A as-root overlays.
- The supervisor and daemon MUST support `initrd_path` and multiple drives (base + optional overlay) for ALV v1.

### 3.2 Backend B: Block-level CoW (device-mapper snapshot / dm-thin)

**Pattern**
- Treat the root disk as a block device with:
  - base image as the origin,
  - per-VM snapshots storing only changed blocks.
- The guest sees a single root block device; no overlayfs needed in the guest.

**Pros**
- clean accounting (“diff blocks per VM”),
- space-efficient for many roots,
- no guest overlay init required.

**Cons**
- more host plumbing and privileged setup (`dmsetup`, thin pools),
- operational complexity (GC, pool sizing, monitoring).

**Recommended use**
- when you need **persistent overlays**, strict disk accounting, or host-side snapshot/rollback semantics.

### 3.3 Backend C: Host CoW filesystem clones (Btrfs / ZFS reflinks)

**Pattern**
- Store VM disk images on a CoW filesystem and clone per workcell using reflinks/snapshots.

**Pros**
- very convenient operationally (instant clones, snapshots),
- integrates well with “templates + rollbacks.”

**Cons**
- still “VM disk image files” rather than a first-class base/overlay model,
- less portable across hosts/filesystems,
- dedupe characteristics depend on FS and workload.

**Recommended use**
- developer workstations or early prototyping where simplicity beats maximal control.

---

## 4. Recommended Default Policy

Given current repo grounding (Firecracker-focused, workcells designed to be disposable), the default should be:

- **Firecracker runtime**
- **Backend A** (overlayfs with shared RO base)
- **Ephemeral overlays by default**
- Optional persistent volumes only when explicitly authorized by policy/capability

This default minimizes both complexity and covert channels while still delivering “3FS-like” economics on a single box.

---

## 5. Local Vault Layout (On-Disk)

Suggested base directory: `/var/lib/aegis/microvm/vault` (i.e., `${microvm_supervisor.base_dir}/vault`)

```
/var/lib/aegis/microvm/vault/
  bases/
    sha256/<base_hash>/
      root.squashfs
      manifest.json
      signature.ed25519
  overlays/
    runs/<run_id>/
      <overlay_id>/
        upper.img            # ext4 (sparse) OR upperdir/ if host-side overlayfs
        workdir.img          # optional
        manifest.json
  workcells/
    <workcell_id>/
      current.json           # points to run_id/base_hash/overlay_id
  gc/
    tombstones/
```

**Manifest fields (base)**
- `schema`: `aegis.local_vault.base_manifest.v1`
- `base_hash`
- `media_type` (`application/vnd.aegis.root.squashfs`)
- `created_at`
- `build_id` (Nix derivation hash or git SHA of image recipe)
- `min_kernel` / `features` (optional)

**Manifest fields (overlay)**
- `schema`: `aegis.local_vault.overlay_manifest.v1`
- `overlay_id`
- `run_id`
- `base_hash`
- `mode`: `ephemeral|persistent`
- `created_at`
- `sealed_at` (optional)
- `overlay_hash` (optional, after sealing)

---

## 6. Integrity, Attestation, and Audit

### 6.1 Base image verification

Before a base image is used:
- the supervisor MUST verify `base_hash`,
- the supervisor SHOULD verify a signature over `manifest.json` + `base_hash`.

### 6.2 Ledger events (host-side accountability)

When spawning a microVM, the host SHOULD record ledger events including:
- `run_id`, `workcell_id`,
- `base_hash`,
- `overlay_id`, `overlay_mode`, backend type,
- attached volumes (cache/home) and their hashes (if content-addressed),
- network mode and proxy mapping.

When terminating, the host SHOULD record:
- overlay size/bytes written,
- optional `overlay_hash` if sealed,
- snapshot/export actions taken.

**Repo alignment**
- `crates/aegis-daemon/src/ledger.rs` is the append-only store; microVM lifecycle should be logged there.

### 6.3 Attestation binding (optional)

If TPM is available, the host SHOULD bind attestation to:
- the selected `base_hash`,
- and the local ledger root at run completion.

This allows a verifier to confirm “this run happened on an approved base image.”

---

## 7. Policy and Capability Integration

ALV is a security boundary surface because it controls what code/tools a microVM can run.

### 7.1 Capability scopes (examples)

- `microvm:image:use:<base_hash>`
- `microvm:overlay:create`
- `microvm:overlay:persist`
- `microvm:volume:cache:attach`
- `microvm:overlay:export:<overlay_id>`

### 7.2 Default safety posture

- Overlays SHOULD be ephemeral unless explicitly allowed.
- Persistent overlays/volumes SHOULD be treated as sensitive artifacts:
  - scanned for secrets before export,
  - encrypted at rest if retained,
  - access controlled by short-lived capability tokens.

### 7.3 Avoiding covert channels

Reusing writable layers between unrelated runs is a covert channel and can leak secrets.

Therefore:
- “shared caches” MUST be opt-in and scoped to a trust domain (org/tenant).
- cache volumes SHOULD be keyed by policy hash and toolchain version, not by “whatever ran last”.

---

## 8. Control-Plane Surfaces (Supervisor + Daemon)

### 8.1 MicroVM supervisor responsibilities

The privileged microVM supervisor is the natural place to implement ALV operations that require:
- creating and managing block devices and files under a single base directory,
- attaching read-only and read-write drives to Firecracker,
- enforcing that only approved bases are used.

**Repo alignment**
- `crates/aegis-microvm-supervisor/src/main.rs` already centralizes “spawn/terminate/list/health”.

**Security requirements (normative, v1)**
- The supervisor MUST treat all spawn parameters as untrusted input, even if the RPC socket is “daemon-only”.
- The supervisor MUST restrict host paths for `kernel_image_path`, `rootfs`, `initrd_path`, and any overlay/volume paths to an explicit allowlist of directory prefixes (default SHOULD be under the supervisor `base_dir`).
  - The supervisor MUST canonicalize paths and reject any request that escapes the allowlist via symlinks or path traversal.
- The supervisor MUST bind its Unix socket with strict permissions (at least `0600`) and SHOULD ensure the socket directory is not group/world-writable.

Recommended extensions (v1.1):
- `aegis.local_vault.list_bases`
- `aegis.local_vault.create_overlay`
- `aegis.local_vault.destroy_overlay`
- `aegis.local_vault.seal_overlay`

### 8.2 `aegis-daemon` responsibilities

`aegis-daemon` remains the policy/ledger authority:
- decides base image selection based on run policy,
- requests overlays and spawns VMs via supervisor,
- logs lifecycle events,
- exports overlays (if needed) as content-addressed bundles.

### 8.3 End-to-end flow (example)

1. **Base publish:** an operator/build pipeline produces `root.squashfs`, computes `base_hash`, signs `manifest.json`, and installs it under the local vault.
2. **Run start:** Cyntra schedules a run with a policy that pins a specific `base_hash` and disallows persistence by default.
3. **Overlay create:** `aegis-daemon` requests `create_overlay(run_id, base_hash, mode=ephemeral)` from the microVM supervisor.
4. **Spawn:** supervisor attaches the RO base + RW overlay device(s) and starts Firecracker; guest init mounts overlayfs and pivots root.
5. **Execute:** workcell runs; egress is forced through host proxy; host records lifecycle/telemetry in the ledger.
6. **Complete:** on run completion, the overlay is either:
   - destroyed (ephemeral default), or
   - sealed/exported (explicitly authorized) and published as a content-addressed artifact pointer.

---

## 9. Relationship to Regional Vaults (3FS)

ALV solves single-host provisioning. Regional vaults (3FS/object store) solve multi-host blob storage.

Recommended interface between them:
- base images and overlay exports are content-addressed bundles,
- the spine can publish **artifact pointers** to those bundles,
- regional gateways can mirror bases across hosts or clusters on explicit policy.

---

## 10. Implementation Phases

### Phase 0 — Correctness (today)
- Single rootfs image path per VM (current scaffolding).

### Phase 1 — Backend A (overlayfs)
- Introduce a signed `squashfs` base image.
- Add guest init/overlay mount.
- Add per-run overlay creation and deletion.

### Phase 2 — Accounting/persistence upgrades
- Add dm-thin snapshot backend or CoW-fs clone backend.
- Add sealing/export of overlays as content-addressed artifacts.

### Phase 3 — Fleet distribution
- Distribute base images through regional vaults.
- Publish base hashes + artifact pointers for reproducible, verifiable workcells.

---

## 11. References

- Firecracker discussion: shared root filesystem + CoW overlays (overlay-init pattern): https://github.com/firecracker-microvm/firecracker/discussions/3061
- Device-mapper snapshotting for Firecracker images (block-level CoW): https://jvns.ca/blog/2021/01/27/day-47--using-device-mapper-to-manage-firecracker-images/
- Btrfs snapshots/reflinks background: https://docs.oracle.com/cd/F22978_01/btrfs/OL8-BTRFS.pdf
- ZFS virtual disk snapshots/clones background: https://docs.oracle.com/cd/E35434_01/html/E23807/usingzfswithvirtualdisks.html
