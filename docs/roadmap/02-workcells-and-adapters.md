# Workcells and Adapters Reference

> Cyntra Kernel internals -- 2026-02-06

This document is the authoritative reference for workcell lifecycle management
and the four primary toolchain adapters. All file paths are relative to the
platform repo root unless stated otherwise.

---

## Table of Contents

- [1. Workcell Lifecycle](#1-workcell-lifecycle)
  - [1.1 Creation](#11-creation)
  - [1.2 Templates](#12-templates)
  - [1.3 Cleanup and Archival](#13-cleanup-and-archival)
  - [1.4 Age-Based Cleanup](#14-age-based-cleanup)
  - [1.5 Listing and Introspection](#15-listing-and-introspection)
- [2. Toolchain Adapters](#2-toolchain-adapters)
  - [2.1 Adapter Comparison Table](#21-adapter-comparison-table)
  - [2.2 Base Adapter (ToolchainAdapter)](#22-base-adapter-toolchainadapter)
  - [2.3 Claude Adapter](#23-claude-adapter)
  - [2.4 Codex Adapter](#24-codex-adapter)
  - [2.5 OpenCode Adapter](#25-opencode-adapter)
  - [2.6 Crush Adapter](#26-crush-adapter)
  - [2.7 Specialized Adapters](#27-specialized-adapters)
- [3. PatchProof Schema](#3-patchproof-schema)
- [4. Prompt Construction](#4-prompt-construction)
- [5. Telemetry](#5-telemetry)
- [6. Aegis Integration](#6-aegis-integration)
- [7. Known Bugs and Technical Debt](#7-known-bugs-and-technical-debt)

---

## 1. Workcell Lifecycle

Workcells are isolated git worktrees that provide sandboxed execution
environments for LLM toolchains. Each workcell gets its own branch, its own
filesystem view of the repo, and its own logs directory. The kernel creates
workcells before dispatching work and cleans them up after success or failure.

### 1.1 Creation

**Source:** `kernel/src/cyntra/core/workcell/manager.py:53-196`

`WorkcellManager.create(issue_id, speculate_tag?, template?)` performs the
following steps:

1. **Name generation.** Builds a workcell name from the pattern
   `wc-{issue_id}-{timestamp}[-tag][-uuid]` where timestamp is
   `%Y%m%dT%H%M%SZ`. The speculate tag is slugified (lowercased, non-alnum
   replaced with `-`, capped at 24 chars). If the name or branch already
   exists, a 6-char UUID suffix is appended. Up to 6 retries are attempted
   before raising `RuntimeError`.

2. **Branch creation.** The corresponding branch name follows the pattern
   `wc/{issue_id}/{timestamp}[-tag][-uuid]`. The worktree is created via:
   ```
   git worktree add <workcell_path> -b <branch_name> main
   ```
   This branches from `main` at the current HEAD.

3. **Contamination prevention.** Three items are removed from the workcell to
   prevent the agent from interfering with kernel state:
   - `.beads/` -- the kernel owns the work graph
   - `.cyntra/` -- the kernel owns its own config
   - `.mise.toml` -- prevents mise trust prompts in the workcell

4. **Logs directory.** `logs/` is created inside the workcell for adapter
   stdout/stderr capture.

5. **Prompt sync.** Untracked prompt files from `prompts/` in the main working
   tree are copied into the workcell (`manager.py:427-457`). This ensures
   prompt genomes and frontier files are available even when they have not been
   committed.

6. **Template application.** If a template is specified (string ID or
   `WorkcellTemplate` object), it is resolved and applied. Built-in templates
   are checked first, then YAML files from `.cyntra/workcell-templates/`. If
   the template is not found, a warning is logged and the full checkout is
   used. Template application can include sparse checkout, symlinks, secret
   injection, and setup commands (see section 1.2).

7. **Marker file.** A `.workcell` JSON file is written to the workcell root
   containing:
   ```json
   {
     "id": "wc-ISSUE-20260206T120000Z",
     "issue_id": "ISSUE",
     "created": "20260206T120000Z",
     "parent_commit": "<sha>",
     "speculate_tag": null,
     "branch_name": "wc/ISSUE/20260206T120000Z",
     "template": null
   }
   ```

### 1.2 Templates

**Source:** `kernel/src/cyntra/core/workcell/templates.py`

Templates control what a workcell contains and how it is configured. Each
template is a `WorkcellTemplate` dataclass with the following fields:

| Field | Purpose |
|-------|---------|
| `id` | Unique template identifier |
| `description` | Human-readable description |
| `sparse_checkout` | Git sparse-checkout patterns (empty = full checkout) |
| `symlinks` | Read-only symlinks into the main repo (supports `${REPO_ROOT}`) |
| `exclude_patterns` | Patterns to exclude from the workcell |
| `secrets` | Secret injection config (source: env/vault/keychain/file) |
| `setup` | Shell commands to run after creation |
| `context` | Agent context injection (CLAUDE.md content, inject files) |
| `extends` | Parent template ID for inheritance |
| `tags` | Metadata tags |

**Built-in templates** (defined in `templates.py:419-561`):

| Template | Sparse Checkout | Secrets | Setup | Use Case |
|----------|----------------|---------|-------|----------|
| `full` | None (full repo) | ANTHROPIC_API_KEY, OPENAI_API_KEY | agent-browser install | Default for most tasks |
| `kernel-dev` | kernel/, crates/, docs/, .cyntra/, pyproject.toml, Cargo.toml | ANTHROPIC_API_KEY, OPENAI_API_KEY | pip install -e kernel/[dev], agent-browser | Kernel Python/Rust development |
| `fab-asset` | fab/, kernel/src/cyntra/fab/, docs/fab-*.md, .cyntra/ | ANTHROPIC_API_KEY, REPLICATE_API_TOKEN, RUNPOD_API_KEY | pip install -e kernel/[fab], agent-browser | 3D asset pipeline work |
| `app-desktop` | apps/desktop/, docs/desktop-*.md | None | bun install, agent-browser | Tauri desktop app |
| `app-backbay` | apps/backbay/, packages/, docs/backbay-*.md, kernel/canaries/ | ANTHROPIC_API_KEY | bun install, agent-browser | Backbay frontend |

**Template application** (`TemplateApplicator.apply_template`, `templates.py:358-408`):

1. Configure sparse checkout via `git sparse-checkout init --cone` + `git sparse-checkout set`
2. Create symlinks for read-only references
3. Load secrets from configured source (env vars, vault, keychain) and inject into process env (never written to disk)
4. Run setup commands (e.g., `pip install`, `bun install`)
5. Append template context to `CLAUDE.md` in the workcell

**Template suggestion** (`manager.py:387-425`): The `suggest_template()` method
heuristically picks a template based on task domain and tags:
- Tags containing `playtest`, `nitrogen`, `qa` -> `fab-playtest`
- Tags containing `bench`, `evolution`, `scenario` -> `bench-evolution`
- Tags containing `desktop`, `tauri`, `react`, `frontend` -> `app-desktop`
- Domain `fab` -> `fab-asset`
- Domain `code` with kernel-related tags -> `kernel-dev`
- Default -> `full`

**Template inheritance:** Templates can extend a parent via the `extends` field.
Child values override parent values; secrets and setup commands are merged.

### 1.3 Cleanup and Archival

**Source:** `manager.py:198-238, manager.py:335-385`

`WorkcellManager.cleanup(workcell_path, keep_logs=True)` performs:

1. **Log archival** (if `keep_logs=True`). Copies the following to
   `.cyntra/archives/<workcell_name>/`:
   - Entire `logs/` directory tree (recursively, preserving subdirectories like `logs/fab/`)
   - Core artifacts: `proof.json`, `manifest.json`, `telemetry.jsonl`,
     `rollout.json`, `strategy_profile.json`, `prompt.md`, `.workcell`
   - Render output directories: `renders/`, `output/`, `assets/`

2. **Worktree removal.** Runs `git worktree remove --force <path>`.

3. **Branch deletion.** Runs `git branch -D <branch_name>` (best effort;
   failures are logged as warnings).

### 1.4 Age-Based Cleanup

**Source:** `kernel/src/cyntra/core/workcell/cleanup.py:18-60`

`cleanup_workcells(config_path, remove_all?, older_than_days?, keep_logs?)`
iterates all active workcells and removes those matching the criteria:

- `remove_all=True`: removes everything
- `older_than_days=N`: removes workcells created more than N days ago
  (parsed from the `.workcell` marker's `created` field)

Returns the count of workcells removed.

### 1.5 Listing and Introspection

- `list_active()` (`manager.py:240-247`): Returns paths of all directories
  under `workcells_dir` that contain a `.workcell` marker file.
- `get_workcell_info(path)` (`manager.py:249-256`): Reads and parses the
  `.workcell` JSON marker.

---

## 2. Toolchain Adapters

All adapters inherit from `ToolchainAdapter` (ABC) and implement a common
interface. They invoke their respective CLI tools as subprocesses -- the kernel
does **not** call LLM APIs directly.

### 2.1 Adapter Comparison Table

| Adapter | File | CLI Command | Input Method | Default Model | MCP | Streaming | Lines |
|---------|------|-------------|--------------|---------------|-----|-----------|-------|
| **Claude** | `adapters/claude.py` | `claude --print @prompt.md --model opus --dangerously-skip-permissions` | File reference (`@prompt.md`) | `opus` | Yes | Yes | ~985 |
| **Codex** | `adapters/codex.py` | `codex exec - --sandbox workspace-write --full-auto --model gpt-5.2` | stdin pipe | `gpt-5.2` | Yes | Yes | ~779 |
| **OpenCode** | `adapters/opencode.py` | `opencode run --format json --file prompt.md --model <model>` | File attachment (`--file`) | Configurable | No | Yes | ~536 |
| **Crush** | `adapters/crush.py` | `crush -y run --quiet` | stdin pipe | `claude-sonnet-4-5-20250929` | Yes | Yes | ~630 |

### 2.2 Base Adapter (ToolchainAdapter)

**Source:** `kernel/src/cyntra/core/adapters/base.py:101-745`

The abstract base class defines the adapter protocol:

```python
class ToolchainAdapter(ABC):
    name: str
    supports_mcp: bool = False
    supports_streaming: bool = False

    @abstractmethod
    async def execute(self, manifest, workcell_path, timeout) -> PatchProof: ...
    @abstractmethod
    async def health_check(self) -> bool: ...
    @abstractmethod
    def estimate_cost(self, manifest) -> CostEstimate: ...
```

**Shared infrastructure provided by the base class:**

| Method | Location | Purpose |
|--------|----------|---------|
| `_build_prompt()` | `base.py:158-442` | Constructs the full prompt from manifest (issue description, acceptance criteria, forbidden paths, quality gates, strategy directives, memory context, prompt genomes) |
| `_build_env()` | `base.py:521-531` | Merges OS env with adapter-specific env vars and sets `CYNTRA_RUN_ID` / `CYNTRA_RUN_DIR` |
| `_format_policy_summary()` | `base.py:444-474` | Formats security policy (egress mode, allowed domains, forbidden paths) for prompt injection |
| `_resolve_run_id()` | `base.py:489-496` | Resolves run ID from manifest, workcell ID, or generates a random one |
| `_resolve_run_dir()` | `base.py:498-519` | Resolves run directory (`.cyntra/runs/<run_id>/`) |
| `_start_aegis_run()` / `_finalize_aegis_run()` | `base.py:573-693` | Aegis trust ledger integration (see section 6) |
| `_augment_metadata()` | `base.py:711-745` | Enriches proof metadata with run ID, security policy, ledger root |
| `_refresh_proof_metadata()` | `base.py:695-709` | Updates proof metadata after execution |

### 2.3 Claude Adapter

**Source:** `kernel/src/cyntra/core/adapters/claude.py` (~985 lines)

**Class:** `ClaudeAdapter(ToolchainAdapter)`

**Unique features:**
- **Topology integration** (`claude.py:88-285`): Can compile topology templates
  into Claude-native skills and copy them to the workcell's
  `.claude/skills/` directory. When a task matches a topology template, an
  orchestration hint is injected into the prompt suggesting the agent invoke
  the matching skill (e.g., `/<skill-name>`).
- **Ultrathink mode** (`claude.py:648-650`): Prepends `ultrathink\n\n` to the
  prompt unless disabled via config. Defaults to enabled.
- **Telemetry streaming** (`claude.py:652-696`): The async `execute()` path
  streams stdout/stderr line-by-line via `asyncio.create_subprocess_exec()`,
  emitting telemetry events for each line through `TelemetryWriter`.

**Command construction** (`claude.py:602-630`):
```
claude --print @<prompt_file> --model <model> [--output-format <fmt>]
       [--allowedTools <tools...>] --dangerously-skip-permissions [<extra_args>]
```

**Configuration options:**
| Key | Default | Description |
|-----|---------|-------------|
| `path` | `"claude"` | Path to Claude CLI executable |
| `model` | `"opus"` | Model alias or full ID |
| `ultrathink` / `extended_thinking` | `True` | Prepend ultrathink directive |
| `skip_permissions` | `True` | Use `--dangerously-skip-permissions` |
| `output_format` | None | `--output-format` value |
| `allowed_tools` | None | `--allowedTools` list |
| `enable_topology` | `True` | Enable topology skill compilation |
| `topologies_dir` | None | Override topology templates directory |
| `extra_args` | None | Additional CLI arguments |
| `env` | `{}` | Extra environment variables |

**Cost model** (`claude.py:565-600`): Per-1M-token pricing by model alias.
Opus: $45, Sonnet: $9, Haiku: $0.75.

**Output parsing** (`claude.py:705-784`):
- Scans stdout in reverse for the last valid JSON line
- Extracts confidence from JSON output (defaults: exit 0 -> 0.8, exit 1 -> 0.5, else -> 0.2)
- Collects git patch info via `_get_patch_info()`
- Status mapping: exit 0 = success, exit 1 = partial, else = failed

### 2.4 Codex Adapter

**Source:** `kernel/src/cyntra/core/adapters/codex.py` (~779 lines)

**Class:** `CodexAdapter(ToolchainAdapter)`

**Unique features:**
- **stdin input**: Prompt is piped via stdin (`subprocess.run(..., input=prompt)`)
  rather than file reference.
- **Sandbox modes** (`codex.py:67-78`): Supports `--sandbox workspace-write`
  (default) and `--dangerously-bypass-approvals-and-sandbox` for
  `danger-full-access` mode.
- **Reasoning effort** (`codex.py:402-411`): Automatically sets
  `model_reasoning_effort=xhigh` for gpt-5.x models unless overridden.
- **Sampling parameters** (`codex.py:416-422`): Supports `temperature` and
  `top_p` via `--config` flags.

**Command construction** (`codex.py:383-428`):
```
codex exec - --sandbox workspace-write --full-auto
    [--config model_reasoning_effort="xhigh"]
    --model gpt-5.2 [<extra_args>]
```

**Configuration options:**
| Key | Default | Description |
|-----|---------|-------------|
| `path` | `"codex"` | Path to Codex CLI executable |
| `model` | `"gpt-5.2"` | Model name |
| `sandbox` | `"workspace-write"` | Sandbox mode |
| `approval_mode` / `ask_for_approval` | `"full-auto"` / `"never"` | Approval behavior |
| `model_reasoning_effort` / `reasoning_effort` | None (auto for gpt-5.x) | Reasoning effort level |
| `extra_args` | None | Additional CLI arguments |
| `env` | `{}` | Extra environment variables |

**Cost model** (`codex.py:360-381`): Per-1M-token pricing. o3: $20, o3-mini: $5,
o1: $15, gpt-4o: $5, default: $10.

### 2.5 OpenCode Adapter

**Source:** `kernel/src/cyntra/core/adapters/opencode.py` (~536 lines)

**Class:** `OpenCodeAdapter(ToolchainAdapter)`

**Unique features:**
- **File attachment input**: Uses `--file prompt.md` rather than stdin.
- **JSON event stream**: Uses `--format json` for structured output parsing.
- **Agent selection**: Supports `--agent <agent>` for model routing.
- **No telemetry streaming**: Unlike Claude and Codex, the async path uses
  simple `process.communicate()` rather than line-by-line streaming.

**Command construction** (`opencode.py:263-286`):
```
opencode run --format json --file <prompt_file>
    "Execute the task described in prompt.md"
    [--model <model>] [--agent <agent>] [<extra_args>]
```

**Configuration options:**
| Key | Default | Description |
|-----|---------|-------------|
| `path` | `"opencode"` | Path to OpenCode CLI executable |
| `model` | `""` | Model string (provider/model format) |
| `agent` | `""` | Agent name for routing |
| `extra_args` | None | Additional CLI arguments |
| `env` | `{}` | Extra environment variables |

**Cost model** (`opencode.py:243-261`): Provider-specific pricing.
openai/gpt-5.2: $20, openai/gpt-5.2-pro: $30, default: $5.

### 2.6 Crush Adapter

**Source:** `kernel/src/cyntra/core/adapters/crush.py` (~630 lines)

**Class:** `CrushAdapter(ToolchainAdapter)`

**Unique features:**
- **Multi-provider**: Supports OpenAI, Anthropic, Bedrock, Vertex AI, local
  models (Ollama/LM Studio) via Crush's built-in provider routing.
- **stdin input**: Prompt is piped via stdin.
- **Yolo mode**: `-y` flag enables auto-approve for autonomous execution.
- **Quiet mode**: `--quiet` suppresses interactive TUI output.

**Command construction** (`crush.py:328-342`):
```
crush -y run --quiet [<extra_args>]
```

**Configuration options:**
| Key | Default | Description |
|-----|---------|-------------|
| `path` | `"crush"` | Path to Crush CLI executable |
| `model` | `"claude-sonnet-4-5-20250929"` | Model name |
| `provider` | `"anthropic"` | Provider name |
| `auto_approve` | `True` | Enable `-y` (yolo) mode |
| `extra_args` | None | Additional CLI arguments |
| `env` | `{}` | Extra environment variables |

**Cost model** (`crush.py:290-326`): Multi-provider pricing covering Anthropic,
OpenAI, and Deepseek models. Default: $9/1M tokens.

### 2.7 Specialized Adapters

The codebase also contains domain-specific adapters that are not part of the
core four but follow the same `ToolchainAdapter` interface:

- `BlenderAgentAdapter` -- Blender script execution and rendering
- `FabWorldAdapter` -- Fab pipeline world execution
- `ComfyUIAdapter` -- ComfyUI workflow execution
- `TestArchitectAdapter` -- Test generation and architecture
- `YoutuAgentAdapter` -- YouTube content agent
- `GenerativeArtAdapter` -- Generative art pipeline
- `OutoraLibraryAdapter` -- 3D asset library management

---

## 3. PatchProof Schema

**Source:** `kernel/src/cyntra/core/adapters/base.py:50-87`

`PatchProof` is the standardized output from every workcell execution. All
adapters return this dataclass, which is serialized to `proof.json` in the
workcell root.

```python
@dataclass
class PatchProof:
    schema_version: str           # "1.0.0"
    workcell_id: str              # e.g., "wc-ISSUE-20260206T120000Z"
    issue_id: str                 # e.g., "ISSUE-42"
    status: str                   # success | partial | failed | timeout | error
    patch: dict                   # Git patch details (see below)
    verification: dict            # Populated by Verifier after execution
    metadata: dict                # Toolchain info, timing, cost, Aegis ledger
    commands_executed: list[dict]  # CLI commands run with exit codes
    artifacts: dict | None        # Optional output artifacts
    confidence: float             # 0.0-1.0, adapter-estimated
    risk_classification: str      # low | medium | high | critical
    risk_factors: list[str]       # Why risk was classified as such
    beads_mutations: list[dict]   # Proposed bead state changes
    follow_ups: list[dict]        # Suggested follow-up tasks
    review: dict | None           # Optional review data
```

**Patch structure:**
```json
{
  "branch": "wc/ISSUE-42/20260206T120000Z",
  "base_commit": "<sha>",
  "head_commit": "<sha>",
  "diff_stats": {
    "files_changed": 5,
    "insertions": 120,
    "deletions": 30
  },
  "files_modified": ["kernel/src/cyntra/core/runner.py", "..."],
  "forbidden_path_violations": []
}
```

**Verification structure** (placeholder until Verifier populates it):
```json
{
  "gates": {},
  "all_passed": false,
  "blocking_failures": []
}
```

**Status semantics:**
| Status | Meaning | Default Confidence |
|--------|---------|-------------------|
| `success` | Exit code 0, changes present | 0.7-0.8 |
| `partial` | Exit code 1, some work done | 0.5 |
| `failed` | Non-zero exit, no useful changes | 0.2 |
| `timeout` | Execution exceeded time limit | 0.0 |
| `error` | Exception during execution | 0.0 |

### Patch Collection

All four adapters collect git patch info via their own `_get_patch_info()`
method (identical across all adapters):

1. `git merge-base main HEAD` -- find divergence point
2. `git rev-parse HEAD` -- current commit
3. `git diff --stat main...HEAD` -- summary statistics
4. `git diff --name-only main...HEAD` -- list of modified files
5. Forbidden path violation check against `issue.forbidden_paths`

### Risk Classification

All adapters implement `_classify_risk()` using the same logic:

- **critical**: any forbidden path violations
- **high**: files touching auth/security/password/secret/key/migration/schema/database/payment/billing patterns, OR total changes > 500 lines
- **medium**: total changes > 100 lines
- **low**: everything else

---

## 4. Prompt Construction

**Source:** `kernel/src/cyntra/core/adapters/base.py:158-442`

The base `_build_prompt()` method constructs a multi-section markdown prompt
from the task manifest. Sections are assembled in order:

1. **Title:** `# Task: <issue title>`
2. **Context:** Issue ID, workcell ID, branch, toolchain, model, tags
3. **Security Policy:** Egress mode, allowed domains, forbidden paths, tool restrictions
4. **Execution Guidelines:** Standard instructions (plan first, minimal changes, respect forbidden paths, run gates)
5. **Strategy Directive:** If strategy is enabled, injects rubric patterns from the prompt evolution system
6. **Learned Context:** Memory-informed warnings and successful patterns from previous executions, plus membox topics
7. **Description:** The full issue description
8. **Acceptance Criteria:** Bulleted list from the issue
9. **Forbidden Paths:** Explicit DO NOT MODIFY list
10. **Relevant Files:** Context files for the agent to read
11. **Quality Gates:** Commands/configs the agent must run
12. **Completion Checklist:** Standard checklist items
13. **Strategy Telemetry:** If enabled, a compact self-report section for strategy profiling

**Prompt genome support:** If `prompt_genome_id` is set in the toolchain config,
the system loads a prompt genome from `prompts/` and renders a preamble that
is prepended to the standard prompt body.

**Claude-specific prompt modifications** (`claude.py:632-650`):
- Inserts topology orchestration hints before Execution Guidelines
- Prepends `ultrathink\n\n` if ultrathink mode is enabled

---

## 5. Telemetry

**Source:** `kernel/src/cyntra/core/adapters/telemetry.py`

The `TelemetryWriter` provides thread-safe JSONL event logging for adapter
executions. Events are written to `telemetry.jsonl` in the workcell and
optionally mirrored to `.cyntra/logs/events.jsonl` for the desktop app to
tail-follow.

**Event types** (13 total):
`started`, `prompt_sent`, `response_chunk`, `response_complete`, `tool_call`,
`tool_result`, `file_read`, `file_write`, `bash_command`, `bash_output`,
`thinking`, `completed`, `error`

**Mirror events:** Claude and Codex adapters configure a `_mirror_event_types`
set that mirrors all 13 event types to the kernel events log. Mirror events
are prefixed as `telemetry.<event_type>` and have payloads truncated to 2000
chars.

**Adapter telemetry support:**
| Adapter | TelemetryWriter | Streaming | Mirror |
|---------|----------------|-----------|--------|
| Claude | Yes (async path) | Line-by-line stdout streaming | Yes |
| Codex | Yes (async path) | Line-by-line stdout streaming with stdin write | Yes |
| OpenCode | No | `process.communicate()` | No |
| Crush | No | `process.communicate()` | No |

---

## 6. Aegis Integration

**Source:** `kernel/src/cyntra/core/adapters/base.py:573-693`

All adapters integrate with the Aegis trust verification system through two
lifecycle hooks on the base class:

1. **`_start_aegis_run(manifest, workcell_path)`** (`base.py:573-614`):
   - Resolves run ID and run directory
   - Writes security policy snapshot to `<run_dir>/security_policy.json`
   - If Aegis daemon is available, creates a run with
     `ExecutionMode.EXTERNAL` and the workcell's security policy
   - Returns `AegisRunState` with client handle

2. **`_finalize_aegis_run(state, status)`** (`base.py:637-685`):
   - If Aegis daemon is available, calls `client.complete_run()` and writes
     `ledger_root.json` with hash, event count, and violation count
   - If Aegis is unavailable, falls back to hashing `telemetry.jsonl` as a
     local ledger root
   - Returns metadata dict with `aegis_ledger_root` and `aegis_violation_count`

Both methods have synchronous variants (`_start_aegis_run_sync`,
`_finalize_aegis_run_sync`) that use a 2-worker `ThreadPoolExecutor` to bridge
async/sync contexts.

**Aegis is optional.** All integration is wrapped in try/except with graceful
fallback. If the Aegis daemon is not running or the module is not installed,
execution proceeds normally without trust verification.

**Ledger root snapshot** (`<run_dir>/ledger_root.json`):
```json
{
  "ledger_root": "0x<sha256>",
  "anchored_events": 42,
  "violation_count": 0,
  "source": "aegis"
}
```

---

## 7. Known Bugs and Technical Debt

### Bug: OpenCode `_parse_diff_stats` double-escaped regex

**File:** `kernel/src/cyntra/core/adapters/opencode.py:434-436`

```python
# Current (broken):
files_match = re.search(r"(\\d+) files? changed", summary)
ins_match = re.search(r"(\\d+) insertions?", summary)
del_match = re.search(r"(\\d+) deletions?", summary)

# Should be:
files_match = re.search(r"(\d+) files? changed", summary)
ins_match = re.search(r"(\d+) insertions?", summary)
del_match = re.search(r"(\d+) deletions?", summary)
```

The double backslashes (`\\d+`) produce the literal regex `\d+` which matches
a literal backslash followed by digits -- this never matches actual git diff
output. As a result, OpenCode diff stats **always return (0, 0, 0)**. This
means risk classification for OpenCode workcells is always "low" regardless of
actual change size, and diff statistics in `proof.json` are always zeroed out.

**Impact:** Low-to-medium. Diff stats are informational; the verifier uses
actual gate results for pass/fail decisions. However, risk classification is
incorrect for OpenCode runs.

### Tech Debt: ~200 lines of duplicated code across all 4 adapters

The following methods are copy-pasted identically (or near-identically) across
`claude.py`, `codex.py`, `opencode.py`, and `crush.py`:

| Method | Lines per adapter | Total duplicated |
|--------|------------------|-----------------|
| `_get_patch_info()` | ~45 | ~180 |
| `_parse_diff_stats()` | ~15 | ~60 |
| `_check_forbidden_paths()` | ~12 | ~48 |
| `_classify_risk()` | ~20 | ~80 |
| `_create_timeout_proof()` | ~30 | ~120 |
| `_create_error_proof()` | ~30 | ~120 |

All six methods should be moved to `ToolchainAdapter` (the base class). The
only variation is that `CodexAdapter._classify_risk()` takes an extra `manifest`
parameter (unused beyond what `patch_info` already provides) and Codex adds
`"stripe"` to its `high_risk_patterns` list.

### Tech Debt: OpenCode and Crush lack telemetry streaming

Claude and Codex adapters use `TelemetryWriter` with line-by-line streaming in
their async paths. OpenCode and Crush use bare `process.communicate()` without
any telemetry, meaning the desktop app cannot stream progress for these
toolchains.

---

*Last updated: 2026-02-06*
