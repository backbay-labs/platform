---
name: hushclaw-ws1-oss-repo
description: Create the hushclaw OSS repository structure with Rust workspace
---

# Workstream 1: Hushclaw OSS Repository

Extend the existing hushclaw OSS repository with the full structure based on the migration plan.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
This workstream should work within that existing structure, not create a new repo from scratch.
Review what already exists and fill in any missing components.

## Objective

Extend the existing `../hushclaw/` repository to match the structure defined in `docs/hushclaw-migration/TARGET_STRUCTURE.md`.
First audit what exists, then fill in missing crates and files.

## Deliverables

### 1. Rust Workspace Setup

Review existing `../hushclaw/` and ensure workspace Cargo.toml matches target structure:

```
hushclaw/
├── Cargo.toml                 # Workspace manifest
├── README.md
├── LICENSE                    # MIT
├── CONTRIBUTING.md
├── SECURITY.md
├── .github/
│   ├── workflows/
│   │   ├── ci.yml
│   │   └── release.yml
│   └── CODEOWNERS
└── crates/
    ├── hush-core/            # Crypto primitives
    │   ├── Cargo.toml
    │   └── src/
    │       ├── lib.rs
    │       ├── signing.rs    # Ed25519 (from cyntra-trust)
    │       ├── hashing.rs    # SHA-256, Keccak-256
    │       ├── merkle.rs     # Merkle trees
    │       ├── canonical.rs  # RFC 8785 canonical JSON
    │       ├── receipt.rs    # Receipt types
    │       └── error.rs
    ├── hush-wasm/            # WASM bindings
    │   ├── Cargo.toml
    │   └── src/lib.rs
    ├── hush-proxy/           # Network utilities
    │   ├── Cargo.toml
    │   └── src/
    │       ├── lib.rs
    │       ├── dns.rs
    │       ├── sni.rs
    │       └── policy.rs
    ├── hushclaw/             # Runtime guards
    │   ├── Cargo.toml
    │   └── src/
    │       ├── lib.rs
    │       ├── engine.rs
    │       ├── event.rs
    │       ├── decision.rs
    │       ├── policy.rs
    │       └── guards/
    │           ├── mod.rs
    │           ├── forbidden_path.rs
    │           ├── egress.rs
    │           ├── secret_leak.rs
    │           ├── patch_integrity.rs
    │           └── mcp_tool.rs
    ├── hush-cli/             # CLI tool
    │   ├── Cargo.toml
    │   └── src/
    │       ├── main.rs
    │       └── commands/
    └── hushd/                # Daemon
        ├── Cargo.toml
        └── src/
            └── main.rs
```

### 2. Copy Core Crypto from cyntra-trust

Extract and adapt from `crates/cyntra-trust/src/`:
- `signing.rs` → `hush-core/src/signing.rs`
- `hashing.rs` → `hush-core/src/hashing.rs`
- `merkle.rs` → `hush-core/src/merkle.rs`
- `canonical_json.rs` → `hush-core/src/canonical.rs`
- `receipt.rs` → `hush-core/src/receipt.rs` (simplified, remove PlaySession)

### 3. Copy Guards from aegis-daemon

Extract and adapt from `crates/aegis-daemon/src/guards/`:
- `mod.rs` → `hushclaw/src/guards/mod.rs` (Guard trait + registry)
- `forbidden_path.rs` → `hushclaw/src/guards/forbidden_path.rs`
- `egress_allowlist.rs` → `hushclaw/src/guards/egress.rs`
- `secret_leak.rs` → `hushclaw/src/guards/secret_leak.rs`
- `patch_integrity.rs` → `hushclaw/src/guards/patch_integrity.rs`
- `mcp_tool.rs` → `hushclaw/src/guards/mcp_tool.rs`

### 4. Copy Proxy Utilities

Extract from `crates/aegis-proxy-core/src/`:
- `dns.rs` → `hush-proxy/src/dns.rs`
- `sni.rs` → `hush-proxy/src/sni.rs`
- `policy.rs` → `hush-proxy/src/policy.rs`

### 5. Create Default Rulesets

```
hushclaw/rulesets/
├── default/
│   ├── ruleset.yaml
│   └── README.md
├── strict/
│   └── ruleset.yaml
├── ai-agent/
│   └── ruleset.yaml
└── cicd/
    └── ruleset.yaml
```

### 6. CI/CD Setup

`.github/workflows/ci.yml`:
- cargo fmt --check
- cargo clippy
- cargo test
- cargo test --features all
- cargo audit

## Key Refactors

1. **Rename types**:
   - `RunReceipt` → `Receipt`
   - `SignedRunReceipt` → `SignedReceipt`
   - `cyntra_trust` → `hush_core`

2. **Remove Glia-specific fields**:
   - Remove `PlaySession`, `PlayStream` from receipts
   - Keep generic `metadata: HashMap<String, Value>`

3. **Simplify policy schema**:
   - Remove Cyntra-specific config
   - Use simpler YAML structure per HUSH_ENGINE_INTEGRATION.md

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan for extending the repo
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify builds, tests pass before done

## Acceptance Criteria

- [ ] `cargo build` succeeds in workspace
- [ ] `cargo test` passes with >80% coverage
- [ ] All crates have proper Cargo.toml with MIT license
- [ ] README.md has quick start instructions
- [ ] CI workflow passes
- [ ] No Glia-specific imports remain

## Source References

- `docs/hushclaw-migration/TARGET_STRUCTURE.md`
- `docs/hushclaw-migration/MIGRATION_MATRIX.md`
- `docs/hushclaw-migration/PLAN.md` (Phase 1)
- `crates/cyntra-trust/src/`
- `crates/aegis-daemon/src/guards/`
- `crates/aegis-proxy-core/src/`
