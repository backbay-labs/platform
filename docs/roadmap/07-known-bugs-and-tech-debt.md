# 07 - Known Bugs and Tech Debt

**Date**: 2026-02-06
**Source**: 7-agent parallel code review of Cyntra kernel and supporting infrastructure
**Scope**: kernel/, .beads/, .mcp.json, pyproject.toml

---

## Critical Bugs (Must Fix Before Production)

### BUG-001: .mcp.json Wrong Module Path

| Field | Value |
|-------|-------|
| **Severity** | Critical |
| **File** | `.mcp.json:13` |
| **Impact** | MCP server fails on startup with `ModuleNotFoundError` |
| **Effort** | 1 minute |

The MCP server configuration points to a non-existent module path.

- **Current**: `"args": ["-m", "cyntra.mcp.server"]`
- **Should be**: `"args": ["-m", "cyntra.infra.mcp.server"]`

The actual server module lives at `kernel/src/cyntra/infra/mcp/server.py`. The `.mcp.json` entry was never updated after the module was moved into the `infra` package.

---

### BUG-002: E2B Sandboxes Start Empty (No Code Transfer)

| Field | Value |
|-------|-------|
| **Severity** | Critical |
| **File** | `kernel/src/cyntra/core/runner/runner.py:629` |
| **Impact** | E2B cloud sandboxes are completely unusable |
| **Effort** | 2-3 hours |

When dispatching to E2B, the sandbox manifest is constructed with `repo_url=None`. The `_clone_repo` helper is only called when `repo_url` is set, meaning the sandbox boots with an empty filesystem. The toolchain adapter then runs against nothing.

**Fix options**:
1. Implement tarball upload via `sandbox.files.write()` to transfer the repo contents.
2. Set `repo_url` to the actual git remote and call `_clone_repo` inside the sandbox.
3. Use `sandbox.commands.run("git clone ...")` with appropriate credentials.

---

### BUG-003: E2B Dispatch Skips Verification Entirely

| Field | Value |
|-------|-------|
| **Severity** | Critical |
| **File** | `kernel/src/cyntra/core/runner/runner.py:593-699` |
| **Impact** | Quality gates completely bypassed for cloud sandbox results |
| **Effort** | 30 minutes |

The `_dispatch_e2b_async` method marks issues as "done" after the adapter finishes execution but never calls `verifier.verify_async()`. This means patches produced in E2B sandboxes skip all quality gates (pytest, mypy, ruff) and are accepted unconditionally.

**Fix**: Add a `verifier.verify_async()` call after E2B execution completes, identical to the local workcell path.

---

### BUG-004: E2B Ephemeral Environment Variables

| Field | Value |
|-------|-------|
| **Severity** | Critical |
| **File** | `kernel/src/cyntra/core/providers/e2b/provider.py:296` |
| **Impact** | Toolchain API keys not available; adapters fail to authenticate |
| **Effort** | 30 minutes |

Environment variables are set via:
```python
sandbox.commands.run(f"export {k}='{v}'")
```

Each `sandbox.commands.run()` call spawns a new shell, so `export` only affects that invocation. Subsequent commands (the actual toolchain adapter) run without the exported variables.

**Fix**: Pass the `envs` parameter directly to each `sandbox.commands.run()` call:
```python
sandbox.commands.run(cmd, envs={"ANTHROPIC_API_KEY": "...", ...})
```

---

## Medium Bugs

### BUG-005: OpenCode Adapter Double-Escaped Regex

| Field | Value |
|-------|-------|
| **Severity** | Medium |
| **File** | `kernel/src/cyntra/core/adapters/opencode.py:434-436` |
| **Impact** | `_parse_diff_stats` always returns `(0, 0, 0)` |
| **Effort** | 1 minute |

The regex patterns use double-escaped digit classes:

- **Current**: `r"(\\d+) files? changed"`
- **Should be**: `r"(\d+) files? changed"`

In a raw string (`r""`), `\\d` is the literal two-character sequence `\d` followed by backslash-d, not the regex digit class. The pattern never matches any diff output, so file/insertion/deletion counts are always reported as zero.

---

### BUG-006: E2B Artifact Path Mismatch

| Field | Value |
|-------|-------|
| **Severity** | Medium |
| **File** | `kernel/src/cyntra/core/providers/e2b/provider.py:473` vs `:270` |
| **Impact** | Artifacts produced in E2B sandboxes are never collected |
| **Effort** | 15 minutes |

The artifact collection code checks `/workspace/output` but the sandbox working directory is `/home/user/workspace`. Produced artifacts exist at a different path than where the collector looks.

**Fix**: Align the artifact collection path with the actual sandbox working directory.

---

### BUG-007: `mcp` Package Not in Dependencies

| Field | Value |
|-------|-------|
| **Severity** | Medium |
| **File** | `kernel/pyproject.toml` |
| **Impact** | MCP server documented but requires manual `pip install mcp` |
| **Effort** | 5 minutes |

The `mcp` Python package is not listed in any dependency group in `pyproject.toml`. The MCP server module (`cyntra.infra.mcp.server`) imports it, but `uv sync` does not install it.

**Fix**: Add `mcp` to an optional `[mcp]` extra in `pyproject.toml`.

---

## Tech Debt

### DEBT-001: Adapter Code Duplication (~200 Lines x 4)

| Field | Value |
|-------|-------|
| **Severity** | High |
| **Files** | `kernel/src/cyntra/core/adapters/{claude,codex,opencode,crush}.py` |
| **Effort** | 2-3 hours |

Approximately 200 lines of identical code are duplicated across all four toolchain adapters:

- `_get_patch_info()`
- `_parse_diff_stats()`
- `_check_forbidden_paths()`
- `_classify_risk()`
- `_create_timeout_proof()`
- `_create_error_proof()`

Any bug fix (like BUG-005) must be applied to all four files. Extract these into a shared `AdapterBase` class.

---

### DEBT-002: Monolithic CLI (8181 Lines)

| Field | Value |
|-------|-------|
| **Severity** | Medium |
| **File** | `kernel/src/cyntra/infra/cli/main.py` |
| **Effort** | 4-6 hours |

The entire CLI is a single 8181-line file containing all command groups (run, status, workcell, keys, api, beads, etc.). This makes navigation difficult and increases merge conflict risk.

**Fix**: Split into submodules per command group using Click's group/command pattern.

---

### DEBT-003: deps.jsonl Append-Only Growth

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `.beads/deps.jsonl` |
| **Effort** | 1 hour |

New dependency entries are appended but stale deps referencing done or superseded issues are never cleaned up. Over time this file grows unboundedly.

**Fix**: Add dependency pruning to the BeadGardener sentinel that runs during each kernel pass.

---

### DEBT-004: `bd` CLI Assumed But Unavailable

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `kernel/src/cyntra/core/state/manager.py` |
| **Effort** | 30 minutes |

The state manager checks `shutil.which("bd")` for a `bd` CLI tool that is never provided. It always falls back to direct JSONL file parsing. The `bd` codepath is dead code.

**Fix**: Remove the `bd` CLI codepath entirely, or document and provide the `bd` tool.

---

### DEBT-005: Escalated Issues Have No Return Path

| Field | Value |
|-------|-------|
| **Severity** | Medium |
| **File** | `kernel/src/cyntra/core/runner/runner.py` |
| **Effort** | 1-2 hours |

Issues that reach the "escalated" status are terminal. There is no automated mechanism to un-escalate or retry them. A human must manually edit `issues.jsonl` to reset the status.

**Fix**: Add an un-escalation flow (e.g., timeout-based retry after N hours, or a CLI command to bulk un-escalate).

---

### DEBT-006: `e2b` in Core Dependencies

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `kernel/pyproject.toml:19-31` |
| **Effort** | 15 minutes |

`e2b>=2.13.0` is listed as a core dependency (~40MB installed) even though most users run local workcells exclusively.

**Fix**: Move `e2b` to an optional `[e2b]` extra, guarded by a lazy import in the provider module.

---

### DEBT-007: Superseded Issue Proliferation

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `.beads/issues.jsonl` |
| **Effort** | 1 hour |

There are 13 superseded issues (mostly auto-generated from merge conflict resolution) with no garbage collection. These accumulate over time and slow down issue scanning.

**Fix**: Add automated pruning of superseded beads older than a configurable threshold (e.g., 7 days).

---

### DEBT-008: Inline `blocked_by` Field Ignored

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `.beads/issues.jsonl`, `kernel/src/cyntra/core/state/models.py` |
| **Effort** | 30 minutes |

Some issues in `issues.jsonl` contain a `blocked_by` array, but `Issue.from_dict()` does not parse this field. Blocking relationships defined inline in issues are silently ignored.

**Fix**: Either parse `blocked_by` in `Issue.from_dict()` and enforce it in the scheduler, or remove the field from issues to avoid confusion.

---

### DEBT-009: Workbench Provider Stub Methods

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `kernel/src/cyntra/core/providers/workbench/provider.py:175-210` |
| **Effort** | 2-4 hours |

The `stream_logs`, `cancel`, `health`, and `destroy` methods in the Workbench provider are stubs that raise `NotImplementedError` or return placeholder values. This provider is optional but presents a false API surface.

---

### DEBT-010: Vault Secret Integration Stub

| Field | Value |
|-------|-------|
| **Severity** | Low |
| **File** | `kernel/src/cyntra/core/workcell/templates.py:187-188` |
| **Effort** | Variable |

Contains `TODO: Implement Vault integration for workcell secrets`. Workcell secrets are currently passed via environment variables with no centralized secret management.

---

## Priority Matrix

| ID | Severity | Effort | Priority | Notes |
|----|----------|--------|----------|-------|
| BUG-001 | Critical | 1 min | **P0** | One-line fix, do immediately |
| BUG-005 | Medium | 1 min | **P0** | One-line fix, do immediately |
| BUG-002 | Critical | 2-3 hrs | **P1** | Blocks all E2B usage |
| BUG-003 | Critical | 30 min | **P1** | Unverified patches are dangerous |
| BUG-004 | Critical | 30 min | **P1** | Blocks all E2B usage |
| BUG-006 | Medium | 15 min | **P1** | Blocks E2B artifact collection |
| BUG-007 | Medium | 5 min | **P1** | Blocks MCP server usage |
| DEBT-001 | High | 2-3 hrs | **P2** | Reduces bug surface area |
| DEBT-005 | Medium | 1-2 hrs | **P2** | Operational pain point |
| DEBT-002 | Medium | 4-6 hrs | **P3** | Developer experience |
| DEBT-003 | Low | 1 hr | **P3** | Slow degradation over time |
| DEBT-006 | Low | 15 min | **P3** | Install size optimization |
| DEBT-004 | Low | 30 min | **P4** | Dead code removal |
| DEBT-007 | Low | 1 hr | **P4** | Cosmetic / scanning perf |
| DEBT-008 | Low | 30 min | **P4** | Data model consistency |
| DEBT-009 | Low | 2-4 hrs | **P4** | Optional provider |
| DEBT-010 | Low | Variable | **P4** | Future feature |

---

## Recommended Fix Order

1. **Immediate** (P0): Fix BUG-001 and BUG-005. Both are one-line changes with zero risk.
2. **Next session** (P1): Fix BUG-003 (verification bypass) first since it has safety implications, then BUG-004 and BUG-007. BUG-002 and BUG-006 can follow as they require more design work.
3. **Scheduled** (P2): DEBT-001 (adapter deduplication) pays for itself by reducing the surface area for bugs like BUG-005. DEBT-005 (escalation return path) reduces operational toil.
4. **Backlog** (P3-P4): Remaining items are quality-of-life improvements with no urgency.
