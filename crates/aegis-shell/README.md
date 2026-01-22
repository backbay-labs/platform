# Aegis Shell

**Secure your Claude coworkers.**

Aegis Shell is a CLI wrapper that runs AI coding agents with policy enforcement, tamper-evident logging, and cryptographic receipts.

`--mode microvm` provides strong isolation. `--mode wasm` runs `.wasm` modules via Wasmtime+WASI (no native exec; no network by default). Non-Wasm commands still use a subprocess backend with IRM preflight checks.

## Quick Start

```bash
# Run Claude Code with policy enforcement (default mode)
aegis-shell -- claude-code

# Initialize a policy file
aegis-shell init

# View current configuration
aegis-shell status
```

## Features

- **Isolation Options**: Strong isolation via Firecracker microVMs (recommended for high risk)
- **Policy Enforcement**: Default-deny networking, path restrictions, command blocking
- **Inline Reference Monitors (IRM)**: Real-time policy enforcement at every host call
- **Tamper-Evident Logging**: SHA-256 hash-chained event ledger
- **Cryptographic Receipts**: RunReceipt v2 with ledger root for verification
- **Violation Reporting**: Clear, actionable feedback when operations are blocked

## Installation

```bash
# Build from source
cargo build --release -p aegis-shell

# Install to PATH
cargo install --path crates/aegis-shell
```

## Usage

### Basic Usage

```bash
# Wrap any command in a sandbox
aegis-shell -- <command>

# Examples
aegis-shell -- claude-code
aegis-shell -- codex
aegis-shell -- echo "hello world"
```

### Execution Modes

```bash
# Default: IRM-enforced subprocess mode (not a kernel sandbox)
aegis-shell -- claude-code

# Strong isolation: Firecracker microVM
aegis-shell --mode microvm -- claude-code

# WASI sandbox: run a `.wasm` module
aegis-shell --mode wasm -- ./agent.wasm

# Development: Local execution with guards only
aegis-shell --mode local -- echo "test"
```

### Custom Policy

```bash
# Initialize a policy file
aegis-shell init --output .aegis/policy.yaml

# Run with custom policy
aegis-shell --policy .aegis/policy.yaml -- claude-code

# Validate a policy file
aegis-shell policy validate .aegis/policy.yaml

# View effective policy
aegis-shell policy show
```

### JSON Output

```bash
# Get JSON output for tooling integration
aegis-shell --json -- echo "hello"
```

## Default Security Policy

Aegis Shell applies secure defaults out of the box:

### Network Egress (Allowlist Mode)

Only these domains are allowed by default:

| Category | Domains |
|----------|---------|
| AI APIs | api.anthropic.com, api.openai.com |
| Package Registries | pypi.org, registry.npmjs.org, crates.io |
| Source Control | *.github.com, *.gitlab.com |

### Forbidden Paths

These paths are always blocked:

- `~/.ssh/*` - SSH keys
- `~/.aws/*` - AWS credentials
- `~/.gnupg/*` - GPG keys
- `/etc/shadow`, `/etc/passwd` - System files
- `.env*` - Environment files

### Blocked Commands

These patterns are denied:

- `rm -rf /` - Destructive operations
- `curl.*|.*bash` - Remote code execution
- `dd if=` - Disk operations

## Policy File Format

```yaml
# .aegis/policy.yaml
version: "1.0"
name: "my-project-policy"

egress:
  mode: allowlist  # allowlist, denyAll, open
  allowed_domains:
    - api.anthropic.com
    - api.openai.com
  denied_domains:
    - "*.onion"
    - localhost

filesystem:
  allowed_roots:
    - "/workspace"
    - "/tmp"
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"

execution:
  denied_patterns:
    - "rm -rf /"
    - "curl.*|.*bash"

limits:
  max_execution_seconds: 300
  max_memory_mb: 4096

on_violation: cancel  # cancel, isolate, escalate
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  aegis-shell CLI                                            │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  Runner (WasmRunner | MicroVmRunner | LocalRunner)          │
│  - Manages execution lifecycle                              │
│  - Generates receipts                                       │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  IRM (Inline Reference Monitor)                             │
│  - Intercepts host calls                                    │
│  - Enforces policy                                          │
│  - Emits telemetry                                          │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  Adapter (ClaudeAdapter | GenericAdapter)                   │
│  - Agent-specific integration                               │
│  - Environment preparation                                  │
└─────────────────────────────────────────────────────────────┘
```

## IRM (Inline Reference Monitor)

The IRM layer provides real-time policy enforcement:

| Monitor | Enforces |
|---------|----------|
| **FilesystemMonitor** | Path allowlists, forbidden paths |
| **NetworkMonitor** | Domain allowlists, SSRF prevention |

Events are logged to a SHA-256 hash-chained ledger for tamper-evidence.

## Receipts

Every run generates a cryptographic receipt:

```json
{
  "version": "2.0.0",
  "receipt_id": "receipt-run-abc123",
  "universe": { "id": "aegis-shell", "name": "Aegis Shell" },
  "world": { "id": "wasm", "name": "Wasm Sandbox" },
  "run": {
    "id": "run-abc123",
    "timestamp": "2026-01-17T12:00:00Z"
  },
  "artifacts": {
    "ledger_root": "sha256:..."
  },
  "verdict": {
    "passed": true,
    "gate_id": "aegis-shell-irm"
  }
}
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `AEGIS_SANDBOXED` | Set to `1` when running in sandbox |
| `AEGIS_RUN_ID` | Current run identifier |
| `AEGIS_POLICY` | Path to active policy file |

## Commands Reference

| Command | Description |
|---------|-------------|
| `aegis-shell -- <cmd>` | Run a command in sandbox |
| `aegis-shell run <cmd>` | Explicit run subcommand |
| `aegis-shell init` | Create a new policy file |
| `aegis-shell status` | Show configuration status |
| `aegis-shell policy show` | Display effective policy |
| `aegis-shell policy validate <file>` | Validate a policy file |
| `aegis-shell receipts list` | List recent receipts |
| `aegis-shell violations list` | List policy violations |

## Development

```bash
# Run tests
cargo test -p aegis-shell

# Build with MicroVM support
cargo build -p aegis-shell --features microvm

# Run with verbose logging
aegis-shell -vv -- echo "debug"
```

## License

See LICENSE in the repository root.
