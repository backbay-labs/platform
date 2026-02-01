---
name: hushclaw-parallel-executor-v2
description: Launch Phase 2 hushclaw workstreams (WS6-WS10) in parallel
---

# Hushclaw Parallel Executor v2

Launch Phase 2 hushclaw workstreams (WS6-WS10) to complete the migration.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** with WS1-WS4 already merged into main.
WS5 (Documentation) may still be running.

## Phase 2 Workstreams

| ID | Skill | Focus Area | Priority |
|----|-------|------------|----------|
| WS6 | `/hushclaw-ws6-wasm` | WASM bindings (hush-wasm) | P1 |
| WS7 | `/hushclaw-ws7-irm` | Isolation Runtime Manager | P1 |
| WS8 | `/hushclaw-ws8-daemon` | Full hushd daemon | P1 |
| WS9 | `/hushclaw-ws9-python-sdk` | Python SDK (hush-py) | P2 |
| WS10 | `/hushclaw-ws10-publishing` | Publishing & dev tooling | P2 |

## Dependencies

```
WS6 (WASM) ──────────────────────→ (independent, needs hush-core)

WS7 (IRM) ───────────────────────→ (independent)

WS8 (Daemon) ────────────────────→ (depends on WS7 IRM for sandbox)

WS9 (Python) ────────────────────→ (independent)

WS10 (Publishing) ───────────────→ (depends on WS6, WS9 for packages)
```

**Recommended parallel execution:**
- **Batch 1 (parallel):** WS6, WS7, WS9
- **Batch 2 (after WS7):** WS8
- **Batch 3 (after WS6, WS9):** WS10

Or run all 5 in parallel if dependencies can be stubbed.

## Execution

```
User: /hushclaw-parallel-executor-v2

Claude: Launching Phase 2 workstreams for hushclaw...

1. Create worktrees for WS6-WS10
2. Dispatch 5 parallel agents
3. Monitor progress
```

## Implementation

### 1. Create Worktrees

```bash
cd /Users/connor/Medica/hushclaw
git worktree add ../hushclaw-ws6-wasm -b hushclaw/ws6-wasm
git worktree add ../hushclaw-ws7-irm -b hushclaw/ws7-irm
git worktree add ../hushclaw-ws8-daemon -b hushclaw/ws8-daemon
git worktree add ../hushclaw-ws9-python -b hushclaw/ws9-python-sdk
git worktree add ../hushclaw-ws10-publish -b hushclaw/ws10-publishing
```

### 2. Agent Dispatch

For each workstream, spawn with Task tool:

```typescript
Task({
  subagent_type: "general-purpose",
  description: "Hushclaw WS{N}: {focus}",
  prompt: `
You are implementing workstream {N} of the hushclaw Phase 2 migration.

## Your Focus
{workstream_description}

## Working Directory
/Users/connor/Medica/hushclaw-ws{N}-{name}/

## Key References
- /Users/connor/Medica/glia-fab/docs/hushclaw-migration/PLAN.md
- /Users/connor/Medica/hushclaw/README.md

## Existing Repo
The hushclaw repo has WS1-WS4 merged. You're on branch hushclaw/ws{N}-{name}.

## Skill Reference
Read the full skill at: /Users/connor/Medica/glia-fab/.claude/skills/hushclaw-ws{N}-{name}/skill.md

## Required Workflow
1. Use /superpowers:writing-plans to create your implementation plan
2. Use /superpowers:subagent-driven-development for fast iteration
3. Use /superpowers:verification-before-completion before marking done

Begin by reading the skill file, then invoke the writing-plans skill.
`,
  run_in_background: true
})
```

## Methodology

Each workstream agent MUST follow this workflow:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review
3. **`/superpowers:verification-before-completion`** - Verify all work before complete

## Success Criteria

- [ ] All 5 worktrees created
- [ ] All 5 agents dispatched
- [ ] WS6: WASM builds, tests pass
- [ ] WS7: IRM trait and implementations complete
- [ ] WS8: hushd serves API, audit works
- [ ] WS9: Python package installable, tests pass
- [ ] WS10: CI workflows, tooling configured

## Phase 2 vs Phase 1 Summary

| Phase | Workstreams | Status |
|-------|-------------|--------|
| Phase 1 | WS1-WS5 | ✅ Complete (WS5 may still be running) |
| Phase 2 | WS6-WS10 | Ready to launch |
