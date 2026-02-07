# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is the **Backbay Platform** monorepo containing:

- **Cyntra Kernel**: Autonomous production kernel - schedules tasks from a work graph (Beads) to isolated execution environments (Workcells) running LLM toolchains (Claude, Codex, OpenCode, Crush), verifies quality gates, and merges passing patches back to main
- **Desktop App**: Tauri + React app ("Mission Control") for terminals, runs, and kernel monitoring
- **Fab System**: Deterministic 3D asset pipeline with multi-signal quality gates
- **Backbay Apps**: Web/BFF applications for the Backbay marketplace platform

---

## Operating the Cyntra Autonomous Production Kernel

This section documents exactly how to run the kernel end-to-end.

### Prerequisites

```bash
# 1. Sync Python dependencies
uv sync --project kernel

# 2. Verify toolchains are installed
claude --version       # Claude Code CLI (uses macOS Keychain OAuth)
codex --version        # Codex CLI (uses ~/.codex/auth.json OAuth)
opencode --version     # OpenCode CLI (optional)

# 3. Verify both CLIs are authenticated
# Claude: authenticated via macOS Keychain ("Claude Code-credentials")
# Codex: authenticated via ~/.codex/auth.json (OAuth tokens)
# NO API KEYS NEEDED for local execution - both use subscription OAuth

# 4. (Optional) For E2B cloud sandboxes, set E2B_API_KEY in .env
```

### Running the Kernel

```bash
# Check current status (issues, workcells, readiness)
uv run --project kernel cyntra status
uv run --project kernel cyntra status --verbose   # Include workcell details
uv run --project kernel cyntra status --json       # Machine-readable

# Dry run - see what the scheduler would do without executing
uv run --project kernel cyntra run --dry-run

# Execute one cycle (schedule → dispatch → verify → merge)
uv run --project kernel cyntra run --once

# Continuous mode - re-runs when Beads change
uv run --project kernel cyntra run --watch

# Run a specific issue only
uv run --project kernel cyntra run --once --issue feat-gate-result-caching

# Force speculate+vote mode (parallel multi-agent)
uv run --project kernel cyntra run --once --speculate

# Override concurrency
uv run --project kernel cyntra run --once --max-concurrent 5
```

### Kernel Execution Flow

```
                     cyntra run --once
                           │
                           ▼
              ┌────────────────────────┐
              │  1. SCHEDULER          │
              │  Load .beads/issues.jsonl
              │  Resolve dependencies  │
              │  Compute critical path │
              │  Pack into parallel    │
              │  lanes (max 3)         │
              └───────────┬────────────┘
                          │
                          ▼
              ┌────────────────────────┐
              │  2. DISPATCHER         │
              │  Route to toolchain    │
              │  Create git worktree   │
              │  Build prompt from     │
              │  issue manifest        │
              │  Launch CLI subprocess │
              └───────────┬────────────┘
                          │
                          ▼
              ┌────────────────────────┐
              │  3. ADAPTER EXECUTION  │
              │  claude/codex/opencode │
              │  runs in workcell dir  │
              │  Captures file changes │
              │  Produces PatchProof   │
              │  Timeout: 45 min       │
              └───────────┬────────────┘
                          │
                          ▼
              ┌────────────────────────┐
              │  4. VERIFIER           │
              │  Run quality gates:    │
              │    ruff check          │
              │    mypy typecheck      │
              │    pytest              │
              │  Vote on candidates    │
              │  (speculate+vote mode) │
              └───────────┬────────────┘
                          │
                          ▼
              ┌────────────────────────┐
              │  5. STATE UPDATE       │
              │  Gates pass → merge    │
              │  Gates fail → retry or │
              │    escalate            │
              │  Update Beads status   │
              │  Clean up worktree     │
              └───────────┬────────────┘
                          │
                          ▼
              ┌────────────────────────┐
              │  6. SLEEPTIME          │
              │  (after N completions) │
              │  Ingest run history    │
              │  Distill patterns      │
              │  Update memory blocks  │
              └────────────────────────┘
```

### Configuration (`.cyntra/config.yaml`)

```yaml
version: "1.0"

scheduling:
  max_concurrent_workcells: 3        # Parallel workcell slots
  max_concurrent_tokens: 500000      # Total token budget across workcells
  starvation_threshold_hours: 4      # Boost long-waiting tasks

workcell_provider: "local"           # "local" (git worktrees) or "e2b" (cloud VMs)
e2b:
  template: "base"
  timeout: 1800                      # 30 min sandbox timeout

quality_gates:
  lint_command: "cd kernel && ruff check src"
  typecheck_command: "cd kernel && mypy src/cyntra"
  test_command: "cd kernel && pytest -q"
  timeout_seconds: 900               # 15 min gate timeout

speculation:
  enabled: true
  default_parallelism: 2             # Run 2 candidates in parallel
  vote_threshold: 0.7                # 70% consensus to accept

routing:
  rules:
    - match:
        dk_size: ["L", "XL"]
        dk_risk: ["low", "medium"]
      use: [claude]                  # Large projects → Claude Opus 4.6
    - match:
        dk_risk: high
      use: [codex]                   # High risk → Codex xhigh
    - match:
        dk_risk: low
        dk_size: ["XS", "S"]
      use: [codex]                   # Simple tasks → Codex medium
    - match: {}
      use: [codex]                   # Default → Codex xhigh

toolchains:
  codex:
    enabled: true
    path: "codex"
    model: "gpt-5.3-codex"
    timeout_minutes: 60
    default_reasoning_effort: "xhigh"
  claude:
    enabled: true
    path: "claude"
    model: "opus"                    # claude-opus-4-6
    timeout_minutes: 60
    default_effort_level: "high"
```

**Gate scoping**: each entry under `quality_gates` can be either a string command or an object like `{command: "...", paths: ["glob/**"], paths_exclude: [...]}`. When `paths` is set, the gate is skipped if the workcell diff doesn't touch matching files (keeps gates meaningful in a large monorepo with legacy failures).

**Task routing**: Issues are routed by matching `routing.rules` against issue labels/tags. The `dk_tool_hint` label on an issue forces a specific toolchain. `dk_risk` and `dk_size` labels affect routing, effort levels, and speculation decisions:
- **L/XL + low/medium risk** → Claude Opus 4.6 (fast, broad capability, future teams support)
- **High risk** → Codex GPT-5.3 xhigh (maximum reasoning depth)
- **XS/S + low risk** → Codex GPT-5.3 medium (fast, cost-effective)
- **Default** → Codex GPT-5.3 xhigh

### Beads Work Graph (`.beads/issues.jsonl`)

The Beads file is the single source of truth for all kernel tasks. Each line is a JSON object:

```json
{
  "id": "feat-gate-result-caching",
  "title": "Cache deterministic gate results",
  "body": "Implement caching for gate results that are deterministic...",
  "status": "ready",
  "labels": ["kernel", "dk_risk:low", "dk_size:M"],
  "dk_tool_hint": "codex",
  "created_at": "2026-02-06T10:00:00Z"
}
```

**Status lifecycle**: `open` → `ready` → `in_progress` → `done` | `failed` | `escalated` | `superseded`

**Routing labels**:
- `dk_tool_hint`: Force toolchain (`claude`, `codex`, `opencode`, `crush`)
- `dk_risk`: Risk level (`low`, `medium`, `high`) - high triggers speculation
- `dk_size`: Task size (`XS`, `S`, `M`, `L`, `XL`) - affects scheduling priority
- `dk_max_attempts`: Max retry attempts before escalation

Dependencies between issues are stored in `.beads/deps.jsonl`.

### Toolchain Authentication

**Local workcells (no API keys needed)**:
- **Claude CLI**: Reads OAuth credentials from macOS Keychain (`Claude Code-credentials`). Uses subscription quota, not API billing.
- **Codex CLI**: Reads OAuth tokens from `~/.codex/auth.json`. Uses subscription quota.
- **OpenCode CLI**: Configured per-provider in its own config.

**E2B cloud sandboxes (credential injection)**:
- **Claude**: OAuth token extracted from Keychain → injected as `CLAUDE_CODE_OAUTH_TOKEN` env var (NOT `ANTHROPIC_API_KEY`)
- **Codex**: `~/.codex/auth.json` copied into sandbox at `/home/user/.codex/auth.json`
- **E2B API**: Requires `E2B_API_KEY` env var (get from https://e2b.dev/dashboard)
- Auth injection code: `kernel/src/cyntra/core/providers/e2b/auth.py`

**Important**: `ANTHROPIC_API_KEY` is for direct Anthropic API access (costs money). `CLAUDE_CODE_OAUTH_TOKEN` is the subscription OAuth token (free with Claude Max plan). The kernel uses CLI subprocess invocation, not direct API calls.

### Workcell Lifecycle

1. **Create**: `git worktree add .cyntra/workcells/wc-{issue_id}-{timestamp}` branching from main
2. **Execute**: Adapter runs CLI (claude/codex) inside the worktree directory
3. **Verify**: Quality gates run in the worktree (lint, typecheck, test)
4. **Merge**: If gates pass, changes merge back to main
5. **Cleanup**: Worktree removed, logs archived to `.cyntra/archives/`

Workcells are fully isolated git worktrees - agents cannot affect each other or the main branch during execution.

### Ralph (Autonomous Safety)

Ralph is the circuit breaker / rate limiter that prevents runaway costs:

- **Circuit breaker**: Trips on N consecutive failures, repeated errors, or no-progress cycles. Blocks dispatch until recovery.
- **Rate limiter**: Per-hour call limits (default 100 calls, 500K tokens), per-toolchain quotas, burst control.
- **Response analyzer**: Detects stuck loops (test-only changes, repeated errors, circular patterns).
- **Session manager**: Tracks session state per issue, auto-resets on circuit breaker trip.

### Speculate+Vote (Multi-Agent)

For high-risk tasks (`dk_risk:high`) or when `--speculate` is passed:

1. Scheduler allocates N parallel slots (default 2)
2. Dispatcher runs N different toolchain candidates simultaneously
3. Each candidate produces a PatchProof with file changes
4. Verifier runs quality gates on each candidate
5. Winner selected by highest aggregate score (verification 40%, confidence 20%, diff quality 15%, risk 15%, speed 10%)
6. Losing candidates' workcells are cleaned up

### Sleeptime (Self-Improvement)

After every N workcell completions (default 5), the sleeptime pipeline runs:

1. **History ingestion**: Scans `.cyntra/runs/` for recent completions
2. **Pattern distillation**: Identifies recurring success/failure patterns
3. **Trap detection**: Finds known failure states to avoid
4. **Memory block writing**: Updates `.cyntra/memory/` with consolidated knowledge
5. **Priority rebalancing**: Adjusts scheduling weights based on patterns

### Monitoring & Inspection

```bash
# View run history
uv run --project kernel cyntra history
uv run --project kernel cyntra history --issue feat-gate-result-caching
uv run --project kernel cyntra history --limit 20 --json

# Statistics (cost, success rates, timing)
uv run --project kernel cyntra stats --cost
uv run --project kernel cyntra stats --success-rate
uv run --project kernel cyntra stats --time

# List active workcells
uv run --project kernel cyntra workcells
uv run --project kernel cyntra workcells --all    # Include completed

# Inspect kernel modules and skills
uv run --project kernel cyntra inspect --skills
uv run --project kernel cyntra inspect --modules
uv run --project kernel cyntra inspect --subsystems

# Manual escalation
uv run --project kernel cyntra escalate <issue_id> --reason "needs human review"

# Cleanup stale workcells
uv run --project kernel cyntra cleanup
```

### Adding Issues to the Work Graph

Issues are added to `.beads/issues.jsonl` as JSONL (one JSON object per line). The kernel picks up `ready` issues on the next cycle.

```json
{"id": "my-new-task", "title": "Implement feature X", "body": "Detailed description...", "status": "ready", "labels": ["kernel", "dk_risk:low", "dk_size:S"], "dk_tool_hint": "codex", "created_at": "2026-02-06T12:00:00Z"}
```

Dependencies go in `.beads/deps.jsonl`:
```json
{"from_id": "my-new-task", "to_id": "prerequisite-task", "dep_type": "blocks"}
```

---

## Toolchain Setup (mise)

This project uses [mise](https://mise.jdx.dev) to manage tool versions. Pinned versions are in `.mise.toml`.

```bash
# Install mise (one-time)
curl https://mise.run | sh
echo 'eval "$(~/.local/bin/mise activate zsh)"' >> ~/.zshrc
source ~/.zshrc

# Install all tools
mise install

# Verify
mise current
# python  3.12.12
# node    24.11.0
# bun     1.1.24
# rust    1.85.1
```

## Python Workspace (uv)

This repo uses a root uv workspace to manage all Python projects. The
`research/monet-nitrogen` project is intentionally excluded because its
Windows-only extras pull `vgamepad`, which fails to build on macOS. If
you need Monet-NitroGen, sync it separately on a supported OS:
`uv sync --project research/monet-nitrogen --extra windows`.

```bash
# Sync all workspace members (may be large)
uv sync

# Sync just one project + extras
uv sync --project kernel --extra dev --extra fab

# Run a command in a specific project
uv run --project kernel cyntra status
uv run --project apps/origin/services/agents-api pytest -q
```

## Build & Development Commands

### Quick Tasks (via mise)

```bash
mise run dev              # Start desktop app in dev mode
mise run kernel           # Run Cyntra kernel once (Rust CLI)
mise run kernel-py        # Run Cyntra kernel once (Python)
mise run kernel-py-watch  # Run Cyntra kernel (Python) in watch mode
mise run test             # Run all tests
```

### Desktop App

```bash
cd apps/origin/client/desktop
bun install
bun run tauri dev          # Development
bun run tauri build        # Production build
```

### Cyntra Kernel (Rust)

The kernel is available as a single Rust binary (no Python required for core functionality):

```bash
cd crates && cargo build --release -p cyntra
./crates/target/release/cyntra run --once
./crates/target/release/cyntra run --watch
./crates/target/release/cyntra status
```

### Cyntra Kernel (Python)

The Python kernel is the primary implementation with full feature support:

```bash
uv sync --project kernel --extra dev

# Run kernel
uv run --project kernel cyntra run --once
uv run --project kernel cyntra run --watch
uv run --project kernel cyntra run --dry-run
```

### Testing & Quality

```bash
uv run --project kernel pytest -v                   # All tests
uv run --project kernel pytest tests/unit/ -v       # Unit tests only
uv run --project kernel pytest -k "test_name"       # Single test
uv run --project kernel mypy src/cyntra             # Type checking
uv run --project kernel ruff check .                # Linting
```

### Fab CLI Tools

```bash
fab-gate --config fab/gates/car_realism_v001.yaml --asset <path.glb> --output <dir>
fab-render --asset <path.blend> --lookdev fab/lookdev/scenes/car_lookdev_v001.blend
fab-godot --asset <path.glb> --output <dir>
fab-critics --config <critic-config> --renders <dir>
```

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  Desktop App (React + Tauri)                                     │
│  Projects, Terminals (PTY), Runs, Kernel Monitor, Viewer         │
└────────────────────────────┬─────────────────────────────────────┘
                             │
┌────────────────────────────▼─────────────────────────────────────┐
│  Cyntra Kernel                                                    │
│  Scheduler → Dispatcher → Runner → Verifier → State Update        │
│  Routes via .cyntra/config.yaml | Ralph circuit breaker           │
└────────────────────────────┬─────────────────────────────────────┘
                             │ spawn workcells (git worktrees)
┌────────────────────────────▼─────────────────────────────────────┐
│  Workcell Pool (isolated execution environments)                  │
│  Local: git worktrees | Cloud: E2B VMs (~150ms startup)           │
│  ┌─────────┐ ┌─────────┐ ┌──────────┐ ┌─────────┐              │
│  │ Claude  │ │ Codex   │ │ OpenCode │ │ Crush   │              │
│  │ Opus4.6 │ │ GPT-5.3 │ │ GPT-nano │ │ Multi   │              │
│  └─────────┘ └─────────┘ └──────────┘ └─────────┘              │
└────────────────────────────┬─────────────────────────────────────┘
                             │ PatchProof
┌────────────────────────────▼─────────────────────────────────────┐
│  Quality Gates: ruff lint → mypy typecheck → pytest tests         │
│  + fab gates (realism, godot, playability) for 3D assets          │
└────────────────────────────┬─────────────────────────────────────┘
                             │
┌────────────────────────────▼─────────────────────────────────────┐
│  Sleeptime: pattern distillation → memory consolidation           │
│  Dynamics: state transitions → potential landscape                 │
│  Evolution: genome mutation → Pareto frontier                     │
└──────────────────────────────────────────────────────────────────┘
```

## Project Structure

```
kernel/                           # Python orchestrator (primary, ~15K lines)
  src/cyntra/
    core/                         # Core loop
      scheduler/                  # Priority scheduling, critical path, lane packing
      dispatcher/                 # Task routing, workcell creation, adapter selection
      runner/                     # Main kernel runner loop (KernelRunner)
      verifier/                   # Quality gate execution, speculate+vote selection
      adapters/                   # Toolchain integrations
        base.py                   # ToolchainAdapter ABC, PatchProof, CostEstimate
        claude.py                 # Claude Code CLI adapter
        codex.py                  # Codex CLI adapter
        opencode.py               # OpenCode CLI adapter
        crush.py                  # Multi-provider fallback adapter
      gates/                      # Gate registry, runners, canary, flaky detection
      providers/                  # Execution environment providers
        local/                    # Local git worktrees
        e2b/                      # E2B cloud VMs (provider.py, auth.py)
      state/                      # Beads graph state management (issues.jsonl)
      workcell/                   # Workcell lifecycle (create/execute/cleanup)
      ralph.py                    # Circuit breaker + rate limiter + session mgmt
      escalation.py               # Manual/auto escalation to human
      routing.py                  # Toolchain routing rules
    infra/                        # Infrastructure
      cli/main.py                 # Click CLI (cyntra command, 8K+ lines)
      api/                        # FastAPI HTTP server
      mcp/server.py               # MCP server for Claude Code integration
    domain/                       # Domain logic
      skills/                     # Skill registry (50+ skills)
        sleeptime/                # Self-improvement pipeline skills
        evolution/                # Prompt evolution skills
        dynamics/                 # State transition skills
        development/              # Dev workflow skills
        fab/                      # 3D asset pipeline skills
      dynamics/                   # Markov state dynamics
      evolution/                  # Prompt genome evolution
    cognition/
      sleeptime/                  # Background consolidation orchestrator
    trust/                        # Attestation and proof bundles
  scripts/
    validate_e2b_auth.py          # E2B auth injection validation
    generate_quality_gates_doc.py # Gate documentation generator
    generate_cyntra_beads.py      # Beads issue generator

apps/origin/client/desktop/       # Tauri desktop app (React + Rust)
apps/origin/services/agents-api/  # FastAPI backend for agents
apps/backbay/                     # Backbay marketplace apps
packages/agents/                  # Agents SDK integration
packages/commons-py/              # Shared Python utilities
fab/                              # Asset pipeline configs
  gates/                          # YAML quality gate configs
  lookdev/                        # Blender scenes and camera rigs
  library/godot/                  # Godot 4 template + contract
docs/                             # Specifications and roadmap
  roadmap/                        # Kernel autonomy roadmap + tracking
crates/                           # Rust crates (parallel kernel binary)

.cyntra/                          # Kernel runtime state
  config.yaml                     # Main configuration
  archives/                       # Archived workcell logs
  dynamics/                       # Dynamics state (transitions DB)
  logs/                           # Kernel logs
  memory/                         # Shared memory blocks
  ralph/                          # Ralph autonomous agent state
  state/                          # State snapshots

.beads/                           # Work graph (single source of truth)
  issues.jsonl                    # All issues (43 total, 12 ready)
  deps.jsonl                      # Issue dependencies
```

## Multi-Surface Orchestration

The kernel can be operated from multiple AI surfaces.

### HTTP API

```bash
# Install API extra
uv sync --project kernel --extra api

# Generate API key
uv run --project kernel cyntra keys generate claude-code

# Start server
uv run --project kernel cyntra api --port 8080
# Docs at http://localhost:8080/docs
```

### MCP Tools (Claude Code)

Configured in `.mcp.json`. The Cyntra MCP server exposes kernel operations as tools:

```json
{
  "mcpServers": {
    "cyntra": {
      "command": "python",
      "args": ["-m", "cyntra.infra.mcp.server"],
      "env": {
        "CYNTRA_CONFIG": ".cyntra/config.yaml",
        "PYTHONPATH": "kernel/src"
      }
    }
  }
}
```

### ChatGPT Integration

Import `kernel/src/cyntra/infra/api/openapi/chatgpt_actions.json` as Custom GPT Actions.

### Codex CLI Integration

MCP config for Codex is at `.codex/mcp.json`.

### Toolchain Selection

| Toolchain | CLI | Model | Best For | Cost |
|-----------|-----|-------|----------|------|
| codex | `codex` | GPT-5.3-Codex | Complex architecture, deep reasoning (xhigh) | Subscription |
| claude | `claude` | Claude Opus 4.6 | Large projects, first-pass implementations | Subscription |
| opencode | `opencode` | GPT-5-nano | Simple tasks, cost-effective | Subscription |
| crush | multi | Multi-provider | Fallback with retries | Varies |

## CLI Reference

```
cyntra --help              # All commands
cyntra run --help          # Kernel execution options
cyntra status              # Current state
cyntra workcells           # Active workcells
cyntra history             # Run history
cyntra stats               # Cost/success/timing analytics
cyntra inspect             # Module/skill/subsystem inspection
cyntra skills ls           # List available skills
cyntra escalate            # Manual issue escalation
cyntra cleanup             # Remove stale workcells
cyntra trust               # Trust/attestation utilities
cyntra api                 # Start HTTP API server
cyntra keys                # Manage API keys
cyntra init                # Initialize Cyntra in a repo
```

## Environment Variables

| Variable | Purpose | Required |
|----------|---------|----------|
| `CLAUDE_CODE_OAUTH_TOKEN` | Claude subscription OAuth (E2B only) | E2B sandboxes |
| `E2B_API_KEY` | E2B cloud sandbox API key | E2B sandboxes |
| `CYNTRA_CONFIG` | Override config file path | No |
| `CYNTRA_REPO_ROOT` | Override repo root detection | No |

For local execution, no environment variables are needed - CLIs authenticate via their own credential stores (macOS Keychain for Claude, `~/.codex/auth.json` for Codex).

## Conventions

- Run outputs go to `.cyntra/runs/<run_id>/`
- Workcells are created at `.cyntra/workcells/wc-<issue_id>-<timestamp>/`
- Archived workcell logs go to `.cyntra/archives/`
- Beads is the single source of truth - never modify issue state outside of Beads
- Blender rendering is CPU-only with fixed seeds for determinism
- All adapters invoke CLIs as subprocesses, not direct API calls

DISTILLED_AESTHETICS_PROMPT = """
<frontend_aesthetics>
You tend to converge toward generic, "on distribution" outputs. In frontend design, this creates what users call the "AI slop" aesthetic. Avoid this: make creative, distinctive frontends that surprise and delight. Focus on:

Typography: Choose fonts that are beautiful, unique, and interesting. Avoid generic fonts like Arial and Inter; opt instead for distinctive choices that elevate the frontend's aesthetics.

Color & Theme: Commit to a cohesive aesthetic. Use CSS variables for consistency. Dominant colors with sharp accents outperform timid, evenly-distributed palettes. Draw from IDE themes and cultural aesthetics for inspiration.

Motion: Use animations for effects and micro-interactions. Prioritize CSS-only solutions for HTML. Use Motion library for React when available. Focus on high-impact moments: one well-orchestrated page load with staggered reveals (animation-delay) creates more delight than scattered micro-interactions.

Backgrounds: Create atmosphere and depth rather than defaulting to solid colors. Layer CSS gradients, use geometric patterns, or add contextual effects that match the overall aesthetic.

Avoid generic AI-generated aesthetics:

- Overused font families (Inter, Roboto, Arial, system fonts)
- Clichéd color schemes (particularly purple gradients on white backgrounds)
- Predictable layouts and component patterns
- Cookie-cutter design that lacks context-specific character

Interpret creatively and make unexpected choices that feel genuinely designed for the context. Vary between light and dark themes, different fonts, different aesthetics. You still tend to converge on common choices (Space Grotesk, for example) across generations. Avoid this: it is critical that you think outside the box!
</frontend_aesthetics>
"""
