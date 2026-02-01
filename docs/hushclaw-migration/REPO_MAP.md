# REPO_MAP.md - Glia Fab Monorepo Structure

## Overview

Glia Fab is a large-scale monorepo for AI agent orchestration, game development, and verification infrastructure.

## Top-Level Structure

```
glia-fab/
├── .github/workflows/          # CI/CD (ci.yml, aegisnet-image.yml, etc.)
├── .aegis/                     # Aegis policy configs
│   └── default-policy.yaml
├── .cyntra/                    # Cyntra kernel config
│   └── config.yaml
├── .claude/skills/             # Claude Code skill definitions
├── .mcp.json                   # MCP server configuration
├── .mise.toml                  # Tool version management
├── .pre-commit-config.yaml     # Git hooks
│
├── apps/                       # Application clusters (11 clusters)
│   ├── backbay/               # Game platform (web, bff, adapters)
│   ├── origin/                # LLM agent interface (desktop/Tauri, mobile)
│   ├── aegis/                 # Security cluster
│   └── ...
│
├── crates/                     # Rust workspace (38+ crates)
│   ├── Cargo.toml             # Workspace manifest
│   ├── aegis-daemon/          # ⭐ SECURITY: Main daemon
│   ├── aegis-shell/           # ⭐ SECURITY: Secure execution
│   ├── aegis-proxy-core/      # ⭐ SECURITY: Proxy utilities
│   ├── aegis-kernel-loader/   # ⭐ SECURITY: Kernel loading
│   ├── aegisnet/              # ⭐ SECURITY: Verification market
│   ├── cyntra-trust/          # ⭐ SECURITY: Crypto primitives
│   ├── cyntra-trust-wasm/     # ⭐ SECURITY: WASM crypto
│   ├── workcell-os/           # ⭐ SECURITY: Sandbox OS
│   ├── cyntra-core/           # Orchestrator core
│   ├── cyntra-cli/            # CLI
│   ├── ai-*/                  # AI behavior (goap, htn, bt, etc.)
│   └── logos-*/               # Formal reasoning (Z3)
│
├── packages/                   # Shared TypeScript/Python packages
│   ├── verify/                # ⭐ SECURITY: Browser verification
│   ├── membrane/              # ⭐ SECURITY: Web3 attestation
│   ├── bb-ui/                 # UI components (incl. speakeasy)
│   ├── agents/                # Agent SDK (Python)
│   └── commons-py/            # Shared Python utils
│
├── kernel/                     # Python orchestrator
│   ├── src/cyntra/
│   │   ├── core/              # Scheduler, dispatcher, runner
│   │   ├── trust/             # ⭐ SECURITY: Full trust layer
│   │   │   ├── aegis/         # Guards, detections, engine
│   │   │   ├── primitives/    # Merkle, envelope, verifier
│   │   │   ├── attestation/   # Rekor, EAS
│   │   │   ├── shields/       # Security shields
│   │   │   ├── protocol/      # Task protocol, challenges
│   │   │   ├── governance/    # Audit, incidents
│   │   │   ├── underwriting/  # Tranches, products
│   │   │   ├── economics/     # Loss curves, pricing
│   │   │   └── ...
│   │   ├── domain/skills/     # Sleeptime, dynamics
│   │   └── infra/             # CLI, API, MCP
│   └── tests/
│
├── fab/                        # 3D asset pipeline
├── skills/                     # Cyntra skill modules
├── infra/                      # Infrastructure (AWS, Terraform, Solana)
├── research/                   # Research projects
├── docs/                       # Documentation
└── scripts/                    # Utility scripts
```

## Languages & Tooling

| Language | Primary Use | Build Tool |
|----------|-------------|------------|
| Rust 1.85 | Core security, crypto, daemon | Cargo |
| Python 3.12 | Orchestrator, guards, ML | uv workspace |
| TypeScript | Apps, UI, verification | Bun 1.1.24 |
| Node 24.11.0 | Build tooling | npm/bun |

## Build Commands

```bash
# Tool management
mise install                    # Install all tools

# Rust (crates/)
cargo build --release -p aegis-daemon
cargo build --release -p aegis-shell
cargo build --release -p cyntra-trust
cargo test --workspace

# Python (kernel/)
uv sync --project kernel --extra dev
uv run --project kernel pytest -v

# TypeScript
bun install
bun run --cwd packages/verify build
bun run --cwd packages/membrane build

# CI equivalent
mise run test
```

## CI Workflows

| Workflow | Purpose |
|----------|---------|
| ci.yml | Python lint/test, Rust check, TS typecheck |
| aegisnet-image.yml | Build aegisnet Docker image |
| desktop-quality.yml | Desktop app quality gates |
| fab-gate.yml | 3D asset validation |

## Key Configuration Files

- `.mise.toml` - Task definitions (200+ lines)
- `.mcp.json` - MCP servers (firecrawl, cyntra)
- `.pre-commit-config.yaml` - Git hooks
- `eslint.config.mjs` - TS linting
- `pyproject.toml` - Python workspace
- `crates/Cargo.toml` - Rust workspace
