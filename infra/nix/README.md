# Aegis Workbench OS

A security-first NixOS-based workstation for agentic AI execution, detection engineering, and CTF tournaments.

## Overview

Aegis Workbench OS is a declarative, reproducible operating system built on NixOS that provides:

- **Cyntra Integration**: Full development kernel + Mission Control desktop app
- **Aegis Security Layer**: Policy enforcement, execution monitoring, and audit ledger
- **MicroVM Isolation**: Agent execution in ephemeral Firecracker VMs
- **Tournament Ranges**: Attack Range, Ghidra workbenches, CTF environments
- **Security Hardening**: CIS benchmark compliance, AppArmor, audit logging

## Quick Start

### Run in VM (Development)

```bash
# Clone the repo
cd backbay/infra/nix

# Build and run workbench VM
nix run .#vm-workbench

# Or build explicitly
nixos-rebuild build-vm --flake .#workbench
./result/bin/run-aegis-workbench-vm
```

### Build ISO

```bash
# Build bootable ISO
nix build .#iso

# Result in ./result/iso/
```

### Install on NixOS

```bash
# Add to your flake inputs
{
  inputs.aegis-nix.url = "github:backbay-labs/platform?dir=infra/nix";
}

# Import modules
{
  imports = [
    aegis-nix.nixosModules.default
  ];

  services.aegis.enable = true;
  aegis.hardening.enable = true;
}
```

## Configurations

### Workbench (Full Development)

```bash
nix run .#vm-workbench
```

Full-featured development workstation with:
- Hyprland desktop environment
- All security tools
- MicroVM ranges
- Mission Control

### Tournament (Competition Mode)

```bash
nixos-rebuild switch --flake .#tournament
```

Minimal, hardened configuration for CTF events:
- No network access for competitors
- Isolated microVM execution
- Deterministic environments
- Full audit trail

### Cleanroom (Enterprise)

```bash
nixos-rebuild switch --flake .#cleanroom
```

Maximum isolation for sensitive work:
- Air-gap capable
- Paranoid hardening
- Console-only interface
- Complete audit logging

## Module Reference

### `services.aegis`

```nix
services.aegis = {
  enable = true;
  
  policy = {
    egressMode = "allowlist";  # deny_all | allowlist | open
    allowedDomains = [ "api.openai.com" ];
    forbiddenPaths = [ "/etc/shadow" ];
    allowTools = [ "python" "node" ];
    onViolation = "cancel";  # cancel | isolate | revoke | escalate
  };
  
  kernel = {
    enable = true;
    port = 8420;
  };
  
  providers = {
    microvm.enable = true;
  };
};
```

### `aegis.hardening`

```nix
aegis.hardening = {
  enable = true;
  level = "strict";  # standard | strict | paranoid
  
  firewall = {
    enable = true;
    allowedTCPPorts = [ 22 ];
  };
  
  ssh = {
    passwordAuth = false;
    rootLogin = "no";
  };
  
  apparmor.enable = true;
  audit.enable = true;
};
```

### `aegis.desktop`

```nix
aegis.desktop = {
  enable = true;
  theme = "aegis-dark";
  terminal = "kitty";
  launcher = "wofi";
  
  missionControl = {
    enable = true;
    autostart = true;
  };
};
```

### `aegis.ranges`

```nix
aegis.ranges = {
  enable = true;
  hypervisor = "firecracker";  # firecracker | qemu | cloud-hypervisor
  
  workcells = {
    enable = true;
    maxConcurrent = 4;
    networkMode = "nat";  # isolated | nat | bridge
  };
  
  templates = {
    attackRange.enable = true;
    ghidraWorkbench.enable = true;
  };
};
```

## Directory Structure

```
aegis-nix/
├── flake.nix              # Flake entry point
├── flake.lock             # Pinned dependencies
├── README.md              # This file
│
├── modules/
│   ├── aegis/             # Core Aegis daemon + policy
│   ├── hardening/         # Security hardening options
│   ├── hyprland/          # Desktop environment
│   └── ranges/            # MicroVM range templates
│
├── packages/
│   ├── cyntra-kernel/     # Python kernel derivation
│   ├── aegis-daemon/      # Rust daemon derivation
│   └── mission-control/   # Electron app derivation
│
├── hosts/
│   ├── workbench/         # Full development config
│   ├── tournament/        # CTF competition config
│   └── cleanroom/         # Enterprise hardened config
│
└── secrets/               # Agenix secrets (gitignored)
```

## Security Features

### Hardening (Addresses Omarchy Gaps)

| Issue | Solution |
|-------|----------|
| LLMNR enabled | `services.resolved.llmnr = "false"` |
| Firewall not active | `networking.firewall.enable = true` |
| Weak sudo config | `Defaults passwd_tries=3` |
| No audit logging | `security.auditd.enable = true` |

### Kernel Hardening

- `lockdown=integrity` (or `confidentiality` in paranoid mode)
- `kptr_restrict=2`
- `dmesg_restrict=1`
- `kernel.yama.ptrace_scope=2`
- Module loading disabled after boot

### Network Hardening

- SYN cookies enabled
- Source routing disabled
- ICMP redirects blocked
- Martian packet logging

## Development

### Enter Development Shell

```bash
nix develop
```

Provides:
- Nix tools (nixpkgs-fmt, nil)
- Python 3.11 + pip
- Rust toolchain
- Node.js 20

### Format Nix Files

```bash
nixpkgs-fmt .
```

### Check Flake

```bash
nix flake check
```

## Integration with Cyntra

The system hash can be included in RunReceipts:

```python
# In Cyntra kernel
import subprocess

def get_system_hash() -> str:
    result = subprocess.run(
        ["nix-store", "--query", "--hash", 
         "/run/current-system"],
        capture_output=True, text=True
    )
    return result.stdout.strip()

# Include in RunReceipt
receipt.system_hash = get_system_hash()
```

This provides attestable proof of the execution environment.

## License

MIT License - See LICENSE file.
