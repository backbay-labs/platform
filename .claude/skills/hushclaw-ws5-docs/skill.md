---
name: hushclaw-ws5-docs
description: Create documentation site and comprehensive examples
---

# Workstream 5: Documentation & Examples

Create the hushclaw documentation site and comprehensive examples.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Documentation should be created in `../hushclaw/docs/` using mdBook.

## Objective

Build developer-friendly documentation that enables quick adoption and deep understanding.

## Deliverables

### 1. Documentation Site Structure

```
hushclaw/docs/
├── book.toml                  # mdBook config
├── src/
│   ├── SUMMARY.md            # Navigation
│   ├── README.md             # Landing page
│   ├── getting-started/
│   │   ├── installation.md
│   │   ├── quick-start.md
│   │   └── first-policy.md
│   ├── concepts/
│   │   ├── architecture.md
│   │   ├── guards.md
│   │   ├── policies.md
│   │   └── decisions.md
│   ├── guides/
│   │   ├── openclaw-integration.md
│   │   ├── custom-guards.md
│   │   ├── policy-inheritance.md
│   │   └── audit-logging.md
│   ├── reference/
│   │   ├── api/
│   │   │   ├── rust.md
│   │   │   ├── typescript.md
│   │   │   └── cli.md
│   │   ├── policy-schema.md
│   │   ├── guards/
│   │   │   ├── forbidden-path.md
│   │   │   ├── egress.md
│   │   │   ├── secret-leak.md
│   │   │   ├── patch-integrity.md
│   │   │   └── mcp-tool.md
│   │   └── rulesets/
│   │       ├── default.md
│   │       ├── strict.md
│   │       └── ai-agent.md
│   └── recipes/
│       ├── claude-code.md
│       ├── github-actions.md
│       └── self-hosted.md
└── theme/
    └── custom.css
```

### 2. Landing Page

**File:** `docs/src/README.md`

```markdown
# Hushclaw

**Multi-model security enforcement for AI agents**

Hushclaw is an open-source security suite that protects AI agents from:
- 🔒 **Credential theft** - Blocks access to SSH keys, cloud credentials, API keys
- 🌐 **Data exfiltration** - Controls network egress with domain allowlists
- 💥 **Code injection** - Detects dangerous patterns like `curl|bash`
- 🔑 **Secret leakage** - Prevents API keys from appearing in outputs

## Quick Start

\`\`\`bash
# Install
cargo install hush-cli

# Create a policy
cat > policy.yaml << 'EOF'
version: "hushclaw-v1.0"
extends: hushclaw:ai-agent
EOF

# Run with protection
hush run --policy policy.yaml -- your-agent
\`\`\`

## For OpenClaw Users

\`\`\`bash
npm install @hushclaw/openclaw
openclaw plugins enable @hushclaw/openclaw
\`\`\`

[Get Started →](./getting-started/installation.md)

## Key Features

| Feature | Description |
|---------|-------------|
| **5 Built-in Guards** | ForbiddenPath, Egress, SecretLeak, PatchIntegrity, McpTool |
| **YAML Policies** | Simple, readable policy definitions |
| **Hot Reload** | Update policies without restarting |
| **3 Modes** | Deterministic (block), Advisory (warn), Audit (log) |
| **Crypto Primitives** | Ed25519 signing, Merkle trees for audit trails |
| **Multi-Language** | Rust core, TypeScript SDK, Python SDK (coming) |

## Architecture

\`\`\`
┌────────────────────────────────────────────────────────┐
│                    Your Agent                          │
│  (Claude Code, OpenClaw, Custom)                       │
└─────────────────────────┬──────────────────────────────┘
                          │
┌─────────────────────────▼──────────────────────────────┐
│                    Hushclaw                            │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐ │
│  │ Guards   │  │ Policy   │  │ Audit    │  │ Crypto │ │
│  │ (5 types)│  │ Engine   │  │ Logging  │  │ (sign) │ │
│  └──────────┘  └──────────┘  └──────────┘  └────────┘ │
└────────────────────────────────────────────────────────┘
\`\`\`

## Community

- [GitHub](https://github.com/hushclaw/hushclaw)
- [Discord](https://discord.gg/hushclaw)
- [Contributing](./CONTRIBUTING.md)

## License

MIT
```

### 3. Getting Started Guide

**File:** `docs/src/getting-started/quick-start.md`

```markdown
# Quick Start

Get hushclaw protecting your agent in 5 minutes.

## Step 1: Install

### Rust CLI
\`\`\`bash
cargo install hush-cli
\`\`\`

### OpenClaw Plugin
\`\`\`bash
npm install @hushclaw/openclaw
\`\`\`

## Step 2: Create a Policy

\`\`\`yaml
# policy.yaml
version: "hushclaw-v1.0"

# Use a built-in base policy
extends: hushclaw:ai-agent-minimal

# Customize as needed
filesystem:
  allowed_write_roots:
    - "/workspace"
    - "/tmp"
\`\`\`

## Step 3: Enable Protection

### Option A: Wrap your command
\`\`\`bash
hush run --policy policy.yaml -- python my_agent.py
\`\`\`

### Option B: OpenClaw config
\`\`\`json
{
  "plugins": {
    "entries": {
      "@hushclaw/openclaw": {
        "enabled": true,
        "config": {
          "policy": "./policy.yaml"
        }
      }
    }
  }
}
\`\`\`

## Step 4: Verify It Works

Try an operation that should be blocked:

\`\`\`bash
# This should fail
hush run --policy policy.yaml -- cat ~/.ssh/id_rsa
# Output: ⛔ Blocked by ForbiddenPathGuard: Path matches forbidden pattern
\`\`\`

## What's Protected?

With the default `ai-agent-minimal` policy:

| Protected | Examples |
|-----------|----------|
| ✅ Credentials | ~/.ssh/*, ~/.aws/*, ~/.gnupg/* |
| ✅ Secrets | .env files, *.pem, *.key |
| ✅ Network | Only allowlisted domains |
| ✅ System files | /etc/shadow, /etc/passwd |

## Next Steps

- [Understanding Guards](../concepts/guards.md)
- [Writing Custom Policies](../guides/policy-inheritance.md)
- [OpenClaw Integration](../guides/openclaw-integration.md)
```

### 4. Guard Reference Pages

**File:** `docs/src/reference/guards/forbidden-path.md`

```markdown
# ForbiddenPathGuard

Blocks access to sensitive filesystem paths.

## Overview

The ForbiddenPathGuard prevents agents from reading or writing files that
could expose credentials or compromise system security.

## Default Protected Paths

| Path | Reason |
|------|--------|
| `~/.ssh/*` | SSH private keys |
| `~/.aws/*` | AWS credentials |
| `~/.gnupg/*` | GPG keys |
| `~/.config/gcloud/*` | Google Cloud credentials |
| `~/.kube/*` | Kubernetes config |
| `/etc/shadow` | System passwords |
| `/etc/passwd` | User information |
| `.env`, `.env.*` | Environment secrets |
| `*.pem`, `*.key` | Private keys |

## Configuration

\`\`\`yaml
filesystem:
  forbidden_paths:
    # Add your own patterns
    - "~/.myapp/secrets"
    - "*.secret"

  # Optional: override defaults
  # (not recommended for security-sensitive paths)
  allowed_write_roots:
    - "/workspace"
    - "/tmp"
\`\`\`

## Symlink Defense

The guard automatically canonicalizes paths to prevent symlink attacks:

\`\`\`
/tmp/innocent → ~/.ssh/id_rsa (symlink)

# Even accessing /tmp/innocent will be blocked
# because it resolves to a forbidden path
\`\`\`

## Glob Patterns

Supports glob patterns for flexible matching:

| Pattern | Matches |
|---------|---------|
| `~/.ssh/*` | All files in .ssh directory |
| `*.pem` | Any file ending in .pem |
| `.env*` | .env, .env.local, .env.production |
| `/etc/shadow` | Exact path |

## Example Violations

\`\`\`
Event: FileRead { path: "~/.ssh/id_rsa" }
Decision: Deny
Guard: ForbiddenPathGuard
Severity: Critical
Reason: Path matches forbidden pattern: ~/.ssh/*
\`\`\`

## Customization

### Disable for specific paths

\`\`\`yaml
filesystem:
  # Allow reading (but not in forbidden_paths)
  allowed_read_paths:
    - "~/.gitconfig"
\`\`\`

### Create exceptions

\`\`\`yaml
filesystem:
  forbidden_paths:
    - "~/.ssh/*"
  # This won't work - forbidden_paths always takes precedence
  # Instead, be more specific:
  forbidden_paths:
    - "~/.ssh/id_*"    # Block private keys
    - "~/.ssh/known_hosts"  # Allow known_hosts? Don't list it.
\`\`\`
```

### 5. OpenClaw Integration Guide

**File:** `docs/src/guides/openclaw-integration.md`

```markdown
# OpenClaw Integration

Complete guide to using hushclaw with OpenClaw.

## Installation

\`\`\`bash
npm install @hushclaw/openclaw
openclaw plugins enable @hushclaw/openclaw
\`\`\`

## Configuration

### Minimal Setup

\`\`\`json
// openclaw.json
{
  "plugins": {
    "entries": {
      "@hushclaw/openclaw": {
        "enabled": true
      }
    }
  }
}
\`\`\`

This enables hushclaw with the default `ai-agent-minimal` policy.

### Custom Policy

\`\`\`json
{
  "plugins": {
    "entries": {
      "@hushclaw/openclaw": {
        "enabled": true,
        "config": {
          "policy": "./.hush/policy.yaml",
          "mode": "deterministic",
          "logLevel": "info"
        }
      }
    }
  }
}
\`\`\`

### Per-Agent Override

\`\`\`json
{
  "agents": {
    "list": [
      {
        "id": "trusted-agent",
        "security": {
          "policy": "hushclaw:permissive"
        }
      },
      {
        "id": "untrusted-agent",
        "security": {
          "policy": "hushclaw:strict"
        }
      }
    ]
  }
}
\`\`\`

## How It Works

### Hook Integration

Hushclaw uses two OpenClaw hooks:

1. **`tool_result_persist`**: Evaluates every tool call against the policy
2. **`agent:bootstrap`**: Injects security context into agent prompts

### Enforcement Flow

\`\`\`
Agent calls tool
    ↓
tool_result_persist hook fires
    ↓
Hushclaw evaluates policy
    ↓
├─ Allow: Tool result added to transcript
├─ Warn: Warning logged, result added
└─ Deny: Error returned, operation blocked
\`\`\`

## Agent-Aware Features

### Security Prompt Injection

Agents automatically receive a SECURITY.md file explaining:
- What paths are forbidden
- Which domains are allowed
- How to use the `policy_check` tool

### policy_check Tool

Agents can query the policy before attempting risky operations:

\`\`\`typescript
// Agent can call this tool
policy_check({
  action: "file_write",
  resource: "/etc/passwd"
})
// Returns: { allowed: false, reason: "Path is forbidden" }
\`\`\`

## Modes

| Mode | Behavior | Use Case |
|------|----------|----------|
| `deterministic` | Block violations | Production |
| `advisory` | Warn but allow | Testing policies |
| `audit` | Log only | Gradual rollout |

\`\`\`bash
# Override mode via environment
HUSHCLAW_MODE=advisory openclaw start
\`\`\`

## CLI Commands

\`\`\`bash
# Validate a policy
openclaw hushclaw policy lint ./policy.yaml

# Show current effective policy
openclaw hushclaw policy show

# Test an event
openclaw hushclaw policy test ./event.json

# Explain a blocked event
openclaw hushclaw why <event-id>

# Query audit log
openclaw hushclaw audit query --denied --since 1h
\`\`\`

## Troubleshooting

### "Policy not found"

Check your policy path in openclaw.json:
\`\`\`json
"policy": "./.hush/policy.yaml"  // Relative to openclaw.json
\`\`\`

### "Unexpected block"

Use advisory mode to debug:
\`\`\`bash
HUSHCLAW_MODE=advisory openclaw start
\`\`\`

Then check the logs for warnings.

### "Agent doesn't see security context"

Ensure the `agent:bootstrap` hook is enabled:
\`\`\`bash
openclaw hooks list | grep hushclaw
\`\`\`
```

### 6. Example Projects

**Directory:** `hushclaw/examples/`

```
examples/
├── rust/
│   ├── basic-verification/
│   │   ├── Cargo.toml
│   │   ├── src/main.rs
│   │   └── README.md
│   ├── policy-enforcement/
│   │   ├── Cargo.toml
│   │   ├── src/main.rs
│   │   └── README.md
│   └── custom-guard/
│       ├── Cargo.toml
│       ├── src/main.rs
│       └── README.md
├── typescript/
│   ├── browser-verify/
│   │   ├── package.json
│   │   ├── src/index.ts
│   │   └── README.md
│   └── openclaw-plugin/
│       ├── package.json
│       ├── src/index.ts
│       └── README.md
├── docker/
│   ├── hushd-compose.yaml
│   └── Dockerfile.hushd
└── hello-secure-agent/
    ├── README.md
    ├── policy.yaml
    ├── openclaw.json
    └── skills/hello/SKILL.md
```

### 7. CI/CD Docs Deployment

**File:** `.github/workflows/docs.yml`

```yaml
name: Deploy Docs

on:
  push:
    branches: [main]
    paths:
      - 'docs/**'
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup mdBook
        uses: peaceiris/actions-mdbook@v1
        with:
          mdbook-version: 'latest'

      - name: Build docs
        run: mdbook build docs

      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v3
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./docs/book
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan for documentation structure
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify site builds, links work, examples run

## Acceptance Criteria

- [ ] mdBook site builds successfully
- [ ] All navigation links work
- [ ] Code examples compile/run
- [ ] Getting started is completable in <5 minutes
- [ ] Guard reference pages cover all 5 guards
- [ ] OpenClaw integration guide is complete
- [ ] Examples run without modification
- [ ] GitHub Pages deployment works

## Source References

- `docs/hushclaw-migration/TARGET_STRUCTURE.md`
- `docs/DEV_UX_INTEGRATION.md`
- `OPENCLAW_HUSHCLAW_INTEGRATION_REPORT.md`
