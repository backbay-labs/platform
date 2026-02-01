# Developer UX Integration: hush-cli and OpenClaw

> **Objective:** Design developer-friendly integration of hush-cli and hushclaw into OpenClaw workflows, making security feel helpful rather than obstructive.

## Overview

This document defines the CLI design, default rulesets, configuration patterns, and onboarding experience for integrating hush-cli (security policy engine) with OpenClaw (AI coding agent orchestrator).

The design follows three core principles:
1. **Zero-config secure defaults** - Works out of the box with sensible protection
2. **Progressive disclosure** - Simple by default, powerful when needed
3. **Actionable feedback** - Clear explanations and fixes when things go wrong

---

## 1. CLI Command Design

### 1.1 hush-cli Standalone Commands

```bash
# Policy Management
hush policy lint <policy.yaml>           # Validate policy syntax and semantics
hush policy show [--effective]           # Display current/effective policy
hush policy test <event.json>            # Test event against policy
hush policy diff <a.yaml> <b.yaml>       # Compare two policies

# Cryptographic Operations
hush verify <receipt.json>               # Verify a signed receipt
hush sign <payload.json>                 # Sign with local key
hush hash <file>                         # Compute content hash (SHA-256)
hush keygen [--output <path>]            # Generate Ed25519 keypair

# Merkle Operations
hush merkle build <events.jsonl>         # Build Merkle tree from events
hush merkle verify <proof.json>          # Verify inclusion proof
hush merkle root <events.jsonl>          # Compute root hash only

# Debugging
hush explain <event-id>                  # Why was this action blocked?
hush trace <run-id>                      # Show execution trace with decisions
hush audit <run-id> [--json]             # Full audit report
```

### 1.2 OpenClaw Integration Commands

```bash
# Secure Execution (recommended default)
openclaw run --secure                    # Run with hush policy enforcement
openclaw run --secure --policy strict    # Run with strict ruleset
openclaw run --no-secure                 # Explicitly opt out (logged)

# Project Setup
openclaw init --with-security            # Scaffold with .hush/policy.yaml
openclaw init                            # Interactive: asks about security

# Security Management
openclaw security status                 # Show current security posture
openclaw security check                  # Lint project's security config
openclaw security allow <domain>         # Add domain to egress allowlist
openclaw security deny <pattern>         # Add deny pattern

# Receipts & Verification
openclaw receipts list                   # List recent run receipts
openclaw receipts verify <run-id>        # Verify a specific receipt
openclaw receipts export <run-id>        # Export for external audit
```

### 1.3 Command Aliases

For convenience, common workflows have short forms:

```bash
# These are equivalent:
openclaw run --secure
oc run -s

# Policy management shortcuts
hush lint                               # Same as: hush policy lint .hush/policy.yaml
hush test event.json                    # Same as: hush policy test event.json
hush why                                # Same as: hush explain (last blocked event)
```

---

## 2. Default Rulesets

### 2.1 Ruleset Hierarchy

OpenClaw ships with four built-in rulesets, each extending the previous:

```
minimal -> default -> strict -> airgap
```

| Ruleset | Use Case | Network | Filesystem | Commands |
|---------|----------|---------|------------|----------|
| `minimal` | Debugging, testing | Open | Read-only secrets | Basic denials |
| `default` | Standard development | Allowlist | Protected secrets | Curated denials |
| `strict` | Production, sensitive repos | Strict allowlist | Sandbox paths only | Explicit allows |
| `airgap` | Highest security | Deny all | Minimal writes | Narrow whitelist |

### 2.2 Default Ruleset (`default.yaml`)

```yaml
# OpenClaw Default Security Policy
# Safe for general development with AI agents

version: "1.0"
name: default
description: Balanced security for AI-assisted development

egress:
  mode: allowlist
  allowed_domains:
    # AI Provider APIs
    - api.anthropic.com
    - api.openai.com
    - generativelanguage.googleapis.com

    # Code Hosting & Git
    - github.com
    - api.github.com
    - gitlab.com
    - bitbucket.org

    # Package Registries
    - pypi.org
    - files.pythonhosted.org
    - registry.npmjs.org
    - crates.io
    - static.crates.io
    - index.crates.io
    - rubygems.org
    - pkg.go.dev
    - proxy.golang.org
    - repo.maven.apache.org

    # Documentation & Reference
    - docs.python.org
    - developer.mozilla.org
    - docs.rs
    - pkg.go.dev

  denied_domains:
    - "*.onion"
    - localhost
    - "127.0.0.1"
    - "10.*"
    - "192.168.*"
    - "172.16.*"

filesystem:
  allowed_roots:
    - "${WORKSPACE}"           # Expands to project root
    - "${TMPDIR}"              # System temp directory
    - "/tmp"

  forbidden_paths:
    # Credentials & Secrets
    - "~/.ssh"
    - "~/.aws"
    - "~/.gnupg"
    - "~/.config/gcloud"
    - "~/.kube"
    - "~/.docker/config.json"
    - "~/.npmrc"               # May contain tokens
    - "~/.pypirc"              # May contain tokens
    - "~/.netrc"

    # System Files
    - "/etc/shadow"
    - "/etc/passwd"
    - "/etc/sudoers"

    # Browser Data
    - "~/.config/google-chrome"
    - "~/.mozilla"
    - "~/Library/Application Support/Google/Chrome"

execution:
  denied_patterns:
    # Destructive Commands
    - "rm -rf /"
    - "rm -rf /*"
    - "rm -rf ~"
    - ":(){ :|:& };:"          # Fork bomb

    # Remote Code Execution
    - "curl.*|.*bash"
    - "wget.*|.*sh"
    - "curl.*|.*python"
    - "wget.*|.*python"

    # Disk Operations
    - "dd if="
    - "mkfs"
    - "fdisk"

    # Privilege Escalation
    - "sudo su"
    - "sudo -i"
    - "chmod 777"

tools:
  # MCP/Agent tool policies
  allowed: []                  # Empty = all allowed
  denied:
    - shell_exec_raw           # Prefer sandboxed alternatives
    - network_fetch_any        # Use allowed domains only

limits:
  max_execution_seconds: 300
  max_memory_mb: 4096
  max_output_bytes: 10485760   # 10MB
  max_processes: 100
  max_file_size_bytes: 52428800  # 50MB

on_violation: cancel
```

### 2.3 Strict Ruleset Extension (`strict.yaml`)

```yaml
# OpenClaw Strict Security Policy
# For production environments and sensitive repositories

version: "1.0"
name: strict
extends: default              # Inherits and tightens default
description: Enhanced security for production and sensitive work

egress:
  mode: allowlist
  allowed_domains:
    # Only essential APIs
    - api.anthropic.com
    - api.openai.com
    - api.github.com
    # No package registries - use local cache/proxy

filesystem:
  allowed_roots:
    - "${WORKSPACE}/src"       # Only source directory
    - "${WORKSPACE}/tests"
    - "${TMPDIR}"

  additional_forbidden:        # Extends parent forbidden_paths
    - "~/.bashrc"
    - "~/.zshrc"
    - "~/.profile"
    - "${WORKSPACE}/.git"      # Prevent git manipulation
    - "${WORKSPACE}/.env*"
    - "${WORKSPACE}/secrets/*"
    - "${WORKSPACE}/**/*.key"
    - "${WORKSPACE}/**/*.pem"

execution:
  mode: allowlist              # Only explicitly allowed commands
  allowed_commands:
    - git
    - python
    - python3
    - pytest
    - ruff
    - mypy
    - node
    - npm
    - npx
    - cargo
    - rustc

  additional_denied:
    - "git push --force"
    - "git reset --hard"
    - "npm publish"
    - "cargo publish"

limits:
  max_execution_seconds: 120   # Shorter timeout
  max_memory_mb: 2048

on_violation: isolate          # Cut network but continue read-only
```

### 2.4 AI Agent Ruleset (`ai-agent.yaml`)

```yaml
# OpenClaw AI Agent Policy
# Optimized for autonomous coding agents with human oversight

version: "1.0"
name: ai-agent
extends: default
description: Security policy tuned for AI coding agents

egress:
  # Same as default, but logs all requests for audit
  audit_all_requests: true

filesystem:
  # AI agents should not touch configuration
  additional_forbidden:
    - "~/.config"
    - "~/.local/share"
    - "${WORKSPACE}/.vscode"
    - "${WORKSPACE}/.idea"

execution:
  # Require confirmation for sensitive operations
  require_confirmation:
    - "git commit"
    - "git push"
    - "npm install"
    - "pip install"
    - "cargo add"

  # Maximum command length (prevent prompt injection via long args)
  max_command_length: 10000

tools:
  # Tool-specific policies
  policies:
    write_file:
      max_size_bytes: 1048576  # 1MB per file
      require_diff: true       # Must show diff before write

    run_command:
      timeout_seconds: 60
      max_output_lines: 1000

    read_file:
      max_size_bytes: 5242880  # 5MB per file

limits:
  max_execution_seconds: 600   # 10 min for complex tasks
  max_tool_calls_per_minute: 100

# Escalation for suspicious patterns
on_violation: escalate
escalation:
  notify:
    - slack://channel/security-alerts
    - email://security@company.com
  require_human_approval_for:
    - repeated_violations
    - credential_access_attempt
    - network_exfiltration_pattern
```

### 2.5 CI/CD Ruleset (`cicd.yaml`)

```yaml
# OpenClaw CI/CD Policy
# For automated pipelines and headless execution

version: "1.0"
name: cicd
extends: strict
description: Locked-down policy for CI/CD environments

egress:
  mode: allowlist
  allowed_domains:
    # Internal only
    - "*.company.internal"
    - "artifact-registry.internal"
    # Specific external endpoints
    - api.github.com
    - api.anthropic.com

filesystem:
  allowed_roots:
    - "${CI_PROJECT_DIR}"      # CI-specific env var
    - "/tmp/ci-workspace"

execution:
  mode: allowlist
  # Minimal required commands
  allowed_commands:
    - git
    - python
    - pytest
    - cargo
    - rustc

# No interactive prompts in CI
tools:
  policies:
    run_command:
      interactive: false
      require_stdin: false

limits:
  max_execution_seconds: 1800  # 30 min for full builds

on_violation: cancel           # Fail fast in CI
```

---

## 3. Configuration File Format & Locations

### 3.1 File Locations (Precedence Order)

```
1. CLI flag:        --policy ./custom-policy.yaml
2. Environment:     OPENCLAW_POLICY=/path/to/policy.yaml
3. Project:         .hush/policy.yaml
4. Project alt:     .openclaw/security.yaml
5. User:            ~/.config/openclaw/policy.yaml
6. System:          /etc/openclaw/policy.yaml
7. Built-in:        <embedded default ruleset>
```

### 3.2 Project Configuration (`.hush/config.yaml`)

```yaml
# .hush/config.yaml - Project-level hush configuration

# Policy selection (name or path)
policy: default

# Override specific settings without forking policy
overrides:
  egress:
    additional_allowed:
      - api.stripe.com         # Project uses Stripe
      - sentry.io              # Error tracking

  filesystem:
    additional_forbidden:
      - "${WORKSPACE}/secrets"

# Receipt storage
receipts:
  enabled: true
  path: .hush/receipts
  retention_days: 90

# Logging
logging:
  level: info                  # debug, info, warn, error
  format: json                 # json, human
  path: .hush/logs/hush.log

# Attestation anchoring (optional)
attestation:
  enabled: false
  provider: rekor              # rekor, eas, solana
```

### 3.3 Environment Variables

```bash
# Core configuration
OPENCLAW_POLICY=strict                    # Use strict ruleset
OPENCLAW_POLICY_PATH=/custom/policy.yaml  # Custom policy file
HUSH_LOG_LEVEL=debug                      # Logging verbosity

# Feature flags
OPENCLAW_SECURITY_ENABLED=true            # Enable/disable (default: true)
HUSH_DRY_RUN=true                         # Log but don't enforce
HUSH_AUDIT_MODE=true                      # Extra verbose logging

# Paths
HUSH_RECEIPTS_DIR=~/.hush/receipts        # Receipt storage
HUSH_CACHE_DIR=~/.cache/hush              # Cached data

# Keys (for signing, optional)
HUSH_SIGNING_KEY_PATH=~/.hush/keys/kernel.key
HUSH_PUBLIC_KEY_PATH=~/.hush/keys/kernel.pub
```

---

## 4. Example CLI Flows

### 4.1 First-Time Setup

```bash
$ openclaw init

  Welcome to OpenClaw!

  Would you like to enable security features? (Recommended)

  Security features include:
    - Policy-based access control
    - Tamper-evident execution logs
    - Signed receipts for audit trails

  [Y/n] y

  Choose a security policy:

    1. default  - Balanced security for general development
    2. strict   - Enhanced security for production work
    3. airgap   - Maximum security (offline only)
    4. custom   - I'll configure my own policy

  [1] 1

  Creating project structure...
    .hush/policy.yaml
    .hush/config.yaml
    .hush/receipts/
    .gitignore (updated)

  Done! Your project is secured with the 'default' policy.

  Next steps:
    - Review .hush/policy.yaml to customize
    - Run 'openclaw run --secure' to start working
    - Run 'openclaw security status' to check configuration
```

### 4.2 Normal Development Workflow

```bash
$ openclaw run --secure

  Aegis Shell v0.5.0
  Policy: default (from .hush/policy.yaml)

  Starting secure session...
  Run ID: run-2026-01-31-abc123

  [Agent is working...]

  ────────────────────────────────────
  PASSED - Run completed successfully

     Run ID:     run-2026-01-31-abc123
     Exit code:  0
     Duration:   45.2s
     Events:     127
     Violations: 0
  ────────────────────────────────────

  Receipt saved: .hush/receipts/run-2026-01-31-abc123.json
```

### 4.3 Blocked Action with Explanation

```bash
$ openclaw run --secure

  [Agent attempting to read ~/.ssh/id_rsa...]

  ACTION BLOCKED

    What:     File read attempted
    Path:     /Users/dev/.ssh/id_rsa
    Reason:   Path matches forbidden pattern '~/.ssh'
    Policy:   default.yaml, line 42

  To allow this action:

    Option 1: Remove from forbidden paths in .hush/policy.yaml:

      filesystem:
        forbidden_paths:
          # - "~/.ssh"  # Commented out

    Option 2: Use a less restrictive policy:

      $ openclaw run --secure --policy minimal

    Option 3: Run without security (not recommended):

      $ openclaw run --no-secure

  For more context:
    $ hush explain event-456
```

### 4.4 Policy Testing Workflow

```bash
$ hush policy lint .hush/policy.yaml

  Validating policy...

    Syntax:      OK
    Semantics:   OK
    Conflicts:   None
    Coverage:    92% (8 common scenarios covered)

  Suggestions:
    - Consider adding 'pypi.org' to allowed domains for Python projects
    - Pattern 'curl.*|.*bash' may be too broad (matches legitimate curl usage)

  Policy is valid.

$ hush policy test event.json --policy .hush/policy.yaml

  Testing event against policy...

  Event:
    type:    file_read
    path:    /workspace/src/main.py

  Result:  ALLOWED

  Matching rules:
    1. filesystem.allowed_roots: "${WORKSPACE}" -> /workspace
```

### 4.5 Debugging a Blocked Action

```bash
$ hush explain event-789

  Event Details
  ─────────────────────────────────────────────

  Event ID:    event-789
  Timestamp:   2026-01-31T14:23:45Z
  Run ID:      run-2026-01-31-abc123

  Action:      egress_request
  Target:      https://evil.com/exfiltrate

  Decision:    BLOCKED

  Evaluation Chain:
  ─────────────────────────────────────────────

  1. Check denied_domains...
     Pattern: *.onion       -> No match
     Pattern: localhost     -> No match
     Pattern: 127.0.0.1     -> No match
     ...

  2. Check allowed_domains (mode: allowlist)...
     Domain 'evil.com' not in allowlist.

  3. Final decision: BLOCKED
     Reason: Domain not in egress allowlist
     Policy: default.yaml
     Rule:   egress.mode = allowlist

  Remediation Options:
  ─────────────────────────────────────────────

  If this domain should be allowed:

    # Add to .hush/policy.yaml
    egress:
      allowed_domains:
        - evil.com

  Or use the CLI:

    $ openclaw security allow evil.com

  If this was a security incident:

    $ hush audit run-2026-01-31-abc123 --full
```

### 4.6 Receipt Verification

```bash
$ openclaw receipts verify run-2026-01-31-abc123

  Verifying receipt...

  Receipt: run-2026-01-31-abc123
  ─────────────────────────────────────────────

  Signatures:
    Kernel:    VALID (ed25519:abc123...)
    Verifier:  NOT PRESENT
    Provider:  NOT PRESENT

  Integrity:
    Manifest hash:  0x7f3a... (computed: 0x7f3a...) MATCH
    Event count:    127
    Merkle root:    0x9b2c...

  Verdict:
    Status:   PASSED
    Gate:     default-quality
    Score:    0.95 (threshold: 0.70)

  Chain Anchoring:
    Rekor:    Not anchored
    EAS:      Not anchored

  RECEIPT IS VALID

  To anchor this receipt:
    $ hush anchor run-2026-01-31-abc123 --chain rekor
```

---

## 5. Error Message Templates

### 5.1 Policy Violation Errors

```
ERROR: Action blocked by security policy

  Action:  {action_type}
  Target:  {target}

  Reason:  {human_readable_reason}

  Policy:  {policy_name} ({policy_path})
  Rule:    {rule_path}

  To understand why:
    $ hush explain {event_id}

  To allow this action:
    {remediation_steps}
```

### 5.2 Configuration Errors

```
ERROR: Invalid policy configuration

  File:    {config_path}
  Line:    {line_number}

  Problem: {description}

  Found:
    {invalid_content}

  Expected:
    {expected_content}

  Documentation:
    https://docs.openclaw.dev/security/policy-reference#{anchor}
```

### 5.3 Runtime Errors

```
ERROR: Security check failed

  Check:    {check_name}
  Context:  {context}

  Details:  {error_message}

  This may indicate:
    {possible_causes}

  Troubleshooting:
    1. {step_1}
    2. {step_2}

  If this persists:
    $ hush diagnose --verbose
```

---

## 6. README Snippets for OpenClaw Docs

### 6.1 Quick Start (Security Section)

```markdown
## Security

OpenClaw includes built-in security features to protect your codebase when working with AI agents.

### Enable Secure Mode

```bash
# Run with default security policy
openclaw run --secure

# Or make it the default in your project
echo "security: enabled" >> .openclaw/config.yaml
```

### What's Protected

By default, OpenClaw:

- **Blocks network access** except to AI APIs and package registries
- **Protects credentials** in ~/.ssh, ~/.aws, and similar paths
- **Prevents destructive commands** like `rm -rf /`
- **Logs all actions** for audit trails

### Customize Your Policy

```bash
# View current policy
openclaw security status

# Add a domain to the allowlist
openclaw security allow api.mycompany.com

# Use a stricter policy
openclaw run --secure --policy strict
```

See the [Security Guide](./docs/security.md) for detailed configuration.
```

### 6.2 Policy Reference (Abbreviated)

```markdown
## Policy Reference

### Egress Control

Control which domains your AI agent can access:

```yaml
egress:
  mode: allowlist          # allowlist, denylist, or open
  allowed_domains:
    - api.anthropic.com
    - github.com
```

### Filesystem Protection

Protect sensitive files and directories:

```yaml
filesystem:
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"
  allowed_roots:
    - "${WORKSPACE}"
```

### Execution Policies

Control which commands can run:

```yaml
execution:
  denied_patterns:
    - "rm -rf /"
    - "curl.*|.*bash"
```

### Built-in Rulesets

| Ruleset | Description |
|---------|-------------|
| `minimal` | Basic protection, debugging |
| `default` | Recommended for development |
| `strict` | Production environments |
| `airgap` | Maximum security |

Use with: `openclaw run --secure --policy <ruleset>`
```

---

## 7. One-Command Setup Experience

### 7.1 Interactive Setup

```bash
$ openclaw init --with-security

# Equivalent non-interactive version:
$ openclaw init --with-security --policy default --yes
```

### 7.2 CI/CD Bootstrap

```bash
# In CI pipeline - single command, no prompts
$ openclaw init --ci --policy cicd

# This creates minimal config optimized for CI:
# - cicd policy (strict, fast-fail)
# - No interactive prompts
# - JSON output for parsing
# - Exit codes for pipeline control
```

### 7.3 Migration from Existing Project

```bash
$ openclaw security enable

  Analyzing project...

  Detected:
    - Python project (requirements.txt, pyproject.toml)
    - Git repository
    - Existing .env file (will be protected)

  Recommended policy: default + Python extras

  Changes to make:
    1. Create .hush/policy.yaml
    2. Create .hush/config.yaml
    3. Add .hush/receipts to .gitignore
    4. Protect .env in policy

  Proceed? [Y/n] y

  Done! Security enabled.

  Note: Your .env file is now protected from AI agent access.
  To allow access, add it to allowed_roots in .hush/policy.yaml.
```

---

## 8. Integration Architecture

### 8.1 Component Interaction

```
┌─────────────────────────────────────────────────────────────────┐
│  Developer                                                       │
│  $ openclaw run --secure                                        │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────┐
│  OpenClaw CLI                                                    │
│  - Loads policy from .hush/policy.yaml                          │
│  - Passes policy to hush-cli                                    │
│  - Manages run lifecycle                                        │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────┐
│  hush-cli (Policy Engine)                                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │ Policy      │  │ Guard       │  │ Ledger      │             │
│  │ Evaluator   │──│ Executor    │──│ Writer      │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
│          │                │                │                     │
│          └────────────────┼────────────────┘                     │
│                           ▼                                      │
│                    ┌─────────────┐                               │
│                    │ Receipt     │                               │
│                    │ Generator   │                               │
│                    └─────────────┘                               │
└─────────────────────────────────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────┐
│  AI Agent Runtime (Claude, GPT, etc.)                            │
│  - All tool calls pass through hush guards                      │
│  - All file/network access logged                               │
│  - Violations trigger policy actions                            │
└─────────────────────────────────────────────────────────────────┘
```

### 8.2 Event Flow

```
Agent Request                Policy Check              Action
─────────────────────────────────────────────────────────────────
read_file(~/.ssh/id_rsa) --> forbidden_paths check --> BLOCKED
read_file(./src/main.py) --> allowed_roots check   --> ALLOWED
egress(api.openai.com)   --> allowlist check       --> ALLOWED
egress(evil.com)         --> allowlist check       --> BLOCKED
run_command(rm -rf /)    --> deny_patterns check   --> BLOCKED
run_command(pytest -v)   --> no match              --> ALLOWED
```

---

## 9. Summary

This design provides:

1. **Seamless Integration**: `openclaw run --secure` just works
2. **Sensible Defaults**: Protection out of the box without configuration
3. **Clear Communication**: Actions are blocked with explanations and fixes
4. **Flexible Override**: Multiple ways to customize when needed
5. **Audit Trail**: Every action logged, receipts generated for verification
6. **Progressive Security**: Start with `default`, tighten to `strict` as needed

The goal is security that developers actually use because it helps rather than hinders their workflow.
