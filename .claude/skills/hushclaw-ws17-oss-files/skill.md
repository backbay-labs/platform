---
name: hushclaw-ws17-oss-files
description: Add standard OSS files (SECURITY.md, CHANGELOG.md, CONTRIBUTING.md) for v0.1.0 release
---

# WS17: Standard OSS Files

Add standard open source project files required for v0.1.0 release.

## Priority: P0 (Release Blocker)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws17-oss-files`

## Deliverables

### 1. SECURITY.md

Create a security policy with:

```markdown
# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

**Do not open a public issue for security vulnerabilities.**

Please report security vulnerabilities by emailing: security@hushclaw.dev

You will receive a response within 48 hours. If the issue is confirmed, we will:
1. Work on a fix in a private branch
2. Release a patched version
3. Credit you in the release notes (unless you prefer anonymity)

## Security Model

Hushclaw enforces runtime security policies for AI agent execution:
- **Guards**: Block dangerous file paths, network egress, secret leaks
- **Attestation**: Cryptographic receipts for audit trails
- **Daemon**: Centralized policy enforcement with API authentication

## Known Limitations

- API rate limiting not yet implemented (planned for v0.2.0)
- No hardware attestation (TPM) support yet
```

### 2. CHANGELOG.md

Create changelog following Keep a Changelog format:

```markdown
# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-02-01

### Added

#### Core (`hush-core`)
- Ed25519 signing and verification
- SHA-256 and Keccak-256 hashing
- Merkle tree construction and proof verification (RFC 6962)
- Canonical JSON serialization (RFC 8785)
- Receipt types with provenance tracking

#### Guards (`hushclaw`)
- `ForbiddenPathGuard` - Block access to sensitive file paths
- `EgressAllowlistGuard` - Restrict network egress to allowed hosts
- `SecretLeakGuard` - Detect secrets in output (API keys, tokens, passwords)
- `PatchIntegrityGuard` - Verify patch checksums
- `McpToolGuard` - Control MCP tool invocations
- Isolation Runtime Manager (IRM) for fs/net/exec interception
- Policy engine with YAML configuration
- Four built-in rulesets: default, strict, permissive, ai-agent

#### CLI (`hush-cli`)
- `hush check` - Check actions against policy
- `hush verify` - Verify signed receipts
- `hush keygen` - Generate signing keypairs
- `hush policy show/validate/list` - Policy management
- `hush daemon start/stop/status/reload/keygen` - Daemon control
- `hush completions` - Shell completions (bash, zsh, fish, powershell, elvish)

#### Daemon (`hushd`)
- HTTP API for policy enforcement
- API key authentication with scopes (check, read, admin)
- Audit ledger with SQLite storage
- Server-Sent Events (SSE) for real-time monitoring
- Configurable via YAML or environment variables

#### WASM (`hush-wasm`)
- Browser-compatible verification
- Receipt validation in JavaScript/TypeScript
- Bundle size under 300KB

#### Python SDK (`hush-py`)
- Pure Python implementation (no native dependencies required)
- Optional PyO3 native acceleration
- Merkle tree support
- Canonical JSON (RFC 8785)
- All 5 guards ported

#### Integrations
- `@hushclaw/openclaw` - Claude Code plugin
- Homebrew formula
- Docker Compose example

### Security
- API keys stored as SHA-256 hashes
- Scope-based authorization
- Key expiration support
```

### 3. CONTRIBUTING.md

Create contribution guidelines:

```markdown
# Contributing to Hushclaw

Thank you for your interest in contributing to hushclaw!

## Code of Conduct

Be respectful and constructive. We follow the [Rust Code of Conduct](https://www.rust-lang.org/policies/code-of-conduct).

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/YOUR_USERNAME/hushclaw.git`
3. Create a branch: `git checkout -b my-feature`
4. Make your changes
5. Run tests: `cargo test --workspace`
6. Run clippy: `cargo clippy --all-targets --all-features`
7. Submit a pull request

## Development Setup

```bash
# Install Rust (1.75+)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Clone and build
git clone https://github.com/hushclaw/hushclaw.git
cd hushclaw
cargo build --workspace

# Run tests
cargo test --workspace

# Run with verbose output
cargo test --workspace -- --nocapture
```

## Pull Request Guidelines

- Keep PRs focused on a single change
- Include tests for new functionality
- Update documentation if needed
- Ensure CI passes (clippy, tests, fmt)
- Sign commits with `Co-Authored-By` if using AI assistance

## Commit Messages

Use conventional commits:
- `feat:` New features
- `fix:` Bug fixes
- `docs:` Documentation changes
- `test:` Test additions/changes
- `refactor:` Code refactoring
- `chore:` Build/tooling changes

## Architecture Overview

```
crates/
├── hush-core/    # Crypto primitives (no deps on other crates)
├── hush-proxy/   # Network utilities (no deps on other crates)
├── hushclaw/     # Guards + policy (depends on core, proxy)
├── hush-cli/     # CLI binary (depends on all)
├── hush-wasm/    # WASM bindings (depends on core)
└── hushd/        # Daemon (depends on all)
```

## Testing

- Unit tests: `cargo test -p <crate>`
- Integration tests: `cargo test --test integration`
- Property tests: `cargo test proptest`
- Fuzz tests: `cd fuzz && cargo +nightly fuzz run <target>`

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan for file creation
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify files exist and follow formats

## Acceptance Criteria

- [ ] `SECURITY.md` exists with vulnerability reporting instructions
- [ ] `CHANGELOG.md` exists with v0.1.0 release notes
- [ ] `CONTRIBUTING.md` exists with development setup and guidelines
- [ ] All files follow standard formats
- [ ] Files are committed to branch

## Estimated Effort
1-2 hours

## Dependencies
None - can run immediately

## Source References

- `docs/hushclaw-migration/PLAN.md` (Phase 4)
- Existing README.md in hushclaw repo
