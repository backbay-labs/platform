# Hushclaw Migration Report

## Executive Summary

This report proposes extracting security-relevant code from the Glia Fab monorepo into a standalone OSS repository named **Hushclaw** - a full-stack security suite for AI agent execution.

### 10-Point Summary

1. **48 security-relevant modules identified** across Rust (12,500 LOC), Python (11,100 LOC), and TypeScript (3,900 LOC)

2. **Core extraction candidates** are cleanly portable: `cyntra-trust` (crypto primitives), `aegis-daemon/guards` (policy enforcement), `aegis-shell/irm` (inline monitors), `@cyntra/verify` (browser verification)

3. **Excluded from migration**: Aegis Net verification market, Solana settlement, P2P gossip, game integration, AI provider adapters - these remain Glia-proprietary

4. **Target architecture**: Rust core (`hush-core`, `hushclaw`, `hushd`) with Python/TypeScript bindings (`hush-py`, `@hushclaw/sdk`)

5. **Estimated timeline**: 8-12 weeks to MVP v0.1 across 6 phases

6. **Licensing**: All candidates are original code or MIT/Apache-2.0 dependencies - clean for OSS release

7. **Integration path**: Glia Fab will consume hushclaw as external dependency via thin adapter layer

8. **Community model**: OSS core with Glia-proprietary extensions (adapters, game integration, economics)

9. **Primary value**: Reusable security primitives for the AI agent ecosystem, not just Glia products

10. **Risk profile**: Low - isolated modules, comprehensive tests, no proprietary dependencies

---

## Deliverables Index

| Document | Description |
|----------|-------------|
| [REPO_MAP.md](./REPO_MAP.md) | Monorepo structure overview |
| [CANDIDATES.md](./CANDIDATES.md) | Security-relevant code inventory |
| [MIGRATION_MATRIX.md](./MIGRATION_MATRIX.md) | Classification decisions |
| [TARGET_STRUCTURE.md](./TARGET_STRUCTURE.md) | Proposed hushclaw layout |
| [PLAN.md](./PLAN.md) | Phased migration plan |
| [CUTLINES.md](./CUTLINES.md) | Boundaries and integration |

---

## Recommended MVP Scope (v0.1)

### Core Crates (Rust)

| Crate | Source | Est. LOC | Priority |
|-------|--------|----------|----------|
| `hush-core` | cyntra-trust | 1,800 | P0 |
| `hush-wasm` | cyntra-trust-wasm | 400 | P0 |
| `hush-proxy` | aegis-proxy-core | 600 | P0 |
| `hush-cli` | new | 1,500 | P0 |
| `hushclaw` | aegis-shell + guards | 4,000 | P1 |
| `hushd` | aegis-daemon (partial) | 2,000 | P1 |

### SDKs

| Package | Source | Est. LOC | Priority |
|---------|--------|----------|----------|
| `@hushclaw/sdk` | packages/verify | 700 | P0 |
| `hush` (PyPI) | kernel/trust (partial) | 2,000 | P1 |

### Rulesets

| Ruleset | Source | Priority |
|---------|--------|----------|
| `default` | .aegis/default-policy.yaml | P0 |
| `ai-agent` | new | P0 |
| `strict` | new | P1 |

### Total MVP Scope
- **~10,000 LOC Rust**
- **~2,700 LOC TypeScript**
- **~2,000 LOC Python**
- **4 rulesets**
- **5 example projects**

---

## Top 5 Risks

### 1. Cryptographic Implementation Bugs
**Severity:** Critical
**Likelihood:** Low
**Mitigation:**
- Use well-audited libraries (ed25519-dalek, sha2)
- Extensive property-based testing
- Fuzzing with cargo-fuzz
- External security audit before 1.0

### 2. Policy Engine Complexity
**Severity:** High
**Likelihood:** Medium
**Mitigation:**
- Start with simple YAML schema
- Iterate based on user feedback
- Comprehensive policy validation tooling
- Clear error messages

### 3. Cross-Platform Compatibility
**Severity:** Medium
**Likelihood:** Medium
**Mitigation:**
- CI matrix: Linux, macOS, Windows, WASM
- Feature flags for platform-specific code
- Clear documentation of platform support

### 4. Breaking Changes During 0.x
**Severity:** Medium
**Likelihood:** High
**Mitigation:**
- SemVer compliance
- Deprecation warnings before removal
- Migration guides for breaking changes
- LTS branch consideration for 0.x

### 5. Maintainer Burnout
**Severity:** Medium
**Likelihood:** Medium
**Mitigation:**
- Clear contribution guidelines
- Responsive but sustainable review cadence
- Community moderation
- Funded development time

---

## Maintainer Workflow

### Repository Setup

```
hushclaw/
├── .github/
│   ├── CODEOWNERS           # @glia/security-team
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── feature_request.yml
│   │   └── security.yml     # Private security reports
│   └── PULL_REQUEST_TEMPLATE.md
├── CONTRIBUTING.md
├── SECURITY.md              # Vulnerability disclosure policy
└── CODE_OF_CONDUCT.md
```

### Branch Strategy

```
main (protected)
  │
  ├── release/0.1.x (stable)
  │
  └── develop (integration)
       │
       ├── feature/xxx
       └── fix/xxx
```

### Release Process

1. **Version bump** in Cargo.toml/package.json
2. **Changelog update** with all changes
3. **Tag creation** (v0.1.0)
4. **CI/CD automation:**
   - crates.io publish
   - npm publish
   - PyPI publish
   - GitHub release
   - Docker image push

### Contribution Guide Highlights

```markdown
## Contributing to Hushclaw

### Getting Started
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests: `cargo test && npm test`
5. Submit a PR

### Code Style
- Rust: rustfmt + clippy
- TypeScript: ESLint + Prettier
- Python: ruff

### Security Issues
Please report security vulnerabilities via GitHub Security Advisories.
Do NOT open public issues for security bugs.

### Licensing
All contributions must be MIT licensed.
```

### CODEOWNERS

```
# Default owners for everything
* @glia/security-team

# Rust crates
/crates/ @glia/rust-team

# TypeScript packages
/packages/ @glia/frontend-team

# Documentation
/docs/ @glia/docs-team
```

---

## Success Criteria

### MVP (v0.1)
- [ ] Core crates published to crates.io
- [ ] TypeScript SDK published to npm
- [ ] Documentation site live
- [ ] 3+ example projects working
- [ ] Zero critical security issues

### Growth (v0.2+)
- [ ] Python SDK published to PyPI
- [ ] 100+ GitHub stars
- [ ] 5+ external contributors
- [ ] Integration with 2+ AI agent frameworks
- [ ] First community ruleset contribution

### Maturity (v1.0)
- [ ] External security audit passed
- [ ] 1,000+ GitHub stars
- [ ] 20+ contributors
- [ ] Production usage at 3+ companies
- [ ] LTS version with 1-year support

---

## Next Steps

1. **Create hushclaw repository** (Day 1)
2. **Bootstrap CI/CD and docs** (Days 1-3)
3. **Begin Phase 1: hush-core migration** (Week 1)
4. **Alpha release** (Week 4)
5. **Beta release** (Week 8)
6. **v0.1.0 release** (Week 12)

---

## Appendix: File-Level Migration Map

### Priority 0 (MVP)

| Glia Fab Source | Hushclaw Destination |
|-----------------|---------------------|
| `crates/cyntra-trust/src/signing.rs` | `crates/hush-core/src/signing.rs` |
| `crates/cyntra-trust/src/hashing.rs` | `crates/hush-core/src/hashing.rs` |
| `crates/cyntra-trust/src/merkle.rs` | `crates/hush-core/src/merkle.rs` |
| `crates/cyntra-trust/src/receipt.rs` | `crates/hush-core/src/receipt.rs` |
| `crates/cyntra-trust/src/canonical_json.rs` | `crates/hush-core/src/canonical.rs` |
| `crates/cyntra-trust-wasm/src/lib.rs` | `crates/hush-wasm/src/lib.rs` |
| `crates/aegis-proxy-core/src/*` | `crates/hush-proxy/src/*` |
| `packages/verify/src/*` | `packages/hush-ts/src/*` |
| `.aegis/default-policy.yaml` | `rulesets/default/ruleset.yaml` |

### Priority 1 (Runtime)

| Glia Fab Source | Hushclaw Destination |
|-----------------|---------------------|
| `crates/aegis-daemon/src/guards/*` | `crates/hushclaw/src/guards/*` |
| `crates/aegis-shell/src/irm/*` | `crates/hushclaw/src/irm/*` |
| `crates/aegis-shell/src/runner/local.rs` | `crates/hushclaw/src/runner/local.rs` |
| `crates/aegis-shell/src/config.rs` | `crates/hushclaw/src/config.rs` |
| `crates/aegis-daemon/src/policy.rs` | `crates/hushclaw/src/policy.rs` |
| `crates/aegis-daemon/src/ledger.rs` | `crates/hushd/src/ledger.rs` |
| `kernel/src/cyntra/trust/aegis/guards/*` | `packages/hush-py/src/hush/guards/*` |
| `kernel/src/cyntra/trust/primitives/*` | `packages/hush-py/src/hush/primitives/*` |
| `kernel/src/cyntra/trust/attestation/*` | `packages/hush-py/src/hush/attestation/*` |

---

*Report generated: 2026-01-31*
*Author: Migration Analysis Agent*
*Repository: glia-fab @ main*
