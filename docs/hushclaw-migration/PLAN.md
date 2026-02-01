# PLAN.md - Phased Migration Plan

## Overview

Total estimated effort: **8-12 weeks** to MVP v0.1

---

## Phase 0: Repository Bootstrap

**Duration:** 3-5 days
**Owner:** Maintainer

### Tasks

- [ ] **Create hushclaw GitHub repo**
  - Initialize with README, LICENSE (MIT), .gitignore
  - Set up branch protection on `main`
  - Configure issue/PR templates

- [ ] **Set up Rust workspace**
  - Create `crates/Cargo.toml` workspace manifest
  - Configure workspace dependencies (serde, tokio, etc.)
  - Set MSRV to 1.75

- [ ] **Set up CI/CD**
  - `.github/workflows/ci.yml`: cargo test, clippy, fmt, audit
  - `.github/workflows/release.yml`: automated releases
  - Configure Dependabot for dependency updates

- [ ] **Set up documentation site**
  - Configure mdBook or Docusaurus
  - Create initial structure (getting-started, api, guides)
  - Set up GitHub Pages deployment

- [ ] **Add development tooling**
  - `.rustfmt.toml` with project style
  - `clippy.toml` with lint configuration
  - `deny.toml` for cargo-deny (license checks)
  - `mise.toml` for tool versions

### Acceptance Criteria
- [ ] `cargo build` succeeds on empty workspace
- [ ] CI passes with empty crates
- [ ] README has project description and badges

---

## Phase 1: Core Engine (hush-core)

**Duration:** 1-2 weeks
**Depends on:** Phase 0

### Tasks

- [ ] **Migrate cyntra-trust → hush-core**
  ```bash
  # Files to copy
  crates/cyntra-trust/src/signing.rs
  crates/cyntra-trust/src/hashing.rs
  crates/cyntra-trust/src/merkle.rs
  crates/cyntra-trust/src/ct_merkle.rs
  crates/cyntra-trust/src/receipt.rs
  crates/cyntra-trust/src/canonical_json.rs
  crates/cyntra-trust/src/error.rs
  ```

- [ ] **Rename and refactor**
  - Rename `RunReceipt` → `Receipt`
  - Rename `SignedRunReceipt` → `SignedReceipt`
  - Remove Cyntra-specific fields (PlaySession, etc.)
  - Keep generic `metadata: HashMap<String, Value>`

- [ ] **Add comprehensive tests**
  - Port existing tests from cyntra-trust
  - Add property-based tests (proptest)
  - Add fuzzing targets (cargo-fuzz)

- [ ] **Create hush-wasm**
  - Copy and adapt cyntra-trust-wasm
  - Rename exports (`verify_receipt` → `verifyReceipt`)
  - Add wasm-pack build script
  - Publish to npm as `@hushclaw/wasm`

- [ ] **Write documentation**
  - API reference for all public types
  - Example usage for common operations
  - Security considerations

### Code Moves

| Source | Destination |
|--------|-------------|
| `crates/cyntra-trust/src/signing.rs` | `crates/hush-core/src/signing.rs` |
| `crates/cyntra-trust/src/hashing.rs` | `crates/hush-core/src/hashing.rs` |
| `crates/cyntra-trust/src/merkle.rs` | `crates/hush-core/src/merkle.rs` |
| `crates/cyntra-trust/src/receipt.rs` | `crates/hush-core/src/receipt.rs` |
| `crates/cyntra-trust/src/canonical_json.rs` | `crates/hush-core/src/canonical.rs` |
| `crates/cyntra-trust-wasm/src/lib.rs` | `crates/hush-wasm/src/lib.rs` |

### Refactors

1. **Receipt schema simplification**
   ```rust
   // Before (cyntra-trust)
   pub struct RunReceipt {
       pub run: RunInfo,
       pub artifact_root: String,
       pub event_count: usize,
       pub play_session: Option<PlaySession>,  // REMOVE
       pub play_stream: Option<PlayStream>,    // REMOVE
       // ...
   }

   // After (hush-core)
   pub struct Receipt {
       pub id: String,
       pub artifact_root: String,
       pub event_count: usize,
       pub metadata: HashMap<String, Value>,  // Generic extensibility
       pub created_at: DateTime<Utc>,
   }
   ```

2. **Module naming**
   - `cyntra_trust` → `hush_core`
   - `cyntra_trust_wasm` → `hush_wasm`

### Acceptance Criteria
- [ ] `cargo test -p hush-core` passes
- [ ] WASM builds and tests pass in browser
- [ ] Published to crates.io as `hush-core`
- [ ] Published to npm as `@hushclaw/wasm`
- [ ] Documentation site has API reference

---

## Phase 2: CLI Tool (hush-cli)

**Duration:** 1 week
**Depends on:** Phase 1

### Tasks

- [ ] **Create hush-cli crate**
  - Use clap for argument parsing
  - Implement subcommands

- [ ] **Implement core commands**
  ```
  hush verify <receipt.json>      # Verify a signed receipt
  hush hash <file>                # Compute SHA-256/Keccak-256
  hush sign <file> --key <key>    # Sign a file/receipt
  hush keygen                     # Generate Ed25519 keypair
  hush merkle <files...>          # Compute Merkle root
  ```

- [ ] **Add policy commands**
  ```
  hush policy lint <policy.yaml>  # Validate policy syntax
  hush policy show                # Show effective policy
  hush policy test <event.json>   # Test event against policy
  ```

- [ ] **Add shell completions**
  - Bash, Zsh, Fish, PowerShell
  - Install instructions in docs

### Acceptance Criteria
- [ ] `hush verify` works on sample receipts
- [ ] `hush policy lint` validates policy files
- [ ] Published to crates.io with install instructions
- [ ] Homebrew formula created

---

## Phase 3: Runtime Guards (hushclaw)

**Duration:** 2-3 weeks
**Depends on:** Phase 1

### Tasks

- [ ] **Create hushclaw crate structure**
  ```
  hushclaw/
  ├── src/
  │   ├── lib.rs
  │   ├── guards/
  │   ├── irm/
  │   ├── runner/
  │   └── policy.rs
  ```

- [ ] **Migrate guards from aegis-daemon**
  ```bash
  # Files to copy and adapt
  crates/aegis-daemon/src/guards/mod.rs
  crates/aegis-daemon/src/guards/forbidden_path.rs
  crates/aegis-daemon/src/guards/egress_allowlist.rs
  crates/aegis-daemon/src/guards/secret_leak.rs
  crates/aegis-daemon/src/guards/patch_integrity.rs
  ```

- [ ] **Migrate IRM from aegis-shell**
  ```bash
  # Files to copy and adapt
  crates/aegis-shell/src/irm/mod.rs
  crates/aegis-shell/src/irm/fs.rs
  crates/aegis-shell/src/irm/net.rs
  crates/aegis-shell/src/irm/exec.rs
  ```

- [ ] **Migrate proxy utilities**
  ```bash
  # Files to copy as-is
  crates/aegis-proxy-core/src/dns.rs
  crates/aegis-proxy-core/src/sni.rs
  crates/aegis-proxy-core/src/policy.rs
  crates/aegis-proxy-core/src/log.rs
  ```

- [ ] **Implement policy engine**
  - YAML policy parsing
  - Policy evaluation API
  - Policy merging (base + override)

- [ ] **Add local runner**
  - Process spawning with monitoring
  - Output capture
  - Timeout handling

### Code Moves

| Source | Destination |
|--------|-------------|
| `aegis-daemon/src/guards/*` | `hushclaw/src/guards/*` |
| `aegis-shell/src/irm/*` | `hushclaw/src/irm/*` |
| `aegis-proxy-core/src/*` | `hush-proxy/src/*` |
| `aegis-shell/src/runner/local.rs` | `hushclaw/src/runner/local.rs` |
| `aegis-shell/src/config.rs` | `hushclaw/src/config.rs` |

### Refactors

1. **Remove Glia-specific event types**
   ```rust
   // Remove: SatelliteReport, PlaySession, etc.
   // Keep: FileRead, FileWrite, CommandExec, NetworkEgress, ToolCall
   ```

2. **Simplify policy config**
   ```yaml
   # Before (Glia)
   egress:
     mode: allowlist
     allowed_domains: [...]
     # ... many Glia-specific fields

   # After (Hushclaw)
   egress:
     mode: allowlist | denylist | open
     allow: [...]
     deny: [...]
   ```

### Acceptance Criteria
- [ ] All guards pass existing tests
- [ ] Policy lint validates sample policies
- [ ] Local runner can execute and monitor processes
- [ ] `hush run --policy <file> -- <command>` works

---

## Phase 4: Daemon (hushd)

**Duration:** 2-3 weeks
**Depends on:** Phase 3

### Tasks

- [ ] **Create hushd crate**
  - gRPC API (tonic) and HTTP API (axum)
  - Configuration file support
  - Logging and metrics

- [ ] **Implement core daemon features**
  - Policy enforcement via API
  - Audit ledger (SQLite backend)
  - Real-time event streaming

- [ ] **Add system integration**
  - systemd service file
  - macOS launchd plist
  - Docker image

- [ ] **Add CLI daemon commands**
  ```
  hush daemon start
  hush daemon stop
  hush daemon status
  hush daemon logs
  ```

- [ ] **Implement attestation (optional feature)**
  - TPM 2.0 attestation (Linux)
  - System hash collection
  - Receipt signing

### Acceptance Criteria
- [ ] `hushd` runs as systemd service
- [ ] API accepts policy check requests
- [ ] Audit ledger records all events
- [ ] Docker image published to GHCR

---

## Phase 5: Rulesets & Examples

**Duration:** 1-2 weeks
**Depends on:** Phase 3

### Tasks

- [ ] **Create default ruleset**
  - Migrate `.aegis/default-policy.yaml`
  - Document all rules with rationale
  - Add examples for each guard

- [ ] **Create specialized rulesets**
  - `strict/` - Paranoid security mode
  - `ai-agent/` - AI agent defaults (Claude, GPT, etc.)
  - `cicd/` - CI/CD pipeline mode

- [ ] **Create examples**
  - Rust: basic verification, custom guard
  - Python: attestation chain verification
  - TypeScript: browser verification
  - Docker: compose with hushd

- [ ] **Write integration guides**
  - Claude Code integration
  - GitHub Actions integration
  - Self-hosted runner setup

### Acceptance Criteria
- [ ] All examples compile and run
- [ ] Rulesets are well-documented
- [ ] Integration guides tested end-to-end

---

## Phase 6: Python & TypeScript SDKs

**Duration:** 2-3 weeks
**Depends on:** Phase 1, Phase 3

### Tasks

- [ ] **Create hush-py package**
  - PyO3 bindings for hush-core (optional)
  - Pure Python guard implementations
  - Attestation clients (Rekor, EAS)

- [ ] **Migrate Python guards**
  ```bash
  # Files to migrate
  kernel/src/cyntra/trust/aegis/guards/*.py
  kernel/src/cyntra/trust/primitives/*.py
  kernel/src/cyntra/trust/attestation/*.py
  ```

- [ ] **Create @hushclaw/sdk package**
  - TypeScript types matching Rust
  - WASM loader utilities
  - Attestation chain fetchers

- [ ] **Migrate TypeScript code**
  ```bash
  # Files to migrate
  packages/verify/src/*
  packages/membrane/src/lib/* (selected)
  ```

### Acceptance Criteria
- [ ] `pip install hush` works
- [ ] `npm install @hushclaw/sdk` works
- [ ] All language SDKs have parity on core features
- [ ] Published to PyPI and npm

---

## Release Milestones

### v0.1.0-alpha (Week 4)
- hush-core published
- hush-wasm published
- hush-cli basic commands

### v0.1.0-beta (Week 8)
- hushclaw runtime
- hushd daemon
- Default rulesets

### v0.1.0 (Week 12)
- Python SDK
- TypeScript SDK
- Full documentation
- Community examples

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Crypto primitives have bugs | Extensive testing, fuzzing, external audit |
| Policy engine is too complex | Start simple, iterate based on feedback |
| Cross-platform issues | CI matrix covers Linux, macOS, Windows |
| WASM bundle too large | Tree-shaking, feature flags |
| Breaking changes | SemVer, deprecation warnings |

---

## Success Metrics

- **Adoption:** 100+ GitHub stars in first month
- **Quality:** Zero critical security issues
- **Coverage:** 80%+ test coverage on core
- **Docs:** All public APIs documented
- **Community:** 5+ external contributors
