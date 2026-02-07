# PTY-Based Interactive Claude Adapter + Agent Teams Integration

**Status**: Draft
**Author**: Connor + Claude
**Date**: 2026-02-06
**Scope**: kernel/src/cyntra/core/adapters/claude.py + new PTY execution layer

---

## 1. Problem Statement

The Cyntra kernel's Claude adapter invokes Claude Code via `subprocess.run(['claude', '--print', ...])`. This works but has a hard limitation: **`--print` mode is non-interactive**, which means:

- Claude Code **Agent Teams** (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`) cannot be used
- No PTY means no teammate spawning, no peer-to-peer messaging, no intra-bead parallelism
- The topology system compiles multi-phase workflows into Claude skills but can't actually leverage teams to execute them
- The `teams` config block in `.cyntra/config.yaml` is stubbed and non-functional

## 2. Architecture Analysis

### What the kernel already does well

| Capability | Status | Mechanism |
|---|---|---|
| Cross-bead parallelism | Working | Multiple workcells via `asyncio.gather` |
| Toolchain routing | Working | Rule-based routing with dynamics blend |
| Speculate+vote | Working | N candidates scored by weighted criteria |
| Quality gates | Working | 20+ gate types, retry, flaky detection |
| Topology planning | Working | YAML templates compiled to Claude skills |
| Cost control | Working | Ralph circuit breaker + rate limiter |
| Telemetry | Working | JSONL streaming with kernel-wide mirroring |

### What Agent Teams would add

| Capability | Current Gap | Teams Benefit |
|---|---|---|
| Intra-bead parallelism | Single CLI invocation per workcell | Claude spawns N teammates within one workcell |
| Role decomposition | Flat prompt, single agent | Researcher + implementer + reviewer roles |
| Peer collaboration | No inter-agent communication | Teammates discuss, share findings |
| Iterative refinement | One-shot execution | Team lead orchestrates research-then-implement |

### Where NOT to use Agent Teams

- **XS/S beads**: Overhead exceeds benefit. Keep using `--print`.
- **Codex/OpenCode/Crush**: They don't support teams. Keep subprocess.
- **Low-risk tasks**: Single-agent execution is sufficient.

### Sweet spot

**L/XL beads routed to Claude** where the task benefits from decomposition (research + implement, multi-file changes, architecture decisions).

## 3. Technical Design

### 3.1 Execution Mode Selection

Add `execution_mode` to the Claude adapter, selected per-dispatch:

```
execution_mode = "print"       # Current behavior: --print, subprocess
execution_mode = "interactive"  # New: PTY, agent teams enabled
```

Selection logic in `_resolve_execution_mode(manifest)`:
```python
def _resolve_execution_mode(self, manifest: dict) -> str:
    """Determine whether to use interactive PTY or --print mode."""
    # Explicit override from config or manifest
    if manifest.get("toolchain_config", {}).get("execution_mode"):
        return manifest["toolchain_config"]["execution_mode"]

    # Teams must be enabled in config
    if not self.teams_enabled:
        return "print"

    # Only for L/XL tasks where decomposition helps
    issue = manifest.get("issue", {})
    labels = issue.get("labels", [])
    dk_size = next((l.split(":")[1] for l in labels if l.startswith("dk_size:")), None)

    if dk_size in ("L", "XL"):
        return "interactive"

    # Topology match suggests multi-phase workflow
    if manifest.get("topology_hint"):
        return "interactive"

    return "print"
```

### 3.2 PTY Session Manager

New module: `kernel/src/cyntra/core/adapters/pty_session.py`

Uses `pexpect` to manage an interactive Claude Code session:

```python
class PTYSession:
    """Manages an interactive Claude Code PTY session."""

    def __init__(
        self,
        executable: str,
        cwd: Path,
        env: dict[str, str],
        model: str,
        timeout: int = 3600,
        log_path: Path | None = None,
    ):
        self.child: pexpect.spawn  # The PTY process
        self.model = model
        self.timeout = timeout
        self.log_file: IO  # Raw PTY output log
        self._turn_buffer: list[str]  # Current turn's output
        self._ansi_stripper: re.Pattern  # Strip ANSI escape codes
        self._completion_patterns: list[re.Pattern]  # Detect turn completion

    async def start(self) -> None:
        """Spawn claude in interactive mode with teams enabled."""
        # claude --model opus --dangerously-skip-permissions
        # (NO --print flag)

    async def send_prompt(self, prompt: str) -> str:
        """Send a prompt and wait for Claude to complete its turn.

        Returns the cleaned output text.
        """

    async def wait_for_completion(self) -> TurnResult:
        """Wait for Claude to finish its current turn.

        Detects completion by watching for the input prompt pattern.
        Returns parsed output with file changes and status.
        """

    async def shutdown(self, timeout: int = 30) -> None:
        """Gracefully shut down the session."""
        # Send /exit or Ctrl+C, wait for process to end

    def _strip_ansi(self, text: str) -> str:
        """Remove ANSI escape codes, spinners, progress indicators."""

    def _detect_turn_boundary(self, text: str) -> bool:
        """Detect when Claude has finished its turn and is waiting for input."""
```

### 3.3 Turn Completion Detection

The hardest part of PTY integration. Claude Code's interactive mode shows:
- ANSI-colored output
- Spinners and progress bars
- Tool call results
- Then waits for user input with a prompt character

Detection strategy (multi-signal):

1. **Prompt pattern**: Watch for the input prompt (e.g., `> ` or the prompt character Claude Code uses)
2. **Output quiescence**: No new output for N seconds after substantial output
3. **Process state**: Check if the process is waiting for stdin (via `/proc/PID/status` or `select()`)
4. **Structured output**: Use `--output-format stream-json` if available in interactive mode to get structured events

Fallback: `--output-format stream-json` may work in interactive mode and would give us structured JSON events with clear boundaries. Need to verify this.

### 3.4 Output Parsing

```python
@dataclass
class TurnResult:
    """Parsed result from one interactive turn."""
    raw_output: str          # Full PTY output with ANSI stripped
    files_modified: list[str]  # Detected file operations
    tool_calls: list[dict]   # Tool calls made during turn
    status: str              # "completed" | "waiting" | "error"
    error: str | None
    duration_ms: int

class PTYOutputParser:
    """Parse interactive Claude Code output into structured data."""

    def parse_turn(self, raw: str) -> TurnResult:
        """Parse a single turn's output."""
        # Extract tool calls (Read, Write, Edit, Bash, Task)
        # Detect file modifications
        # Detect error states
        # Detect team operations (teammate spawned, message sent)
```

### 3.5 Modified Claude Adapter

The existing `ClaudeAdapter` gains a second execution path:

```python
class ClaudeAdapter(ToolchainAdapter):

    async def execute(self, manifest, workcell_path, timeout):
        mode = self._resolve_execution_mode(manifest)

        if mode == "interactive":
            return await self._execute_interactive(manifest, workcell_path, timeout)
        else:
            return await self._execute_print(manifest, workcell_path, timeout)

    async def _execute_interactive(self, manifest, workcell_path, timeout):
        """Execute via interactive PTY session with teams enabled."""
        session = PTYSession(
            executable=self.executable,
            cwd=workcell_path,
            env=self._build_env(manifest, workcell_path),
            model=self._resolve_model(manifest),
            timeout=int(timeout.total_seconds()),
            log_path=workcell_path / "logs" / "claude-pty.log",
        )

        try:
            await session.start()

            # Send the task prompt
            prompt = self._build_prompt(manifest, workcell_path)
            result = await session.send_prompt(prompt)

            # Wait for full completion (may involve multiple turns
            # if Claude spawns teammates)
            final = await session.wait_for_completion()

            # Parse into PatchProof (same as --print path)
            return self._build_proof_from_turn(final, manifest, workcell_path)

        finally:
            await session.shutdown()

    async def _execute_print(self, manifest, workcell_path, timeout):
        """Existing --print execution path (unchanged)."""
        # ... current execute() code moves here ...
```

### 3.6 Config Changes

```yaml
# .cyntra/config.yaml additions
toolchains:
  claude:
    enabled: true
    path: "claude"
    model: "opus"
    timeout_minutes: 60
    default_effort_level: "high"

    # Interactive PTY execution (for agent teams)
    interactive:
      enabled: true
      # When to use interactive mode instead of --print
      # "auto" = L/XL beads with topology match
      # "always" = all Claude dispatches use PTY
      # "never" = disable (same as current behavior)
      mode: "auto"
      # Turn completion detection
      quiescence_timeout_seconds: 10
      max_turn_duration_seconds: 1800
      # Stream raw PTY output to log
      log_raw_output: true

    # Agent teams (requires interactive.enabled = true)
    teams:
      enabled: true
      env:
        CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: "1"
      # Max teammates Claude can spawn per workcell
      max_teammates: 4
      # Teammate display mode (in-process for headless)
      teammate_mode: "in-process"
```

### 3.7 Routing Rule Update

```yaml
routing:
  rules:
    # L/XL beads → Claude interactive with teams
    - match:
        dk_size: ["L", "XL"]
        dk_risk: ["low", "medium"]
      use: [claude]
      # NEW: hint to use interactive mode
      execution_mode: "interactive"

    # Rest unchanged...
```

### 3.8 Telemetry Integration

The PTY adapter needs to emit the same telemetry events as the `--print` path:

```python
class PTYTelemetryBridge:
    """Bridge PTY output to the standard TelemetryWriter."""

    def __init__(self, telemetry: TelemetryWriter, parser: PTYOutputParser):
        self.telemetry = telemetry
        self.parser = parser

    def on_output_chunk(self, chunk: str):
        """Called for each chunk of PTY output."""
        self.telemetry.response_chunk(content=chunk)

        # Try to parse structured events from chunk
        parsed = self.parser.try_parse_event(chunk)
        if parsed:
            if parsed.type == "tool_call":
                self.telemetry.tool_call(parsed.tool, parsed.args)
            elif parsed.type == "file_write":
                self.telemetry.file_write(parsed.path)
            # etc.
```

### 3.9 Ralph Integration

Ralph needs awareness of interactive sessions:

```python
# In ralph.py - extend SessionManager
class SessionManager:
    def register_pty_session(self, issue_id: str, session: PTYSession):
        """Track active PTY session for an issue."""
        # Enables mid-execution analysis
        # Enables early termination on detected loops

    def check_pty_health(self, issue_id: str) -> bool:
        """Check if PTY session is still responsive."""
        # Detect hung sessions
```

## 4. Improvement Opportunities (Beyond PTY)

While implementing the PTY adapter, several other improvements are worth making:

### 4.1 Adapter Code Dedup

The sync/async split in `ClaudeAdapter` has significant duplication (~200 lines). Both `execute_sync` and `execute` do the same setup (topology skills, prompt building, aegis, logging) and parsing. Refactor to:

```python
async def execute(self, manifest, workcell_path, timeout):
    ctx = await self._prepare_execution(manifest, workcell_path)
    result = await self._run_subprocess(ctx, timeout)
    return await self._finalize_execution(ctx, result)

def execute_sync(self, manifest, workcell_path, timeout_seconds):
    """Thin sync wrapper."""
    return asyncio.run(self.execute(manifest, workcell_path, timedelta(seconds=timeout_seconds)))
```

### 4.2 Structured Output Mode

Claude Code supports `--output-format stream-json` which gives structured JSON events. The current adapter parses raw stdout text. Switching to stream-json would:
- Eliminate fragile regex-based output parsing
- Give precise tool call events
- Make telemetry bridging trivial
- Work for both `--print` and potentially interactive modes

### 4.3 Session Continuity (`--continue`)

Ralph's SessionManager tracks session state but `--continue` isn't used. For interactive mode, this becomes natural: the PTY session persists across retries within the same dispatch cycle.

### 4.4 Prompt Genome Rendering

Currently, prompt genomes are rendered inline in `_build_prompt()`. With interactive mode, the genome could be injected as a CLAUDE.md file in the workcell instead, keeping the interactive prompt cleaner.

## 5. Implementation Plan

### Phase 1: Foundation (PTY Session Manager)
**Files**: New `pty_session.py`, modify `pyproject.toml`
**Estimated effort**: M

1. Add `pexpect` dependency to `pyproject.toml`
2. Create `kernel/src/cyntra/core/adapters/pty_session.py`:
   - `PTYSession` class with `start()`, `send_prompt()`, `wait_for_completion()`, `shutdown()`
   - ANSI stripping utilities
   - Turn completion detection (prompt pattern + quiescence)
   - Raw output logging
3. Create `kernel/src/cyntra/core/adapters/pty_output_parser.py`:
   - `PTYOutputParser` with `parse_turn()`
   - `TurnResult` dataclass
   - Tool call extraction patterns
   - File modification detection
4. Unit tests for ANSI stripping, turn detection, output parsing

### Phase 2: Adapter Integration
**Files**: Modify `claude.py`, `base.py`
**Estimated effort**: M

1. Add `_resolve_execution_mode()` to `ClaudeAdapter`
2. Move current `execute()` body to `_execute_print()`
3. Add `_execute_interactive()` using `PTYSession`
4. Add `PTYTelemetryBridge` to bridge PTY output to `TelemetryWriter`
5. Update `_build_command()` to omit `--print` for interactive mode
6. Refactor sync/async duplication via `_prepare_execution()` / `_finalize_execution()`
7. Update `_build_env()` to inject teams env when interactive
8. Integration test: interactive execution on a trivial task

### Phase 3: Config + Routing
**Files**: Modify `.cyntra/config.yaml`, `routing.py`
**Estimated effort**: S

1. Add `interactive` config block to Claude toolchain config
2. Add `execution_mode` field to routing rules
3. Pass `execution_mode` hint through manifest to adapter
4. Update config schema validation
5. Verify backward compat: teams.enabled=false -> pure `--print` behavior

### Phase 4: Ralph + Lifecycle
**Files**: Modify `ralph.py`, `workcell/manager.py`
**Estimated effort**: S

1. Extend `SessionManager` with PTY session tracking
2. Add mid-execution health check for PTY sessions
3. Handle PTY-specific failure modes (hung session, zombie process)
4. Ensure workcell cleanup kills PTY processes
5. Archive PTY logs alongside stdout/stderr logs

### Phase 5: Topology Bridge
**Files**: Modify `topology/claude_compiler.py`, `topology/orchestrator.py`
**Estimated effort**: M

1. Update `ClaudeCompiler` to emit teams-aware skill instructions
2. When interactive mode is active, topology skills can reference `Task` tool with `team_name`
3. Orchestrator detects interactive execution and adjusts synthesis expectations
4. Test end-to-end: topology template -> Claude skill -> PTY execution -> team spawning

### Phase 6: Testing + Hardening
**Estimated effort**: M

1. Unit tests: PTY session start/stop, ANSI stripping, turn detection
2. Integration tests: full dispatch cycle with interactive mode
3. Timeout testing: ensure PTY sessions are killed on timeout
4. Ralph integration: verify circuit breaker trips on PTY failures
5. Regression: ensure `--print` mode is unchanged
6. E2B compatibility: PTY in cloud sandboxes (stretch goal, may not work)

## 6. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Turn detection unreliable | Medium | High | Use `--output-format stream-json` if available in interactive mode; fall back to quiescence timeout |
| Agent Teams API changes | Medium | Medium | Feature is experimental; pin to known-working Claude Code version |
| PTY cleanup failures (zombies) | Low | Medium | Process group kill in `finally` block; workcell cleanup verifies no orphans |
| Performance overhead | Low | Low | PTY only used for L/XL; XS/S/M stay on `--print` |
| E2B sandbox PTY support | High | Low | Mark as stretch goal; E2B may not allocate TTY |

## 7. Dependencies

- **pexpect** (pure Python, no native deps, well-maintained)
- Claude Code CLI with Agent Teams support (experimental)
- `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` env var

## 8. Success Criteria

1. L/XL beads routed to Claude execute via interactive PTY
2. Claude can spawn teammates within a workcell
3. Teams output is captured, parsed, and packaged into PatchProof
4. Quality gates run on the combined output (same as `--print` path)
5. XS/S/M beads continue using `--print` with zero behavioral change
6. Ralph detects and handles PTY-specific failures
7. Telemetry events flow correctly from PTY sessions
