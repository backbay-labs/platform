---
name: hushclaw-ws2-plugin-scaffold
description: Create the @hushclaw/openclaw plugin scaffold for OpenClaw integration
---

# Workstream 2: OpenClaw Plugin Scaffold

Create the `@hushclaw/openclaw` npm package as an OpenClaw plugin.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
The plugin package should be created within `../hushclaw/packages/hushclaw-openclaw/`.

## Objective

Build the TypeScript plugin that integrates hushclaw into OpenClaw using the Plugin + Hook model identified in the architecture research.

## Deliverables

### 1. Package Structure

```
packages/hushclaw-openclaw/
├── package.json
├── tsconfig.json
├── openclaw.plugin.json      # Plugin manifest
├── src/
│   ├── index.ts              # Plugin registration
│   ├── types.ts              # Type definitions
│   ├── config.ts             # Configuration schema
│   ├── policy/
│   │   ├── index.ts
│   │   ├── engine.ts         # Policy evaluation (TS wrapper)
│   │   ├── loader.ts         # YAML policy loading
│   │   └── validator.ts      # Policy validation
│   ├── guards/
│   │   ├── index.ts
│   │   ├── forbidden-path.ts
│   │   ├── egress.ts
│   │   ├── secret-leak.ts
│   │   └── patch-integrity.ts
│   ├── hooks/
│   │   ├── tool-guard/
│   │   │   ├── HOOK.md
│   │   │   └── handler.ts    # tool_result_persist hook
│   │   ├── agent-bootstrap/
│   │   │   ├── HOOK.md
│   │   │   └── handler.ts    # agent:bootstrap hook
│   │   └── audit-logger/
│   │       ├── HOOK.md
│   │       └── handler.ts
│   └── tools/
│       └── policy-check.ts   # Agent-callable tool
├── rulesets/
│   └── ai-agent-minimal.yaml
└── tests/
    ├── guards.test.ts
    ├── hooks.test.ts
    └── policy.test.ts
```

### 2. Plugin Manifest

`openclaw.plugin.json`:
```json
{
  "id": "hushclaw",
  "version": "0.1.0",
  "name": "HushClaw Security Plugin",
  "description": "Multi-model security enforcement for OpenClaw agents",
  "main": "./dist/index.js",
  "configSchema": {
    "type": "object",
    "properties": {
      "policy": {
        "type": "string",
        "description": "Path to policy YAML or built-in ruleset name"
      },
      "mode": {
        "type": "string",
        "enum": ["deterministic", "advisory", "audit"],
        "default": "deterministic"
      },
      "logLevel": {
        "type": "string",
        "enum": ["debug", "info", "warn", "error"],
        "default": "info"
      }
    }
  }
}
```

### 3. Plugin Registration

`src/index.ts`:
```typescript
import type { PluginAPI } from 'openclaw/plugin-sdk';
import { registerPluginHooksFromDir } from 'openclaw/plugin-sdk';
import { PolicyEngine } from './policy/engine.js';
import { policyCheckTool } from './tools/policy-check.js';

export default function register(api: PluginAPI) {
  const config = api.getConfig();
  const engine = new PolicyEngine(config);

  // Register hooks
  registerPluginHooksFromDir(api, './hooks');

  // Register policy_check tool
  api.registerTool(policyCheckTool(engine));

  // Register CLI commands
  api.registerCli(({ program }) => {
    program
      .command('hushclaw')
      .description('Hushclaw security management')
      .command('policy')
      .command('lint <file>')
      .action(async (file) => {
        const result = await engine.lintPolicy(file);
        console.log(result.valid ? '✅ Policy valid' : `❌ ${result.errors.join('\n')}`);
      });
  });

  // Register background service
  api.registerService({
    id: 'hushclaw-policy-watcher',
    start: async () => {
      await engine.watchPolicy(config.policy);
    },
    stop: async () => {
      engine.stopWatching();
    }
  });
}
```

### 4. Tool Guard Hook

`src/hooks/tool-guard/handler.ts`:
```typescript
import type { HookHandler } from 'openclaw/hooks';
import { PolicyEngine } from '../../policy/engine.js';

let engine: PolicyEngine | null = null;

export function initialize(cfg: any) {
  engine = new PolicyEngine(cfg);
}

const handler: HookHandler = async (event) => {
  if (event.type !== 'tool_result_persist') return;
  if (!engine) return;

  const { toolName, params, result } = event.context.toolResult;

  // Evaluate policy
  const decision = await engine.evaluate({
    eventType: 'tool_call',
    tool: toolName,
    params,
    sessionId: event.context.sessionId,
  });

  if (decision.denied) {
    event.context.toolResult.error = decision.reason;
    event.messages.push(`⛔ Blocked by ${decision.guard}: ${decision.reason}`);
    return;
  }

  if (decision.warn) {
    event.messages.push(`⚠️ Security warning: ${decision.message}`);
  }

  // Redact secrets from output
  if (result && typeof result === 'string') {
    event.context.toolResult.result = engine.redactSecrets(result);
  }
};

export default handler;
```

### 5. Policy Engine (TypeScript)

`src/policy/engine.ts`:
```typescript
import { load } from 'js-yaml';
import { readFileSync, watchFile } from 'fs';

export interface Policy {
  version: string;
  egress: EgressPolicy;
  filesystem: FilesystemPolicy;
  execution: ExecutionPolicy;
  tools: ToolPolicy;
  on_violation: 'cancel' | 'warn' | 'audit';
}

export interface Decision {
  allowed: boolean;
  denied: boolean;
  warn: boolean;
  reason?: string;
  guard?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
}

export class PolicyEngine {
  private policy: Policy;
  private mode: 'deterministic' | 'advisory' | 'audit';

  constructor(config: { policy: string; mode?: string }) {
    this.policy = this.loadPolicy(config.policy);
    this.mode = (config.mode as any) || 'deterministic';
  }

  async evaluate(event: PolicyEvent): Promise<Decision> {
    // Run through guards
    const guards = [
      this.checkForbiddenPath,
      this.checkEgress,
      this.checkSecretLeak,
      this.checkPatchIntegrity,
      this.checkMcpTool,
    ];

    for (const guard of guards) {
      const result = await guard.call(this, event);
      if (result.denied) {
        return this.applyMode(result);
      }
    }

    return { allowed: true, denied: false, warn: false };
  }

  private applyMode(decision: Decision): Decision {
    if (this.mode === 'audit') {
      console.log('[AUDIT]', decision);
      return { allowed: true, denied: false, warn: false };
    }
    if (this.mode === 'advisory' && decision.denied) {
      return { ...decision, denied: false, warn: true };
    }
    return decision;
  }

  // ... guard implementations
}
```

### 6. Minimal AI Agent Ruleset

`rulesets/ai-agent-minimal.yaml`:
```yaml
version: "hushclaw-v1.0"

egress:
  mode: allowlist
  allowed_domains:
    - "api.anthropic.com"
    - "api.openai.com"
    - "pypi.org"
    - "registry.npmjs.org"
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
    - "/etc/shadow"
    - ".env"
    - "*.pem"
    - "*.key"

on_violation: cancel
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan for plugin scaffold
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify plugin loads, hooks fire before done

## Acceptance Criteria

- [ ] Plugin installs via `openclaw plugins install`
- [ ] `tool_result_persist` hook fires on every tool call
- [ ] ForbiddenPathGuard blocks `~/.ssh` access
- [ ] Policy loads from YAML file
- [ ] `openclaw hushclaw policy lint` works
- [ ] Tests pass with >80% coverage

## Source References

- `OPENCLAW_ARCHITECTURE.md` (plugin/hook patterns)
- `OPENCLAW_HUSHCLAW_INTEGRATION_REPORT.md` (PR 1 spec)
- `HUSH_ENGINE_INTEGRATION.md` (API design)
- `packages/verify/src/` (TypeScript patterns)
