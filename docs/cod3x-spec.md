# cod3x: Orchestrated AI Coding Agent

## Specification & Implementation Plan

**Version:** 0.1.0-draft
**Date:** 2026-01-15
**Status:** RFC

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement](#2-problem-statement)
3. [Goals & Non-Goals](#3-goals--non-goals)
4. [Architecture Overview](#4-architecture-overview)
5. [Component Specifications](#5-component-specifications)
6. [Data Models & Schemas](#6-data-models--schemas)
7. [API Specifications](#7-api-specifications)
8. [Configuration](#8-configuration)
9. [Implementation Plan](#9-implementation-plan)
10. [Testing Strategy](#10-testing-strategy)
11. [Migration & Compatibility](#11-migration--compatibility)
12. [Open Questions](#12-open-questions)
13. [Appendices](#13-appendices)

---

## 1. Executive Summary

### 1.1 Vision

cod3x is an orchestration engine built within the glia-fab monorepo, inspired by [OpenCode](https://github.com/anomalyco/opencode)'s patterns and enhanced with Cyntra's capabilities. It creates a unified AI coding agent that:

- **Preserves subscription authentication** by dispatching to native CLIs (Codex, Claude Code) in isolated workcells
- **Routes tasks intelligently** based on risk, size, and task characteristics
- **Runs multiple agents in parallel** (Speculate+Vote) for high-stakes tasks
- **Enforces quality gates** (pytest, mypy, ruff) before accepting patches
- **Maintains a work graph** (Beads) for tracking issues and dependencies

### 1.2 Key Value Propositions

| Stakeholder | Value |
|-------------|-------|
| **Individual developers** | Use ChatGPT Plus / Claude Pro subscriptions with advanced orchestration |
| **Teams** | Consistent quality gates, work tracking, multi-model reliability |
| **Enterprise** | Self-hosted, provider-agnostic, audit trails via telemetry |

### 1.3 Success Metrics

- **Subscription auth works**: Users can run codex/claude commands using their existing subscriptions
- **Quality improvement**: >90% of accepted patches pass all gates on first commit
- **Reliability**: Speculate+Vote achieves >95% task completion vs ~80% single-agent
- **Performance**: <5% overhead vs running native CLIs directly

---

## 2. Problem Statement

### 2.1 The Authentication Problem

Modern AI coding CLIs offer two authentication modes:

| CLI | API Key Auth | Subscription Auth |
|-----|--------------|-------------------|
| Codex CLI | ✅ Works in forks | ❌ OAuth requires OpenAI blessing |
| Claude Code | ✅ Works in forks | ❌ OAuth requires Anthropic blessing |
| OpenCode | ✅ Multi-provider | N/A (API keys only) |

**Problem**: Forking these CLIs loses subscription auth. Users with ChatGPT Plus ($20/mo) or Claude Pro ($20/mo) would need expensive API keys instead.

**Solution**: Don't fork the auth—fork the orchestration. Run native CLIs in isolated workcells, letting them handle their own authentication.

### 2.2 The Reliability Problem

Single-agent execution has inherent failure modes:
- Model hallucinations
- Incomplete implementations
- Syntax errors that pass initial generation
- Subtle bugs that only surface in testing

**Solution**: Speculate+Vote—run multiple agents in parallel, select the best passing result.

### 2.3 The Quality Problem

AI-generated code often:
- Breaks existing tests
- Introduces type errors
- Violates style guidelines
- Creates security vulnerabilities

**Solution**: Mandatory quality gates before patch acceptance.

### 2.4 The Coordination Problem

Complex projects need:
- Task prioritization
- Dependency tracking
- Progress visibility
- Audit trails

**Solution**: Beads work graph integration with full telemetry.

---

## 3. Goals & Non-Goals

### 3.1 Goals

1. **G1**: Build standalone orchestration engine within glia-fab monorepo
2. **G2**: Add workcell-based dispatch to native CLIs (Codex, Claude Code)
3. **G3**: Implement intelligent task routing based on configurable rules
4. **G4**: Build Speculate+Vote orchestration for parallel multi-agent execution
5. **G5**: Integrate quality gates (pytest, mypy, ruff) with fail-fast semantics
6. **G6**: Connect to Beads work graph for issue tracking
7. **G7**: Generate comprehensive telemetry for analysis and improvement
8. **G8**: Provide API for multi-surface access (CLI, desktop app, HTTP)

### 3.2 Non-Goals

1. **NG1**: Building new LLM integrations (dispatch to native CLIs instead)
2. **NG2**: Creating new authentication systems (delegate to native CLIs)
3. **NG3**: Replacing Beads with a new work tracking system
4. **NG4**: Supporting real-time collaboration (out of scope for v1)
5. **NG5**: Building mobile clients (architecture supports it, but not v1)
6. **NG6**: Implementing custom model fine-tuning pipelines

---

## 4. Architecture Overview

### 4.1 System Context

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              USER SURFACES                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│  cod3x TUI      │  Desktop App    │  IDE Extensions │  HTTP Clients         │
│  (primary)      │  (Tauri+React)  │  (VSCode, Zed)  │  (curl, scripts)      │
└────────┬────────┴────────┬────────┴────────┬────────┴────────┬──────────────┘
         │                 │                 │                 │
         └─────────────────┴────────┬────────┴─────────────────┘
                                    │ HTTP/WebSocket/SSE
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            cod3x SERVER                                      │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                     OPENCODE CORE (inherited)                          │ │
│  │  Sessions │ Agents │ Tools │ Providers │ MCP │ LSP │ Permissions       │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                    │                                         │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                     ORCHESTRATION LAYER (new)                          │ │
│  │  ┌──────────┐ ┌────────────┐ ┌──────────┐ ┌───────┐ ┌───────────────┐ │ │
│  │  │  Router  │ │ Dispatcher │ │ Verifier │ │ Beads │ │ Speculate+Vote│ │ │
│  │  └────┬─────┘ └─────┬──────┘ └────┬─────┘ └───┬───┘ └───────┬───────┘ │ │
│  └───────┼─────────────┼─────────────┼───────────┼─────────────┼─────────┘ │
└──────────┼─────────────┼─────────────┼───────────┼─────────────┼───────────┘
           │             │             │           │             │
           ▼             ▼             ▼           │             │
┌─────────────────────────────────────────────────┼─────────────┼─────────────┐
│                    WORKCELL POOL                │             │             │
│  ┌─────────────────────────────────────────┐    │             │             │
│  │         Workcell Manager                │◄───┘             │             │
│  │  - Lifecycle (create/warm/cleanup)      │                  │             │
│  │  - Pool sizing (min/max/TTL)            │                  │             │
│  │  - Git worktree isolation               │                  │             │
│  └─────────────────────────────────────────┘                  │             │
│                                                               │             │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ │             │
│  │ workcell-1 │ │ workcell-2 │ │ workcell-3 │ │ workcell-N │◄┘             │
│  │ ┌────────┐ │ │ ┌────────┐ │ │ ┌────────┐ │ │ ┌────────┐ │              │
│  │ │ Codex  │ │ │ │ Claude │ │ │ │OpenCode│ │ │ │ Crush  │ │              │
│  │ │  CLI   │ │ │ │  Code  │ │ │ │(local) │ │ │ │        │ │              │
│  │ └────────┘ │ │ └────────┘ │ │ └────────┘ │ │ └────────┘ │              │
│  │ OAuth/Sub  │ │ OAuth/Sub  │ │  API Key   │ │  Fallback  │              │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘              │
└──────────────────────────────┬───────────────────────────────────────────────┘
                               │ Patches + Telemetry
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           QUALITY GATES                                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│  │  pytest  │ │   mypy   │ │   ruff   │ │  custom  │ │ security │          │
│  │ (tests)  │ │ (types)  │ │ (style)  │ │ (user)   │ │ (audit)  │          │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘          │
└─────────────────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PERSISTENCE                                        │
│  .cod3x/runs/     │  .beads/issues.jsonl  │  rollout.json  │  telemetry/    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Package Structure

cod3x lives within the glia-fab monorepo under `apps/origin/terminal/cod3x/`:

```
glia-fab/                        # Monorepo root
├── apps/
│   ├── origin/                  # Origin app suite
│   │   └── terminal/            # Terminal-based tools
│   │       └── cod3x/           # Orchestration engine
│   │           └── src/
│   │               ├── types.ts         # Canonical type definitions
│   │               │
│   │               ├── router/          # Task routing engine
│   │               │   ├── index.ts
│   │               │   ├── rules.ts
│   │               │   ├── config.ts
│   │               │   └── matcher.ts
│   │               │
│   │               ├── dispatcher/      # Workcell dispatch
│   │               │   ├── index.ts
│   │               │   ├── protocol.ts
│   │               │   └── adapters/
│   │               │       ├── codex.ts
│   │               │       ├── claude.ts
│   │               │       ├── opencode.ts
│   │               │       └── crush.ts
│   │               │
│   │               ├── workcell/        # Workcell lifecycle
│   │               │   ├── index.ts
│   │               │   ├── pool.ts
│   │               │   ├── lifecycle.ts
│   │               │   ├── isolation.ts
│   │               │   └── cleanup.ts
│   │               │
│   │               ├── verifier/        # Quality gates
│   │               │   ├── index.ts
│   │               │   ├── verdict.ts
│   │               │   └── gates/
│   │               │       ├── pytest.ts
│   │               │       ├── mypy.ts
│   │               │       ├── ruff.ts
│   │               │       ├── security.ts
│   │               │       └── custom.ts
│   │               │
│   │               ├── speculate/       # Speculate+Vote
│   │               │   ├── index.ts
│   │               │   ├── orchestrator.ts
│   │               │   ├── voter.ts
│   │               │   └── strategies.ts
│   │               │
│   │               ├── patch/           # Patch lifecycle
│   │               │   ├── index.ts
│   │               │   ├── capture.ts
│   │               │   └── merge.ts
│   │               │
│   │               ├── beads/           # Work graph integration
│   │               │   ├── index.ts
│   │               │   ├── graph.ts
│   │               │   ├── jsonl.ts
│   │               │   └── sync.ts
│   │               │
│   │               └── telemetry/       # Execution tracking
│   │                   ├── index.ts
│   │                   ├── rollout.ts
│   │                   ├── events.ts
│   │                   └── export.ts
│   │
│   ├── imperium/                # Imperium app (game)
│   └── medica/                  # Medica app
│
├── kernel/                      # Cyntra kernel (Python)
├── crates/                      # Rust crates
├── .beads/                      # Work graph (issues.jsonl, deps.jsonl)
├── .cyntra/                     # Kernel config and runs
│   ├── config.yaml              # Routing, gates, pools
│   └── runs/                    # Execution history
│
└── docs/
    └── cod3x-spec.md            # This document
```

### 4.3 Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           TASK LIFECYCLE                                     │
└─────────────────────────────────────────────────────────────────────────────┘

1. TASK SUBMISSION
   ┌─────────────────────────────────────────────────────────────────────────┐
   │  User submits task via:                                                  │
   │  - TUI prompt                                                            │
   │  - Desktop app                                                           │
   │  - API call                                                              │
   │  - Beads issue auto-pickup                                               │
   │                                                                          │
   │  Task = { prompt, context, labels?, hint?, gates? }                      │
   └─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
2. ROUTING DECISION
   ┌─────────────────────────────────────────────────────────────────────────┐
   │  Router evaluates:                                                       │
   │  - dk_risk label (high → codex + speculate)                             │
   │  - dk_size label (xs → opencode fast path)                              │
   │  - dk_tool_hint (explicit toolchain override)                           │
   │  - File patterns (*.py → python-specialized routing)                    │
   │  - Historical success rates (from telemetry)                            │
   │                                                                          │
   │  Output: RoutingDecision {                                               │
   │    toolchain: "codex" | "claude" | "opencode" | "crush",                │
   │    strategy: "single" | "speculate",                                    │
   │    speculation?: { count, toolchains, voteStrategy },                   │
   │    gates: ["pytest", "mypy", "ruff"]                                    │
   │  }                                                                       │
   └─────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │                               │
                    ▼                               ▼
3a. SINGLE EXECUTION                    3b. SPECULATE+VOTE EXECUTION
   ┌─────────────────────┐                 ┌─────────────────────────────────┐
   │  Acquire workcell   │                 │  Acquire N workcells            │
   │  from pool          │                 │  (one per toolchain)            │
   │         │           │                 │         │                       │
   │         ▼           │                 │         ▼                       │
   │  Execute adapter    │                 │  Execute adapters in parallel   │
   │  (codex/claude/etc) │                 │  with timeout                   │
   │         │           │                 │         │                       │
   │         ▼           │                 │         ▼                       │
   │  Collect patch      │                 │  Run gates on each result       │
   │         │           │                 │         │                       │
   │         ▼           │                 │         ▼                       │
   │  Run gates          │                 │  Vote: select best passing      │
   └─────────┬───────────┘                 │         │                       │
             │                             │         ▼                       │
             │                             │  Cleanup non-winners            │
             │                             └─────────┬───────────────────────┘
             │                                       │
             └───────────────┬───────────────────────┘
                             │
                             ▼
4. VERIFICATION
   ┌─────────────────────────────────────────────────────────────────────────┐
   │  For each gate in order:                                                 │
   │                                                                          │
   │  pytest:   Run tests, parse failures           [critical: true]         │
   │  mypy:     Type check, collect errors          [critical: false]        │
   │  ruff:     Lint + format, auto-fix if enabled  [critical: false]        │
   │  security: Scan for vulnerabilities            [critical: true]         │
   │  custom:   User-defined checks                 [critical: varies]       │
   │                                                                          │
   │  Fail-fast on critical gate failure                                      │
   │                                                                          │
   │  Output: GateResults {                                                   │
   │    allPassed: boolean,                                                   │
   │    results: GateResult[],                                                │
   │    score: number (0-100)                                                 │
   │  }                                                                       │
   └─────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │                               │
                    ▼                               ▼
5a. GATES PASSED                        5b. GATES FAILED
   ┌─────────────────────┐                 ┌─────────────────────────────────┐
   │  Stage patch for    │                 │  If retries available:          │
   │  user review        │                 │    - Analyze failures           │
   │         │           │                 │    - Adjust prompt              │
   │         ▼           │                 │    - Retry with feedback        │
   │  Update Beads issue │                 │  Else:                          │
   │  (if applicable)    │                 │    - Report failure             │
   │         │           │                 │    - Log diagnostics            │
   │         ▼           │                 │    - Update Beads (blocked)     │
   │  Log telemetry      │                 └─────────────────────────────────┘
   └─────────────────────┘
                                    │
                                    ▼
6. CLEANUP
   ┌─────────────────────────────────────────────────────────────────────────┐
   │  Release workcell(s):                                                    │
   │  - If pool < max: reset and return to warm pool                         │
   │  - If pool >= max: destroy worktree                                      │
   │                                                                          │
   │  Generate rollout.json with full execution trace                         │
   └─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Component Specifications

> **Note:** All canonical type definitions are in section 6 (Data Models). Component
> sections below show usage patterns with imports from `apps/origin/terminal/cod3x/src/types.ts`.

### 5.1 Router

The Router determines how tasks are executed based on configurable rules.

#### 5.1.1 Interface

```typescript
// apps/origin/terminal/cod3x/src/router/index.ts

import { TaskInput, RoutingDecision, ExecutionResult } from "../types"

export namespace Router {
  /**
   * Route a task to determine execution strategy
   */
  export async function route(
    task: z.infer<typeof TaskInput>,
    config: RouterConfig,
  ): Promise<z.infer<typeof RoutingDecision>>

  /**
   * Re-route after failure with adjusted parameters
   */
  export async function reroute(
    task: z.infer<typeof TaskInput>,
    previousResult: ExecutionResult,
    config: RouterConfig,
  ): Promise<z.infer<typeof RoutingDecision> | null>
}
```

#### 5.1.2 Routing Rules Engine

```typescript
// apps/origin/terminal/cod3x/src/router/rules.ts

export const RoutingRule = z.object({
  name: z.string(),
  priority: z.number().int().default(0),
  match: z.object({
    labels: z.array(z.string()).optional(),
    hint: z.string().optional(),
    filePatterns: z.array(z.string()).optional(),
    promptPatterns: z.array(z.string()).optional(),
    contextSize: z.object({
      min: z.number().optional(),
      max: z.number().optional(),
    }).optional(),
  }),
  action: z.object({
    toolchain: z.enum(["codex", "claude", "opencode", "crush"]).optional(),
    strategy: z.enum(["single", "speculate"]).optional(),
    speculation: z.object({
      count: z.number(),
      toolchains: z.array(z.string()),
      voteStrategy: z.enum(["first_pass", "best_score", "consensus"]),
    }).optional(),
    gates: z.array(z.string()).optional(),
    gatesAdd: z.array(z.string()).optional(),
    gatesRemove: z.array(z.string()).optional(),
    retries: z.number().optional(),
  }),
})

export namespace Rules {
  /**
   * Built-in rules (can be overridden by config)
   */
  export const DEFAULTS: RoutingRule[] = [
    {
      name: "high-risk-speculate",
      priority: 100,
      match: { labels: ["dk_risk:high"] },
      action: {
        toolchain: "codex",
        strategy: "speculate",
        speculation: {
          count: 3,
          toolchains: ["codex", "claude", "opencode"],
          voteStrategy: "first_pass",
        },
        gates: ["pytest", "mypy", "ruff"],
        retries: 2,
      },
    },
    {
      name: "small-fast-path",
      priority: 90,
      match: { labels: ["dk_size:xs"] },
      action: {
        toolchain: "opencode",
        strategy: "single",
        gates: ["ruff"],
        retries: 1,
      },
    },
    {
      name: "hint-override",
      priority: 1000,  // Highest priority
      match: { hint: "*" },  // Any hint
      action: {
        // toolchain set dynamically from hint
      },
    },
    {
      name: "python-files",
      priority: 50,
      match: { filePatterns: ["**/*.py"] },
      action: {
        gatesAdd: ["mypy", "pytest"],
      },
    },
    {
      name: "typescript-files",
      priority: 50,
      match: { filePatterns: ["**/*.ts", "**/*.tsx"] },
      action: {
        gatesAdd: ["tsc"],
      },
    },
  ]

  /**
   * Evaluate rules against task, return merged action
   */
  export function evaluate(
    task: TaskInput,
    rules: RoutingRule[],
  ): RoutingAction
}
```

#### 5.1.3 Toolchain Characteristics

| Toolchain | Model | Strengths | Best For |
|-----------|-------|-----------|----------|
| `codex` | GPT-5.2 | Deep reasoning, architecture | Complex refactors, security-critical |
| `claude` | Claude Opus | Fast, reliable, good context | General tasks, documentation |
| `opencode` | Configurable | Local, cheap, customizable | Small fixes, CI/CD |
| `crush` | Multi-provider | Retries, fallbacks | Unreliable networks, batch jobs |

---

### 5.2 Dispatcher

The Dispatcher executes tasks in isolated workcells using native CLI adapters.

#### 5.2.1 Interface

```typescript
// apps/origin/terminal/cod3x/src/dispatcher/index.ts

import { TaskInput, ExecutionResult, WorkcellInfo, Toolchain } from "../types"

export namespace Dispatcher {
  /**
   * Execute task in workcell using specified toolchain
   */
  export async function execute(
    request: z.infer<typeof ExecutionRequest>,
  ): Promise<z.infer<typeof ExecutionResult>>

  /**
   * Execute with automatic retry on transient failures
   */
  export async function executeWithRetry(
    request: z.infer<typeof ExecutionRequest>,
    maxRetries: number,
  ): Promise<z.infer<typeof ExecutionResult>>
}
```

#### 5.2.2 Adapter Protocol

```typescript
// apps/origin/terminal/cod3x/src/dispatcher/protocol.ts

export interface Adapter {
  /**
   * Adapter metadata
   */
  info: {
    id: string
    name: string
    description: string
    authType: "oauth" | "api_key" | "none"
    requiresInstall: boolean
  }

  /**
   * Check if adapter is available (CLI installed, auth configured)
   */
  isAvailable(): Promise<boolean>

  /**
   * Execute task in workcell directory
   */
  execute(
    workcell: WorkcellInfo,
    task: TaskInput,
    signal: AbortSignal,
  ): Promise<AdapterResult>

  /**
   * Parse adapter-specific telemetry from output
   */
  parseTelemetry(output: string): Partial<Telemetry>
}

export interface AdapterResult {
  success: boolean
  output: string
  error?: string
  telemetry?: Partial<Telemetry>
}
```

#### 5.2.3 Codex Adapter

```typescript
// apps/origin/terminal/cod3x/src/dispatcher/adapters/codex.ts

import { $ } from "bun"
import type { Adapter, AdapterResult, WorkcellInfo, TaskInput } from "../protocol"

export const CodexAdapter: Adapter = {
  info: {
    id: "codex",
    name: "Codex CLI",
    description: "OpenAI Codex CLI with ChatGPT Plus/Team/Enterprise subscription",
    authType: "oauth",
    requiresInstall: true,
  },

  async isAvailable(): Promise<boolean> {
    // Check CLI exists
    const which = await $`which codex`.quiet().nothrow()
    if (which.exitCode !== 0) return false

    // Check auth is configured (codex stores OAuth tokens)
    const authCheck = await $`codex auth status`.quiet().nothrow()
    return authCheck.exitCode === 0
  },

  async execute(
    workcell: WorkcellInfo,
    task: TaskInput,
    signal: AbortSignal,
  ): Promise<AdapterResult> {
    // Write prompt to file (codex prefers file input for long prompts)
    const promptPath = path.join(workcell.directory, ".cod3x", "prompt.md")
    await fs.mkdir(path.dirname(promptPath), { recursive: true })
    await Bun.write(promptPath, task.prompt)

    // Build command
    // SECURITY: Workcell provides filesystem isolation via git worktree.
    // Approval mode is configurable per-project (default: "suggest" for review).
    // Never use "full-auto" without explicit user opt-in.
    const approvalMode = config.adapters?.codex?.approval_mode ?? "suggest"
    const cmd = [
      "codex",
      "run",
      "--format", "json",
      "--approval-mode", approvalMode,
      "--sandbox",                            // Enable Codex sandbox
      "--writable-root", workcell.directory,  // Limit writes to workcell
      "--prompt-file", promptPath,
    ]

    // Execute with isolated environment
    const proc = Bun.spawn(cmd, {
      cwd: workcell.directory,
      env: {
        ...process.env,
        // Codex reads OAuth from ~/.codex/auth.json
        // No API key needed when using subscription
        // Sandbox markers for tooling
        COD3X_SANDBOX: "1",
        COD3X_WORKCELL_ROOT: workcell.directory,
      },
      signal,
    })

    const output = await new Response(proc.stdout).text()
    const exitCode = await proc.exited

    if (exitCode !== 0) {
      return {
        success: false,
        output,
        error: `Codex exited with code ${exitCode}`,
      }
    }

    // Parse JSON output
    let parsed: any
    try {
      parsed = JSON.parse(output)
    } catch {
      return {
        success: false,
        output,
        error: "Failed to parse Codex JSON output",
      }
    }

    return {
      success: true,
      output,
      telemetry: this.parseTelemetry(output),
    }
  },

  parseTelemetry(output: string): Partial<Telemetry> {
    try {
      const data = JSON.parse(output)
      return {
        model: data.model,
        tokens: data.usage ? {
          input: data.usage.input_tokens,
          output: data.usage.output_tokens,
        } : undefined,
        // Note: Cost may not be available for subscription auth
      }
    } catch {
      return {}
    }
  },
}
```

#### 5.2.4 Claude Code Adapter

```typescript
// apps/origin/terminal/cod3x/src/dispatcher/adapters/claude.ts

export const ClaudeAdapter: Adapter = {
  info: {
    id: "claude",
    name: "Claude Code",
    description: "Anthropic Claude Code with Pro/Team subscription",
    authType: "oauth",
    requiresInstall: true,
  },

  async isAvailable(): Promise<boolean> {
    const which = await $`which claude`.quiet().nothrow()
    if (which.exitCode !== 0) return false

    // Claude Code stores OAuth in ~/.claude/
    const configPath = path.join(os.homedir(), ".claude", "config.json")
    return fs.exists(configPath)
  },

  async execute(
    workcell: WorkcellInfo,
    task: TaskInput,
    signal: AbortSignal,
  ): Promise<AdapterResult> {
    // Claude Code uses --print for non-interactive single-prompt mode
    // SECURITY: Use --allowedTools to whitelist only safe operations.
    // Workcell provides filesystem isolation; Claude's internal permissions
    // still apply within that boundary.
    const cmd = [
      "claude",
      "--print",
      "--output-format", "json",
      "--cwd", workcell.directory,         // Explicit working directory
      "--allowedTools", "Read,Glob,Grep,Edit,Write,Bash",  // Whitelist
      task.prompt,
    ]

    const proc = Bun.spawn(cmd, {
      cwd: workcell.directory,
      env: {
        ...process.env,
        // Claude Code reads OAuth from ~/.claude/
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        // Sandbox markers
        COD3X_SANDBOX: "1",
        COD3X_WORKCELL_ROOT: workcell.directory,
      },
      signal,
    })

    const output = await new Response(proc.stdout).text()
    const exitCode = await proc.exited

    return {
      success: exitCode === 0,
      output,
      error: exitCode !== 0 ? `Claude exited with code ${exitCode}` : undefined,
      telemetry: this.parseTelemetry(output),
    }
  },

  parseTelemetry(output: string): Partial<Telemetry> {
    // Claude Code telemetry parsing
    try {
      const lines = output.split("\n")
      for (const line of lines) {
        if (line.startsWith("{") && line.includes("usage")) {
          const data = JSON.parse(line)
          if (data.usage) {
            return {
              model: data.model,
              tokens: {
                input: data.usage.input_tokens,
                output: data.usage.output_tokens,
              },
            }
          }
        }
      }
    } catch {}
    return {}
  },
}
```

#### 5.2.5 OpenCode Adapter (Local)

```typescript
// apps/origin/terminal/cod3x/src/dispatcher/adapters/opencode.ts

export const OpenCodeAdapter: Adapter = {
  info: {
    id: "opencode",
    name: "OpenCode (Local)",
    description: "Local OpenCode execution with API key auth",
    authType: "api_key",
    requiresInstall: false,  // We ARE opencode
  },

  async isAvailable(): Promise<boolean> {
    // Always available since we're running inside opencode
    return true
  },

  async execute(
    workcell: WorkcellInfo,
    task: TaskInput,
    signal: AbortSignal,
  ): Promise<AdapterResult> {
    // Import from our own package
    const { Session } = await import("@opencode-ai/opencode/session")
    const { Agent } = await import("@opencode-ai/opencode/agent")

    // Create isolated session in workcell
    const session = await Session.create({
      cwd: workcell.directory,
      agent: "build",
    })

    try {
      // Run agent
      const result = await Agent.run(session, {
        prompt: task.prompt,
        signal,
      })

      return {
        success: result.status === "completed",
        output: result.output,
        telemetry: {
          model: result.model,
          tokens: result.usage,
        },
      }
    } finally {
      await Session.dispose(session)
    }
  },

  parseTelemetry(output: string): Partial<Telemetry> {
    // Local execution has direct access to telemetry
    return {}
  },
}
```

#### 5.2.6 Crush Adapter (Fallback)

```typescript
// apps/origin/terminal/cod3x/src/dispatcher/adapters/crush.ts

export const CrushAdapter: Adapter = {
  info: {
    id: "crush",
    name: "Crush (Multi-provider Fallback)",
    description: "Retries across multiple providers with exponential backoff",
    authType: "api_key",
    requiresInstall: true,
  },

  async isAvailable(): Promise<boolean> {
    const which = await $`which crush`.quiet().nothrow()
    return which.exitCode === 0
  },

  async execute(
    workcell: WorkcellInfo,
    task: TaskInput,
    signal: AbortSignal,
  ): Promise<AdapterResult> {
    // Crush provides multi-provider fallback
    const cmd = [
      "crush",
      "--prompt", task.prompt,
      "--providers", "anthropic,openai,google",
      "--retries", "3",
      "--timeout", "120",
    ]

    const proc = Bun.spawn(cmd, {
      cwd: workcell.directory,
      signal,
    })

    const output = await new Response(proc.stdout).text()
    const exitCode = await proc.exited

    return {
      success: exitCode === 0,
      output,
      error: exitCode !== 0 ? `Crush exited with code ${exitCode}` : undefined,
    }
  },

  parseTelemetry(output: string): Partial<Telemetry> {
    return {}
  },
}
```

---

### 5.3 Workcell Manager

The Workcell Manager handles the lifecycle of isolated execution environments.

#### 5.3.1 Interface

```typescript
// apps/origin/terminal/cod3x/src/workcell/index.ts

import { WorkcellInfo, WorkcellStatus, Toolchain } from "../types"

// Pool-specific configuration (not in canonical types.ts)
export const PoolConfig = z.object({
  minSize: z.number().int().min(0).max(10).default(2),
  maxSize: z.number().int().min(1).max(50).default(10),
  ttl: z.number().int().positive().default(3600000),  // 1 hour
  preWarm: z.boolean().default(true),
  cleanupInterval: z.number().int().positive().default(300000),  // 5 min
})

export namespace Workcell {
  /**
   * Acquire a workcell from the pool (or create new)
   */
  export async function acquire(
    projectId: string,
    toolchain?: string,
  ): Promise<z.infer<typeof WorkcellInfo>>

  /**
   * Release workcell back to pool (or destroy)
   */
  export async function release(
    workcellId: string,
    options?: { keep?: boolean; reset?: boolean },
  ): Promise<void>

  /**
   * Get current pool status
   */
  export function status(): PoolStatus

  /**
   * Run garbage collection
   */
  export async function gc(): Promise<GCResult>

  /**
   * Destroy all workcells (for shutdown)
   */
  export async function destroyAll(): Promise<void>
}
```

#### 5.3.2 Pool Implementation

```typescript
// apps/origin/terminal/cod3x/src/workcell/pool.ts

import { Worktree } from "@opencode-ai/opencode/worktree"

interface PoolState {
  workcells: Map<string, WorkcellInfo>
  projectId: string
  config: PoolConfig
}

const pools: Map<string, PoolState> = new Map()

export namespace Pool {
  export function getOrCreate(projectId: string, config: PoolConfig): PoolState {
    let pool = pools.get(projectId)
    if (!pool) {
      pool = {
        workcells: new Map(),
        projectId,
        config,
      }
      pools.set(projectId, pool)

      // Start pre-warming if enabled
      if (config.preWarm) {
        preWarm(pool)
      }

      // Start cleanup interval
      startCleanupInterval(pool)
    }
    return pool
  }

  async function preWarm(pool: PoolState): Promise<void> {
    const warm = [...pool.workcells.values()].filter(w => w.status === "warm")
    const needed = pool.config.minSize - warm.length

    for (let i = 0; i < needed; i++) {
      try {
        await createWorkcell(pool)
      } catch (e) {
        console.error("Failed to pre-warm workcell:", e)
      }
    }
  }

  async function createWorkcell(pool: PoolState): Promise<WorkcellInfo> {
    const worktree = await Worktree.create()

    const workcell: WorkcellInfo = {
      id: crypto.randomUUID(),
      name: worktree.name,
      directory: worktree.directory,
      branch: worktree.branch,
      status: "warm",
      createdAt: Date.now(),
      useCount: 0,
    }

    pool.workcells.set(workcell.id, workcell)
    return workcell
  }

  export async function acquire(
    pool: PoolState,
    toolchain?: string,
  ): Promise<WorkcellInfo> {
    // Try to find warm workcell
    for (const wc of pool.workcells.values()) {
      if (wc.status === "warm") {
        wc.status = "in_use"
        wc.toolchain = toolchain
        wc.lastUsedAt = Date.now()
        wc.useCount++
        return wc
      }
    }

    // No warm workcell, create new if under limit
    if (pool.workcells.size < pool.config.maxSize) {
      const wc = await createWorkcell(pool)
      wc.status = "in_use"
      wc.toolchain = toolchain
      wc.lastUsedAt = Date.now()
      wc.useCount++
      return wc
    }

    // At capacity, wait for release
    throw new Error("Workcell pool exhausted")
  }

  export async function release(
    pool: PoolState,
    workcellId: string,
    options: { keep?: boolean; reset?: boolean } = {},
  ): Promise<void> {
    const wc = pool.workcells.get(workcellId)
    if (!wc) return

    const { keep = true, reset = true } = options

    // Count current warm workcells
    const warmCount = [...pool.workcells.values()].filter(
      w => w.status === "warm"
    ).length

    if (keep && warmCount < pool.config.maxSize) {
      // Reset and return to pool
      wc.status = "cleaning"

      if (reset) {
        await $`git checkout . && git clean -fd`.cwd(wc.directory).quiet()
        await $`git checkout ${wc.branch}`.cwd(wc.directory).quiet()
      }

      wc.status = "warm"
      wc.toolchain = undefined
    } else {
      // Destroy
      await destroy(pool, workcellId)
    }
  }

  export async function destroy(
    pool: PoolState,
    workcellId: string,
  ): Promise<void> {
    const wc = pool.workcells.get(workcellId)
    if (!wc) return

    wc.status = "destroyed"

    // Run worktree remove from the MAIN repo, not the workcell.
    // The workcell's .git is a file pointing elsewhere.
    const mainRepo = await getMainRepoPath(pool.projectId)
    await $`git worktree remove ${wc.directory} --force`
      .cwd(mainRepo)
      .quiet()
      .nothrow()

    pool.workcells.delete(workcellId)
  }

  export async function gc(pool: PoolState): Promise<GCResult> {
    const now = Date.now()
    const destroyed: string[] = []

    for (const wc of pool.workcells.values()) {
      // Skip in-use workcells
      if (wc.status === "in_use") continue

      // Check TTL
      const age = now - (wc.lastUsedAt ?? wc.createdAt)
      if (age > pool.config.ttl) {
        await destroy(pool, wc.id)
        destroyed.push(wc.id)
      }
    }

    // Ensure minimum warm workcells
    await preWarm(pool)

    return { destroyed, remaining: pool.workcells.size }
  }

  function startCleanupInterval(pool: PoolState): void {
    setInterval(() => gc(pool), pool.config.cleanupInterval)
  }
}
```

#### 5.3.3 Isolation

```typescript
// apps/origin/terminal/cod3x/src/workcell/isolation.ts

export namespace Isolation {
  /**
   * Environment variables to isolate in workcell
   *
   * NOTE: In git worktrees, .git is a FILE pointing to the real gitdir,
   * not a directory. We avoid setting GIT_DIR directly since git commands
   * run from cwd will resolve it correctly. Setting GIT_DIR incorrectly
   * can break worktree operations.
   */
  export function getIsolatedEnv(
    workcell: WorkcellInfo,
    toolchain: string,
  ): Record<string, string> {
    return {
      ...process.env,

      // Override working directory signals
      PWD: workcell.directory,
      OLDPWD: workcell.directory,

      // Git: Let git resolve the worktree gitdir automatically.
      // Do NOT set GIT_DIR - worktrees use a .git file that points elsewhere.
      // Only set GIT_WORK_TREE if needed for tools that don't respect cwd.
      GIT_WORK_TREE: workcell.directory,

      // cod3x metadata
      COD3X_WORKCELL_ID: workcell.id,
      COD3X_WORKCELL_NAME: workcell.name,
      COD3X_TOOLCHAIN: toolchain,

      // Disable interactive prompts
      CI: "true",
      TERM: "dumb",

      // Provider-specific isolation
      ...(toolchain === "codex" ? {
        // Codex-specific
      } : {}),
      ...(toolchain === "claude" ? {
        // Claude-specific
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      } : {}),
    }
  }

  /**
   * Verify workcell is clean before use
   */
  export async function verify(workcell: WorkcellInfo): Promise<boolean> {
    // Check directory exists
    const exists = await fs.stat(workcell.directory).catch(() => null)
    if (!exists) return false

    // Check git status is clean
    const status = await $`git status --porcelain`.cwd(workcell.directory).text()
    if (status.trim().length > 0) {
      console.warn(`Workcell ${workcell.id} has uncommitted changes`)
      return false
    }

    // Check branch is correct
    const branch = await $`git rev-parse --abbrev-ref HEAD`
      .cwd(workcell.directory).text()
    if (branch.trim() !== workcell.branch) {
      console.warn(`Workcell ${workcell.id} on wrong branch`)
      return false
    }

    return true
  }
}
```

---

### 5.4 Verifier (Quality Gates)

The Verifier runs quality checks on execution results.

#### 5.4.1 Interface

```typescript
// apps/origin/terminal/cod3x/src/verifier/index.ts

import { GateResult, GateResults, WorkcellInfo, Diagnostic } from "../types"

export namespace Verifier {
  /**
   * Run all configured gates
   */
  export async function run(
    workcell: WorkcellInfo,
    gates: string[],
    options?: { failFast?: boolean; parallel?: boolean },
  ): Promise<z.infer<typeof GateResults>>

  /**
   * Run a single gate
   */
  export async function runGate(
    workcell: WorkcellInfo,
    gateName: string,
  ): Promise<z.infer<typeof GateResult>>

  /**
   * List available gates
   */
  export function listGates(): GateInfo[]

  /**
   * Register custom gate
   */
  export function registerGate(gate: Gate): void
}
```

#### 5.4.2 Gate Interface

```typescript
// apps/origin/terminal/cod3x/src/verifier/gates/gate.ts

export interface GateConfig {
  enabled: boolean
  critical: boolean
  timeout: number
  /**
   * Working directory relative to workcell root.
   * Essential for monorepos: e.g., "kernel" to run `cd kernel && pytest`
   */
  cwd?: string
  /**
   * Additional command-line arguments
   */
  args?: string[]
  /**
   * Only run if changed files match these patterns.
   * Enables smart gate selection based on actual diff.
   */
  filePatterns?: string[]
}

export interface Gate {
  name: string
  description: string
  defaultConfig: GateConfig

  /**
   * Check if gate can run (dependencies installed)
   */
  isAvailable(workcell: WorkcellInfo, config: GateConfig): Promise<boolean>

  /**
   * Check if gate should run based on changed files
   */
  shouldRun(changedFiles: string[], config: GateConfig): boolean

  /**
   * Run the gate
   */
  run(workcell: WorkcellInfo, config: GateConfig): Promise<GateResult>

  /**
   * Parse output into diagnostics
   */
  parseDiagnostics(output: string): Diagnostic[]
}
```

#### 5.4.3 Pytest Gate

```typescript
// apps/origin/terminal/cod3x/src/verifier/gates/pytest.ts

export const PytestGate: Gate = {
  name: "pytest",
  description: "Run Python tests with pytest",
  defaultConfig: {
    enabled: true,
    critical: true,
    timeout: 120000,
    cwd: undefined,           // Defaults to workcell root
    args: ["-v", "--tb=short", "-q"],
    filePatterns: ["**/*.py"],  // Only run if Python files changed
  },

  async isAvailable(workcell: WorkcellInfo, config: GateConfig): Promise<boolean> {
    // Check for pytest
    const which = await $`which pytest`.quiet().nothrow()
    if (which.exitCode !== 0) return false

    // Resolve working directory (monorepo support)
    const cwd = config.cwd
      ? path.join(workcell.directory, config.cwd)
      : workcell.directory

    // Check for test files in the target directory
    const tests = await glob("**/test_*.py", { cwd })
    return tests.length > 0
  },

  shouldRun(changedFiles: string[], config: GateConfig): boolean {
    if (!config.filePatterns?.length) return true
    return changedFiles.some(file =>
      config.filePatterns!.some(pattern => minimatch(file, pattern))
    )
  },

  async run(workcell: WorkcellInfo, config: GateConfig): Promise<GateResult> {
    const startedAt = Date.now()

    // Resolve working directory (monorepo support)
    // e.g., config.cwd = "kernel" → run pytest in workcell/kernel/
    const cwd = config.cwd
      ? path.join(workcell.directory, config.cwd)
      : workcell.directory

    const args = config.args ?? this.defaultConfig.args ?? []
    const result = await $`pytest ${args}`
      .cwd(cwd)
      .timeout(config.timeout ?? this.defaultConfig.timeout)
      .nothrow()
      .quiet()

    const completedAt = Date.now()
    const output = result.stdout.toString() + result.stderr.toString()

    return {
      gate: this.name,
      passed: result.exitCode === 0,
      critical: this.critical,
      output,
      diagnostics: this.parseDiagnostics(output),
      timing: { startedAt, completedAt },
    }
  },

  parseDiagnostics(output: string): Diagnostic[] {
    const diagnostics: Diagnostic[] = []

    // Parse pytest failure output
    // Example: tests/test_foo.py:42: AssertionError
    const failureRegex = /^(.+):(\d+): (\w+)/gm
    let match
    while ((match = failureRegex.exec(output)) !== null) {
      diagnostics.push({
        file: match[1],
        line: parseInt(match[2]),
        severity: "error",
        message: match[3],
      })
    }

    return diagnostics
  },
}
```

#### 5.4.4 Mypy Gate

```typescript
// apps/origin/terminal/cod3x/src/verifier/gates/mypy.ts

export const MypyGate: Gate = {
  name: "mypy",
  description: "Type check Python code with mypy",
  critical: false,
  timeout: 60000,

  async isAvailable(workcell: WorkcellInfo): Promise<boolean> {
    const which = await $`which mypy`.quiet().nothrow()
    if (which.exitCode !== 0) return false

    const pyFiles = await glob("**/*.py", {
      cwd: workcell.directory,
      ignore: ["**/venv/**", "**/.venv/**"],
    })
    return pyFiles.length > 0
  },

  async run(workcell: WorkcellInfo): Promise<GateResult> {
    const startedAt = Date.now()

    // Check for mypy config
    const hasConfig = await fs.exists(
      path.join(workcell.directory, "mypy.ini")
    ) || await fs.exists(
      path.join(workcell.directory, "pyproject.toml")
    )

    const args = hasConfig
      ? ["mypy", "."]
      : ["mypy", ".", "--ignore-missing-imports"]

    const result = await $`${args}`
      .cwd(workcell.directory)
      .timeout(this.timeout)
      .nothrow()
      .quiet()

    const completedAt = Date.now()
    const output = result.stdout.toString()

    return {
      gate: this.name,
      passed: result.exitCode === 0,
      critical: this.critical,
      output,
      diagnostics: this.parseDiagnostics(output),
      timing: { startedAt, completedAt },
    }
  },

  parseDiagnostics(output: string): Diagnostic[] {
    const diagnostics: Diagnostic[] = []

    // Parse mypy output
    // Example: foo.py:10: error: Incompatible types [assignment]
    const errorRegex = /^(.+):(\d+): (error|warning|note): (.+?)(?:\s+\[(.+)\])?$/gm
    let match
    while ((match = errorRegex.exec(output)) !== null) {
      diagnostics.push({
        file: match[1],
        line: parseInt(match[2]),
        severity: match[3] as "error" | "warning" | "info",
        message: match[4],
        code: match[5],
      })
    }

    return diagnostics
  },
}
```

#### 5.4.5 Ruff Gate

```typescript
// apps/origin/terminal/cod3x/src/verifier/gates/ruff.ts

export const RuffGate: Gate = {
  name: "ruff",
  description: "Lint and format Python code with ruff",
  critical: false,
  timeout: 30000,

  async isAvailable(workcell: WorkcellInfo): Promise<boolean> {
    const which = await $`which ruff`.quiet().nothrow()
    return which.exitCode === 0
  },

  async run(workcell: WorkcellInfo): Promise<GateResult> {
    const startedAt = Date.now()

    // Run ruff check
    const checkResult = await $`ruff check . --output-format=json`
      .cwd(workcell.directory)
      .timeout(this.timeout)
      .nothrow()
      .quiet()

    // Run ruff format check
    const formatResult = await $`ruff format --check .`
      .cwd(workcell.directory)
      .timeout(this.timeout)
      .nothrow()
      .quiet()

    const completedAt = Date.now()
    const passed = checkResult.exitCode === 0 && formatResult.exitCode === 0

    let diagnostics: Diagnostic[] = []
    try {
      const issues = JSON.parse(checkResult.stdout.toString())
      diagnostics = issues.map((issue: any) => ({
        file: issue.filename,
        line: issue.location.row,
        column: issue.location.column,
        severity: issue.fix ? "warning" : "error",
        message: issue.message,
        code: issue.code,
      }))
    } catch {}

    return {
      gate: this.name,
      passed,
      critical: this.critical,
      output: checkResult.stdout.toString() + formatResult.stdout.toString(),
      diagnostics,
      timing: { startedAt, completedAt },
    }
  },

  parseDiagnostics(output: string): Diagnostic[] {
    // JSON parsing handled in run()
    return []
  },
}
```

#### 5.4.6 Verdict Calculation

```typescript
// apps/origin/terminal/cod3x/src/verifier/verdict.ts

export namespace Verdict {
  /**
   * Calculate overall score from gate results
   */
  export function calculateScore(results: GateResult[]): number {
    if (results.length === 0) return 100

    const weights = {
      pytest: 40,
      mypy: 25,
      ruff: 15,
      security: 20,
    }

    let totalWeight = 0
    let weightedScore = 0

    for (const result of results) {
      const weight = weights[result.gate as keyof typeof weights] ?? 10
      totalWeight += weight

      if (result.passed) {
        weightedScore += weight
      } else if (!result.critical) {
        // Partial credit for non-critical failures
        weightedScore += weight * 0.5
      }
    }

    return Math.round((weightedScore / totalWeight) * 100)
  }

  /**
   * Generate human-readable summary
   */
  export function summarize(results: GateResults): string {
    const passed = results.results.filter(r => r.passed).length
    const total = results.results.length
    const failed = results.results.filter(r => !r.passed)

    let summary = `${passed}/${total} gates passed (score: ${results.score})`

    if (failed.length > 0) {
      const failedNames = failed.map(r => r.gate).join(", ")
      summary += `\nFailed: ${failedNames}`

      // Add diagnostic summary
      for (const result of failed) {
        if (result.diagnostics?.length) {
          const errorCount = result.diagnostics.filter(
            d => d.severity === "error"
          ).length
          summary += `\n  ${result.gate}: ${errorCount} errors`
        }
      }
    }

    return summary
  }
}
```

---

### 5.5 Speculate+Vote

The Speculate+Vote system runs tasks across multiple toolchains in parallel.

#### 5.5.1 Interface

```typescript
// apps/origin/terminal/cod3x/src/speculate/index.ts

import {
  TaskInput,
  SpeculationConfig,
  SpeculationResult,
  ExecutionResult,
  GateResults,
  VoteStrategy,
} from "../types"

export namespace Speculate {
  /**
   * Run speculation across multiple toolchains
   */
  export async function run(
    task: TaskInput,
    config: z.infer<typeof SpeculationConfig>,
  ): Promise<z.infer<typeof SpeculationResult>>
}
```

#### 5.5.2 Orchestrator

```typescript
// apps/origin/terminal/cod3x/src/speculate/orchestrator.ts

export namespace Orchestrator {
  export async function run(
    task: TaskInput,
    config: SpeculationConfig,
  ): Promise<SpeculationResult> {
    const startedAt = Date.now()

    // Acquire workcells in parallel
    const workcells = await Promise.all(
      config.toolchains.map(tc =>
        Workcell.acquire(task.context.projectId, tc)
      )
    )

    // Create abort controller for timeout
    const controller = new AbortController()
    const timeoutId = setTimeout(
      () => controller.abort(),
      config.timeout,
    )

    try {
      // Execute all in parallel
      const executions = await Promise.allSettled(
        workcells.map(async (wc, i) => {
          const toolchain = config.toolchains[i]

          // Execute
          const result = await Dispatcher.execute({
            taskId: task.id!,
            prompt: task.prompt,
            context: task.context,
            toolchain,
          })

          // Run gates if execution succeeded
          let gateResults: GateResults | undefined
          if (result.success && task.gates?.length) {
            gateResults = await Verifier.run(
              wc,
              task.gates,
              { parallel: config.gateParallel },
            )
          }

          return {
            workcellId: wc.id,
            toolchain,
            result,
            gateResults,
          }
        })
      )

      clearTimeout(timeoutId)
      const completedAt = Date.now()

      // Collect results
      const allResults = executions.map((exec, i) => {
        if (exec.status === "fulfilled") {
          return exec.value
        } else {
          return {
            workcellId: workcells[i].id,
            toolchain: config.toolchains[i],
            error: exec.reason?.message ?? "Unknown error",
          }
        }
      })

      // Vote for winner
      const winner = await Voter.select(
        allResults.filter(r => r.result?.success && r.gateResults?.allPassed),
        config.voteStrategy,
      )

      // Cleanup non-winners, preserve winner's workcell with patch intact
      for (const r of allResults) {
        if (r.workcellId === winner?.workcellId) {
          // Winner: keep workcell with patch, don't reset
          // Patch will be extracted in PatchLifecycle.capture()
          continue
        }
        // Non-winners: destroy immediately
        await Workcell.release(r.workcellId, { keep: false })
      }

      return {
        winner,
        allResults,
        timing: {
          startedAt,
          completedAt,
          parallelDuration: completedAt - startedAt,
        },
      }
    } finally {
      clearTimeout(timeoutId)
    }
  }
}
```

#### 5.5.3 Voting Strategies

```typescript
// apps/origin/terminal/cod3x/src/speculate/voter.ts

export namespace Voter {
  export async function select(
    candidates: CandidateResult[],
    strategy: VoteStrategy,
  ): Promise<CandidateResult | undefined> {
    if (candidates.length === 0) return undefined
    if (candidates.length === 1) return candidates[0]

    switch (strategy) {
      case "first_pass":
        return selectFirstPass(candidates)
      case "best_score":
        return selectBestScore(candidates)
      case "consensus":
        return selectConsensus(candidates)
    }
  }

  /**
   * First one that passes all gates
   * Fastest strategy, good for straightforward tasks
   */
  function selectFirstPass(candidates: CandidateResult[]): CandidateResult {
    // Already filtered to passing candidates
    // Return the one that completed first
    return candidates.reduce((earliest, curr) => {
      const earliestTime = earliest.result.telemetry.completedAt
      const currTime = curr.result.telemetry.completedAt
      return currTime < earliestTime ? curr : earliest
    })
  }

  /**
   * Highest gate score wins
   * Best for quality-critical tasks
   */
  function selectBestScore(candidates: CandidateResult[]): CandidateResult {
    return candidates.reduce((best, curr) => {
      return (curr.gateResults.score > best.gateResults.score) ? curr : best
    })
  }

  /**
   * Most similar patch wins (for consistency)
   * Best for determinism-critical tasks
   */
  async function selectConsensus(
    candidates: CandidateResult[],
  ): Promise<CandidateResult> {
    // Calculate pairwise patch similarity
    const patches = candidates.map(c => c.result.patch ?? "")
    const similarities: Map<string, number> = new Map()

    for (let i = 0; i < patches.length; i++) {
      let totalSimilarity = 0
      for (let j = 0; j < patches.length; j++) {
        if (i !== j) {
          totalSimilarity += calculateSimilarity(patches[i], patches[j])
        }
      }
      similarities.set(candidates[i].workcellId, totalSimilarity)
    }

    // Return candidate with highest total similarity
    return candidates.reduce((best, curr) => {
      const bestSim = similarities.get(best.workcellId) ?? 0
      const currSim = similarities.get(curr.workcellId) ?? 0
      return currSim > bestSim ? curr : best
    })
  }

  /**
   * Simple line-based similarity (Jaccard index)
   */
  function calculateSimilarity(a: string, b: string): number {
    const linesA = new Set(a.split("\n"))
    const linesB = new Set(b.split("\n"))

    const intersection = new Set([...linesA].filter(x => linesB.has(x)))
    const union = new Set([...linesA, ...linesB])

    return intersection.size / union.size
  }
}
```

---

### 5.6 Patch Lifecycle

The Patch Lifecycle manages capturing, validating, and merging patches from workcells.

#### 5.6.1 Overview

```
Workcell Execution Complete
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│  1. CAPTURE: Extract diff from workcell                         │
│     git diff HEAD > patch.diff                                  │
│     Record file list, stats, metadata                           │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│  2. VALIDATE: Run quality gates on workcell                     │
│     pytest, mypy, ruff (in workcell directory)                  │
│     If gates fail → reject patch, report diagnostics            │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│  3. STAGE: Present patch for user review                        │
│     Show diff, gate results, confidence score                   │
│     User can: approve, reject, edit, re-run                     │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│  4. MERGE: Apply patch to main repository                       │
│     git apply --check (dry run)                                 │
│     git apply patch.diff                                        │
│     Optionally: auto-commit with co-author                      │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│  5. CLEANUP: Release workcell                                   │
│     Workcell.release(id, { keep: false })                       │
│     Update Beads issue status                                   │
│     Log telemetry                                               │
└─────────────────────────────────────────────────────────────────┘
```

#### 5.6.2 Interface

```typescript
// apps/origin/terminal/cod3x/src/patch/lifecycle.ts

import { WorkcellInfo, GateResults } from "../types"

// Patch types are defined in types.ts (section 6)
// Local re-exports for convenience:
export { Patch, PatchStatus } from "../types"

export namespace PatchLifecycle {
  /**
   * Capture diff from workcell after execution
   */
  export async function capture(workcell: WorkcellInfo): Promise<Patch>

  /**
   * Validate patch with quality gates
   */
  export async function validate(
    patch: Patch,
    workcell: WorkcellInfo,
    gates: string[],
  ): Promise<GateResults>

  /**
   * Stage patch for user review
   */
  export async function stage(patch: Patch): Promise<void>

  /**
   * Merge patch into main repository
   */
  export async function merge(
    patch: Patch,
    targetDir: string,
    options?: { autoCommit?: boolean; message?: string },
  ): Promise<MergeResult>

  /**
   * Cleanup after merge (success or failure)
   */
  export async function cleanup(
    patch: Patch,
    workcell: WorkcellInfo,
  ): Promise<void>
}
```

#### 5.6.3 Capture Implementation

```typescript
// apps/origin/terminal/cod3x/src/patch/capture.ts

export async function capture(workcell: WorkcellInfo): Promise<Patch> {
  // Get diff from workcell (HEAD to working tree)
  const diff = await $`git diff HEAD`
    .cwd(workcell.directory)
    .text()

  if (!diff.trim()) {
    throw new NoPatchError({ workcellId: workcell.id })
  }

  // Get changed files
  const filesOutput = await $`git diff HEAD --name-only`
    .cwd(workcell.directory)
    .text()
  const files = filesOutput.trim().split("\n").filter(Boolean)

  // Get stats
  const statsOutput = await $`git diff HEAD --shortstat`
    .cwd(workcell.directory)
    .text()
  const stats = parseShortstat(statsOutput)

  return {
    id: crypto.randomUUID(),
    workcellId: workcell.id,
    taskId: workcell.taskId,
    diff,
    stats,
    files,
    createdAt: Date.now(),
  }
}
```

#### 5.6.4 Merge Implementation

```typescript
// apps/origin/terminal/cod3x/src/patch/merge.ts

export async function merge(
  patch: Patch,
  targetDir: string,
  options: { autoCommit?: boolean; message?: string } = {},
): Promise<MergeResult> {
  // Write patch to temp file
  const patchFile = path.join(os.tmpdir(), `cod3x-${patch.id}.patch`)
  await Bun.write(patchFile, patch.diff)

  try {
    // Dry run first
    const check = await $`git apply --check ${patchFile}`
      .cwd(targetDir)
      .nothrow()
      .quiet()

    if (check.exitCode !== 0) {
      return {
        success: false,
        error: "Patch does not apply cleanly",
        conflicts: parseApplyErrors(check.stderr.toString()),
      }
    }

    // Apply for real
    const apply = await $`git apply ${patchFile}`
      .cwd(targetDir)
      .nothrow()

    if (apply.exitCode !== 0) {
      return {
        success: false,
        error: apply.stderr.toString(),
      }
    }

    // Auto-commit if requested
    if (options.autoCommit) {
      const message = options.message ?? `Apply patch from cod3x task ${patch.taskId}`
      await $`git add -A && git commit -m ${message}`
        .cwd(targetDir)
    }

    return { success: true, filesApplied: patch.files }
  } finally {
    await fs.unlink(patchFile).catch(() => {})
  }
}
```

---

### 5.7 Beads Integration

Beads integration connects cod3x to the work graph.

#### 5.6.1 Interface

```typescript
// apps/origin/terminal/cod3x/src/beads/index.ts

/**
 * Issue schema matches .beads/issues.jsonl format
 * Dependencies are stored separately in .beads/deps.jsonl
 */
export const Issue = z.object({
  id: z.string(),                              // Numeric string: "1", "2", etc.
  title: z.string(),
  description: z.string(),                     // Note: "description" not "body"
  status: z.enum(["open", "ready", "in_progress", "blocked", "closed"]),
  created: z.string().datetime(),              // ISO datetime
  updated: z.string().datetime(),              // ISO datetime

  // Cyntra-specific fields (dk_ prefix)
  dk_priority: z.enum(["P1", "P2", "P3"]),
  dk_risk: z.enum(["low", "medium", "high"]),
  dk_size: z.enum(["XS", "S", "M", "L", "XL"]),
  dk_tool_hint: z.string(),                    // "codex", "claude", "any", etc.
  dk_tags: z.array(z.string()),
  dk_parent: z.string().optional(),            // Parent issue id for epics

  // Optional fields
  ready_since: z.string().datetime().optional(),
  version: z.number().int().optional(),
})

/**
 * Dependency edge in .beads/deps.jsonl
 */
export const Dependency = z.object({
  from: z.string(),                            // Issue id
  to: z.string(),                              // Issue id
  type: z.enum(["child-of", "blocks", "relates-to"]),
})

export namespace Beads {
  /**
   * Get all issues from work graph
   */
  export async function list(
    filter?: { status?: string[]; dk_tags?: string[]; dk_risk?: string },
  ): Promise<Issue[]>

  /**
   * Get single issue
   */
  export async function get(id: string): Promise<Issue | null>

  /**
   * Get issues ready for execution (status: "ready", no blocking deps)
   */
  export async function getReady(): Promise<Issue[]>

  /**
   * Get dependencies for an issue
   */
  export async function getDeps(id: string): Promise<Dependency[]>

  /**
   * Update issue status
   */
  export async function updateStatus(
    id: string,
    status: Issue["status"],
    metadata?: Record<string, any>,
  ): Promise<void>

  /**
   * Create new issue
   */
  export async function create(
    issue: Omit<Issue, "id" | "createdAt" | "updatedAt">,
  ): Promise<Issue>

  /**
   * Sync with external source (GitHub, Linear, etc.)
   */
  export async function sync(): Promise<SyncResult>
}
```

#### 5.6.2 JSONL Storage

```typescript
// apps/origin/terminal/cod3x/src/beads/jsonl.ts

export namespace JSONL {
  const BEADS_PATH = ".beads/issues.jsonl"

  export async function read(cwd: string): Promise<Issue[]> {
    const filePath = path.join(cwd, BEADS_PATH)

    try {
      const content = await Bun.file(filePath).text()
      return content
        .split("\n")
        .filter(line => line.trim())
        .map(line => Issue.parse(JSON.parse(line)))
    } catch (e) {
      if (e.code === "ENOENT") return []
      throw e
    }
  }

  export async function write(cwd: string, issues: Issue[]): Promise<void> {
    const filePath = path.join(cwd, BEADS_PATH)
    await fs.mkdir(path.dirname(filePath), { recursive: true })

    const content = issues
      .map(issue => JSON.stringify(issue))
      .join("\n")

    await Bun.write(filePath, content + "\n")
  }

  export async function append(cwd: string, issue: Issue): Promise<void> {
    const filePath = path.join(cwd, BEADS_PATH)
    await fs.mkdir(path.dirname(filePath), { recursive: true })

    const file = Bun.file(filePath)
    const writer = file.writer()
    writer.write(JSON.stringify(issue) + "\n")
    await writer.end()
  }

  export async function update(
    cwd: string,
    id: string,
    updater: (issue: Issue) => Issue,
  ): Promise<void> {
    const issues = await read(cwd)
    const index = issues.findIndex(i => i.id === id)

    if (index === -1) {
      throw new Error(`Issue not found: ${id}`)
    }

    issues[index] = updater(issues[index])
    issues[index].updatedAt = new Date().toISOString()

    await write(cwd, issues)
  }
}
```

---

### 5.8 Telemetry

Telemetry captures execution data for analysis and improvement.

#### 5.7.1 Schema

```typescript
// apps/origin/terminal/cod3x/src/telemetry/index.ts

export const Rollout = z.object({
  id: z.string(),
  version: z.literal("1.0.0"),
  timestamp: z.string().datetime(),

  task: z.object({
    id: z.string(),
    prompt: z.string(),
    context: z.object({
      cwd: z.string(),
      branch: z.string().optional(),
      files: z.array(z.string()).optional(),
    }),
    beadId: z.string().optional(),
  }),

  routing: z.object({
    decision: RoutingDecision,
    rules: z.array(z.string()),
    reasoning: z.string().optional(),
  }),

  execution: z.object({
    strategy: z.enum(["single", "speculate"]),
    attempts: z.array(z.object({
      workcellId: z.string(),
      toolchain: z.string(),
      success: z.boolean(),
      patch: z.string().optional(),
      error: z.string().optional(),
      timing: z.object({
        startedAt: z.number(),
        completedAt: z.number(),
      }),
      telemetry: z.object({
        model: z.string().optional(),
        tokens: z.object({
          input: z.number(),
          output: z.number(),
        }).optional(),
        cost: z.number().optional(),
      }).optional(),
    })),
    winner: z.string().optional(),
    votes: z.record(z.string(), z.number()).optional(),
  }),

  verification: z.object({
    gates: z.array(GateResult),
    allPassed: z.boolean(),
    score: z.number(),
  }).optional(),

  outcome: z.object({
    status: z.enum(["success", "failure", "timeout", "cancelled"]),
    error: z.string().optional(),
    patch: z.string().optional(),
    filesChanged: z.array(z.string()).optional(),
  }),

  timing: z.object({
    total: z.number(),
    routing: z.number(),
    execution: z.number(),
    verification: z.number(),
  }),
})
```

#### 5.7.2 Export

```typescript
// apps/origin/terminal/cod3x/src/telemetry/export.ts

export namespace TelemetryExport {
  /**
   * Write rollout to .cod3x/runs/
   */
  export async function write(rollout: Rollout): Promise<string> {
    const runDir = path.join(
      ".cod3x",
      "runs",
      rollout.id,
    )
    await fs.mkdir(runDir, { recursive: true })

    const filePath = path.join(runDir, "rollout.json")
    await Bun.write(filePath, JSON.stringify(rollout, null, 2))

    return filePath
  }

  /**
   * Export to analytics format
   */
  export function toAnalytics(rollout: Rollout): AnalyticsEvent {
    return {
      event: "cod3x_execution",
      timestamp: rollout.timestamp,
      properties: {
        taskId: rollout.task.id,
        toolchain: rollout.routing.decision.toolchain,
        strategy: rollout.execution.strategy,
        outcome: rollout.outcome.status,
        duration: rollout.timing.total,
        gateScore: rollout.verification?.score,
        tokensUsed: rollout.execution.attempts.reduce(
          (sum, a) => sum + (a.telemetry?.tokens?.input ?? 0) +
                            (a.telemetry?.tokens?.output ?? 0),
          0
        ),
      },
    }
  }
}
```

---

## 6. Data Models & Schemas

### 6.1 Core Types

```typescript
// apps/origin/terminal/cod3x/src/types.ts

import { z } from "zod"

// ============================================================================
// IDENTIFIERS
// ============================================================================

export const TaskId = z.string().uuid()
export const WorkcellId = z.string().uuid()
export const BeadId = z.string().regex(/^[A-Z]+-\d+$/)  // e.g., "PROJ-123"

// ============================================================================
// TOOLCHAINS
// ============================================================================

export const Toolchain = z.enum([
  "codex",      // OpenAI Codex CLI
  "claude",     // Anthropic Claude Code
  "opencode",   // Local OpenCode
  "crush",      // Multi-provider fallback
])

export const ToolchainConfig = z.object({
  id: Toolchain,
  enabled: z.boolean().default(true),
  priority: z.number().int().default(0),
  authType: z.enum(["oauth", "api_key", "none"]),
  settings: z.record(z.string(), z.any()).optional(),
})

// ============================================================================
// TASKS
// ============================================================================

export const TaskInput = z.object({
  id: TaskId.optional(),
  prompt: z.string().min(1).max(100000),
  context: z.object({
    cwd: z.string(),
    projectId: z.string(),
    branch: z.string().optional(),
    files: z.array(z.string()).optional(),
    env: z.record(z.string(), z.string()).optional(),
  }),
  labels: z.array(z.string()).optional(),
  hint: Toolchain.optional(),
  gates: z.array(z.string()).optional(),
  beadId: BeadId.optional(),
  timeout: z.number().int().positive().optional(),
})

export const TaskStatus = z.enum([
  "pending",
  "routing",
  "executing",
  "verifying",
  "completed",
  "failed",
  "cancelled",
])

// ============================================================================
// EXECUTION
// ============================================================================

export const ExecutionResult = z.object({
  taskId: TaskId,
  workcellId: WorkcellId,
  toolchain: Toolchain,
  success: z.boolean(),
  patch: z.string().optional(),
  output: z.string(),
  error: z.string().optional(),
  telemetry: z.object({
    startedAt: z.number(),
    completedAt: z.number(),
    model: z.string().optional(),
    tokens: z.object({
      input: z.number(),
      output: z.number(),
    }).optional(),
    cost: z.number().optional(),
  }),
})

// ============================================================================
// VERIFICATION
// ============================================================================

export const Severity = z.enum(["error", "warning", "info"])

export const Diagnostic = z.object({
  file: z.string().optional(),
  line: z.number().int().positive().optional(),
  column: z.number().int().positive().optional(),
  severity: Severity,
  message: z.string(),
  code: z.string().optional(),
  source: z.string().optional(),  // e.g., "mypy", "ruff"
})

export const GateResult = z.object({
  gate: z.string(),
  passed: z.boolean(),
  critical: z.boolean(),
  output: z.string(),
  diagnostics: z.array(Diagnostic).optional(),
  timing: z.object({
    startedAt: z.number(),
    completedAt: z.number(),
  }),
})

export const GateResults = z.object({
  allPassed: z.boolean(),
  criticalPassed: z.boolean(),
  results: z.array(GateResult),
  score: z.number().int().min(0).max(100),
  summary: z.string(),
})

// ============================================================================
// WORKCELLS
// ============================================================================

export const WorkcellStatus = z.enum([
  "creating",
  "warm",
  "in_use",
  "cleaning",
  "destroyed",
])

export const WorkcellInfo = z.object({
  id: WorkcellId,
  name: z.string(),
  directory: z.string(),
  branch: z.string(),
  status: WorkcellStatus,
  toolchain: Toolchain.optional(),
  projectId: z.string(),
  createdAt: z.number(),
  lastUsedAt: z.number().optional(),
  useCount: z.number().int().default(0),
})

// ============================================================================
// SPECULATION
// ============================================================================

export const VoteStrategy = z.enum([
  "first_pass",   // First passing result wins
  "best_score",   // Highest gate score wins
  "consensus",    // Most similar patch wins
])

export const SpeculationConfig = z.object({
  count: z.number().int().min(2).max(5),
  toolchains: z.array(Toolchain),
  voteStrategy: VoteStrategy,
  timeout: z.number().int().positive().default(300000),
})

export const SpeculationResult = z.object({
  winner: z.object({
    workcellId: WorkcellId,
    toolchain: Toolchain,
    result: ExecutionResult,
    gateResults: GateResults,
  }).optional(),
  allResults: z.array(z.object({
    workcellId: WorkcellId,
    toolchain: Toolchain,
    result: ExecutionResult.optional(),
    gateResults: GateResults.optional(),
    error: z.string().optional(),
  })),
  timing: z.object({
    startedAt: z.number(),
    completedAt: z.number(),
  }),
  votes: z.record(z.string(), z.number()).optional(),
})

// ============================================================================
// ROUTING
// ============================================================================

export const RoutingStrategy = z.enum(["single", "speculate"])

export const RoutingDecision = z.object({
  taskId: TaskId,
  toolchain: Toolchain,
  strategy: RoutingStrategy,
  speculation: SpeculationConfig.optional(),
  gates: z.array(z.string()),
  retries: z.number().int().min(0).max(3).default(1),
  priority: z.number().int().min(0).max(100).default(50),
  reasoning: z.string().optional(),
})

// ============================================================================
// PATCHES
// ============================================================================

export const PatchStatus = z.enum([
  "captured",      // Diff extracted from workcell
  "validating",    // Gates running
  "validated",     // Gates passed
  "rejected",      // Gates failed or user rejected
  "staged",        // Awaiting user review
  "approved",      // User approved
  "merging",       // Applying to main repo
  "merged",        // Successfully applied
  "failed",        // Merge failed (conflicts, etc.)
])

export const Patch = z.object({
  id: z.string().uuid(),
  workcellId: WorkcellId,
  taskId: TaskId,
  diff: z.string(),                          // Unified diff format
  stats: z.object({
    filesChanged: z.number().int().nonnegative(),
    insertions: z.number().int().nonnegative(),
    deletions: z.number().int().nonnegative(),
  }),
  files: z.array(z.string()),                // List of changed files
  status: PatchStatus,
  createdAt: z.number(),
  validatedAt: z.number().optional(),
  mergedAt: z.number().optional(),
})

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type TaskInput = z.infer<typeof TaskInput>
export type TaskStatus = z.infer<typeof TaskStatus>
export type ExecutionResult = z.infer<typeof ExecutionResult>
export type GateResult = z.infer<typeof GateResult>
export type GateResults = z.infer<typeof GateResults>
export type WorkcellInfo = z.infer<typeof WorkcellInfo>
export type SpeculationConfig = z.infer<typeof SpeculationConfig>
export type SpeculationResult = z.infer<typeof SpeculationResult>
export type RoutingDecision = z.infer<typeof RoutingDecision>
export type Toolchain = z.infer<typeof Toolchain>
export type VoteStrategy = z.infer<typeof VoteStrategy>
export type Diagnostic = z.infer<typeof Diagnostic>
export type Patch = z.infer<typeof Patch>
export type PatchStatus = z.infer<typeof PatchStatus>
```

---

## 7. API Specifications

### 7.1 HTTP API

The cod3x server exposes a REST API for external integration.

#### 7.1.1 Endpoints

```yaml
# OpenAPI 3.0 specification (excerpt)
openapi: 3.0.0
info:
  title: cod3x API
  version: 1.0.0

paths:
  /api/v1/tasks:
    post:
      summary: Submit a task for execution
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/TaskInput'
      responses:
        '202':
          description: Task accepted
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/TaskResponse'

  /api/v1/tasks/{taskId}:
    get:
      summary: Get task status and result
      parameters:
        - name: taskId
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        '200':
          description: Task details
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/TaskDetails'

  /api/v1/tasks/{taskId}/cancel:
    post:
      summary: Cancel a running task
      responses:
        '200':
          description: Task cancelled

  /api/v1/workcells:
    get:
      summary: List workcells
      responses:
        '200':
          description: Workcell list
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/WorkcellInfo'

  /api/v1/workcells/gc:
    post:
      summary: Trigger garbage collection
      responses:
        '200':
          description: GC completed

  /api/v1/gates:
    get:
      summary: List available gates
      responses:
        '200':
          description: Gate list

  /api/v1/beads:
    get:
      summary: List issues from work graph
      parameters:
        - name: status
          in: query
          schema:
            type: string
        - name: labels
          in: query
          schema:
            type: array
            items:
              type: string
      responses:
        '200':
          description: Issue list

  /api/v1/beads/ready:
    get:
      summary: Get issues ready for execution
      responses:
        '200':
          description: Ready issues

  /api/v1/health:
    get:
      summary: Health check
      responses:
        '200':
          description: Healthy
```

#### 7.1.2 WebSocket Events

```typescript
// Event types for real-time updates
type WSEvent =
  | { type: "task:started"; taskId: string; toolchain: string }
  | { type: "task:progress"; taskId: string; message: string }
  | { type: "task:completed"; taskId: string; result: TaskResult }
  | { type: "task:failed"; taskId: string; error: string }
  | { type: "gate:started"; taskId: string; gate: string }
  | { type: "gate:completed"; taskId: string; gate: string; passed: boolean }
  | { type: "workcell:created"; workcellId: string }
  | { type: "workcell:released"; workcellId: string }
  | { type: "speculation:started"; taskId: string; toolchains: string[] }
  | { type: "speculation:vote"; taskId: string; winner: string }
```

### 7.2 Tool API

New tools exposed to the OpenCode agent system.

#### 7.2.1 Dispatch Tool

```typescript
// apps/origin/terminal/cod3x/src/tools/dispatch.ts

export const DispatchTool = Tool.create({
  name: "dispatch",
  category: "cod3x",
  description: `
Dispatch a task to run in an isolated workcell using a specific toolchain.

Available toolchains:
- codex: OpenAI Codex CLI (GPT-5.2) - best for complex reasoning
- claude: Anthropic Claude Code (Opus) - fast, reliable general purpose
- opencode: Local execution - quick, no network dependency
- crush: Multi-provider fallback - retries across providers

Use this when:
- Task needs different model strengths than current agent
- Want isolated execution with quality gates
- Need subscription auth (codex/claude use OAuth)
`,

  parameters: z.object({
    prompt: z.string().describe("The task to execute"),
    toolchain: z.enum(["codex", "claude", "opencode", "crush"])
      .optional()
      .describe("Specific toolchain (auto-routed if not specified)"),
    gates: z.array(z.string())
      .optional()
      .describe("Quality gates to run (default: from config)"),
    timeout: z.number()
      .optional()
      .describe("Timeout in ms (default: 300000)"),
  }),

  async execute(params, context) {
    const { Dispatcher } = await import("@cod3x/dispatcher")
    const { Router } = await import("@cod3x/router")

    // Route if no toolchain specified
    const decision = params.toolchain
      ? { toolchain: params.toolchain, gates: params.gates ?? [] }
      : await Router.route({ prompt: params.prompt, context }, config)

    // Execute
    const result = await Dispatcher.execute({
      taskId: context.taskId,
      prompt: params.prompt,
      context,
      toolchain: decision.toolchain,
      timeout: params.timeout,
    })

    return {
      success: result.success,
      patch: result.patch,
      output: result.output,
      toolchain: decision.toolchain,
    }
  },
})
```

#### 7.2.2 Speculate Tool

```typescript
// apps/origin/terminal/cod3x/src/tools/speculate.ts

export const SpeculateTool = Tool.create({
  name: "speculate",
  category: "cod3x",
  description: `
Run the same task across multiple toolchains in parallel and select the best result.

Use for:
- High-risk tasks where reliability is critical
- Tasks where different models might have different strengths
- When you want multiple attempts with voting

Vote strategies:
- first_pass: First result that passes all gates wins (fastest)
- best_score: Highest gate score wins (best quality)
- consensus: Most similar patch wins (most deterministic)
`,

  parameters: z.object({
    prompt: z.string().describe("The task to execute"),
    toolchains: z.array(z.string())
      .default(["codex", "claude", "opencode"])
      .describe("Toolchains to use"),
    voteStrategy: z.enum(["first_pass", "best_score", "consensus"])
      .default("first_pass")
      .describe("How to select winner"),
    gates: z.array(z.string())
      .default(["pytest", "mypy", "ruff"])
      .describe("Quality gates"),
    timeout: z.number()
      .default(300000)
      .describe("Timeout in ms"),
  }),

  async execute(params, context) {
    const { Speculate } = await import("@cod3x/speculate")

    const result = await Speculate.run(
      { prompt: params.prompt, context, gates: params.gates },
      {
        count: params.toolchains.length,
        toolchains: params.toolchains,
        voteStrategy: params.voteStrategy,
        timeout: params.timeout,
      },
    )

    if (!result.winner) {
      return {
        success: false,
        error: "No passing result from any toolchain",
        attempts: result.allResults.length,
      }
    }

    return {
      success: true,
      winner: result.winner.toolchain,
      patch: result.winner.result.patch,
      score: result.winner.gateResults.score,
      attempts: result.allResults.length,
    }
  },
})
```

#### 7.2.3 Gate Tool

```typescript
// apps/origin/terminal/cod3x/src/tools/gate.ts

export const GateTool = Tool.create({
  name: "gate",
  category: "cod3x",
  description: `
Run quality gates on the current working directory.

Available gates:
- pytest: Run Python tests
- mypy: Type check Python code
- ruff: Lint and format Python code
- tsc: Type check TypeScript
- eslint: Lint JavaScript/TypeScript
- custom: User-defined checks

Use before committing or after making changes to verify quality.
`,

  parameters: z.object({
    gates: z.array(z.string())
      .default(["pytest", "mypy", "ruff"])
      .describe("Gates to run"),
    failFast: z.boolean()
      .default(true)
      .describe("Stop on first critical failure"),
  }),

  async execute(params, context) {
    const { Verifier } = await import("@cod3x/verifier")

    // Create temporary workcell info for current directory
    const workcell = {
      id: "current",
      directory: context.cwd,
    }

    const results = await Verifier.run(workcell, params.gates, {
      failFast: params.failFast,
    })

    return {
      allPassed: results.allPassed,
      score: results.score,
      summary: results.summary,
      results: results.results.map(r => ({
        gate: r.gate,
        passed: r.passed,
        diagnostics: r.diagnostics?.length ?? 0,
      })),
    }
  },
})
```

---

## 8. Configuration

### 8.1 Project Configuration

```yaml
# .cod3x/config.yaml

# Configuration version
version: 1

# ============================================================================
# ROUTING
# ============================================================================
routing:
  # Default toolchain when no rules match
  default_toolchain: claude

  # Default gates for all tasks
  default_gates:
    - pytest
    - ruff

  # Default retries on failure
  default_retries: 1

  # Routing rules (evaluated in priority order)
  rules:
    # High-risk tasks: use best model + speculation
    - name: high-risk-speculate
      priority: 100
      match:
        labels: ["dk_risk:high"]
      action:
        toolchain: codex
        strategy: speculate
        speculation:
          count: 3
          toolchains: [codex, claude, opencode]
          vote_strategy: first_pass
        gates: [pytest, mypy, ruff]
        retries: 2

    # Small tasks: fast path
    - name: small-fast
      priority: 90
      match:
        labels: ["dk_size:xs"]
      action:
        toolchain: opencode
        strategy: single
        gates: [ruff]
        retries: 1

    # User hint override (highest priority)
    - name: hint-override
      priority: 1000
      match:
        hint: "*"
      action:
        # toolchain set from hint

    # Python files: add type checking
    - name: python-quality
      priority: 50
      match:
        file_patterns: ["**/*.py"]
      action:
        gates_add: [mypy]

    # Test files: always run tests
    - name: test-files
      priority: 60
      match:
        file_patterns: ["**/test_*.py", "**/*_test.py"]
      action:
        gates: [pytest]

# ============================================================================
# WORKCELL POOL
# ============================================================================
workcell:
  pool:
    # Minimum warm workcells
    min_size: 2

    # Maximum total workcells
    max_size: 10

    # Time before unused workcell is destroyed (ms)
    ttl: 3600000  # 1 hour

    # Pre-create workcells on startup
    pre_warm: true

    # Garbage collection interval (ms)
    cleanup_interval: 300000  # 5 min

# ============================================================================
# QUALITY GATES
# ============================================================================
gates:
  pytest:
    enabled: true
    critical: true
    timeout: 120000
    args: ["-v", "--tb=short"]

  mypy:
    enabled: true
    critical: false
    timeout: 60000
    strict: false
    args: ["--ignore-missing-imports"]

  ruff:
    enabled: true
    critical: false
    timeout: 30000
    fix: false  # Auto-fix on failure
    args: []

  tsc:
    enabled: true
    critical: false
    timeout: 60000
    args: ["--noEmit"]

  custom:
    enabled: false
    critical: false
    command: "./scripts/custom-gate.sh"
    timeout: 60000

# ============================================================================
# TOOLCHAINS
# ============================================================================
toolchains:
  codex:
    enabled: true
    # No API key needed - uses OAuth subscription
    settings:
      approval_mode: full-auto
      sandbox: true

  claude:
    enabled: true
    # No API key needed - uses OAuth subscription
    settings:
      disable_nonessential_traffic: true

  opencode:
    enabled: true
    # Uses whatever provider is configured in OpenCode
    settings:
      model: anthropic/claude-sonnet-4-20250514

  crush:
    enabled: true
    settings:
      providers: [anthropic, openai, google]
      retries: 3

# ============================================================================
# BEADS INTEGRATION
# ============================================================================
beads:
  # Path to issues file
  path: .beads/issues.jsonl

  # Auto-sync with external source
  auto_sync: false

  # External source (github, linear, jira)
  source: null

  # Auto-pickup ready issues
  auto_pickup: false

# ============================================================================
# TELEMETRY
# ============================================================================
telemetry:
  # Enable telemetry collection
  enabled: true

  # Output directory
  output_dir: .cod3x/runs

  # Export format
  format: json

  # Retention (days)
  retention: 30

# ============================================================================
# SERVER
# ============================================================================
server:
  # HTTP port
  port: 8080

  # Bind address
  host: 127.0.0.1

  # Enable CORS
  cors: false

  # API key (optional, for external access)
  api_key: null
```

### 8.2 User Configuration

```yaml
# ~/.config/cod3x/config.yaml (or ~/.cod3x/config.yaml)

# User-level defaults (merged with project config)

# Default toolchain preference
default_toolchain: claude

# API keys (only for API key auth mode)
api_keys:
  openai: sk-...
  anthropic: sk-ant-...
  google: AIza...

# Telemetry preferences
telemetry:
  # Opt out of anonymous usage stats
  opt_out: false
```

---

## 9. Implementation Plan

### 9.1 Phases Overview

| Phase | Duration | Focus | Deliverables |
|-------|----------|-------|--------------|
| **0** | 1 week | Setup | Structure, types, stubs |
| **1** | 2 weeks | Foundation | Workcell, adapters |
| **2** | 2 weeks | Orchestration | Router, dispatcher |
| **3** | 2 weeks | Quality | Gates, verifier |
| **4** | 1 week | Speculation | Speculate+Vote |
| **5** | 1 week | Integration | Beads, telemetry |
| **6** | 2 weeks | Polish | TUI, docs, tests |

### 9.2 Phase 0: Project Setup

**Goal**: Establish cod3x within the glia-fab monorepo.

**Tasks**:
1. Create `apps/origin/terminal/cod3x/` directory structure
2. Initialize package with `bun init`
3. Set up `src/types.ts` with canonical Zod schemas (from section 6)
4. Create stub modules for router, dispatcher, workcell, verifier, speculate, patch, beads
5. Configure tsconfig.json and package.json
6. Add to monorepo workspace configuration

**Acceptance Criteria**:
- [ ] `apps/origin/terminal/cod3x/` directory exists
- [ ] `cd apps/origin/terminal/cod3x && bun install` succeeds
- [ ] `bun test` passes (stub tests)
- [ ] Types export correctly via `import { TaskInput } from "./src/types"`
- [ ] Module stubs compile without errors

### 9.3 Phase 1: Foundation

**Goal**: Build workcell management and CLI adapters.

**Tasks**:
1. Implement Workcell module
   - Pool management
   - Lifecycle (create, acquire, release, destroy)
   - Git worktree integration
   - Isolation (environment, directory)

2. Implement CLI adapters
   - Codex adapter (OAuth auth)
   - Claude adapter (OAuth auth)
   - OpenCode adapter (local)
   - Crush adapter (fallback)

3. Adapter protocol
   - Common interface
   - Availability checks
   - Output parsing
   - Telemetry extraction

**Acceptance Criteria**:
- [ ] `Workcell.acquire()` creates isolated worktree
- [ ] `Workcell.release()` cleans and returns to pool
- [ ] Each adapter can execute prompts
- [ ] OAuth auth works for codex/claude (manual test)
- [ ] Unit tests for workcell lifecycle

### 9.4 Phase 2: Orchestration

**Goal**: Implement task routing and dispatch.

**Tasks**:
1. Implement Router
   - Rules engine
   - Label matching
   - File pattern matching
   - Default routing

2. Implement Dispatcher
   - Single execution flow
   - Timeout handling
   - Error recovery
   - Retry logic

3. Configuration
   - YAML parsing
   - Validation
   - Defaults merging

**Acceptance Criteria**:
- [ ] `Router.route()` returns correct decisions
- [ ] `Dispatcher.execute()` runs task in workcell
- [ ] Configuration loads from `.cod3x/config.yaml`
- [ ] Routing rules work as specified
- [ ] Integration test: route → dispatch → result

### 9.5 Phase 3: Quality Gates

**Goal**: Implement verification system.

**Tasks**:
1. Implement gate interface
   - Gate protocol
   - Availability checks
   - Diagnostic parsing

2. Implement built-in gates
   - pytest
   - mypy
   - ruff
   - tsc (optional)

3. Implement Verifier
   - Gate orchestration
   - Fail-fast logic
   - Score calculation
   - Summary generation

**Acceptance Criteria**:
- [ ] Each gate runs correctly
- [ ] Diagnostics parsed accurately
- [ ] `Verifier.run()` returns combined results
- [ ] Score calculation matches spec
- [ ] Integration test: execute → verify

### 9.6 Phase 4: Speculate+Vote

**Goal**: Implement parallel multi-agent execution.

**Tasks**:
1. Implement Orchestrator
   - Parallel workcell acquisition
   - Parallel execution
   - Timeout handling
   - Cleanup

2. Implement Voter
   - first_pass strategy
   - best_score strategy
   - consensus strategy

3. Integration with dispatcher

**Acceptance Criteria**:
- [ ] Multiple workcells execute in parallel
- [ ] Each vote strategy selects correctly
- [ ] Non-winners cleaned up
- [ ] Integration test: speculate → vote → winner

### 9.7 Phase 5: Integration

**Goal**: Connect Beads and telemetry.

**Tasks**:
1. Implement Beads integration
   - JSONL read/write
   - Issue queries
   - Status updates

2. Implement Telemetry
   - Rollout generation
   - Export to files
   - Analytics format

3. End-to-end flow

**Acceptance Criteria**:
- [ ] Beads issues read/written correctly
- [ ] Rollout.json generated for each execution
- [ ] Full flow: beads → route → execute → verify → update

### 9.8 Phase 6: Polish

**Goal**: User-facing features and quality.

**Tasks**:
1. TUI integration
   - Status display
   - Progress indicators
   - Result formatting

2. Tools registration
   - dispatch tool
   - speculate tool
   - gate tool

3. Documentation
   - README
   - API docs
   - Configuration guide

4. Testing
   - Unit test coverage >80%
   - Integration tests
   - Manual testing

**Acceptance Criteria**:
- [ ] TUI shows orchestration status
- [ ] Tools work in OpenCode sessions
- [ ] Documentation complete
- [ ] Test coverage >80%
- [ ] Manual testing checklist passed

---

## 10. Testing Strategy

### 10.1 Unit Tests

```typescript
// apps/origin/terminal/cod3x/tests/unit/router.test.ts

import { describe, it, expect } from "bun:test"
import { Router, Rules } from "@cod3x/router"

describe("Router", () => {
  describe("route", () => {
    it("routes high-risk tasks to codex with speculation", async () => {
      const task = {
        prompt: "Refactor auth system",
        context: { cwd: "/project", projectId: "test" },
        labels: ["dk_risk:high"],
      }

      const decision = await Router.route(task, defaultConfig)

      expect(decision.toolchain).toBe("codex")
      expect(decision.strategy).toBe("speculate")
      expect(decision.speculation?.count).toBe(3)
    })

    it("routes small tasks to opencode", async () => {
      const task = {
        prompt: "Fix typo",
        context: { cwd: "/project", projectId: "test" },
        labels: ["dk_size:xs"],
      }

      const decision = await Router.route(task, defaultConfig)

      expect(decision.toolchain).toBe("opencode")
      expect(decision.strategy).toBe("single")
    })

    it("respects hint override", async () => {
      const task = {
        prompt: "Any task",
        context: { cwd: "/project", projectId: "test" },
        hint: "claude",
      }

      const decision = await Router.route(task, defaultConfig)

      expect(decision.toolchain).toBe("claude")
    })
  })
})

describe("Rules", () => {
  describe("evaluate", () => {
    it("matches labels correctly", () => {
      const rule = {
        name: "test",
        priority: 0,
        match: { labels: ["foo", "bar"] },
        action: { toolchain: "codex" },
      }

      expect(Rules.matches(rule, { labels: ["foo"] })).toBe(false)
      expect(Rules.matches(rule, { labels: ["foo", "bar"] })).toBe(true)
      expect(Rules.matches(rule, { labels: ["foo", "bar", "baz"] })).toBe(true)
    })
  })
})
```

### 10.2 Integration Tests

```typescript
// apps/origin/terminal/cod3x/tests/integration/dispatch.test.ts

import { describe, it, expect, beforeAll, afterAll } from "bun:test"
import { Dispatcher } from "@cod3x/dispatcher"
import { Workcell } from "@cod3x/workcell"

describe("Dispatcher Integration", () => {
  let testProject: string

  beforeAll(async () => {
    // Create test project with git repo
    testProject = await createTestProject()
  })

  afterAll(async () => {
    await cleanup(testProject)
  })

  it("executes task in isolated workcell", async () => {
    const workcell = await Workcell.acquire(testProject, "opencode")

    try {
      const result = await Dispatcher.execute({
        taskId: "test-1",
        prompt: "Create a file called test.txt with 'hello'",
        context: { cwd: workcell.directory },
        toolchain: "opencode",
      })

      expect(result.success).toBe(true)

      // Verify file created in workcell
      const content = await Bun.file(
        path.join(workcell.directory, "test.txt")
      ).text()
      expect(content).toContain("hello")

      // Verify main project not affected
      const mainFile = Bun.file(path.join(testProject, "test.txt"))
      expect(await mainFile.exists()).toBe(false)
    } finally {
      await Workcell.release(workcell.id)
    }
  })
})
```

### 10.3 End-to-End Tests

```typescript
// apps/origin/terminal/cod3x/tests/e2e/full-flow.test.ts

import { describe, it, expect } from "bun:test"

describe("Full Flow E2E", () => {
  it("executes task from beads through verification", async () => {
    // Setup: Create project with beads issue
    const project = await createTestProject({
      beads: [{
        id: "TEST-1",
        title: "Add greeting function",
        body: "Create a greet(name) function that returns 'Hello, {name}!'",
        status: "open",
        labels: ["dk_size:xs"],
      }],
      files: {
        "greet.py": "",
        "test_greet.py": `
def test_greet():
    from greet import greet
    assert greet("World") == "Hello, World!"
`,
      },
    })

    try {
      // Execute
      const result = await cod3x.execute({
        beadId: "TEST-1",
        projectId: project.id,
      })

      // Verify
      expect(result.outcome.status).toBe("success")
      expect(result.verification.allPassed).toBe(true)

      // Check beads updated
      const issue = await Beads.get("TEST-1")
      expect(issue.status).toBe("closed")

      // Check telemetry generated
      const rollout = await readRollout(result.id)
      expect(rollout.task.beadId).toBe("TEST-1")
    } finally {
      await cleanup(project)
    }
  })
})
```

### 10.4 Manual Testing Checklist

```markdown
## Manual Testing Checklist

### Authentication
- [ ] Codex CLI works with ChatGPT Plus subscription
- [ ] Claude Code works with Claude Pro subscription
- [ ] API key auth works as fallback

### Workcells
- [ ] Workcell creates git worktree
- [ ] Workcell isolation prevents main repo changes
- [ ] Pool pre-warms correct number
- [ ] GC cleans up old workcells

### Routing
- [ ] High-risk labels trigger speculation
- [ ] Small tasks use fast path
- [ ] Hint overrides routing
- [ ] Config changes take effect

### Execution
- [ ] Single execution completes
- [ ] Speculation runs in parallel
- [ ] Timeout cancels execution
- [ ] Retry on transient failure

### Gates
- [ ] pytest runs and parses
- [ ] mypy runs and parses
- [ ] ruff runs and parses
- [ ] Custom gate runs

### TUI
- [ ] Status updates show
- [ ] Progress visible
- [ ] Results formatted

### Beads
- [ ] Issues read from JSONL
- [ ] Status updates persist
- [ ] Ready issues returned
```

---

## 11. Migration & Compatibility

### 11.1 OpenCode Compatibility

cod3x maintains full compatibility with OpenCode:

- All existing OpenCode commands work unchanged
- Configuration in `.opencode/` still respected
- Provider configurations preserved
- Session data compatible

### 11.2 Migration Path

**For OpenCode users**:

```bash
# Install cod3x alongside opencode
npm install -g cod3x

# cod3x uses existing opencode config
# No migration needed for basic usage

# Optional: Add cod3x config for orchestration
cat > .cod3x/config.yaml << EOF
version: 1
routing:
  default_toolchain: claude
  default_gates: [ruff]
EOF
```

**For Cyntra users**:

```bash
# cod3x replaces opencode adapter
# Update .cyntra/config.yaml to use cod3x CLI

# Beads integration works automatically
# Telemetry format compatible
```

### 11.3 Breaking Changes

None planned for v1.0. Future versions may deprecate:

- Direct worktree manipulation (use Workcell API)
- Custom dispatcher implementations (use adapter protocol)

---

## 12. Open Questions

### 12.1 Technical Decisions Needed

| Question | Options | Recommendation |
|----------|---------|----------------|
| Monorepo tooling | Bun workspaces, Turborepo | Keep Bun (OpenCode uses it) |
| Config format | YAML, JSON, TOML | YAML (human-readable) |
| State storage | Files, SQLite | Files (simpler, git-friendly) |
| IPC for adapters | Subprocess, HTTP, gRPC | Subprocess (simplest) |

### 12.2 Product Decisions Needed

| Question | Options | Recommendation |
|----------|---------|----------------|
| Branding | "cod3x", "cyntra-code", other | "cod3x" (distinct, memorable) |
| License | MIT, Apache 2.0 | MIT (match OpenCode) |
| Target users | Individuals, teams, enterprise | All (config-driven features) |
| Pricing model | Free, OSS, commercial | OSS core, commercial enterprise |

### 12.3 Infrastructure Questions

| Question | Context | Options to Explore |
|----------|---------|-------------------|
| **Concurrency limits** | How many workcells can run simultaneously? | Per-project limits, system-wide limits, memory-based auto-scaling |
| **Environment provisioning** | How do workcells inherit dependencies (venv, node_modules)? | Symlink from main, copy-on-write, container-per-workcell |
| **Credential isolation** | How to prevent workcells from accessing each other's auth? | Separate OAuth sessions, credential proxying, token scoping |
| **Disk space management** | Workcells accumulate quickly, especially with node_modules | LRU eviction, compressed storage, shared cache |
| **Network isolation** | Should workcells have network access? | Full access, allowlist, air-gapped mode |

### 12.4 Security Considerations

| Question | Risk | Mitigation Options |
|----------|------|-------------------|
| **Untrusted prompts** | Prompt injection could exfiltrate data | Prompt sanitization, output filtering, network isolation |
| **Credential theft** | Workcell could read ~/.codex/auth.json | Credential proxying, short-lived tokens, sandboxed home |
| **Resource exhaustion** | Agent could fork-bomb or fill disk | cgroups, ulimits, disk quotas |
| **Code execution** | Generated code could be malicious | Gate-based review, sandbox enforcement, human approval |

### 12.5 Future Considerations

- **Real-time collaboration**: Multiple users on same project
- **Cloud execution**: Remote workcells for CI/CD
- **Model fine-tuning**: Project-specific model improvements
- **Analytics dashboard**: Visualize telemetry data
- **Plugin system**: User-defined gates, adapters
- **Differential gate selection**: Run only gates affected by changed files

---

## 13. Appendices

### 13.1 Glossary

| Term | Definition |
|------|------------|
| **Workcell** | Isolated git worktree for task execution |
| **Toolchain** | CLI + model combination (codex, claude, etc.) |
| **Gate** | Quality check (pytest, mypy, ruff) |
| **Speculation** | Running multiple toolchains in parallel |
| **Beads** | Work graph stored in JSONL format |
| **Rollout** | Telemetry record for single execution |
| **Adapter** | Integration with specific CLI tool |

### 13.2 References

- [OpenCode Repository](https://github.com/anomalyco/opencode)
- [Codex CLI](https://github.com/openai/codex)
- [Claude Code](https://claude.ai/code)
- [Vercel AI SDK](https://sdk.vercel.ai/)
- [Git Worktrees](https://git-scm.com/docs/git-worktree)

### 13.3 Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2026-01-15 | 0.1.0-draft | Initial specification |

---

## Document Control

- **Author**: Connor (with Claude assistance)
- **Reviewers**: TBD
- **Approval**: TBD
- **Next Review**: After Phase 0 completion
