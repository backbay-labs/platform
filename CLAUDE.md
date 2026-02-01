# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Cyntra is a monorepo combining:

- **Cyntra Kernel**: Python orchestrator that schedules tasks from Beads (work graph) to isolated Workcells (git worktree sandboxes) running various LLM toolchains
- **Desktop App**: Tauri + React app ("Mission Control") for terminals, runs, and kernel monitoring
- **Fab System**: Deterministic 3D asset pipeline with multi-signal quality gates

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
mise run dev             # Start desktop app in dev mode (Origin desktop)
mise run kernel          # Run Cyntra kernel once (Rust CLI)
mise run kernel-py        # Run Cyntra kernel once (Python)
mise run kernel-py-watch  # Run Cyntra kernel (Python) in watch mode
mise run test            # Run all tests
mise run godot-qa # Run Godot headless QA tests + script validation
mise run backbay-qa # Run Backbay Imperium Godot QA tests + script validation
mise run psn-issue-factory-dry # Run PSN canary + preview repair issues
mise run psn-issue-factory     # Run PSN canary + mint repair issues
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
# Build the Rust kernel CLI
cd crates && cargo build --release -p cyntra

# Run kernel (Rust binary)
./crates/target/release/cyntra run --once   # Single pass
./crates/target/release/cyntra run --watch  # Continuous
./crates/target/release/cyntra status       # Fast status check
./crates/target/release/cyntra workcell ls  # List workcells
```

### Cyntra Kernel (Python - for fab/ML features)

Some features require Python (fab critics with CLIP/torch, prompt evolution):

```bash
uv sync --project kernel --extra dev
uv sync --project kernel --extra dev --extra fab

# Run kernel (Python)
uv run --project kernel cyntra run --once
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

### Fab Pipeline Documentation

- **Marker Contract**: `docs/fab-godot-marker-contract.md` (canonical) and `fab/library/godot/CONTRACT.md` (short summary)
- **Gate Configs**: YAML files in `fab/gates/` define quality thresholds
- **World Configs**: YAML files in `fab/worlds/*/world.yaml` define pipeline stages

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Desktop App (React + Tauri)                                │
│  Projects, Terminals (PTY), Runs, Kernel Monitor, Viewer    │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Cyntra Kernel (Scheduler → Dispatcher → Verifier)          │
│  Routes tasks via .cyntra/config.yaml rules                 │
└────────────────────────────┬────────────────────────────────┘
                             │ spawn workcells
┌────────────────────────────▼────────────────────────────────┐
│  Workcell Pool (isolated git worktrees)                     │
│  Codex (gpt-5.2) | Claude (opus) | OpenCode | Crush         │
└────────────────────────────┬────────────────────────────────┘
                             │ Patch + Proof
┌────────────────────────────▼────────────────────────────────┐
│  Quality Gates: pytest, mypy, ruff                          │
└─────────────────────────────────────────────────────────────┘

Fab Pipeline: Generate → Render (Blender) → Critics → Verdict → Repair loop
```

## Key Concepts

- **Beads**: Work graph stored in `.beads/issues.jsonl` - single source of truth for all issues/tasks
- **Workcells**: Isolated git worktrees where LLM agents execute tasks
- **Speculate+Vote**: High-risk tasks run multiple agents in parallel; best passing result wins
- **Gates**: Quality checks that must pass before patches are accepted
- **Routing**: Tasks are routed to toolchains based on risk/size/tags (see `.cyntra/config.yaml`)

## Project Structure

```
apps/origin/client/desktop/    # Tauri desktop app (React frontend, Rust backend)
apps/origin/services/agents-api/  # FastAPI backend for agents
kernel/                         # Python orchestrator
  src/cyntra/
    core/                       # scheduler, dispatcher, runner, verifier
    infra/                      # CLI, API server, MCP server, storage
    domain/                     # skills, fab, dynamics, evolution
packages/agents/                # Agents SDK integration + persona logic
packages/commons-py/            # Shared Python utilities and config
fab/                            # Asset pipeline
  gates/                  # YAML quality gate configs
  lookdev/                # Blender scenes and camera rigs
  library/godot/          # Godot 4 template + contract
  projects/outora-library/ # 3D asset library + viewer
docs/                     # Specifications
```

## Configuration

- `.cyntra/config.yaml`: Kernel configuration (toolchain routing, gates, speculation)
- `dk_tool_hint` on issues forces a specific toolchain (codex/claude/opencode/crush)
- `dk_risk` and `dk_size` labels affect routing decisions

## Conventions

- Run outputs go to `.cyntra/runs/<run_id>/`
- Viewer assets symlinked to `fab/projects/outora-library/viewer/assets/`
- Blender rendering is CPU-only with fixed seeds for determinism

## Multi-Surface Orchestration

Cyntra kernel can be orchestrated from multiple AI surfaces (Claude Code, ChatGPT, Codex CLI).

### HTTP API

Start the API server for external access:

```bash
# Generate API key
uv run --project kernel --extra api cyntra keys generate claude-code

# Start server
uv run --project kernel --extra api cyntra api --port 8080

# Docs at http://localhost:8080/docs
```

### MCP Tools (Claude Code)

The MCP server is configured in `.mcp.json` and runs the Cyntra MCP server
from `kernel/src/cyntra/infra/mcp/server.py`. Tool discovery is dynamic.

### Skills

Skill definitions live in `.claude/skills/`. See `AGENTS.md` for the
current list and usage guidance.

### BAIA Living Sigil Network Skills

Execute BAIA implementation phases in parallel workstreams:

| Command | Description |
|---------|-------------|
| `/baia-parallel-executor` | Launch all phases in parallel |
| `/baia-phase1-epoch` | Phase 1: Epoch Engine, UI theming, atmosphere |
| `/baia-phase2-resonance` | Phase 2: Resonance - Registry, sync, rituals |
| `/baia-phase3-manifest` | Phase 3: Manifestation - 3D, sound, crystallization |
| `/baia-phase4-game` | Phase 4: Game Integration - abilities, familiars |
| `/baia-phase4-fixes` | Post-phase fixes / stabilization |

Each phase runs in an isolated git worktree and uses subagent-driven development for rapid parallel execution. See `.claude/skills/baia-*/skill.md` for detailed task breakdowns.

### Aegis Net Verification Market Skills

Execute Aegis Net implementation phases in parallel workstreams:

| Command | Description |
|---------|-------------|
| `/aegis-parallel-executor` | Launch all phases in parallel |
| `/aegis-phase1-substrate` | Phase 1: Evidence Substrate - Benchmark corpus, verifier harness |
| `/aegis-phase2-market` | Phase 2: Verification Market - DA layer, task protocol, challengers |
| `/aegis-phase3-capital` | Phase 3: Capitalization - Loss curves, underwriting, governance |
| `/aegis-phase3-fixes` | Post-phase fixes / stabilization |

Each phase runs in an isolated git worktree. See `.claude/skills/aegis-*/skill.md` for detailed task breakdowns.

**Phase Dependencies:**
- Phase 1 must complete (external party can reproduce verification) before Phase 2
- Phase 2 must complete (challenger participation, rubber-stamp detection) before Phase 3
- Phase 3 exit: allocator can underwrite with measured metrics

### ChatGPT Integration

Import `kernel/src/cyntra/infra/api/openapi/chatgpt_actions.json` as Custom GPT Actions.

### Codex CLI Integration

MCP config for Codex is at `.codex/mcp.json`.

### Toolchain Selection

| Toolchain | Model | Best For |
|-----------|-------|----------|
| codex | GPT-5.2 | Complex architecture, deep reasoning |
| claude | Claude Opus | General purpose, fast execution |
| opencode | GPT-5-nano | Simple tasks, cost-effective |
| crush | Multi-provider | Fallback with retries |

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
