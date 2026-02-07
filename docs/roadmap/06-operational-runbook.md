# Operational Runbook: Running the Cyntra Kernel

**Date:** 2026-02-06
**Status:** Active
**Companion to:** [00-kernel-autonomy-overview.md](00-kernel-autonomy-overview.md)

---

## Prerequisites

### Required Software

| Tool | Version | Install |
|---|---|---|
| Python | >=3.11 | `mise install python` or system package manager |
| uv | latest | `curl -LsSf https://astral.sh/uv/install.sh \| sh` |
| git | >=2.30 | System package manager |
| At least one toolchain CLI | -- | See Toolchain CLIs below |

### Python Environment

```bash
# Core kernel (scheduling, dispatch, verification)
uv sync --project kernel

# Dev dependencies (pytest, mypy, ruff) - recommended for all use
uv sync --project kernel --extra dev

# API server dependencies
uv sync --project kernel --extra api

# Fab/ML features (CLIP, torch - large download)
uv sync --project kernel --extra fab
```

### Required API Keys

Set at least one toolchain API key. The kernel routes beads to whichever
adapters have valid credentials.

| Variable | Required For | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude adapter | Required for `claude-code` subprocess |
| `OPENAI_API_KEY` | Codex adapter | Required for `codex` subprocess |
| `E2B_API_KEY` | Cloud sandboxes | Only if `workcell_provider: "e2b"` |

Set them in your shell profile or pass inline:

```bash
export ANTHROPIC_API_KEY="sk-ant-..."
export OPENAI_API_KEY="sk-..."
```

### Toolchain CLIs

The kernel invokes toolchain CLIs as subprocesses. At least one must be
installed and on `$PATH`:

| Toolchain | CLI Binary | Install |
|---|---|---|
| Claude | `claude-code` | `npm install -g @anthropic-ai/claude-code` |
| Codex | `codex` | Installed via OpenAI |
| OpenCode | `opencode` | Installed separately |
| Crush | varies | Multi-provider fallback; uses whichever CLIs are available |

Verify availability:

```bash
which claude-code codex opencode crush 2>/dev/null
```

---

## Quick Fixes Before First Run

Two known issues must be addressed before the kernel runs cleanly.

### 1. Fix `.mcp.json` module path

The MCP server configuration points to a non-existent module:

**File:** `/platform/.mcp.json`, line 12

```diff
- "args": ["-m", "cyntra.mcp.server"],
+ "args": ["-m", "cyntra.infra.mcp.server"],
```

This only matters if you use the MCP server (Claude Code integration).
The kernel CLI itself is unaffected.

### 2. Install `mcp` package if using MCP server

The `mcp` package is not declared in `kernel/pyproject.toml` dependencies.
If you plan to use the MCP server:

```bash
pip install mcp
```

---

## Running the Kernel

### Single Pass (`--once`)

```bash
uv run --project kernel cyntra run --once
```

Executes one scheduling cycle: loads beads, computes the ready set, dispatches
work, verifies, writes back. Exits after completion.

What happens step by step:

1. Scheduler reads `.beads/issues.jsonl`
2. Filters for `status: ready`, not blocked, under max concurrent limit
3. Routes the highest-priority bead to a toolchain (based on risk/size/tags)
4. Creates a git worktree (workcell)
5. Invokes the toolchain CLI as a subprocess
6. Runs quality gates (ruff, mypy, pytest)
7. On **pass**: merges patch to main, marks bead `done`
8. On **fail**: enters repair loop (retry with gate feedback, next-steps, memory-informed retry)
9. On **exhaust**: escalates bead, marks as `needs-human`
10. Cleans up the workcell and exits

### Watch Mode (`--watch`, Continuous)

```bash
uv run --project kernel cyntra run --watch
```

Runs continuously with a ~5-second cycle interval:

- Schedules and dispatches beads as they become ready
- Respects `max_concurrent_workcells` (default: 3) from config
- Runs sleeptime consolidation during idle periods
- Executes sentinel agents (bead gardener, doc sync) between cycles
- Graceful shutdown on `Ctrl-C`

### Dry Run (`--dry-run`, Preview)

```bash
uv run --project kernel cyntra run --once --dry-run
```

Computes the schedule but does not dispatch. Shows what would be executed,
which toolchain would be selected, and why. Use this to verify routing
decisions before committing to a real run.

### Status Check

```bash
uv run --project kernel cyntra status
```

Lightweight check of kernel state: running workcells, bead counts by status,
config summary, Ralph circuit breaker state.

### Target a Specific Bead

```bash
uv run --project kernel cyntra run --once --issue smoke-kernel-cold-start
```

### Speculate Mode

Force parallel execution with multiple toolchains (speculate+vote):

```bash
uv run --project kernel cyntra run --once --issue <id> --speculate
```

Runs the bead on multiple toolchains simultaneously and picks the best
passing result based on weighted scoring.

---

## Configuration Reference

### `.cyntra/config.yaml`

This is the primary configuration file. All settings have sensible defaults.

```yaml
# --- Provider ---
# Where workcells execute: "local" (git worktrees) or "e2b" (cloud VMs)
workcell_provider: "local"

# --- Concurrency ---
max_concurrent_workcells: 3       # Max parallel workcells
max_concurrent_tokens: 100000     # Token budget across all active workcells

# --- Toolchain Priority ---
# Tried in order when no dk_tool_hint is set on the bead
toolchain_priority:
  - claude
  - codex
  - opencode
  - crush

# --- Quality Gates ---
quality_gates:
  lint_command: "cd kernel && ruff check src"
  typecheck_command: "cd kernel && mypy src/cyntra"
  test_command: "cd kernel && pytest -q"
  timeout_seconds: 900              # 15 minutes per gate run

# --- Speculation ---
# High-risk beads run on multiple toolchains in parallel
speculation:
  enabled: true
  default_parallelism: 2            # Concurrent toolchains per speculate run
  vote_threshold: 0.7               # Min weighted score to accept a result

# --- E2B (Cloud Sandboxes) ---
e2b:
  template: "base"                  # E2B template ID
  timeout: 1800                     # 30 minutes per workcell
```

### Issue Routing

The kernel routes beads to toolchains using three signals:

| Signal | Source | Effect |
|---|---|---|
| `dk_tool_hint` | Bead label | **Forces** a specific toolchain (overrides all routing) |
| `dk_risk` | Bead label | High-risk beads trigger speculation (parallel execution) |
| `dk_size` | Bead label | Affects timeout and token budget allocation |
| Tags | Bead tags | `e2b`, `cloud`, `dk_provider:e2b` route to E2B provider |

Example bead with routing hints in `.beads/issues.jsonl`:

```json
{"id": "bead-042", "title": "Fix login timeout", "status": "ready", "labels": ["dk_tool_hint:claude", "dk_risk:medium", "dk_size:small"]}
```

### Override Routing Per-Bead

Add `dk_tool_hint` to a bead in `.beads/issues.jsonl`:

```json
{"id": "my-task", "dk_tool_hint": "claude", ...}
```

Valid values: `codex`, `claude`, `opencode`, `crush`.

### Local Config Override

Create `.cyntra/config.local.yaml` (gitignored) for machine-specific
settings. Values merge on top of `config.yaml`.

---

## API Server

The kernel exposes an HTTP API for external integrations (Claude Code MCP,
ChatGPT Actions, Codex CLI, dashboards).

### Setup

```bash
# Install API dependencies
uv sync --project kernel --extra api

# Generate an API key
uv run --project kernel --extra api cyntra keys generate claude-code
# Output: API key and its SHA-256 hash stored in .cyntra/api_keys.json
```

### Start the Server

```bash
uv run --project kernel --extra api cyntra api --port 8080
```

API docs available at `http://localhost:8080/docs`.

### Routes

| Route | Auth | Description |
|---|---|---|
| `GET /status` | Public | Kernel status and health check |
| `GET /issues` | Bearer token | List beads with filtering |
| `POST /dispatch` | Bearer token | Manually dispatch a bead |
| `GET /runs` | Bearer token | List run history |
| `GET /gates` | Bearer token | Gate results and statistics |
| `GET /events` | Bearer token | Event stream (SSE) |

### Authentication

All authenticated routes require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <your-api-key>
```

Keys are SHA-256 hashed and stored in `.cyntra/api_keys.json`. Generate new
keys with `cyntra keys generate <name>`.

---

## Ralph Circuit Breaker

Ralph is the cost-control and stagnation-detection subsystem. It monitors
all workcell activity and can halt execution.

### What Ralph Checks

- API rate limits for the target toolchain
- Consecutive failure count (trips after configurable threshold)
- Cumulative cost across the current session
- Per-bead retry budget

### Configuration

```yaml
# In .cyntra/config.yaml under 'ralph' key
ralph:
  enabled: true
  circuit_breaker:
    no_progress_threshold: 3       # Trips after N cycles with no progress
    same_error_threshold: 5        # Trips if same error repeats N times
    recovery_timeout_seconds: 300  # Wait before retrying after trip
  rate_limiter:
    max_calls_per_hour: 100        # API call budget
    max_tokens_per_hour: 500000    # Token budget
  session:
    expiration_seconds: 86400      # 24h session lifetime
    idle_timeout_seconds: 3600     # 1h idle timeout
  completion:
    confidence_threshold: 0.7      # Min confidence to accept completion
    auto_exit_on_done: true        # Auto-stop when all beads done
```

### Circuit Breaker States

```
CLOSED (normal) --[threshold exceeded]--> OPEN (halted)
                                            |
                              [recovery_timeout elapsed]
                                            |
                                       HALF_OPEN (testing)
                                            |
                           [success] --> CLOSED
                           [failure] --> OPEN
```

When Ralph trips:

- All active workcells complete their current step but no new ones start
- The kernel logs the trip reason and enters recovery wait
- After `recovery_timeout_seconds`, it tries one workcell (half-open)
- If that succeeds, normal operation resumes

### Ralph State Location

State files are stored in `.cyntra/ralph/`. To inspect or manually reset:

```bash
# Inspect state
cat .cyntra/ralph/state.json

# Reset (removes all circuit breaker state)
rm -rf .cyntra/ralph/
```

---

## Monitoring and Observability

### Quick Status Check

```bash
uv run --project kernel cyntra status
# Verbose with workcell details:
uv run --project kernel cyntra status -v
```

Shows: bead counts by status, active workcells, config summary, Ralph state.

### Run Outputs

Every kernel run produces artifacts in `.cyntra/runs/<run_id>/`:

```
.cyntra/runs/<run_id>/
  manifest.json        # Run metadata: bead, toolchain, timing, outcome
  proof.json           # Verification proof: gate results, patch stats
  telemetry.jsonl      # Timestamped event log (dispatch, gate, merge, etc.)
  logs/                # Raw subprocess output from toolchain CLI
```

Use these for debugging failed runs, auditing outcomes, and feeding the
self-improvement loop.

### Workcell Management

```bash
# List active workcells
uv run --project kernel cyntra workcell ls

# Cleanup old workcells (removes worktrees older than N days)
uv run --project kernel cyntra workcell cleanup --older-than 7
```

---

## Troubleshooting

### "No ready issues found"

**Symptoms:** Kernel completes a cycle without dispatching anything.

**Checklist:**

1. Check `.beads/issues.jsonl` has issues with status `open` or `ready`:
   ```bash
   wc -l .beads/issues.jsonl
   grep -c '"ready"' .beads/issues.jsonl
   ```
2. Check blocking dependencies are resolved (`.beads/deps.jsonl`)
3. Check issues are not escalated or at max retry attempts
4. Run `cyntra status` for a summary

### "No adapters available"

**Symptoms:** Kernel finds ready beads but cannot dispatch them.

**Checklist:**

1. Ensure at least one CLI tool is installed and on PATH:
   ```bash
   which claude-code codex opencode crush
   ```
2. Set the corresponding API key environment variable:
   ```bash
   echo $ANTHROPIC_API_KEY | head -c 10
   echo $OPENAI_API_KEY | head -c 10
   ```
3. Check `.cyntra/config.yaml` `toolchain_priority` -- the kernel tries
   adapters in the listed order and skips any that are not available
4. If a bead has `dk_tool_hint: codex` but Codex is not installed, that
   bead will fail to dispatch. Remove the hint or install the toolchain.

### "Ralph blocked dispatch"

**Symptoms:** Kernel logs a Ralph circuit breaker message and skips dispatch.

**Checklist:**

1. Check `.cyntra/ralph/` for circuit breaker state files
2. Look for consecutive failure count -- too many failures in a row trips Ralph
3. Check if cost limits have been exceeded
4. Reset Ralph state if needed:
   ```bash
   cat .cyntra/ralph/state.json   # Inspect
   rm -rf .cyntra/ralph/          # Reset
   ```
5. Adjust Ralph thresholds in `.cyntra/config.yaml` if limits are too
   aggressive for your workload

### "Workcell creation failed"

**Symptoms:** Dispatch starts but fails when creating the git worktree.

**Checklist:**

1. Check git status is clean enough for worktree creation:
   ```bash
   git status
   ```
2. Check for orphaned workcells from previous crashes:
   ```bash
   git worktree list
   uv run --project kernel cyntra workcell ls
   ```
3. Clean up orphaned workcells:
   ```bash
   uv run --project kernel cyntra workcell cleanup --older-than 0
   git worktree prune
   ```
4. Check disk space:
   ```bash
   df -h .
   ```

### Import Errors

**Symptom:** `ModuleNotFoundError: No module named 'cyntra'`

```bash
# Ensure dependencies are synced
uv sync --project kernel --extra dev
```

**Note on specific packages:**

- `e2b` is a core dependency (always installed with kernel sync)
- `mcp` package is NOT in the declared dependencies. If you get
  `ModuleNotFoundError: No module named 'mcp'`, install it manually:
  ```bash
  pip install mcp
  ```

### OpenCode Adapter Regex Bug

The OpenCode adapter has a double-escaped regex in `_parse_diff_stats` that
never matches. Diff statistics are always empty for OpenCode runs. The adapter
still functions -- it just reports zero diff stats.

**Location:** `kernel/src/cyntra/core/adapters/opencode.py`, `_parse_diff_stats`

**Workaround:** Use Claude or Codex adapter for runs where diff stats matter.

### E2B Cloud Sandboxes Not Working

E2B is architecturally wired but has 4 known bugs preventing end-to-end
execution. See [03-e2b-cloud-sandboxes.md](03-e2b-cloud-sandboxes.md) for
details. Use `workcell_provider: "local"` until these are fixed.

### Quality Gates Fail

**Symptom:** Beads complete but patches are rejected by gates.

Check gate results:
```bash
uv run --project kernel cyntra history --issue <id>
```

Common causes:

- Lint failures (ruff): usually fixable by the repair loop
- Type check failures (mypy): may require multiple repair attempts
- Test failures (pytest): toolchain may have introduced a regression

The repair loop automatically retries with feedback from gate failures.
After max attempts, the bead escalates to `needs-human`.

### Merge Conflicts

Merge conflicts generate a new bead with `[MERGE CONFLICT]` prefix and
`merge-conflict` tag. Resolution: check out the workcell branch, resolve
conflicts manually, run gates, and mark the bead done.

---

## Typical Workflows

### First-Time Autonomous Run

```bash
# 1. Install and sync
uv sync --project kernel --extra dev

# 2. Set API key (at least one)
export ANTHROPIC_API_KEY="sk-ant-..."

# 3. Fix MCP path (if using MCP)
# Edit .mcp.json: cyntra.mcp.server -> cyntra.infra.mcp.server

# 4. Check what's ready
uv run --project kernel cyntra status

# 5. Preview what would run
uv run --project kernel cyntra run --once --dry-run

# 6. Single pass
uv run --project kernel cyntra run --once

# 7. Review output
uv run --project kernel cyntra history
```

### Continuous Autonomous Processing

```bash
# Start in watch mode
uv run --project kernel cyntra run --watch
# Ctrl-C to stop gracefully
```

### Add a New Bead

Append a JSON line to `.beads/issues.jsonl`:

```json
{"id": "my-new-task", "title": "Fix the widget", "body": "The widget crashes on null input. Add null check in widget.py:42.", "status": "ready", "labels": ["bugfix", "dk_risk:low", "dk_size:S"], "dk_tool_hint": "claude", "created_at": "2026-02-06T12:00:00Z"}
```

The kernel picks it up on the next poll cycle in `--watch` mode, or
process it immediately with `cyntra run --once`.

### Change Toolchain Routing

To route all beads through Claude instead of Codex:

```yaml
# .cyntra/config.yaml
toolchain_priority:
  - claude
  - codex
  - opencode
  - crush
```

To force a single bead to a specific toolchain, add `dk_tool_hint:<toolchain>`
to its labels in `.beads/issues.jsonl`.

### Enable/Disable Speculation

```yaml
# .cyntra/config.yaml
speculation:
  enabled: false   # Set to true for parallel multi-toolchain execution
```

When enabled, beads with `dk_risk: high` run on multiple toolchains in
parallel. The best passing result (by weighted score) wins.

### Start Multi-Surface Orchestration

```bash
# Generate API key
uv run --project kernel --extra api cyntra keys generate claude-code

# Start API server
uv run --project kernel --extra api cyntra api --port 8080

# Import ChatGPT actions from:
# kernel/src/cyntra/infra/api/openapi/chatgpt_actions.json

# MCP config for Codex CLI:
# .codex/mcp.json
```

---

## CLI Reference

### Core Commands

| Command | Description |
|---|---|
| `cyntra run --once` | Process one bead and exit |
| `cyntra run --watch` | Continuous processing mode |
| `cyntra run --once --issue <id>` | Process a specific bead |
| `cyntra run --once --speculate` | Force speculate+vote mode |
| `cyntra run --once --dry-run` | Preview without executing |
| `cyntra status` | Show kernel status (beads, workcells, config) |
| `cyntra status --json` | Machine-readable status output |
| `cyntra status -v` | Verbose status with workcell details |
| `cyntra workcell ls` | List active workcells |
| `cyntra workcell cleanup --older-than <days>` | Remove old workcells |
| `cyntra history` | Show run history |
| `cyntra history --issue <id>` | History for a specific bead |
| `cyntra stats --cost` | Token/cost breakdown |
| `cyntra stats --success-rate` | Per-toolchain success rates |
| `cyntra cleanup` | Clean up stale workcells |
| `cyntra escalate <issue> <reason>` | Manually escalate a bead |

### API Server Commands

| Command | Description |
|---|---|
| `cyntra api --port 8080` | Start HTTP API server |
| `cyntra keys generate <name>` | Generate an API key |
| `cyntra keys ls` | List API keys |
| `cyntra keys revoke <name>` | Revoke an API key |

### Skills and Inspection

| Command | Description |
|---|---|
| `cyntra skills ls` | List all registered skills |
| `cyntra skills validate` | Validate skill definitions |
| `cyntra skills run <skill>` | Execute a skill manually |
| `cyntra inspect` | Inspect kernel modules, skills, gates |

### Dynamics/Evolution Commands

| Command | Description |
|---|---|
| `cyntra dynamics ingest` | Ingest run telemetry into transition DB |
| `cyntra dynamics stats` | Show dynamics statistics |
| `cyntra evolve run` | Run one evolution generation |
| `cyntra evolve loop` | Continuous evolution loop |
| `cyntra evolve frontier` | Show Pareto frontier |
| `cyntra bench run` | Run benchmark suite |

---

## File Locations Reference

| Path | Description |
|---|---|
| `.cyntra/config.yaml` | Kernel configuration |
| `.cyntra/config.local.yaml` | Local overrides (gitignored) |
| `.cyntra/runs/` | Run output archives |
| `.cyntra/ralph/` | Ralph circuit breaker state |
| `.cyntra/api_keys.json` | Hashed API keys for the HTTP server |
| `.beads/issues.jsonl` | Work graph (beads) -- single source of truth |
| `.beads/deps.jsonl` | Bead dependency graph |
| `.mcp.json` | MCP server configuration (has known module path bug) |
| `kernel/src/cyntra/core/` | Core loop: scheduler, dispatcher, runner, verifier |
| `kernel/src/cyntra/core/adapters/` | Toolchain adapters (claude, codex, opencode, crush) |
| `kernel/src/cyntra/core/gates/` | Quality gate implementations and registry |
| `kernel/src/cyntra/core/providers/e2b/` | E2B cloud sandbox provider |
| `kernel/src/cyntra/core/state/` | Beads state management with optimistic locking |
| `kernel/src/cyntra/infra/mcp/server.py` | MCP server (correct module path) |
| `kernel/src/cyntra/infra/cli/main.py` | CLI entry point |

---

## Companion Documents

| Document | Description |
|---|---|
| [00-kernel-autonomy-overview.md](00-kernel-autonomy-overview.md) | 4-phase roadmap and executive summary |
| [01-architecture-status.md](01-architecture-status.md) | Current state of all kernel subsystems |
| [02-workcells-and-adapters.md](02-workcells-and-adapters.md) | Workcell lifecycle and toolchain adapter reference |
| [03-e2b-cloud-sandboxes.md](03-e2b-cloud-sandboxes.md) | E2B integration plan and bug details |
| [04-beads-and-quality-gates.md](04-beads-and-quality-gates.md) | Work graph and verification pipeline |
| [05-self-improvement-loop.md](05-self-improvement-loop.md) | Dynamics, evolution, and memory systems |
| [07-known-bugs-and-tech-debt.md](07-known-bugs-and-tech-debt.md) | All identified issues and technical debt |
