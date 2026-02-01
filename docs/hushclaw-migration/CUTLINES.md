# CUTLINES.md - Boundaries and Integration

## What We Are NOT Bringing to Hushclaw

### Cyntra Kernel Integration
**Excluded:** All kernel orchestration logic
- Scheduler, dispatcher, runner, verifier
- Beads work graph
- Workcell management
- Toolchain routing (Claude, Codex, OpenCode, Crush)
- Sleeptime/dynamics/evolution

**Reason:** This is Cyntra-specific orchestration. Hushclaw is a security primitive, not an orchestrator.

---

### Aegis Net Verification Market
**Excluded:** Full distributed verification protocol
- `crates/aegisnet/` - verification market
- `kernel/src/cyntra/trust/protocol/` - task protocol
- `kernel/src/cyntra/trust/underwriting/` - risk tranches
- `kernel/src/cyntra/trust/economics/` - loss curves
- `kernel/src/cyntra/trust/settlement/` - Solana settlement
- `kernel/src/cyntra/trust/network/` - P2P gossip
- `kernel/src/cyntra/trust/federation/` - cross-chain anchors
- `kernel/src/cyntra/trust/spine/` - coordination layer

**Reason:** Aegis Net is a complex verification market with economic incentives. Hushclaw focuses on local security enforcement. These could be separate projects later.

---

### Platform-Specific Infrastructure
**Excluded:** Glia deployment infrastructure
- `infra/aws/` - AWS CloudFormation
- `infra/terraform/` - Terraform modules
- `infra/solana/` - Solana programs
- Multi-node consensus (`aegis-daemon/src/consensus.rs`)
- Satellite orchestration (`aegis-daemon/src/satellite.rs`)
- Witness network (`aegis-daemon/src/witness.rs`)

**Reason:** Hushclaw is OSS and deployment-agnostic.

---

### Game-Specific Code
**Excluded:** Backbay Imperium integration
- PlaySession, PlayStream in receipts
- Game-specific guards
- OpenRCT2/Doom adapters
- bb-ui/speakeasy (gesture auth)

**Reason:** Game integration is Glia product-specific.

---

### AI Agent Adapters
**Excluded:** Provider-specific adapters
- `aegis-shell/src/adapter/claude.rs`
- `aegis-shell/src/adapter/codex.rs`
- Provider telemetry parsing

**Reason:** Keep hushclaw provider-agnostic. Adapters can be community plugins.

---

### Complex Sandboxing
**Excluded:** Deep isolation infrastructure
- `crates/workcell-os/` - Full sandbox OS
- `crates/aegis-microvm-supervisor/` - MicroVM
- `crates/aegis-kernel-loader/` - Kernel loading

**Reason:** These require significant infrastructure. Hushclaw v1 focuses on local/WASM runners. MicroVM can be a future feature.

---

### UI Components
**Excluded:** React components
- `packages/bb-ui/src/speakeasy/` - Auth rituals
- `packages/verify-react/` - React hooks
- Desktop Tauri integration

**Reason:** Keep core library UI-agnostic. React hooks can be a separate package.

---

## How Glia Fab Will Use Hushclaw

After migration, Glia Fab will integrate hushclaw as an external dependency:

### Dependency Structure

```toml
# glia-fab/crates/aegis-daemon/Cargo.toml
[dependencies]
hush-core = "0.1"
hushclaw = { version = "0.1", features = ["all-guards"] }
hush-proxy = "0.1"

# Glia-specific extensions
aegis-daemon = { path = "../aegis-daemon" }
```

```toml
# glia-fab/kernel/pyproject.toml
[project]
dependencies = [
    "hush>=0.1",
]
```

### Adapter Layer

Create a thin adapter in glia-fab that wraps hushclaw:

```rust
// glia-fab/crates/aegis-adapters/src/hush_bridge.rs
use hushclaw::{GuardRegistry, Policy, PolicyResult};

/// Bridge hushclaw guards to Aegis event system
pub struct HushBridge {
    registry: GuardRegistry,
}

impl HushBridge {
    pub fn new(policy: Policy) -> Self {
        Self {
            registry: GuardRegistry::from_policy(policy),
        }
    }

    /// Evaluate a Cyntra event using hushclaw guards
    pub async fn evaluate(&self, event: &CyntraEvent) -> PolicyResult {
        let hush_event = self.convert_event(event);
        self.registry.evaluate(&hush_event).await
    }
}
```

### Registry Extension

Glia Fab can extend hushclaw with custom guards:

```rust
// glia-fab/crates/aegis-adapters/src/guards/mod.rs
use hushclaw::Guard;

/// Glia-specific guard for PlaySession validation
pub struct PlaySessionGuard;

impl Guard for PlaySessionGuard {
    fn name(&self) -> &str {
        "glia_play_session"
    }

    async fn evaluate(&self, event: &Event, policy: &Policy) -> GuardResult {
        // Glia-specific logic
    }
}
```

### Ruleset Registry

Glia Fab maintains its own rulesets that extend hushclaw defaults:

```yaml
# glia-fab/.aegis/glia-policy.yaml
extends: hushclaw:ai-agent

# Glia-specific additions
egress:
  allow:
    - "*.anthropic.com"
    - "*.openai.com"
    - "api.cyntra.io"

guards:
  custom:
    - glia_play_session
    - glia_satellite_check
```

### Receipt Schema Extension

Glia extends hushclaw receipts with custom fields:

```rust
// glia-fab/crates/cyntra-trust/src/receipt.rs
use hush_core::Receipt as HushReceipt;

/// Cyntra-specific receipt with game integration
pub struct CyntraReceipt {
    /// Base hushclaw receipt
    #[serde(flatten)]
    pub base: HushReceipt,

    /// Cyntra extensions
    pub play_session: Option<PlaySession>,
    pub play_stream: Option<PlayStream>,
    pub toolchain: String,
}
```

---

## Version Compatibility

### Hushclaw → Glia Fab

| Hushclaw | Glia Fab | Notes |
|----------|----------|-------|
| 0.1.x | 1.x | Initial integration |
| 0.2.x | 2.x | Breaking changes |

Glia Fab will pin to specific hushclaw versions and test upgrades in CI.

### Migration Path

1. **Phase 1:** Dual implementation
   - Keep existing Aegis code
   - Add hushclaw as optional dependency
   - Feature flag: `USE_HUSHCLAW=1`

2. **Phase 2:** Gradual cutover
   - Replace guard implementations one by one
   - Verify parity with existing tests

3. **Phase 3:** Full migration
   - Remove redundant code
   - Document breaking changes
   - Update all documentation

---

## Community Contribution Flow

```
         OSS Community
              │
              ▼
    ┌─────────────────┐
    │    hushclaw     │  ← Bug fixes, new guards, docs
    │    (GitHub)     │
    └────────┬────────┘
             │
             │ npm/crates.io
             ▼
    ┌─────────────────┐
    │    glia-fab     │  ← Glia-specific extensions
    │    (private)    │
    └────────┬────────┘
             │
             │ deployment
             ▼
    ┌─────────────────┐
    │  Cyntra/Aegis   │  ← Production systems
    │    (hosted)     │
    └─────────────────┘
```

### Upstream Contributions

Glia will upstream generic improvements:
- Performance optimizations
- New guard patterns
- Bug fixes
- Documentation improvements

### Downstream Extensions

Glia keeps proprietary:
- AI provider adapters
- Game integration
- Economic primitives
- Multi-node consensus

---

## Testing Strategy

### Hushclaw Tests (OSS)
```bash
# In hushclaw repo
cargo test                    # Unit tests
cargo test --features all     # All features
wasm-pack test --headless    # WASM tests
```

### Glia Integration Tests
```bash
# In glia-fab repo
cargo test -p aegis-adapters  # Adapter tests
pytest tests/integration/hush_bridge_test.py
```

### Compatibility Matrix
- Test hushclaw on each release
- Maintain compatibility test suite
- Document minimum supported versions

---

## Risk Analysis

### Risk: API Divergence
**Mitigation:** Glia maintains adapter layer that isolates hushclaw API changes.

### Risk: Breaking Changes
**Mitigation:** SemVer, deprecation warnings, migration guides.

### Risk: OSS Maintenance Burden
**Mitigation:** Clear contribution guidelines, responsive maintainers, funded development.

### Risk: Security Vulnerabilities
**Mitigation:** Security policy, responsible disclosure, rapid patching.
