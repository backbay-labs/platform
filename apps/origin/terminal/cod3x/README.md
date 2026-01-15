# cod3x

**Orchestration engine for AI coding agents**

cod3x dispatches coding tasks to native AI CLIs (Codex, Claude Code, OpenCode) while preserving subscription authentication. It provides intelligent routing, parallel execution with voting, and quality gates.

## Features

- **Intelligent Routing** - Route tasks based on risk, size, labels, and prompt patterns
- **Speculate+Vote** - Run multiple agents in parallel, select best result
- **Quality Gates** - pytest, mypy, ruff with fail-fast semantics
- **Workcell Isolation** - Git worktree sandboxes for safe concurrent execution
- **Beads Integration** - Work graph for issue tracking
- **Telemetry** - Execution tracking with rollout persistence
- **Interactive TUI** - Full-screen terminal dashboard for task management

## Interactive TUI

Running `cod3x` without arguments launches an interactive terminal UI:

```
       ██████╗ ██████╗ ██████╗ ██████╗ ██╗  ██╗
      ██╔════╝██╔═══██╗██╔══██╗╚════██╗╚██╗██╔╝
      ██║     ██║   ██║██║  ██║ █████╔╝ ╚███╔╝
      ██║     ██║   ██║██║  ██║ ╚═══██╗ ██╔██╗
      ╚██████╗╚██████╔╝██████╔╝██████╔╝██╔╝ ██╗
       ╚═════╝ ╚═════╝ ╚═════╝ ╚═════╝ ╚═╝  ╚═╝
```

**Keyboard Shortcuts:**
- `d` - Quick dispatch
- `s` - Quick speculate
- `g` - Run quality gates
- `b` - View work graph (beads)
- `r` - View active rollouts
- `h` - Help
- `q` - Quit
- `↑/↓` or `j/k` - Navigate menu
- `Enter` - Select item

## Installation

```bash
cd apps/origin/terminal/cod3x
bun install
```

## CLI Usage

```bash
# Run via bun
bun run cli <command>

# Or link globally
bun link
cod3x <command>
```

### Commands

```bash
cod3x                         # Launch interactive TUI
cod3x dispatch <prompt>       # Submit task for AI execution
cod3x speculate <prompt>      # Run with multiple agents
cod3x gate [gates...]         # Run quality gates
cod3x beads list              # List issues
cod3x beads ready             # Get ready issues
cod3x beads create <title>    # Create issue
cod3x status                  # Show kernel status
cod3x init                    # Initialize in current directory
cod3x help                    # Show CLI help
```

### Options

```bash
-t, --toolchain <name>   # Force toolchain (codex, claude, opencode, crush)
-s, --strategy <name>    # Vote strategy (first_pass, best_score, consensus)
-g, --gate <name>        # Gates to run (can repeat)
--timeout <ms>           # Execution timeout
-j, --json               # JSON output
--no-color               # Disable colors
--cwd <path>             # Working directory
-p, --project <id>       # Project identifier
```

### Examples

```bash
# Simple dispatch
cod3x dispatch "Fix the null pointer in auth.ts"

# Force Claude toolchain
cod3x dispatch -t claude "Add unit tests for utils.ts"

# Speculate with best score voting
cod3x speculate -s best_score "Refactor the database module"

# Run specific gates
cod3x gate pytest mypy

# List open issues as JSON
cod3x beads list -j
```

## Programmatic Usage

```typescript
import {
  init,
  shutdown,
  Router,
  Dispatcher,
  Workcell,
  Verifier,
  Speculate,
  Beads,
  Telemetry,
  tools,
  executeTool,
} from "@glia-fab/cod3x"

// Initialize
await init({
  beadsPath: ".beads",
  telemetryDir: ".cod3x/runs",
})

// Route a task
const routing = await Router.route({
  prompt: "Fix the bug in auth.ts",
  context: { cwd: process.cwd(), projectId: "my-project" },
})

// Execute via tool
const result = await executeTool("dispatch", {
  prompt: "Fix the bug",
  toolchain: "claude",
})

// Cleanup
await shutdown()
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  CLI / Tools                                                │
│  dispatch, speculate, gate commands                         │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Router                                                     │
│  Rule-based routing with priority, labels, patterns         │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Dispatcher                                                 │
│  Adapters: codex | claude | opencode | crush                │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Workcell Pool                                              │
│  Git worktree isolation with lifecycle management           │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Verifier                                                   │
│  Gates: pytest, mypy, ruff                                  │
└─────────────────────────────────────────────────────────────┘
```

## Toolchains

| Toolchain | CLI | Best For |
|-----------|-----|----------|
| `codex` | OpenAI Codex CLI | Complex reasoning, architecture |
| `claude` | Claude Code | General purpose, fast |
| `opencode` | OpenCode | Local execution, no network |
| `crush` | Multi-provider | Fallback with retries |

## Vote Strategies

When using `speculate`, multiple agents run in parallel and results are voted on:

| Strategy | Description |
|----------|-------------|
| `first_pass` | First result passing all gates wins (fastest) |
| `best_score` | Highest gate score wins (best quality) |
| `consensus` | Most similar patch wins (most deterministic) |

## Quality Gates

| Gate | Critical | Description |
|------|----------|-------------|
| `pytest` | Yes | Run Python tests |
| `mypy` | Yes | Type check Python |
| `ruff` | No | Lint and format Python |

## Module Structure

```
src/
├── cli/           # Command-line interface
├── router/        # Task routing rules
├── dispatcher/    # Toolchain adapters
│   └── adapters/  # codex, claude, opencode, crush
├── workcell/      # Git worktree management
├── verifier/      # Quality gates
│   └── gates/     # pytest, mypy, ruff
├── speculate/     # Parallel execution + voting
├── beads/         # Work graph (JSONL)
├── telemetry/     # Execution tracking
├── tui/           # Terminal UI and formatting
│   ├── index.ts   # TUI formatting utilities
│   └── app.ts     # Interactive TUI application
├── tools/         # MCP tool definitions
├── patch/         # Patch lifecycle
├── types.ts       # Zod schemas
└── index.ts       # Main exports
```

## Configuration

cod3x uses `.cyntra/config.yaml` for routing rules:

```yaml
rules:
  - name: high-risk-speculate
    match:
      labels: [dk_risk:high]
    action:
      strategy: speculate
      toolchains: [codex, claude, opencode]
      voteStrategy: best_score

  - name: claude-preferred
    match:
      hint: claude
    action:
      toolchain: claude

  - name: default
    match:
      hint: "*"
    action:
      toolchain: claude
      gates: [pytest, mypy, ruff]
```

## Development

```bash
# Run tests
bun test

# Type check
bun run typecheck

# Run CLI in dev mode
bun run cli help
```

## Testing

272 tests covering:
- Type validation
- Router rules and routing
- Dispatcher adapters
- Workcell pool management
- Verifier gates and scoring
- Speculate voting strategies
- Beads JSONL operations
- Telemetry tracking
- TUI formatting
- CLI argument parsing and integration

```bash
bun test                 # All tests
bun test test/router     # Router tests only
bun test -t "speculate"  # Tests matching pattern
```

## License

MIT
