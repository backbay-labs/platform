# 03 -- E2B Cloud Sandboxes

> Status: Architecturally wired, not operational.
> Last updated: 2026-02-06
> Commits: `3765c57e` (wire E2B provider), `a48f9ea5` (add e2b SDK dep)

---

## 1. Current State

Two commits on 2026-02-01 added the E2B SDK as a dependency and wired the
full dispatch path from the kernel runner through a new `E2BProvider`.  The
code compiles, imports, and is discoverable by the provider registry.  No
sandbox has ever been created at runtime -- all four bugs described below
prevent a successful end-to-end execution.

### 1.1 What Exists Today

**E2BProvider** (`kernel/src/cyntra/core/providers/e2b/provider.py`, 607 lines)

Full `SandboxProvider` subclass using the E2B SDK v2 API surface:

| Capability | Implementation |
|---|---|
| Sandbox lifecycle | `Sandbox.create()` / `sandbox.kill()` via `asyncio.run_in_executor` |
| Env setup | `_setup_environment()` -- creates workspace dir, sets env vars |
| Repo cloning | `_clone_repo()` -- `git clone --depth 1` inside sandbox |
| Toolchain exec | `_execute_toolchain()` -- runs entrypoint or toolchain command |
| Quality gates | `_run_gates()` -- gate loop with exit-code + pattern matching |
| Artifact collection | `_collect_artifacts()` -- lists `/workspace/output` (stub) |
| Snapshots | `create_snapshot()` / `restore_snapshot()` via git commits |
| Package install | `install_packages()` -- pip / npm / apt |
| Health check | Creates a throwaway sandbox, runs `echo ok` |
| Cancellation | `cancel()` destroys the sandbox |

Declared capabilities:

```python
capabilities = ExecutionCapabilities(
    gpu=False,
    isolation_level="vm",
    max_runtime=timedelta(hours=1),
    max_memory_gb=4,
    persistent_volume=True,     # within session
    network_egress=True,
    max_concurrent=10,
    filesystem_snapshot=True,
    code_interpreter=True,
)
```

**Runner integration** (`kernel/src/cyntra/core/runner/runner.py`)

| Lines | What |
|---|---|
| 49 | `from cyntra.core.providers.e2b.provider import E2BProvider, E2B_AVAILABLE` |
| 174-191 | Creates `E2BProvider` if SDK is importable and config has `e2b` section |
| 237-259 | `_should_use_e2b(issue)` -- checks tags (`e2b`, `cloud`, `dk_provider:e2b`) or global `workcell_provider` config |
| 593-703 | `_dispatch_e2b_async()` -- full dispatch path: build manifest, create context, execute, update state |
| 939-943 | Main dispatch checks `_should_use_e2b()` before falling through to local workcell path |

**Config** (`.cyntra/config.yaml`, lines 11-16):

```yaml
workcell_provider: "local"   # "local" or "e2b"
e2b:
  template: "base"
  timeout: 1800               # 30 minutes
```

**Provider registry** (`kernel/src/cyntra/core/providers/registry.py`, line 178-181):
Auto-discovers and registers the E2B provider alongside local, modal, mcp, gpu-pool, workbench, and attack_range providers.

**Provider router** (`kernel/src/cyntra/core/providers/router.py`):

```python
PROVIDER_COSTS     = {"e2b": 0.01}   # ~$0.60/hour
PROVIDER_LATENCIES = {"e2b": 0.15}   # ~150ms VM startup
```

**Smoke tests** (`kernel/tests/integration/test_e2b_smoke.py`, 114 lines, 10 tests):
All `@pytest.mark.skipif(not E2B_API_KEY)`.  Cover sandbox creation, echo, python exec, filesystem read/write, env vars, multi-command sequencing, `CommandExitException` on non-zero exit, `is_running()`, and `kill()`.

### 1.2 What Does NOT Work

Nothing runs end-to-end.  Four bugs (detailed in section 2) prevent it.

---

## 2. Gap Analysis: Local vs E2B

| Aspect | Local Worktrees | E2B Sandboxes (Current) |
|---|---|---|
| Code access | Git worktree of current repo | Must clone or upload -- **sandbox starts empty** |
| Toolchains | Pre-installed on host | Must be in template or installed at runtime |
| Gates | Run in worktree context | Run in sandbox (gate binaries may not exist) |
| Artifacts | Written to local filesystem | Must download via `sandbox.download_file()` -- **stub only** |
| Env vars | Inherited from host process | Set per-command -- **ephemeral, lost between calls** |
| Secrets | Host env / `.env` files | Must be explicitly injected per `commands.run()` |
| Patch extraction | `git diff` in worktree | **No mechanism** to extract patch back to host |
| Duration | Unlimited | Max 1 hour |
| Verification | `verifier.verify_async()` after execution | **Skipped entirely** |

---

## 3. Critical Bugs

### Bug 1: Empty Sandbox (No Code Transfer)

**File:** `runner.py:625-631`

```python
task_spec = TaskSpec(
    issue_id=issue.id,
    title=issue.title,
    description=issue.description or "",
    repo_url=None,   # <-- always None
    branch=None,
)
```

**File:** `provider.py:141-142`

```python
if manifest.task.repo_url:
    await self._clone_repo(sandbox, manifest)
```

`repo_url` is hardcoded to `None` in the dispatch path.  `_clone_repo` is
never called.  The sandbox starts with an empty `/home/user/workspace`
directory.  Every toolchain command fails immediately.

**Fix:** Populate `repo_url` from the repo's GitHub remote (or fall back to
tarball upload via `sandbox.files.write()`).  See Step 1 below.

### Bug 2: Ephemeral Environment Variables

**File:** `provider.py:292-297`

```python
for key, value in env_vars.items():
    await loop.run_in_executor(
        None,
        lambda k=key, v=value: sandbox.commands.run(f"export {k}='{v}'")
    )
```

Each `sandbox.commands.run()` spawns a new shell process.  `export` in one
invocation has no effect on subsequent invocations.  Toolchain commands
never see `ANTHROPIC_API_KEY`, `CYNTRA_RUN_ID`, etc.

**Fix:** Build an `envs: dict[str, str]` and pass it to every
`sandbox.commands.run(cmd, envs=envs)` call -- the E2B SDK v2 supports this
natively.  See Step 2 below.

### Bug 3: Artifact Path Mismatch

**File:** `provider.py:270` sets working directory to `/home/user/workspace`.
**File:** `provider.py:473` checks for artifacts at `/workspace/output`.

These paths don't match.  `_collect_artifacts` will never find output files.
Additionally, the method only lists files -- it never actually downloads them
to the host via `sandbox.download_file()`.

**Fix:** Align paths to a single constant (`/home/user/workspace`).
Implement actual file download for patch diffs and gate logs.  See Step 3.

### Bug 4: E2B Dispatch Skips Verification

**File:** `runner.py:662-669`

```python
if result.status == "completed":
    console.print(f"  [green]{check}[/green] #{issue.id} completed in E2B")
    self.state_manager.update_issue_status(issue.id, "done")
```

The local dispatch path calls `self.verifier.verify_async()` after
execution to check that the patch actually passes gates, applies cleanly,
and meets quality standards.  The E2B path marks the issue `"done"` based
solely on the provider's self-reported status.  There is no independent
verification.

**Fix:** After E2B execution, extract the patch, apply it to a local
worktree, and run `verifier.verify_async()` before marking done.  See
Step 4.

---

## 4. Implementation Plan

### Step 1: Code Transfer into Sandbox

**Priority:** P0 (nothing works without this)
**Effort:** ~2 hours
**Files:** `runner.py:625-631`, `provider.py:141-142`, `provider.py:257-297`

Two strategies, use (b) with (a) as fallback:

**(a) Tarball upload (fallback / private repos)**

```python
# In runner, before dispatch:
import subprocess, tempfile
tarball = tempfile.NamedTemporaryFile(suffix=".tar.gz", delete=False)
subprocess.run(
    ["git", "archive", "--format=tar.gz", "HEAD", "-o", tarball.name],
    cwd=self.config.repo_root, check=True,
)
# Upload into sandbox:
sandbox.files.write("/home/user/repo.tar.gz", open(tarball.name, "rb").read())
sandbox.commands.run("cd /home/user/workspace && tar xzf /home/user/repo.tar.gz")
```

**(b) Git clone from remote (preferred for GitHub repos)**

```python
# Resolve remote URL:
remote_url = subprocess.check_output(
    ["git", "remote", "get-url", "origin"],
    cwd=self.config.repo_root, text=True,
).strip()

branch = subprocess.check_output(
    ["git", "rev-parse", "--abbrev-ref", "HEAD"],
    cwd=self.config.repo_root, text=True,
).strip()

task_spec = TaskSpec(
    issue_id=issue.id,
    title=issue.title,
    description=issue.description or "",
    repo_url=remote_url,
    branch=branch,
)
```

For private repos, inject a GitHub token via env vars so the clone can
authenticate:

```python
envs["GIT_ASKPASS"] = "echo"
envs["GH_TOKEN"] = context.secrets.get("GITHUB_TOKEN", "")
```

**Acceptance criteria:**
- Sandbox has repo files at `/home/user/workspace` after setup.
- `sandbox.commands.run("ls /home/user/workspace/kernel")` succeeds.

---

### Step 2: Fix Environment Variables

**Priority:** P0
**Effort:** ~30 minutes
**File:** `provider.py:257-297`

Replace the per-command `export` loop with an `envs` dict passed to every
`sandbox.commands.run()` call.

```python
# In _setup_environment, build the dict and store it on the instance:
self._sandbox_envs[sandbox_id] = env_vars

# In _execute_toolchain:
result = sandbox.commands.run(
    f"cd {working_dir} && {cmd}",
    envs=self._sandbox_envs.get(run_id, {}),
)

# Same pattern in _run_gates and _clone_repo.
```

Alternatively, write env vars to a file and source it:

```python
env_lines = [f'export {k}="{v}"' for k, v in env_vars.items()]
sandbox.files.write("/home/user/.cyntra_env", "\n".join(env_lines))
# Then prefix commands: "source /home/user/.cyntra_env && ..."
```

The SDK `envs=` parameter is cleaner.  Use it.

**Acceptance criteria:**
- `sandbox.commands.run("echo $CYNTRA_RUN_ID", envs=envs)` returns the
  expected run ID.
- Toolchain commands can read `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`.

---

### Step 3: Patch Extraction and Artifact Download

**Priority:** P0
**Effort:** ~1 hour
**Files:** `provider.py:460-484`, `runner.py:660-670`

After toolchain execution, extract the git diff from the sandbox and
download it to the host.

```python
async def _extract_patch(self, sandbox, working_dir, envs) -> str | None:
    """Extract git diff from sandbox after toolchain execution."""
    result = sandbox.commands.run(
        f"cd {working_dir} && git add -A && git diff --cached",
        envs=envs,
    )
    if result.exit_code == 0 and result.stdout.strip():
        return result.stdout
    return None
```

In the runner, after receiving the `ExecutionResult`:

```python
patch_text = result.proof.get("patch")
if patch_text:
    patch_path = self.config.logs_dir / "patches" / f"{issue.id}.patch"
    patch_path.parent.mkdir(parents=True, exist_ok=True)
    patch_path.write_text(patch_text)
```

Also fix `_collect_artifacts` to actually download files:

```python
async def _collect_artifacts(self, sandbox, artifact_store, working_dir):
    result = sandbox.commands.run(f"find {working_dir} -name '*.patch' -o -name '*.log'")
    artifacts = {}
    for fpath in result.stdout.strip().splitlines():
        content = sandbox.files.read(fpath)
        local_name = Path(fpath).name
        if artifact_store:
            local_path = artifact_store / local_name
            local_path.write_text(content)
            artifacts[local_name] = str(local_path)
    return artifacts
```

Fix the path constant:

```python
# provider.py -- replace /workspace/output with working_dir-relative path
SANDBOX_WORKSPACE = "/home/user/workspace"
```

**Acceptance criteria:**
- After execution, a `.patch` file exists on the host filesystem.
- `git apply --check` succeeds on the extracted patch.

---

### Step 4: Add Verification

**Priority:** P0
**Effort:** ~1 hour
**File:** `runner.py:593-703`

Mirror the local dispatch path.  After E2B execution completes, apply the
patch to a temporary local worktree and run the verifier.

```python
# In _dispatch_e2b_async, after result = await self.e2b_provider.execute(...):

if result.status == "completed":
    patch_text = result.proof.get("patch")
    if patch_text:
        # Create a temporary worktree for verification
        verify_workcell = self.workcell_manager.create(f"verify-{issue.id}")
        try:
            # Apply patch
            patch_file = verify_workcell / "e2b.patch"
            patch_file.write_text(patch_text)
            subprocess.run(
                ["git", "apply", str(patch_file)],
                cwd=verify_workcell, check=True,
            )
            # Run verifier
            verify_result = await self.verifier.verify_async(
                issue=issue,
                workcell_path=verify_workcell,
                toolchain=toolchain,
            )
            if verify_result.passed:
                self.state_manager.update_issue_status(issue.id, "done")
                # Commit the patch to main branch
                subprocess.run(
                    ["git", "add", "-A"], cwd=verify_workcell, check=True
                )
                subprocess.run(
                    ["git", "commit", "-m", f"fix(#{issue.id}): {issue.title}"],
                    cwd=verify_workcell, check=True,
                )
            else:
                self.state_manager.update_issue_status(issue.id, "ready")
        finally:
            self.workcell_manager.cleanup(verify_workcell)
    else:
        # No patch extracted -- cannot verify
        self.state_manager.update_issue_status(issue.id, "ready")
```

**Acceptance criteria:**
- E2B-completed issues go through the same verification as local workcell
  results.
- Issues that fail verification are returned to `"ready"` state for retry.

---

### Step 5: Custom E2B Template

**Priority:** P1 (after P0 bugs are fixed)
**Effort:** ~2 hours
**Files:** New `e2b/template/` directory, `.cyntra/config.yaml`

The default `base` template is a minimal Debian image.  Toolchain execution
requires pre-installed CLIs.  Create a custom template:

```dockerfile
# e2b/template/Dockerfile (E2B template format)
FROM e2b/base:latest

# Python toolchain
RUN pip install uv ruff mypy pytest

# Node toolchain
RUN curl -fsSL https://bun.sh/install | bash
RUN npm install -g claude-code

# Codex CLI
RUN npm install -g @openai/codex

# Git config
RUN git config --global user.email "cyntra@backbay.industries" \
 && git config --global user.name "Cyntra Kernel"
```

Register with E2B:

```bash
e2b template build --name cyntra-workcell --path e2b/template/
# Returns template ID, e.g. "cyntra-workcell-abc123"
```

Update config:

```yaml
e2b:
  template: "cyntra-workcell-abc123"
  timeout: 1800
```

**Acceptance criteria:**
- `cyntra`, `claude-code`, `codex`, `ruff`, `mypy`, `pytest` all available
  at sandbox creation time without runtime install.
- Sandbox startup remains under 300ms.

---

### Step 6: Error Handling for Non-Zero Exits

**Priority:** P1
**Effort:** ~30 minutes
**File:** `provider.py:340-354`

The E2B SDK v2 raises `CommandExitException` on non-zero exit codes (see
`test_e2b_smoke.py:87-91`).  The current `_execute_toolchain` does not
catch this, so any failing command crashes the entire dispatch path with an
unhandled exception.

```python
from e2b.sandbox.commands.command_handle import CommandExitException

try:
    result = await asyncio.wait_for(
        loop.run_in_executor(
            None,
            lambda: sandbox.commands.run(
                f"cd {working_dir} && {cmd}",
                envs=self._sandbox_envs.get(run_id, {}),
            ),
        ),
        timeout=manifest.runtime.timeout.total_seconds(),
    )
    return {
        "exit_code": result.exit_code,
        "stdout": result.stdout,
        "stderr": result.stderr,
    }

except CommandExitException as e:
    return {
        "exit_code": e.exit_code,
        "stdout": getattr(e, "stdout", ""),
        "stderr": getattr(e, "stderr", str(e)),
    }
```

Same pattern needed in `_run_gates`.

**Acceptance criteria:**
- Non-zero toolchain exits produce a proper `ExecutionResult` with
  `status="failed"` instead of an unhandled exception.

---

## 5. Sequencing

```
Step 1 (Code Transfer)        ----+
Step 2 (Fix Env Vars)         ----+---> Step 4 (Add Verification)
Step 3 (Patch Extraction)     ----+           |
                                              v
Step 6 (Error Handling)  -----> Step 5 (Custom Template) --> Smoke Test Suite Green
```

Steps 1, 2, 3, and 6 are independent and can be done in parallel.
Step 4 depends on Step 3 (needs patch extraction to verify).
Step 5 can be done at any point but should follow the P0 fixes to avoid
iterating on a template that will change.

**Estimated total effort:** 2-3 focused sessions (~7 hours).

---

## 6. Testing Strategy

### 6.1 Existing Tests

The smoke test suite (`kernel/tests/integration/test_e2b_smoke.py`) covers
SDK basics.  All 10 tests are skipped without `E2B_API_KEY`.

### 6.2 New Tests Needed

| Test | What it validates |
|---|---|
| `test_code_transfer_tarball` | Tarball upload -> files exist in sandbox |
| `test_code_transfer_git_clone` | Git clone -> repo at `/home/user/workspace` |
| `test_env_vars_persist` | Set envs dict -> subsequent commands can read them |
| `test_patch_extraction` | Make a change -> `git diff --cached` returns valid patch |
| `test_artifact_download` | Write file in sandbox -> download to host -> content matches |
| `test_gate_execution` | Run `ruff check` in sandbox -> gate result captured |
| `test_full_dispatch_e2b` | End-to-end: issue -> E2B sandbox -> patch -> verify -> done |
| `test_nonzero_exit_handled` | Command exits 1 -> `CommandExitException` caught -> proper result |
| `test_timeout_handling` | Long command -> timeout fires -> sandbox destroyed |

### 6.3 Running Tests

```bash
# Set the API key
export E2B_API_KEY="e2b_..."

# Run E2B integration tests only
uv run --project kernel pytest tests/integration/test_e2b_smoke.py -v

# Run with verbose sandbox logging
E2B_DEBUG=1 uv run --project kernel pytest tests/integration/test_e2b_smoke.py -v -s
```

---

## 7. Configuration Reference

### Minimal (activate E2B for tagged issues)

```yaml
# .cyntra/config.yaml
workcell_provider: "local"     # default stays local
e2b:
  template: "base"
  timeout: 1800
```

Tag issues with `e2b` or `cloud` to route them to E2B:

```jsonl
{"id": "42", "title": "Fix login bug", "tags": ["e2b", "dk_risk:low"]}
```

### Full (all issues go to E2B)

```yaml
workcell_provider: "e2b"
e2b:
  template: "cyntra-workcell-abc123"
  timeout: 1800
  max_sandboxes: 5
```

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `E2B_API_KEY` | Yes | E2B API key for sandbox creation |
| `ANTHROPIC_API_KEY` | For Claude adapter | Injected into sandbox env |
| `OPENAI_API_KEY` | For Codex adapter | Injected into sandbox env |
| `GITHUB_TOKEN` | For private repo cloning | Injected for git authentication |

---

## 8. Cost Model

E2B bills per-minute of sandbox uptime.

| Scenario | Duration | Cost Estimate |
|---|---|---|
| Simple bug fix (single toolchain) | ~5 min | ~$0.05 |
| Complex feature (speculate+vote, 2 sandboxes) | ~15 min x 2 | ~$0.30 |
| Full batch run (10 issues, sequential) | ~50 min total | ~$0.50 |
| Full batch run (10 issues, 5 concurrent) | ~20 min wall clock | ~$0.50 |

Router cost score: `$0.01/min` (as defined in
`kernel/src/cyntra/core/providers/router.py:84`).

Ralph integration: E2B dispatch failures are recorded with
`error_signature=f"E2B:{result.status}"` for circuit-breaker tracking
(`runner.py:683-688`).

---

## 9. Kubernetes Considerations

E2B eliminates the need for self-managed K8s for sandboxed execution.  K8s
becomes relevant for:

| Use Case | Why K8s | When |
|---|---|---|
| Self-hosted GPU pool | Modal/GPU providers need persistent infra | When fab critics or ML workloads scale beyond E2B |
| Kernel as a service | Persistent kernel pod with API server | When running kernel in production (not dev laptop) |
| Scaling beyond E2B limits | E2B caps at 10 concurrent sandboxes | When batch sizes exceed E2B concurrency |
| Air-gapped / compliance | Some orgs cannot use external sandboxes | Enterprise deployments |

For now, E2B is the right choice for cloud sandboxes.  K8s can be layered
later via the existing `ModalProvider` or a new `K8sProvider` in the
provider registry.

---

## 10. File Reference

| File | Lines | Role |
|---|---|---|
| `kernel/src/cyntra/core/providers/e2b/provider.py` | 1-607 | E2BProvider implementation |
| `kernel/src/cyntra/core/providers/e2b/__init__.py` | 1-5 | Re-export |
| `kernel/src/cyntra/core/runner/runner.py` | 49, 174-191, 237-259, 593-703, 939-943 | Runner E2B integration |
| `kernel/src/cyntra/core/providers/registry.py` | 178-181 | Auto-discovery registration |
| `kernel/src/cyntra/core/providers/router.py` | 84, 98 | Cost + latency estimates |
| `.cyntra/config.yaml` | 11-16 | E2B config section |
| `kernel/tests/integration/test_e2b_smoke.py` | 1-114 | Smoke test suite |
