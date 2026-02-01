# Cyntra Aegis Workcell Launchers (Cross-Platform)

**Status:** Draft  
**Goal:** Run *Linux-kernel-enforced* Aegis workcells from anywhere (macOS/Windows/Linux/k8s) while keeping enforcement primitives verifiable in receipts.

## Why “launchers” exist

Aegis OS relies on Linux kernel primitives (cgroups, nftables, AppArmor). On non-Linux hosts, the correct model is:

1. Run the **workcell** inside a Linux environment (VM/WSL2/k8s node).
2. Ensure the run is **kernel-enforced** inside that Linux environment.
3. Emit receipts that prove which enforcement primitives were applied.

## Launcher backends (target surfaces)

- **Linux native**: run directly on a Linux host with `aegis-daemon` + `aegis-kernel-loader`.
- **macOS via VM**: run the workcell inside a Linux VM and launch via SSH (or VM-specific tooling).
- **Windows via WSL2**: run the workcell inside WSL2 (Linux) and launch via `wsl.exe`.
- **k8s via pod**: run the workcell in a pod on a Linux node and launch via `kubectl exec` (or a dedicated controller).

## ExecutionHandle contract (what the launcher wraps)

`aegis-daemon` returns an `ExecutionHandle` that contains an `exec_prefix` for the chosen mode.

**Launcher shape:**

```text
<launcher_prefix...> <exec_prefix...> <agent_command...>
```

Recent changes make `exec_prefix` more portable across launcher backends:

- `systemd-run` includes `--working-directory=...` (so the remote side doesn’t depend on the caller’s `cwd`)
- `aegis-local-exec` and `aegis-microvm-exec` include explicit socket args (so the remote side doesn’t depend on `AEGIS_SOCKET`)

This enables a caller to wrap execution with SSH/WSL2/k8s without losing the daemon socket or working directory.

## Minimal backend examples

### SSH (macOS VM / remote Linux)

```bash
ssh user@linux-vm -- "${exec_prefix[@]}" -- claude-code
```

Requirements:
- `aegis-daemon` and `aegis-kernel-loader` running inside the VM/host
- the `workdir` used at `create_run` exists inside the VM/host

### WSL2 (Windows)

```powershell
wsl.exe -d Ubuntu -- bash -lc "${exec_prefix_joined} -- claude-code"
```

Requirements:
- WSL2 distro has `systemd` enabled (if using `systemd-run`)
- `aegis-daemon` and `aegis-kernel-loader` running inside the distro

### Kubernetes (pod)

```bash
kubectl exec -n aegis workcell-pod -- "${exec_prefix[@]}" -- claude-code
```

Requirements:
- the pod runs on a Linux node where the needed kernel primitives are available
- the pod/container image includes `systemd-run` *or* you use a microVM/pod controller approach

## Next implementation steps (follow-on work)

1. Add first-class launcher config to the kernel/provider layer (ssh/wsl2/k8s), including workspace sync.
2. Make launcher selection part of policy + receipt (enforcement tier must be verifiable).
3. Ship “workcell host” installers for VM/WSL2/k8s that provision daemon + kernel-loader + keys.

