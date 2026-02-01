# OPENCLAW_CUTLINES.md - Integration Boundaries

This document defines the explicit boundaries between hushclaw (OSS security primitive) and OpenClaw (agent orchestrator), ensuring hushclaw remains independently useful while OpenClaw can leverage it effectively.

---

## Core Principle

**hushclaw is a security primitive, not an orchestrator.**

```
OpenClaw imports hushclaw.
hushclaw MUST NOT import OpenClaw.
```

---

## Boundary Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              OpenClaw (Orchestrator)                             │
│  ┌─────────────────┐  ┌────────────────┐  ┌─────────────────┐  ┌─────────────┐  │
│  │ Agent Lifecycle │  │ Task Scheduler │  │  Tool Registry  │  │  Sessions   │  │
│  │   Management    │  │   & Routing    │  │   & Dispatch    │  │  & State    │  │
│  └────────┬────────┘  └────────┬───────┘  └────────┬────────┘  └──────┬──────┘  │
│           │                    │                   │                  │         │
│           └───────────────┬────┴───────────────────┴──────────────────┘         │
│                           │                                                      │
│                           ▼                                                      │
│                 ┌─────────────────────┐                                          │
│                 │  OpenClaw Adapter   │  ← Thin bridge layer                     │
│                 │  (lives in OpenClaw)│                                          │
│                 └──────────┬──────────┘                                          │
└────────────────────────────│────────────────────────────────────────────────────┘
                             │
═══════════════════════════════════════════════════════════════════════════════════
                             │ Public API boundary
                             ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              hushclaw (OSS Security)                             │
│  ┌─────────────────┐  ┌────────────────┐  ┌─────────────────┐  ┌─────────────┐  │
│  │   Policy Engine │  │     Guards     │  │  Crypto Core    │  │     CLI     │  │
│  │   (evaluation)  │  │ (enforcement)  │  │ (signing/hash)  │  │   (tools)   │  │
│  └─────────────────┘  └────────────────┘  └─────────────────┘  └─────────────┘  │
│  ┌─────────────────┐  ┌────────────────┐  ┌─────────────────┐  ┌─────────────┐  │
│  │    Local IRM    │  │ WASM Sandbox   │  │     Proxy       │  │   Daemon    │  │
│  │   (fs/net/exec) │  │   (wasmtime)   │  │  (DNS/SNI/log)  │  │   (hushd)   │  │
│  └─────────────────┘  └────────────────┘  └─────────────────┘  └─────────────┘  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## What MUST Live in hushclaw (NOT OpenClaw)

These are the core security primitives that hushclaw provides:

### 1. Policy Engine
- YAML policy parsing and validation
- Policy evaluation logic
- Policy merging (base + override)
- Built-in policy schemas

### 2. Guard Implementations
- `EgressGuard` - Network egress allowlist/denylist
- `ForbiddenPathGuard` - Filesystem access control
- `SecretLeakGuard` - Secret/credential detection
- `PatchIntegrityGuard` - Code modification validation
- Guard trait and registry

### 3. Crypto Primitives (hush-core)
- Ed25519 signing and verification
- SHA-256 / Keccak-256 hashing
- Merkle tree construction and proofs
- Receipt types and schemas
- Canonical JSON serialization

### 4. Inline Reference Monitor (IRM)
- Filesystem operation interception
- Network operation monitoring
- Process execution monitoring
- Event emission API

### 5. Runners
- Local process runner
- WASM sandbox runner
- Runner trait for extensibility

### 6. CLI Tool (hush-cli)
- `hush verify` - Receipt verification
- `hush sign` - Artifact signing
- `hush hash` - Hash utilities
- `hush policy lint` - Policy validation
- `hush run` - Execution with enforcement
- `hush daemon` - Daemon control

### 7. Daemon (hushd)
- gRPC/HTTP API for policy checks
- Audit ledger (SQLite)
- Event streaming
- System attestation (TPM optional)

### 8. Network Utilities (hush-proxy)
- DNS interception
- TLS SNI extraction
- Domain policy matching
- Connection logging

---

## What MUST Live in OpenClaw (NOT hushclaw)

These are orchestration concerns specific to agent systems:

### 1. Agent Lifecycle Management
- Agent spawning and termination
- Agent state machine (pending, running, complete, failed)
- Agent identity and credentials
- Agent heartbeat and health checks

### 2. Task Scheduling and Routing
- Task queue management
- Priority and scheduling logic
- Routing rules (which agent handles what)
- Retry and backoff logic
- Timeout management

### 3. Tool Registry and Dispatch
- Tool definitions and schemas
- Tool invocation routing
- Tool result handling
- Tool capability discovery

### 4. Session and State Management
- Conversation history
- Context window management
- Memory and persistence
- Session lifecycle

### 5. OpenClaw-Specific Configuration
- Agent configuration schemas
- OpenClaw-specific policy extensions
- Integration settings
- Deployment configuration

### 6. OpenClaw Hooks and Events
- Agent lifecycle hooks (onStart, onComplete, onError)
- Task lifecycle hooks
- Custom event handlers
- Telemetry integration points

### 7. OpenClaw Adapter Layer
```rust
// OpenClaw's responsibility to create this adapter
// File: openclaw/src/security/hush_adapter.rs

use hushclaw::{GuardRegistry, Policy, PolicyResult, Event};

pub struct OpenClawSecurityAdapter {
    registry: GuardRegistry,
}

impl OpenClawSecurityAdapter {
    pub fn new(policy: Policy) -> Self { /* ... */ }

    /// Convert OpenClaw events to hushclaw events
    pub fn evaluate_agent_action(&self, action: &AgentAction) -> PolicyResult {
        let hush_event = self.convert_to_hush_event(action);
        self.registry.evaluate(&hush_event)
    }

    /// OpenClaw-specific: blocked action handling
    pub fn handle_blocked_action(&self, action: &AgentAction, result: &PolicyResult) {
        // OpenClaw-specific logging, alerting, rollback
    }
}
```

---

## What SHOULD Be Optional/Pluggable

These extension points allow customization without modifying core code:

### 1. Custom Guards (Plugin Interface)
```rust
// In hushclaw - defines the extension point
pub trait Guard: Send + Sync {
    fn name(&self) -> &str;
    fn evaluate(&self, event: &Event, policy: &Policy) -> GuardResult;
}

pub trait GuardFactory: Send + Sync {
    fn create(&self, config: &GuardConfig) -> Box<dyn Guard>;
}

// Extension point: register custom guards
pub struct GuardRegistry {
    pub fn register_factory(&mut self, name: &str, factory: Box<dyn GuardFactory>);
}
```

### 2. Custom Rulesets
```yaml
# Rulesets can be loaded from:
# - Built-in: hushclaw:default, hushclaw:strict, hushclaw:ai-agent
# - File: file:///path/to/policy.yaml
# - URL: https://example.com/policy.yaml
# - Custom scheme: openclaw:production, mycompany:internal

extends: hushclaw:ai-agent

custom_rules:
  # Users can add custom rules that hushclaw evaluates
```

### 3. Attestation Backends
```rust
// In hushclaw - defines the extension point
pub trait AttestationBackend: Send + Sync {
    fn name(&self) -> &str;
    fn anchor(&self, receipt: &Receipt) -> Result<AttestationProof>;
    fn verify(&self, proof: &AttestationProof) -> Result<bool>;
}

// Built-in: Rekor (Sigstore), EAS (Ethereum)
// Pluggable: Custom backends (Solana, IPFS, etc.)
```

### 4. Telemetry Exporters
```rust
// In hushclaw - defines the extension point
pub trait TelemetryExporter: Send + Sync {
    fn export_event(&self, event: &AuditEvent);
    fn export_metric(&self, metric: &Metric);
}

// Built-in: stdout, file, OpenTelemetry
// Pluggable: Custom exporters (Datadog, CloudWatch, etc.)
```

### 5. Storage Backends (for hushd)
```rust
// In hushd - defines the extension point
pub trait AuditLedger: Send + Sync {
    fn append(&self, event: &AuditEvent) -> Result<()>;
    fn query(&self, filter: &EventFilter) -> Result<Vec<AuditEvent>>;
}

// Built-in: SQLite, file
// Pluggable: Custom backends (PostgreSQL, S3, etc.)
```

---

## Explicit "Will Not Do" List

hushclaw integration with OpenClaw WILL NOT provide:

### Authentication / Authorization
- User login/logout
- OAuth/OIDC flows
- JWT token management
- Role-based access control (RBAC)
- Permission management

**Reason:** Auth is deployment-specific. OpenClaw handles user auth; hushclaw trusts the caller's identity assertion.

### User Management
- User registration
- Profile management
- Team/organization management
- Invitation flows

**Reason:** User management is product-specific, not a security primitive.

### Cloud Deployment
- AWS/GCP/Azure integration
- Kubernetes operators
- Auto-scaling logic
- Load balancing

**Reason:** Deployment is infrastructure-specific. hushclaw provides Docker images; operators deploy as they see fit.

### Multi-Tenancy
- Tenant isolation
- Tenant-specific policies
- Cross-tenant data protection
- Tenant billing

**Reason:** Multi-tenancy is orchestrator-level. OpenClaw handles tenant routing; hushclaw enforces per-request policies.

### Economic Incentives
- Pricing models
- Usage metering for billing
- Credit systems
- Verification bounties/rewards

**Reason:** Economics are product-specific (see CUTLINES.md on Aegis Net exclusion).

### AI Provider Adapters
- Claude API integration
- OpenAI API integration
- Provider-specific telemetry parsing
- Model routing

**Reason:** Provider adapters are orchestrator concerns. hushclaw is provider-agnostic.

### Complex Sandboxing
- MicroVM isolation (Firecracker)
- Full container runtime
- Kernel-level isolation

**Reason:** Complex sandboxing requires significant infrastructure. hushclaw v1 focuses on local/WASM runners. MicroVM is a future feature.

---

## Independence Requirements for hushclaw

hushclaw MUST work without OpenClaw. These tests verify independence:

### 1. Standalone CLI Usage
```bash
# Must work without any OpenClaw installation
hush verify receipt.json
hush sign artifact.txt --key ~/.hush/key.pem
hush policy lint my-policy.yaml
hush run --policy strict -- ./my-script.sh
```

### 2. Library Usage Without OpenClaw
```rust
// Must compile and work without OpenClaw types
use hush_core::{Receipt, SignedReceipt};
use hushclaw::{Policy, GuardRegistry};

fn main() {
    // Load policy from file, not from OpenClaw config
    let policy = Policy::from_file("policy.yaml").unwrap();

    // Create registry without OpenClaw
    let registry = GuardRegistry::from_policy(&policy);

    // Evaluate event without OpenClaw adapter
    let event = Event::FileWrite { path: "/tmp/test".into() };
    let result = registry.evaluate(&event);
}
```

### 3. No OpenClaw Type Imports
```rust
// hushclaw Cargo.toml must NEVER contain:
// [dependencies]
// openclaw = "..."          # FORBIDDEN
// openclaw-types = "..."    # FORBIDDEN

// hushclaw code must NEVER contain:
// use openclaw::*;          # FORBIDDEN
```

### 4. Integration Test Suite
```bash
# hushclaw CI must pass without OpenClaw in the dependency tree
cargo test                        # All unit tests
cargo test --features all         # All feature combinations
cargo build --no-default-features # Minimal build
```

---

## Versioning and Compatibility Promises

### Semantic Versioning
hushclaw follows strict semver:
- **MAJOR**: Breaking API changes
- **MINOR**: New features, backward compatible
- **PATCH**: Bug fixes only

### API Stability Tiers

| Tier | Stability | Changes |
|------|-----------|---------|
| **Stable** | Guaranteed | Breaking changes only in major versions |
| **Unstable** | Evolving | May change in minor versions with deprecation |
| **Internal** | No guarantee | May change without notice |

### Stable APIs (Tier 1)
- `Receipt`, `SignedReceipt` types
- `verify_receipt()` function
- `Policy::from_file()` / `Policy::from_str()`
- `GuardRegistry::evaluate()`
- CLI commands: `verify`, `sign`, `hash`, `policy lint`

### Unstable APIs (Tier 2)
- Guard trait (may evolve)
- IRM interfaces
- Daemon gRPC API
- Attestation backends

### Compatibility Matrix

| hushclaw | OpenClaw | Support Status |
|----------|----------|----------------|
| 0.1.x | 0.1.x | Development preview |
| 0.2.x | 0.2.x | Beta |
| 1.0.x | 1.x | LTS (24 months) |
| 1.1.x | 1.x | Compatible |
| 2.0.x | 2.x | LTS (24 months) |

### Deprecation Policy
1. Feature marked `#[deprecated]` with migration guide
2. Deprecation warning for at least one minor version
3. Removal only in next major version
4. Clear upgrade path documented

---

## Community Contribution Guidance

### Contributing to hushclaw (upstream)

**Good contributions:**
- Bug fixes in policy engine or guards
- New generic guards (not OpenClaw-specific)
- Performance improvements
- Documentation improvements
- New attestation backends
- Cross-platform fixes

**Not accepted:**
- OpenClaw-specific features
- Agent lifecycle integration
- Provider-specific code
- Cloud deployment configs
- Economic/billing features

### Contributing to OpenClaw integration

**Lives in OpenClaw repo:**
- Adapter layer implementation
- OpenClaw-specific guards
- Agent lifecycle hooks
- Configuration schemas
- Integration tests

### Upstream Contribution Flow

```
┌──────────────────┐
│  Your Fork       │
│  (hushclaw)      │
└────────┬─────────┘
         │ Pull Request
         ▼
┌──────────────────┐
│  hushclaw/main   │ ← Review by maintainers
└────────┬─────────┘
         │ Release
         ▼
┌──────────────────┐     ┌──────────────────┐
│  crates.io       │     │  npm             │
│  hush-core       │     │  @hushclaw/sdk   │
└────────┬─────────┘     └────────┬─────────┘
         │                        │
         └───────────┬────────────┘
                     │ Dependency
                     ▼
┌──────────────────────────────────┐
│  OpenClaw                        │
│  (consumes hushclaw as dep)      │
└──────────────────────────────────┘
```

---

## Implementation Checklist

Before OpenClaw integration is complete, verify:

### hushclaw Independence
- [ ] `cargo build` succeeds without OpenClaw in workspace
- [ ] All tests pass standalone
- [ ] CLI works without OpenClaw installation
- [ ] No OpenClaw imports in any hushclaw crate

### OpenClaw Adapter
- [ ] Adapter lives in OpenClaw repo, not hushclaw
- [ ] Event conversion is complete (all OpenClaw events mapped)
- [ ] Error handling preserves hushclaw errors
- [ ] Blocked action handling is OpenClaw-specific

### Extension Points
- [ ] Custom guard registration works
- [ ] Custom ruleset loading works
- [ ] Custom attestation backend works
- [ ] Custom telemetry exporter works

### Documentation
- [ ] hushclaw docs make no OpenClaw assumptions
- [ ] OpenClaw docs explain integration
- [ ] Migration guide for direct hushclaw users
- [ ] API boundary is clearly documented

---

## Summary

| Category | hushclaw | OpenClaw |
|----------|----------|----------|
| **Focus** | Security enforcement | Agent orchestration |
| **Scope** | Policy, guards, crypto | Lifecycle, scheduling, state |
| **Dependency** | None on OpenClaw | Depends on hushclaw |
| **Extensibility** | Plugin interfaces | Uses plugins + adds own |
| **License** | MIT (OSS) | TBD |
| **Community** | Open contributions | Product-specific |
