# TARGET_STRUCTURE.md - Hushclaw OSS Repository Layout

## Design Principles

1. **Modular Boundaries** - Clear separation between engine, runtime, CLI, daemon
2. **Language-First** - Rust core with Python/TypeScript bindings
3. **Minimal Dependencies** - Ship lean, add optional features
4. **OSS-Ready** - MIT license, good docs, clear contribution path
5. **B2C Focus** - Developer-friendly CLI, local-first operation

---

## Proposed Structure

```
hushclaw/
├── README.md                    # Project overview, quick start
├── LICENSE                      # MIT
├── CONTRIBUTING.md              # Contribution guidelines
├── SECURITY.md                  # Security policy & reporting
├── CHANGELOG.md                 # Release notes
├── .github/
│   ├── workflows/
│   │   ├── ci.yml              # Lint, test, build
│   │   ├── release.yml         # Release automation
│   │   └── security.yml        # Dependency audit
│   ├── ISSUE_TEMPLATE/
│   └── CODEOWNERS
│
├── crates/                      # Rust workspace
│   ├── Cargo.toml              # Workspace manifest
│   │
│   ├── hush-core/              # Core cryptographic primitives
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── signing.rs      # Ed25519 keypair, signatures
│   │       ├── hashing.rs      # SHA-256, Keccak-256
│   │       ├── merkle.rs       # Merkle tree construction
│   │       ├── receipt.rs      # Receipt types, signing
│   │       ├── canonical.rs    # Canonical JSON
│   │       └── error.rs
│   │
│   ├── hush-wasm/              # WASM bindings for browser
│   │   ├── Cargo.toml
│   │   ├── src/lib.rs
│   │   └── pkg/                # wasm-pack output
│   │
│   ├── hush-proxy/             # Network proxy utilities
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── dns.rs          # DNS interception
│   │       ├── sni.rs          # TLS SNI extraction
│   │       ├── policy.rs       # Domain matching
│   │       └── log.rs          # Connection logging
│   │
│   ├── hushclaw/               # Runtime/agent enforcement
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── runner/
│   │       │   ├── mod.rs
│   │       │   ├── local.rs    # Local process runner
│   │       │   ├── wasm.rs     # WASM sandbox runner
│   │       │   └── traits.rs   # Runner trait
│   │       ├── irm/            # Inline Reference Monitor
│   │       │   ├── mod.rs
│   │       │   ├── fs.rs       # Filesystem monitor
│   │       │   ├── net.rs      # Network monitor
│   │       │   └── exec.rs     # Execution monitor
│   │       ├── guards/
│   │       │   ├── mod.rs
│   │       │   ├── egress.rs   # Egress allowlist
│   │       │   ├── forbidden.rs # Forbidden paths
│   │       │   ├── secrets.rs  # Secret leak detection
│   │       │   └── patch.rs    # Patch integrity
│   │       ├── policy.rs       # Policy evaluation
│   │       ├── config.rs       # Runtime config
│   │       └── report.rs       # Execution reports
│   │
│   ├── hush-cli/               # CLI tool
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── main.rs
│   │       ├── commands/
│   │       │   ├── mod.rs
│   │       │   ├── verify.rs   # Verify receipts
│   │       │   ├── sign.rs     # Sign artifacts
│   │       │   ├── hash.rs     # Hash utilities
│   │       │   ├── policy.rs   # Policy lint/validate
│   │       │   ├── run.rs      # Run with enforcement
│   │       │   └── daemon.rs   # Daemon control
│   │       └── config.rs
│   │
│   └── hushd/                  # Daemon (systemd service)
│       ├── Cargo.toml
│       └── src/
│           ├── main.rs
│           ├── server.rs       # gRPC/HTTP server
│           ├── enforcement.rs  # Runtime enforcement
│           ├── ledger.rs       # Audit ledger
│           ├── attestation.rs  # TPM/system attestation
│           └── telemetry.rs    # Metrics/tracing
│
├── packages/                    # Language bindings
│   │
│   ├── hush-py/                # Python bindings
│   │   ├── pyproject.toml
│   │   ├── src/hush/
│   │   │   ├── __init__.py
│   │   │   ├── core.py         # Core primitives
│   │   │   ├── guards.py       # Guard implementations
│   │   │   ├── policy.py       # Policy evaluation
│   │   │   ├── attestation.py  # Rekor/EAS clients
│   │   │   └── shields.py      # Shield framework
│   │   └── tests/
│   │
│   ├── hush-ts/                # TypeScript SDK
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── verify.ts       # Receipt verification
│   │   │   ├── hash.ts         # Hash utilities
│   │   │   ├── merkle.ts       # Merkle proofs
│   │   │   └── attestation.ts  # Multi-chain fetch
│   │   └── tests/
│   │
│   └── hush-react/             # React hooks (optional)
│       ├── package.json
│       └── src/
│           ├── index.ts
│           └── useVerify.ts
│
├── rulesets/                    # Community rule packs
│   ├── default/
│   │   ├── ruleset.yaml        # Default policy
│   │   └── README.md
│   ├── strict/
│   │   ├── ruleset.yaml        # Paranoid mode
│   │   └── README.md
│   ├── ai-agent/
│   │   ├── ruleset.yaml        # AI agent defaults
│   │   └── README.md
│   └── cicd/
│       ├── ruleset.yaml        # CI/CD pipeline
│       └── README.md
│
├── examples/
│   ├── rust/
│   │   ├── basic-verification/ # Verify a receipt
│   │   ├── policy-enforcement/ # Run with policy
│   │   └── custom-guard/       # Implement a guard
│   ├── python/
│   │   ├── verify-receipt/
│   │   ├── shield-alerts/
│   │   └── attestation-chain/
│   ├── typescript/
│   │   ├── browser-verify/
│   │   └── node-sdk/
│   └── docker/
│       ├── hushd-compose.yaml
│       └── Dockerfile.hushd
│
├── docs/
│   ├── getting-started.md
│   ├── architecture.md
│   ├── policy-reference.md
│   ├── guards-reference.md
│   ├── attestation-guide.md
│   ├── api/
│   │   ├── rust.md
│   │   ├── python.md
│   │   └── typescript.md
│   └── recipes/
│       ├── claude-code-integration.md
│       ├── github-actions.md
│       └── self-hosted-runner.md
│
├── scripts/
│   ├── build-wasm.sh
│   ├── release.sh
│   └── benchmark.sh
│
└── tests/
    ├── integration/
    │   ├── e2e-verification.rs
    │   └── policy-enforcement.rs
    └── fixtures/
        ├── receipts/
        └── policies/
```

---

## Crate Dependency Graph

```
┌─────────────────────────────────────────────────────────────┐
│  hush-cli                                                   │
│  (user-facing CLI)                                          │
└─────────────────────────────┬───────────────────────────────┘
                              │
            ┌─────────────────┴─────────────────┐
            ▼                                   ▼
┌───────────────────────┐           ┌───────────────────────┐
│  hushclaw             │           │  hushd                │
│  (runtime/agent)      │           │  (daemon)             │
└───────────┬───────────┘           └───────────┬───────────┘
            │                                   │
            ├───────────────┬───────────────────┤
            ▼               ▼                   ▼
┌───────────────┐  ┌───────────────┐  ┌───────────────────┐
│  hush-core    │  │  hush-proxy   │  │  (platform deps)  │
│  (crypto)     │  │  (network)    │  │  tpm, systemd     │
└───────────────┘  └───────────────┘  └───────────────────┘
            │
            ▼
┌───────────────┐
│  hush-wasm    │
│  (browser)    │
└───────────────┘
```

---

## Feature Flags

### hush-core
```toml
[features]
default = []
serde = ["dep:serde"]
wasm = ["dep:wasm-bindgen"]
```

### hushclaw
```toml
[features]
default = ["local-runner"]
local-runner = []
wasm-runner = ["dep:wasmtime"]
all-guards = ["guard-egress", "guard-secrets", "guard-forbidden", "guard-patch"]
```

### hushd
```toml
[features]
default = ["grpc", "http"]
grpc = ["dep:tonic"]
http = ["dep:axum"]
tpm = ["dep:tss-esapi"]
systemd = ["dep:systemd"]
```

---

## Package Names

| Crate/Package | Name | Registry |
|---------------|------|----------|
| Rust core | `hush-core` | crates.io |
| Rust runtime | `hushclaw` | crates.io |
| Rust CLI | `hush-cli` | crates.io |
| Rust daemon | `hushd` | crates.io |
| Rust proxy | `hush-proxy` | crates.io |
| Rust WASM | `hush-wasm` | crates.io |
| Python | `hush` | PyPI |
| TypeScript | `@hushclaw/sdk` | npm |
| TypeScript React | `@hushclaw/react` | npm |

---

## Versioning Strategy

- **Workspace version**: All crates share major.minor version
- **SemVer**: Standard semantic versioning
- **Stability**: 0.x for initial development, 1.0 for stable API
- **MSRV**: Rust 1.75+ (async traits stable)

---

## Build Matrix

| Target | Tier | Notes |
|--------|------|-------|
| x86_64-unknown-linux-gnu | 1 | Primary target |
| aarch64-unknown-linux-gnu | 1 | ARM Linux |
| x86_64-apple-darwin | 1 | Intel Mac |
| aarch64-apple-darwin | 1 | Apple Silicon |
| x86_64-pc-windows-msvc | 2 | Windows |
| wasm32-unknown-unknown | 1 | Browser |
| wasm32-wasi | 2 | WASI |
