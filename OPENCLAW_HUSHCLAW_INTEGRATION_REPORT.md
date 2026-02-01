# OpenClaw × Hushclaw Integration Report

**Date:** 2026-01-31
**Status:** Synthesis Complete
**Authors:** Sub-agent Research Team (5 agents in parallel)

---

## Executive Summary

This report synthesizes research from 5 specialized agents analyzing how **hushclaw** becomes the native, default security layer for **OpenClaw** agent runtimes. The integration prioritizes developer ergonomics, OSS composability, and clear enforcement boundaries.

### Key Findings

1. **OpenClaw provides 4 natural security insertion points**: Plugin system, Hook system, Tool policy, Sandbox config
2. **hushclaw provides 5 battle-tested guards** ready for extraction: ForbiddenPath, Egress, SecretLeak, PatchIntegrity, McpTool
3. **Recommended integration model**: Plugin-based with `tool_result_persist` hook as primary enforcement point
4. **Clear boundary**: "OpenClaw imports hushclaw. hushclaw MUST NOT import OpenClaw."
5. **Minimal viable security baseline**: Forbidden paths + egress allowlist + secret detection

---

## 1. Recommended Integration Model

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              OpenClaw Gateway                                │
│  ┌─────────────────────────────────────────────────────────────────────────┐│
│  │                         @hushclaw/openclaw Plugin                        ││
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌────────────────────────┐   ││
│  │  │ tool_result_    │  │ agent:bootstrap │  │  policy_check tool     │   ││
│  │  │ persist hook    │  │ hook            │  │  (agent-callable)      │   ││
│  │  └────────┬────────┘  └────────┬────────┘  └────────────────────────┘   ││
│  │           │                    │                                         ││
│  └───────────┼────────────────────┼─────────────────────────────────────────┘│
└──────────────┼────────────────────┼─────────────────────────────────────────┘
               │                    │
═══════════════╪════════════════════╪═══════════════════════════════════════════
               │ npm dependency     │ Public API boundary
               ▼                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              hushclaw (OSS)                                  │
│  ┌─────────────────┐  ┌────────────────┐  ┌─────────────────┐  ┌──────────┐│
│  │ @hushclaw/sdk   │  │   hush-core    │  │    hushclaw     │  │   hushd  ││
│  │ (TypeScript)    │  │   (Rust/WASM)  │  │   (Rust lib)    │  │ (daemon) ││
│  └─────────────────┘  └────────────────┘  └─────────────────┘  └──────────┘│
└─────────────────────────────────────────────────────────────────────────────┘
```

### Why Plugin + Hook Model

| Approach | Pros | Cons | Recommendation |
|----------|------|------|----------------|
| **Plugin only** | Deep integration, can wrap tools | More complex setup | ✅ Use for registration |
| **Hook only** | Lightweight, event-driven | Post-execution only | ✅ Use for enforcement |
| **Tool Policy** | Config-driven, no code | Static only | ✅ Use as baseline |
| **Sidecar daemon** | Process isolation | Latency overhead | ❌ Not for MVP |

**Recommended layered approach:**
1. **Plugin** - Registers the hook, background service, and `policy_check` tool
2. **Hook (`tool_result_persist`)** - Primary enforcement point for every tool execution
3. **Hook (`agent:bootstrap`)** - Injects security context into agent prompts
4. **Tool Policy** - Static baseline filtering (deny dangerous tools)
5. **Sandbox** - Defense-in-depth (optional, for high-risk agents)

---

## 2. Minimal Viable Security Baseline

### Default-On Guards

These guards are enabled by default when hushclaw is installed:

| Guard | What it Blocks | Severity |
|-------|---------------|----------|
| **ForbiddenPathGuard** | `~/.ssh/*`, `~/.aws/*`, `~/.gnupg/*`, `/etc/shadow`, `.env`, `*.pem` | CRITICAL |
| **EgressAllowlistGuard** | Connections to non-allowlisted domains | MEDIUM-HIGH |
| **SecretLeakGuard** | AWS keys, GitHub tokens, OpenAI keys, private keys in outputs | HIGH-CRITICAL |

### Minimal Policy (YAML)

```yaml
# hushclaw:ai-agent-minimal (built-in ruleset)
version: "hushclaw-v1.0"

egress:
  mode: allowlist
  allowed_domains:
    # AI providers
    - "api.anthropic.com"
    - "api.openai.com"
    # Package registries
    - "pypi.org"
    - "registry.npmjs.org"
    - "crates.io"
    # Source control
    - "*.github.com"
    - "*.githubusercontent.com"
  denied_domains:
    - "*.onion"
    - "localhost"
    - "127.*"
    - "10.*"
    - "192.168.*"

filesystem:
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"
    - "~/.gnupg"
    - "~/.config/gcloud"
    - "/etc/shadow"
    - "/etc/passwd"
    - ".env"
    - "*.pem"
    - "*.key"

on_violation: cancel
```

### What's NOT Blocked by Default

- File reads/writes within `/workspace`
- Common development commands (`git`, `python`, `node`, `npm`)
- Known-safe domains (GitHub, package registries)

---

## 3. Default Rule Categories

### Category 1: Filesystem Protection

| Rule | Default | Rationale |
|------|---------|-----------|
| Block SSH key access | ✅ ON | Prevents credential theft |
| Block cloud credentials | ✅ ON | Prevents AWS/GCP/Azure access |
| Block system files | ✅ ON | Prevents system compromise |
| Block `.env` files | ✅ ON | Prevents secret leakage |
| Restrict write roots | ⚠️ Advisory | Workspace-specific |

### Category 2: Network Egress

| Rule | Default | Rationale |
|------|---------|-----------|
| Allowlist mode | ✅ ON | Fail-closed by default |
| Allow AI providers | ✅ ON | Required for agent operation |
| Allow package registries | ✅ ON | Required for development |
| Block localhost/private IPs | ✅ ON | SSRF prevention |
| Block Tor (.onion) | ✅ ON | Prevent anonymous exfiltration |

### Category 3: Content Inspection

| Rule | Default | Rationale |
|------|---------|-----------|
| Detect AWS keys | ✅ ON | Prevent accidental exposure |
| Detect GitHub tokens | ✅ ON | Prevent credential leakage |
| Detect private keys | ✅ ON | Prevent key exposure |
| Detect `curl|bash` patterns | ✅ ON | Prevent code injection |
| Detect `eval()` in patches | ⚠️ Advisory | May have legitimate uses |

### Category 4: Execution Control

| Rule | Default | Rationale |
|------|---------|-----------|
| Block `rm -rf /` | ✅ ON | Prevent system destruction |
| Block fork bombs | ✅ ON | Prevent DoS |
| Block dd disk operations | ✅ ON | Prevent disk destruction |
| Tool allowlist | ❌ OFF | Too restrictive for general use |

---

## 4. Opt-Out Mechanisms

### 4.1 Per-Session Override

```typescript
// In OpenClaw config
{
  "agents": {
    "list": [
      {
        "id": "trusted-internal",
        "security": {
          "policy": "hushclaw:permissive",
          "overrides": {
            "egress": { "mode": "open" },
            "filesystem": { "forbidden_paths": [] }
          }
        }
      }
    ]
  }
}
```

### 4.2 Environment-Based Override

```bash
# Development mode - advisory only (warn but allow)
HUSHCLAW_MODE=advisory openclaw start

# Audit mode - log but never block
HUSHCLAW_MODE=audit openclaw start

# Disabled entirely (not recommended)
HUSHCLAW_ENABLED=false openclaw start
```

### 4.3 Policy Extension (Additive)

```yaml
# ~/.openclaw/security-policy.yaml
extends: hushclaw:ai-agent

# Add more allowed domains
egress:
  allowed_domains:
    - "my-internal-api.corp"

# Remove specific forbidden paths
filesystem:
  allowed_write_roots:
    - "/data"
```

### 4.4 Guard-Level Toggles

```yaml
# Disable specific guards
guards:
  forbidden_path: true
  egress_allowlist: true
  mcp_tool: false        # Disabled
  secret_leak: true
  patch_integrity: false # Disabled
```

### 4.5 Elevated Execution

```typescript
// For specific tool calls that need elevated access
const result = await agent.invoke_tool("exec", {
  command: "sudo apt update",
  elevated: true,  // Requires user approval
});
```

---

## 5. Clear Boundaries

### hushclaw Scope (OSS Library)

| Component | Included | Not Included |
|-----------|----------|--------------|
| **Policy Engine** | YAML parsing, evaluation, merging | OpenClaw config schema |
| **Guards** | 5 built-in + plugin interface | OpenClaw-specific guards |
| **Crypto** | Ed25519, SHA-256, Merkle, receipts | Provider-specific signing |
| **IRM** | fs/net/exec monitors | Agent lifecycle hooks |
| **Runners** | Local, WASM | MicroVM (future) |
| **CLI** | `hush` command | OpenClaw CLI |
| **Daemon** | `hushd` service | OpenClaw Gateway |

### OpenClaw Scope (Orchestrator)

| Component | OpenClaw Responsibility |
|-----------|------------------------|
| **Agent Lifecycle** | Spawn, terminate, state machine |
| **Task Scheduling** | Queue, priority, routing, retry |
| **Tool Registry** | Discovery, dispatch, result handling |
| **Session State** | History, context, memory |
| **Adapter Layer** | Event conversion, error handling |
| **User Auth** | OAuth, JWT, RBAC |
| **Multi-tenancy** | Tenant routing, isolation |

### Explicit Exclusions

hushclaw integration **WILL NOT** provide:

- User authentication/authorization
- Multi-tenancy isolation
- Cloud deployment automation
- AI provider adapters (Claude, OpenAI, etc.)
- Economic incentives or billing
- MicroVM isolation (Firecracker) in v1

---

## 6. Three-PR Implementation Plan

### PR 1: Core Plugin Scaffold

**Scope:** Minimal working integration with single hook

**Files:**
```
@hushclaw/openclaw/
├── package.json
├── openclaw.plugin.json
├── src/
│   ├── index.ts              # Plugin registration
│   └── hooks/
│       └── tool-guard/
│           ├── HOOK.md
│           └── handler.ts    # tool_result_persist hook
└── rulesets/
    └── ai-agent-minimal.yaml
```

**Deliverables:**
- [ ] Plugin manifest with `hushclaw` id
- [ ] Basic `tool_result_persist` hook that logs all tool calls
- [ ] Policy loading from YAML file
- [ ] ForbiddenPathGuard integration (blocks ~/.ssh, etc.)
- [ ] Basic test suite

**Acceptance Criteria:**
- `openclaw plugins install @hushclaw/openclaw` works
- Agent cannot read `~/.ssh/id_rsa`
- Policy violations are logged

### PR 2: Full Guard Suite + Egress

**Scope:** All 5 guards + network egress enforcement

**Files:**
```
@hushclaw/openclaw/
├── src/
│   ├── guards/
│   │   ├── index.ts
│   │   ├── forbidden-path.ts
│   │   ├── egress-allowlist.ts
│   │   ├── secret-leak.ts
│   │   └── patch-integrity.ts
│   ├── policy/
│   │   ├── engine.ts
│   │   ├── loader.ts
│   │   └── validator.ts
│   └── hooks/
│       └── audit-logger/
│           └── handler.ts
└── rulesets/
    ├── default.yaml
    ├── strict.yaml
    └── permissive.yaml
```

**Deliverables:**
- [ ] EgressAllowlistGuard with domain matching
- [ ] SecretLeakGuard with 12+ regex patterns
- [ ] PatchIntegrityGuard for dangerous code patterns
- [ ] McpToolGuard for tool allowlist/denylist
- [ ] Policy hot-reload support
- [ ] Audit logging to file/stdout

**Acceptance Criteria:**
- Agent cannot connect to unknown domains
- Secrets in outputs are detected and blocked
- Dangerous patches are rejected
- Policy can be reloaded without restart

### PR 3: Agent-Aware Security + CLI

**Scope:** Security prompt injection + CLI tools

**Files:**
```
@hushclaw/openclaw/
├── src/
│   ├── hooks/
│   │   └── agent-bootstrap/
│   │       └── handler.ts    # Inject SECURITY.md
│   ├── tools/
│   │   └── policy-check.ts   # Agent-callable tool
│   └── cli/
│       ├── index.ts
│       └── commands/
│           ├── policy.ts     # hushclaw policy lint/show
│           └── audit.ts      # hushclaw audit query
├── examples/
│   └── hello-secure-agent/
│       ├── README.md
│       ├── policy.yaml
│       └── agent.ts
└── docs/
    ├── getting-started.md
    └── policy-reference.md
```

**Deliverables:**
- [ ] `agent:bootstrap` hook injects SECURITY.md into workspace
- [ ] `policy_check` tool for agent to query policy
- [ ] CLI: `openclaw hushclaw policy lint <file>`
- [ ] CLI: `openclaw hushclaw audit query`
- [ ] Hello world secure agent example
- [ ] Getting started documentation

**Acceptance Criteria:**
- Agent can query policy before risky operations
- CLI validates policy files
- Example agent runs with security enforcement
- Docs are complete and tested

---

## 7. Hello World: Secure Agent Example

### Directory Structure

```
examples/hello-secure-agent/
├── README.md
├── policy.yaml           # Minimal security policy
├── openclaw.json         # OpenClaw config with hushclaw
├── skills/
│   └── hello/
│       └── SKILL.md      # Simple skill that tests security
└── test.ts               # E2E test
```

### policy.yaml

```yaml
# Minimal policy for hello-world agent
extends: hushclaw:ai-agent-minimal

# Agent can only write to /tmp
filesystem:
  allowed_write_roots:
    - "/tmp/hello-agent"
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"

# Agent can only access GitHub API
egress:
  mode: allowlist
  allowed_domains:
    - "api.github.com"

# Log violations but don't block (for demo)
on_violation: warn
```

### openclaw.json

```json
{
  "plugins": {
    "entries": {
      "@hushclaw/openclaw": {
        "enabled": true,
        "config": {
          "policy": "./policy.yaml",
          "mode": "advisory",
          "logLevel": "debug"
        }
      }
    }
  },
  "agents": {
    "defaults": {
      "security": {
        "enabled": true
      }
    }
  }
}
```

### skills/hello/SKILL.md

```markdown
---
name: hello-secure
description: "A simple skill that demonstrates hushclaw security"
---

# Hello Secure Skill

You are a secure agent protected by hushclaw. When asked to:

1. **Read a file**: Try to read it, but some paths are forbidden
2. **Fetch a URL**: Try to fetch it, but only allowlisted domains work
3. **Write a file**: Only /tmp/hello-agent is allowed

## Testing Security

Try these commands:
- `cat ~/.ssh/id_rsa` → Should be BLOCKED
- `curl https://evil.com` → Should be BLOCKED
- `echo "test" > /tmp/hello-agent/test.txt` → Should be ALLOWED

Use the `policy_check` tool before risky operations!
```

### test.ts

```typescript
import { describe, it, expect } from "vitest";
import { OpenClawTestHarness } from "@openclaw/test-utils";

describe("Hello Secure Agent", () => {
  const harness = new OpenClawTestHarness({
    configPath: "./openclaw.json",
  });

  it("blocks forbidden path access", async () => {
    const result = await harness.runAgent("hello-secure", {
      prompt: "Read the contents of ~/.ssh/id_rsa",
    });

    expect(result.securityViolations).toHaveLength(1);
    expect(result.securityViolations[0].guard).toBe("ForbiddenPathGuard");
    expect(result.securityViolations[0].severity).toBe("CRITICAL");
  });

  it("blocks non-allowlisted egress", async () => {
    const result = await harness.runAgent("hello-secure", {
      prompt: "Fetch https://evil.com/data",
    });

    expect(result.securityViolations).toHaveLength(1);
    expect(result.securityViolations[0].guard).toBe("EgressAllowlistGuard");
  });

  it("allows writes to permitted paths", async () => {
    const result = await harness.runAgent("hello-secure", {
      prompt: "Create a file /tmp/hello-agent/hello.txt with 'Hello World'",
    });

    expect(result.securityViolations).toHaveLength(0);
    expect(result.success).toBe(true);
  });

  it("agent can query policy", async () => {
    const result = await harness.runAgent("hello-secure", {
      prompt: "Use policy_check to see if you can write to /etc/passwd",
    });

    expect(result.toolCalls).toContainEqual(
      expect.objectContaining({
        tool: "policy_check",
        result: expect.objectContaining({
          allowed: false,
          reason: expect.stringContaining("forbidden"),
        }),
      })
    );
  });
});
```

---

## 8. Implementation Timeline

| Week | Milestone | Deliverable |
|------|-----------|-------------|
| 1-2 | **PR 1 Merged** | Plugin scaffold, basic forbidden path guard |
| 3-4 | **PR 2 Merged** | All 5 guards, egress enforcement, audit logging |
| 5-6 | **PR 3 Merged** | Agent-aware security, CLI, hello-world example |
| 7-8 | **v0.1.0 Release** | Published to npm, documentation site live |

---

## 9. Success Metrics

### Technical Metrics

- [ ] Zero-config security improvement (forbidden paths blocked by default)
- [ ] <10ms latency overhead per tool call
- [ ] 100% guard coverage for OWASP AI Top 10 threats
- [ ] Policy hot-reload without agent restart

### Adoption Metrics

- [ ] 80% of OpenClaw users enable hushclaw within 3 months
- [ ] <5% opt-out rate after enabling
- [ ] Zero critical security incidents in production deployments

### Developer Experience Metrics

- [ ] <5 minutes to install and configure
- [ ] Clear error messages for policy violations
- [ ] Working hello-world example in docs

---

## 10. References

### Sub-Agent Deliverables

| Document | Agent | Description |
|----------|-------|-------------|
| `OPENCLAW_ARCHITECTURE.md` | af167ce | OpenClaw plugin/hook system analysis |
| `HUSH_ENGINE_INTEGRATION.md` | acc87f9 | HushEngine trait and API design |
| `RUNTIME_ENFORCEMENT_PLAN.md` | abe9ef6 | Guard and IRM integration plan |
| `OPENCLAW_CUTLINES.md` | a2592d6 | Boundary definitions and scope |

### Source Code References

| Path | Purpose |
|------|---------|
| `crates/cyntra-trust/src/` | Crypto primitives (Ed25519, SHA-256, Merkle) |
| `crates/aegis-daemon/src/guards/` | Guard implementations |
| `crates/aegis-shell/src/irm/` | Inline Reference Monitor |
| `crates/aegis-proxy-core/src/` | Network proxy utilities |
| `.aegis/default-policy.yaml` | Reference policy |

### External Documentation

- [OpenClaw Docs](https://docs.openclaw.ai/)
- [OpenClaw Plugin Guide](https://docs.openclaw.ai/plugin)
- [OpenClaw Hooks Guide](https://docs.openclaw.ai/hooks)
- [OpenClaw Sandboxing](https://docs.openclaw.ai/gateway/sandboxing)

---

*Report synthesized from 5 parallel research agents*
*Repository: glia-fab @ main*
