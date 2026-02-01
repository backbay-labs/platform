# OpenClaw Architecture Research

**Date:** 2026-01-31
**Purpose:** Identify integration points for hushclaw security enforcement

## Executive Summary

OpenClaw is an open-source personal AI assistant platform built on TypeScript/Node.js that provides a flexible, extensible architecture for running AI agents with real-world tool access. It features a **Gateway** daemon that orchestrates agent execution, tool invocation, and multi-channel messaging (WhatsApp, Telegram, Discord, etc.).

**Key Insight for hushclaw:** OpenClaw has a mature **plugin system**, **hook system**, and **tool execution pipeline** that provides multiple natural insertion points for security enforcement. The architecture separates concerns cleanly: Gateway (orchestration) → AgentRuntime (execution) → Tools (actions).

---

## Core Architecture

### High-Level Components

```
┌─────────────────────────────────────────────────────────────┐
│  Messaging Surfaces (WhatsApp, Telegram, Discord, etc.)    │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│  Gateway (WebSocket Server)                                 │
│  - WS Protocol (clients, nodes, WebChat)                    │
│  - Channel Management (Baileys, grammY, etc.)               │
│  - Plugin Registry                                          │
│  - Hook System                                              │
│  - Session/Pairing Management                               │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│  AgentRuntime (Execution Layer)                             │
│  - Pi Agent (embedded, default)                             │
│  - CLI Providers (Claude CLI, Codex, etc.)                  │
│  - Future: Pluggable runtimes (per RFC #5536)               │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│  Tool Execution Pipeline                                    │
│  - Tool Registry & Policy Enforcement                       │
│  - Sandbox Manager (Docker isolation)                       │
│  - Tool Implementations (exec, browser, files, etc.)        │
└─────────────────────────────────────────────────────────────┘
```

**Language/Framework:** TypeScript, Node.js 22+, uses `jiti` for runtime TS loading
**Primary Repo:** [github.com/openclaw/openclaw](https://github.com/openclaw/openclaw)

---

## Agent Lifecycle (Critical for Security Insertion)

### 1. Message Ingress → Agent Invocation
```
User Message (via channel)
    ↓
Gateway receives event
    ↓
Session resolution
    ↓
Command parsing (/new, /reset, user intent)
    ↓
Hook: command events (pre-execution)
    ↓
AgentRuntime.run() invoked
```

### 2. Agent Execution Loop
```
AgentRuntime.run(params)
    ↓
Hook: agent:bootstrap (mutate context)
    ↓
Load eligible skills (filtered by metadata)
    ↓
Build system prompt + tool schemas
    ↓
Model inference (streaming)
    ↓
Tool call detection
    ↓
Tool execution (with policy checks)
    ↓
Hook: tool_result_persist (transform results)
    ↓
Continue loop or finalize
    ↓
Return AgentRunResult
```

### 3. Tool Execution Flow (Security-Critical)
```
Tool call from model
    ↓
Global tool policy check (allow/deny lists)
    ↓
Per-agent tool policy check
    ↓
Sandbox policy evaluation
    ├─ mode: off → run on host
    ├─ mode: non-main → sandbox non-main sessions
    └─ mode: all → sandbox everything
    ↓
Exec approvals check (if exec/elevated)
    ↓
Tool implementation runs
    ├─ Sandboxed: Docker container
    └─ Host: Direct execution
    ↓
Tool result returned
    ↓
Hook: tool_result_persist (plugins can transform)
    ↓
Result added to transcript
```

**Key Files:**
- `src/agents/runtime/` - Agent execution (RFC #5536 proposes `AgentRuntime` interface)
- `src/auto-reply/reply/commands-core.ts` - Command handlers, emits hook events
- `src/gateway/server-startup.ts` - Gateway initialization, loads hooks/plugins
- `src/tools/` - Tool implementations and registry

---

## Extension Points for hushclaw

### 1. Plugin System (Recommended Primary Integration)

**What it is:** TypeScript modules loaded at runtime that register tools, commands, RPC methods, and hooks.

**Discovery locations (precedence order):**
1. Config paths (`plugins.load.paths`)
2. Workspace extensions (`<workspace>/.openclaw/extensions/*.ts`)
3. Global extensions (`~/.openclaw/extensions/*.ts`)
4. Bundled extensions (shipped with OpenClaw)

**Plugin API Surface:**
```typescript
export default function (api: PluginAPI) {
  // Register tools that the agent can call
  api.registerTool({
    name: "my_tool",
    description: "...",
    schema: {...},
    execute: async (params) => {...}
  });

  // Register CLI commands
  api.registerCli(({ program }) => {...});

  // Register Gateway RPC methods
  api.registerGatewayMethod("myplugin.status", ({ respond }) => {...});

  // Register background services
  api.registerService({
    id: "my-service",
    start: () => {...},
    stop: () => {...}
  });

  // Register plugin hooks (event-driven automation)
  registerPluginHooksFromDir(api, "./hooks");
}
```

**Plugin manifest (`openclaw.plugin.json`):**
```json
{
  "id": "hushclaw",
  "version": "0.1.0",
  "name": "HushClaw Security Plugin",
  "description": "Multi-model security enforcement for OpenClaw agents",
  "configSchema": {...},
  "uiHints": {...}
}
```

**Security Insertion Strategy:**
A `hushclaw` plugin could:
- Register a **tool wrapper** that intercepts all tool executions
- Implement **before_tool_execute** and **after_tool_execute** hooks
- Enforce policy checks (code execution, file writes, network access)
- Log violations, block dangerous operations, or request user approval
- Integrate with external policy engines via webhook/API

**Example Plugin Structure:**
```
~/.openclaw/extensions/hushclaw/
├── openclaw.plugin.json   # Plugin manifest
├── index.ts                # Plugin entrypoint
├── policy.ts               # Policy engine integration
├── hooks/                  # Event hooks
│   ├── tool-guard/
│   │   ├── HOOK.md
│   │   └── handler.ts
│   └── audit-logger/
│       ├── HOOK.md
│       └── handler.ts
└── skills/                 # Optional agent skills
    └── hushclaw/
        └── SKILL.md
```

**Activation:**
```bash
openclaw plugins install ~/.openclaw/extensions/hushclaw
openclaw plugins enable hushclaw
# Restart gateway
```

**Config:**
```json
{
  "plugins": {
    "entries": {
      "hushclaw": {
        "enabled": true,
        "config": {
          "policyEndpoint": "http://localhost:8080/policy",
          "logLevel": "info",
          "blockOnFailure": true
        }
      }
    }
  }
}
```

---

### 2. Hook System (Event-Driven Enforcement)

**What it is:** Lightweight TypeScript scripts triggered by agent events.

**Hook Discovery (precedence order):**
1. Workspace hooks (`<workspace>/hooks/`)
2. Managed hooks (`~/.openclaw/hooks/`)
3. Bundled hooks (`dist/hooks/bundled/`)

**Event Types Available:**

| Event | When Fired | Use Case for hushclaw |
|-------|------------|----------------------|
| `command:*` | User issues `/new`, `/reset`, `/stop` | Pre-execution policy checks |
| `agent:bootstrap` | Before workspace bootstrap files injected | Mutate context, inject security prompts |
| `gateway:startup` | Gateway starts (after channels) | Initialize policy engine |
| `tool_result_persist` | Before tool result added to transcript | Transform/redact sensitive data |

**Hook Structure:**
```
~/.openclaw/hooks/hushclaw-guard/
├── HOOK.md        # Metadata + docs
└── handler.ts     # Handler implementation
```

**HOOK.md Example:**
```markdown
---
name: hushclaw-guard
description: "Enforce security policy on tool executions"
metadata: {"openclaw":{"emoji":"🔒","events":["tool_result_persist"]}}
---

# HushClaw Guard Hook

Intercepts tool results before they're persisted to the transcript.
Redacts sensitive data, enforces policy, blocks dangerous outputs.
```

**handler.ts Example:**
```typescript
import type { HookHandler } from '../../src/hooks/hooks.js';

const handler: HookHandler = async (event) => {
  if (event.type !== 'tool_result_persist') return;

  // Access tool result payload
  const toolResult = event.context.toolResult;

  // Enforce policy
  const policyCheck = await checkPolicy(toolResult);
  if (!policyCheck.allowed) {
    // Block result or transform it
    event.context.toolResult.output = "[BLOCKED BY POLICY]";
    event.messages.push(`⛔ Tool execution blocked: ${policyCheck.reason}`);
  }

  // Redact sensitive data
  event.context.toolResult.output = redactSecrets(
    event.context.toolResult.output
  );
};

export default handler;
```

**Activation:**
```bash
openclaw hooks list
openclaw hooks enable hushclaw-guard
# Restart gateway
```

**Key Benefit:** Hooks run **in-process** with the Gateway, have full access to event context, and can mutate results before persistence.

---

### 3. Tool Policy System (Static Allowlists/Denylists)

**What it is:** Configuration-driven tool filtering that prevents tools from reaching the agent.

**Config Example:**
```json
{
  "tools": {
    "profile": "coding",  // Base allowlist
    "deny": ["exec", "process"],  // Hard deny
    "allow": ["group:fs", "browser"],  // Explicit allow
    "byProvider": {
      "openai/gpt-5.2": {
        "allow": ["read", "write"]  // Provider-specific
      }
    }
  }
}
```

**Tool Groups (shorthands):**
- `group:runtime` - `exec`, `bash`, `process`
- `group:fs` - `read`, `write`, `edit`, `apply_patch`
- `group:web` - `web_search`, `web_fetch`
- `group:ui` - `browser`, `canvas`
- `group:automation` - `cron`, `gateway`

**Per-Agent Overrides:**
```json
{
  "agents": {
    "list": [
      {
        "id": "support",
        "tools": {
          "profile": "messaging",
          "deny": ["exec"]
        }
      }
    ]
  }
}
```

**hushclaw Integration Strategy:**
- Extend tool policy with **dynamic policy checks** (not just static lists)
- Add `tools.policyEngine` config that routes to external policy service
- Intercept tool calls in the tool registry **before execution**

**Relevant Code:**
- Tool allow/deny enforcement happens before agent sees tool schemas
- `src/tools/` - Tool registry and filtering logic

---

### 4. Sandbox System (Execution Isolation)

**What it is:** Docker-based isolation for tool execution.

**Config:**
```json
{
  "agents": {
    "defaults": {
      "sandbox": {
        "mode": "non-main",  // off | non-main | all
        "scope": "session",  // session | agent | shared
        "workspaceAccess": "none",  // none | ro | rw
        "docker": {
          "image": "openclaw-sandbox:bookworm-slim",
          "network": "none",  // Disable network by default
          "readOnlyRoot": true,
          "setupCommand": "apt-get update && apt-get install -y git"
        }
      }
    }
  }
}
```

**Sandbox Lifecycle:**
```
Agent run starts
    ↓
Sandbox policy evaluation
    ↓
Container created (if needed)
    ↓
setupCommand runs (one-time)
    ↓
Tool executes inside container
    ↓
Result returned to agent
    ↓
Container persists (scope: session) or destroyed
```

**hushclaw Integration:**
- Custom Docker images with **pre-baked security tooling**
- Network policy enforcement (no egress by default)
- Filesystem policy (bind mounts, read-only root)
- Runtime monitoring inside containers

**Escape Hatches:**
- `tools.elevated` - Explicitly run on host (bypasses sandbox)
- `exec` with `elevated: true` - User-authorized host execution
- Plugin-registered tools can choose sandbox behavior

**Key Files:**
- `scripts/sandbox-setup.sh` - Default sandbox image builder
- Sandbox exec happens in `src/tools/exec.ts` with Docker runtime

---

## Recommended hushclaw Integration Architecture

### Phase 1: Plugin Foundation
Create a `@hushclaw/openclaw` npm package (or local plugin):

**File Structure:**
```
hushclaw-plugin/
├── package.json
├── openclaw.plugin.json
├── index.ts              # Plugin entrypoint
├── policy/
│   ├── engine.ts         # Policy decision logic
│   ├── rules.ts          # Rule definitions
│   └── webhook.ts        # External policy service client
├── hooks/
│   ├── tool-guard/
│   │   ├── HOOK.md
│   │   └── handler.ts    # tool_result_persist hook
│   └── audit-logger/
│       ├── HOOK.md
│       └── handler.ts    # command:* event logger
└── tools/
    └── policy_check.ts   # Agent-callable policy introspection tool
```

**Plugin Registration (index.ts):**
```typescript
import { registerPluginHooksFromDir } from "openclaw/plugin-sdk";

export default function register(api) {
  // Register hooks for enforcement
  registerPluginHooksFromDir(api, "./hooks");

  // Register a tool for agent to query policy
  api.registerTool({
    name: "policy_check",
    description: "Check if an action is allowed by security policy",
    schema: {
      type: "object",
      properties: {
        action: { type: "string" },
        resource: { type: "string" }
      }
    },
    execute: async ({ action, resource }) => {
      const result = await checkPolicy({ action, resource });
      return { allowed: result.allowed, reason: result.reason };
    }
  });

  // Register CLI for policy management
  api.registerCli(({ program }) => {
    program
      .command("hushclaw policy <action>")
      .description("Manage hushclaw security policies")
      .action(async (action) => {
        // Policy CRUD operations
      });
  });

  // Register background service for policy sync
  api.registerService({
    id: "hushclaw-sync",
    start: async () => {
      // Poll policy service for updates
    },
    stop: async () => {
      // Cleanup
    }
  });
}
```

**Hook: Tool Result Guard (hooks/tool-guard/handler.ts):**
```typescript
import type { HookHandler } from '../../src/hooks/hooks.js';
import { checkPolicy, redactSecrets } from '../../policy/engine.js';

const handler: HookHandler = async (event) => {
  if (event.type !== 'tool_result_persist') return;

  const { toolName, params, result } = event.context.toolResult;

  // Pre-execution check (if tool supports it)
  const preCheck = await checkPolicy({
    phase: "pre",
    tool: toolName,
    params: params
  });

  if (!preCheck.allowed) {
    event.messages.push(`⛔ Tool blocked by policy: ${preCheck.reason}`);
    // Could throw here to abort, or mutate result
    event.context.toolResult.error = preCheck.reason;
    return;
  }

  // Post-execution redaction
  const redacted = redactSecrets(result);
  event.context.toolResult.result = redacted;

  // Audit log
  await logToolExecution({
    tool: toolName,
    params: params,
    result: redacted,
    policy: preCheck.policyId,
    timestamp: event.timestamp
  });
};

export default handler;
```

### Phase 2: Policy Engine Integration

**External Policy Service (Webhook Pattern):**
```typescript
// policy/webhook.ts
export async function checkPolicy(request: PolicyRequest): Promise<PolicyDecision> {
  const response = await fetch(config.policyEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agent: request.agent,
      tool: request.tool,
      params: request.params,
      context: request.context
    })
  });

  const decision = await response.json();
  return {
    allowed: decision.allowed,
    reason: decision.reason,
    policyId: decision.policyId
  };
}
```

**Embedded Policy Engine (Local Rules):**
```typescript
// policy/engine.ts
import { rules } from './rules.js';

export function checkPolicy(request: PolicyRequest): PolicyDecision {
  for (const rule of rules) {
    if (rule.matches(request)) {
      return rule.evaluate(request);
    }
  }

  // Default: allow
  return { allowed: true };
}
```

**Rule Definition (policy/rules.ts):**
```typescript
export const rules: PolicyRule[] = [
  {
    id: "no-exec-prod",
    matches: (req) => req.tool === "exec" && req.context.env === "prod",
    evaluate: (req) => ({
      allowed: false,
      reason: "exec tool disabled in production"
    })
  },
  {
    id: "require-approval-for-write",
    matches: (req) => req.tool === "write" && req.params.path.includes("/etc"),
    evaluate: async (req) => {
      const approved = await requestUserApproval({
        message: `Allow write to ${req.params.path}?`
      });
      return {
        allowed: approved,
        reason: approved ? "User approved" : "User rejected"
      };
    }
  }
];
```

### Phase 3: Agent-Aware Security

**Inject Security Context into Agent Prompts:**
```typescript
// Hook: agent:bootstrap
const handler: HookHandler = async (event) => {
  if (event.type !== 'agent:bootstrap') return;

  // Add security rules to agent's system context
  event.context.bootstrapFiles.push({
    path: "SECURITY.md",
    content: generateSecurityPrompt(event.context.cfg)
  });
};

function generateSecurityPrompt(config): string {
  return `
# Security Policy

You are subject to the following security constraints:

- **No arbitrary code execution** without explicit user approval
- **File writes** to /etc, /usr, /bin are denied
- **Network access** requires policy check
- **Sensitive data** must be redacted from logs

Before executing high-risk operations, use the \`policy_check\` tool.
`;
}
```

---

## Key Files and Code Paths

### Gateway and Orchestration
| File | Purpose |
|------|---------|
| `src/gateway/server-startup.ts` | Gateway initialization, loads plugins/hooks |
| `src/gateway/protocol.ts` | WebSocket protocol definitions |
| `src/auto-reply/reply/commands-core.ts` | Command handlers, emits hook events |

### Agent Execution
| File | Purpose |
|------|---------|
| `src/agents/runtime/` | Agent execution abstraction (RFC #5536) |
| `src/agents/runner/agent-runner-execution.ts` | Orchestrates agent turns |
| `src/p-mono/` | Embedded Pi Agent runtime |

### Tools and Sandbox
| File | Purpose |
|------|---------|
| `src/tools/` | Tool implementations (exec, browser, files, etc.) |
| `src/tools/exec.ts` | Exec tool with sandbox integration |
| `src/tools/tools-registry.ts` | Tool discovery and filtering |
| `scripts/sandbox-setup.sh` | Docker sandbox image builder |

### Extension Systems
| File | Purpose |
|------|---------|
| `src/hooks/` | Hook system implementation |
| `src/plugins/` | Plugin API and registry |
| `src/skills/` | AgentSkills-compatible skill loader |

### Configuration
| File | Purpose |
|------|---------|
| `src/config/config.ts` | Config schema and validation |
| `~/.openclaw/openclaw.json` | User config file |

---

## Security Insertion Point Summary

| Approach | When to Use | Insertion Point | Enforcement Scope |
|----------|-------------|-----------------|-------------------|
| **Plugin (tool wrapper)** | Deep integration, tool-level enforcement | `api.registerTool()` wrapper | All tool executions |
| **Hook (tool_result_persist)** | Post-execution redaction, audit logging | Before result added to transcript | All tool results |
| **Hook (agent:bootstrap)** | Inject security context into prompts | Before workspace bootstrap | Per-agent run |
| **Tool Policy** | Static allowlists/denylists | Config-driven, before agent sees tools | Global or per-agent |
| **Sandbox Config** | Container-level isolation | Docker runtime enforcement | Filesystem, network, processes |

**Recommended Layered Approach:**
1. **Plugin** - Registers tools, hooks, and background services
2. **Hook (tool_result_persist)** - Enforces policy on every tool execution
3. **Hook (agent:bootstrap)** - Injects security prompts into agent context
4. **Tool Policy** - Baseline static filtering (deny dangerous tools by default)
5. **Sandbox** - Defense-in-depth (network isolation, read-only filesystem)

---

## Implementation Roadmap

### Week 1: Foundation
- [ ] Create `@hushclaw/openclaw` plugin scaffold
- [ ] Implement basic hook (tool_result_persist)
- [ ] Test with local OpenClaw instance
- [ ] Document plugin installation flow

### Week 2: Policy Engine
- [ ] Design policy rule schema
- [ ] Implement webhook policy client
- [ ] Add embedded rule engine (fallback)
- [ ] Create CLI for policy management

### Week 3: Agent Integration
- [ ] Inject security prompts via agent:bootstrap hook
- [ ] Register `policy_check` tool for agent use
- [ ] Test multi-model scenarios (OpenAI, Anthropic, local)
- [ ] Document agent-aware security patterns

### Week 4: Hardening
- [ ] Add redaction for common PII patterns
- [ ] Implement audit logging
- [ ] Create dashboard for policy violations
- [ ] Write integration tests

---

## References

- OpenClaw Docs: https://docs.openclaw.ai/
- GitHub Repo: https://github.com/openclaw/openclaw
- Plugin Guide: https://docs.openclaw.ai/plugin
- Hooks Guide: https://docs.openclaw.ai/hooks
- Sandboxing: https://docs.openclaw.ai/gateway/sandboxing
- RFC #5536 (AgentRuntime): https://github.com/openclaw/openclaw/discussions/5536
