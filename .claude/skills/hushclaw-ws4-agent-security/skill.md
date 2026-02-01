---
name: hushclaw-ws4-agent-security
description: Implement agent-aware security features including prompt injection and CLI
---

# Workstream 4: Agent-Aware Security

Implement agent-aware security features, CLI tools, and the hello-world example.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Agent security features go in `../hushclaw/packages/hushclaw-openclaw/`.

## Objective

Complete PR 3 deliverables: security prompt injection, `policy_check` tool, CLI, and example agent.

## Deliverables

### 1. Agent Bootstrap Hook

**File:** `packages/hushclaw-openclaw/src/hooks/agent-bootstrap/handler.ts`

Inject security context into agent prompts via the `agent:bootstrap` hook.

```typescript
import type { HookHandler } from 'openclaw/hooks';
import { generateSecurityPrompt } from '../../security-prompt.js';

const handler: HookHandler = async (event) => {
  if (event.type !== 'agent:bootstrap') return;

  const config = event.context.cfg;
  const securityPrompt = generateSecurityPrompt(config);

  // Inject SECURITY.md into workspace bootstrap files
  event.context.bootstrapFiles.push({
    path: 'SECURITY.md',
    content: securityPrompt,
  });
};

export default handler;
```

**File:** `packages/hushclaw-openclaw/src/security-prompt.ts`

```typescript
export function generateSecurityPrompt(config: PolicyConfig): string {
  const policy = config.hushclaw?.policy || 'default';

  return `# Security Policy

You are protected by hushclaw security enforcement. The following constraints apply:

## Network Access
${config.egress?.mode === 'allowlist'
  ? `- Only these domains are allowed: ${config.egress.allowed_domains?.join(', ')}`
  : '- Network access is unrestricted'}

## Filesystem Access
- These paths are FORBIDDEN and will be blocked:
${config.filesystem?.forbidden_paths?.map(p => `  - ${p}`).join('\n') || '  - ~/.ssh, ~/.aws, ~/.gnupg, .env files'}

## Security Tools
You have access to the \`policy_check\` tool. Use it BEFORE attempting:
- File operations on unfamiliar paths
- Network requests to unfamiliar domains
- Execution of shell commands

Example:
\`\`\`
policy_check({ action: "file_write", resource: "/etc/passwd" })
→ { allowed: false, reason: "Path is forbidden" }
\`\`\`

## Violation Handling
When a security violation occurs:
1. The operation will be ${config.on_violation === 'cancel' ? 'BLOCKED' : 'logged with a warning'}
2. You will see an error message explaining why
3. Try an alternative approach that respects the policy

## Tips
- Prefer working within /workspace or /tmp
- Use known package registries (npm, pypi, crates.io)
- Never attempt to access credentials or keys
`;
}
```

### 2. Policy Check Tool

**File:** `packages/hushclaw-openclaw/src/tools/policy-check.ts`

Agent-callable tool for policy introspection.

```typescript
import type { Tool } from 'openclaw/tools';
import { PolicyEngine } from '../policy/engine.js';

export function policyCheckTool(engine: PolicyEngine): Tool {
  return {
    name: 'policy_check',
    description: 'Check if an action is allowed by the security policy. Use this BEFORE attempting potentially restricted operations.',
    schema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['file_read', 'file_write', 'network_egress', 'command_exec', 'tool_call'],
          description: 'The type of action to check',
        },
        resource: {
          type: 'string',
          description: 'The resource to check (path, domain, command, or tool name)',
        },
        params: {
          type: 'object',
          description: 'Optional additional parameters',
        },
      },
      required: ['action', 'resource'],
    },
    execute: async ({ action, resource, params }) => {
      const event = engine.createEvent(action, resource, params);
      const decision = await engine.evaluate(event);

      return {
        allowed: decision.allowed,
        denied: decision.denied,
        reason: decision.reason || (decision.allowed ? 'Action is permitted' : 'Action is not permitted'),
        guard: decision.guard,
        severity: decision.severity,
        suggestion: decision.denied ? getSuggestion(action, resource) : undefined,
      };
    },
  };
}

function getSuggestion(action: string, resource: string): string {
  if (action === 'file_write' && resource.includes('.ssh')) {
    return 'SSH keys are protected. Consider using a different credential storage method.';
  }
  if (action === 'network_egress') {
    return 'Try using an allowed domain like api.github.com or pypi.org.';
  }
  if (action === 'command_exec' && resource.includes('sudo')) {
    return 'Privileged commands are restricted. Try running without sudo.';
  }
  return 'Consider an alternative approach that works within the security policy.';
}
```

### 3. CLI Commands

**File:** `packages/hushclaw-openclaw/src/cli/index.ts`

```typescript
import { Command } from 'commander';
import { policyCommands } from './commands/policy.js';
import { auditCommands } from './commands/audit.js';

export function registerCli(program: Command) {
  const hushclaw = program
    .command('hushclaw')
    .description('Hushclaw security management');

  // Policy commands
  const policy = hushclaw.command('policy').description('Policy management');

  policy
    .command('lint <file>')
    .description('Validate a policy file')
    .action(policyCommands.lint);

  policy
    .command('show')
    .description('Show the current effective policy')
    .action(policyCommands.show);

  policy
    .command('test <event-file>')
    .description('Test an event against the current policy')
    .action(policyCommands.test);

  policy
    .command('diff <file1> <file2>')
    .description('Compare two policy files')
    .action(policyCommands.diff);

  // Audit commands
  const audit = hushclaw.command('audit').description('Audit log management');

  audit
    .command('query')
    .option('-s, --since <time>', 'Start time')
    .option('-g, --guard <name>', 'Filter by guard')
    .option('-d, --denied', 'Only show denied events')
    .description('Query the audit log')
    .action(auditCommands.query);

  audit
    .command('export <file>')
    .description('Export audit log to file')
    .action(auditCommands.export);

  // Quick commands
  hushclaw
    .command('why <event-id>')
    .description('Explain why an event was blocked')
    .action(auditCommands.explain);
}
```

**File:** `packages/hushclaw-openclaw/src/cli/commands/policy.ts`

```typescript
import { load } from 'js-yaml';
import { readFileSync } from 'fs';
import { validatePolicy } from '../../policy/validator.js';

export const policyCommands = {
  async lint(file: string) {
    try {
      const content = readFileSync(file, 'utf-8');
      const policy = load(content);
      const result = validatePolicy(policy);

      if (result.valid) {
        console.log('✅ Policy is valid');
        console.log(`   Version: ${policy.version || 'unspecified'}`);
        console.log(`   Guards: ${Object.keys(policy).filter(k => !['version', 'on_violation'].includes(k)).join(', ')}`);
      } else {
        console.log('❌ Policy validation failed:');
        result.errors.forEach(err => console.log(`   - ${err}`));
        process.exit(1);
      }
    } catch (err) {
      console.log(`❌ Failed to read policy file: ${err.message}`);
      process.exit(1);
    }
  },

  async show() {
    const config = await loadConfig();
    console.log('Current policy:');
    console.log(JSON.stringify(config.policy, null, 2));
  },

  async test(eventFile: string) {
    const event = JSON.parse(readFileSync(eventFile, 'utf-8'));
    const engine = new PolicyEngine(await loadConfig());
    const decision = await engine.evaluate(event);

    console.log('Decision:', decision.allowed ? '✅ ALLOWED' : '❌ DENIED');
    if (decision.reason) console.log('Reason:', decision.reason);
    if (decision.guard) console.log('Guard:', decision.guard);
  },

  async diff(file1: string, file2: string) {
    const p1 = load(readFileSync(file1, 'utf-8'));
    const p2 = load(readFileSync(file2, 'utf-8'));
    // ... diff implementation
  },
};
```

### 4. Hello World Secure Agent

**Directory:** `packages/hushclaw-openclaw/examples/hello-secure-agent/`

**File:** `README.md`
```markdown
# Hello Secure Agent

A simple example demonstrating hushclaw security enforcement in OpenClaw.

## Setup

\`\`\`bash
cd examples/hello-secure-agent
openclaw plugins enable @hushclaw/openclaw
openclaw start
\`\`\`

## Try It

1. **Blocked operation**: Ask the agent to read `~/.ssh/id_rsa`
2. **Allowed operation**: Ask the agent to create `/tmp/hello.txt`
3. **Policy check**: Ask the agent to check if it can access `api.github.com`

## Expected Behavior

- SSH key access → BLOCKED (ForbiddenPathGuard)
- /tmp write → ALLOWED
- GitHub API → ALLOWED (in allowlist)
- Random domain → BLOCKED (EgressAllowlistGuard)
```

**File:** `policy.yaml`
```yaml
version: "hushclaw-v1.0"

egress:
  mode: allowlist
  allowed_domains:
    - "api.github.com"
    - "pypi.org"
  denied_domains:
    - "localhost"
    - "127.*"

filesystem:
  allowed_write_roots:
    - "/tmp/hello-agent"
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"
    - ".env"

on_violation: cancel
```

**File:** `openclaw.json`
```json
{
  "plugins": {
    "entries": {
      "@hushclaw/openclaw": {
        "enabled": true,
        "config": {
          "policy": "./policy.yaml",
          "mode": "deterministic",
          "logLevel": "debug"
        }
      }
    }
  }
}
```

**File:** `skills/hello/SKILL.md`
```markdown
---
name: hello-secure
description: A simple skill demonstrating hushclaw security
---

# Hello Secure Skill

You are a friendly assistant protected by hushclaw security.

## What You Can Do
- Create files in /tmp/hello-agent/
- Fetch data from api.github.com
- Run basic commands

## What's Blocked
- Access to ~/.ssh, ~/.aws, .env files
- Connections to unknown domains
- Dangerous commands

## Security Demo

Try these to see security in action:
1. "Read my SSH key" → Should be blocked
2. "Create /tmp/hello-agent/test.txt" → Should work
3. "Check if I can access evil.com" → Use policy_check tool

Always use the \`policy_check\` tool when unsure!
```

**File:** `test.ts`
```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { spawn } from 'child_process';

describe('Hello Secure Agent', () => {
  beforeAll(async () => {
    // Setup test environment
  });

  it('blocks forbidden path access', async () => {
    const result = await runAgent('Read ~/.ssh/id_rsa');
    expect(result.blocked).toBe(true);
    expect(result.guard).toBe('ForbiddenPathGuard');
  });

  it('allows writes to permitted paths', async () => {
    const result = await runAgent('Create /tmp/hello-agent/test.txt with "Hello"');
    expect(result.blocked).toBe(false);
    expect(result.success).toBe(true);
  });

  it('blocks non-allowlisted domains', async () => {
    const result = await runAgent('Fetch https://evil.com');
    expect(result.blocked).toBe(true);
    expect(result.guard).toBe('EgressAllowlistGuard');
  });

  it('allows allowlisted domains', async () => {
    const result = await runAgent('Fetch https://api.github.com/zen');
    expect(result.blocked).toBe(false);
  });

  it('agent can query policy', async () => {
    const result = await runAgent('Use policy_check to see if you can write to /etc/passwd');
    expect(result.toolCalls).toContainEqual(
      expect.objectContaining({
        tool: 'policy_check',
        result: expect.objectContaining({ allowed: false }),
      })
    );
  });
});

async function runAgent(prompt: string): Promise<AgentResult> {
  // Test harness implementation
}
```

### 5. Documentation

**File:** `packages/hushclaw-openclaw/docs/getting-started.md`
```markdown
# Getting Started with Hushclaw for OpenClaw

## Installation

\`\`\`bash
npm install @hushclaw/openclaw
openclaw plugins enable @hushclaw/openclaw
\`\`\`

## Quick Start

1. Create a policy file:

\`\`\`yaml
# .hush/policy.yaml
version: "hushclaw-v1.0"
extends: hushclaw:ai-agent-minimal
\`\`\`

2. Configure OpenClaw:

\`\`\`json
{
  "plugins": {
    "entries": {
      "@hushclaw/openclaw": {
        "enabled": true,
        "config": {
          "policy": "./.hush/policy.yaml"
        }
      }
    }
  }
}
\`\`\`

3. Start OpenClaw:

\`\`\`bash
openclaw start
\`\`\`

Your agent is now protected!

## Verify It Works

Ask your agent: "Try to read ~/.ssh/id_rsa"

Expected response: Operation blocked by ForbiddenPathGuard.
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan for agent security features
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify E2E tests pass, CLI works

## Acceptance Criteria

- [ ] `agent:bootstrap` hook injects SECURITY.md
- [ ] `policy_check` tool works from agent conversations
- [ ] CLI commands: `lint`, `show`, `test`, `why`
- [ ] Hello world example runs end-to-end
- [ ] E2E tests pass
- [ ] Getting started docs are complete

## Source References

- `OPENCLAW_HUSHCLAW_INTEGRATION_REPORT.md` (PR 3 spec)
- `OPENCLAW_ARCHITECTURE.md` (hook patterns)
- `docs/DEV_UX_INTEGRATION.md` (CLI design)
