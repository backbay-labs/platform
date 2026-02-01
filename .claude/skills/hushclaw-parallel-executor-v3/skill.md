---
name: hushclaw-parallel-executor-v3
description: Launch Phase 3 hushclaw workstreams (WS11-WS16) to close all gaps
---

# Hushclaw Parallel Executor v3

Launch Phase 3 hushclaw workstreams (WS11-WS16) to close all identified gaps.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** with WS1-WS10 already merged into main.

## Phase 3 Workstreams

| ID | Skill | Focus Area | Priority |
|----|-------|------------|----------|
| WS11 | `/hushclaw-ws11-cli-polish` | Shell completions + CLI tests | P0/P1 |
| WS12 | `/hushclaw-ws12-wasm-publishing` | npm publishing for @hushclaw/wasm | P0 |
| WS13 | `/hushclaw-ws13-python-enhancements` | Merkle, canonical JSON, PyO3 | P1 |
| WS14 | `/hushclaw-ws14-daemon-auth` | API authentication for hushd | P1 |
| WS15 | `/hushclaw-ws15-testing-infra` | Proptest, fuzzing, doc-tests | P1/P2 |
| WS16 | `/hushclaw-ws16-devops-polish` | Dependabot, Docker, Homebrew, SNI | P0/P2 |

## Dependencies

```
WS11 (CLI) ──────────────────────→ (independent)

WS12 (WASM Pub) ─────────────────→ (independent)

WS13 (Python) ───────────────────→ (independent)

WS14 (Daemon Auth) ──────────────→ (independent)

WS15 (Testing) ──────────────────→ (depends on WS11-WS14 for code to test)

WS16 (DevOps) ───────────────────→ (partially depends on WS11 for completions)
```

**Recommended parallel execution:**
- **Batch 1 (parallel):** WS11, WS12, WS13, WS14
- **Batch 2 (after Batch 1):** WS15, WS16

Or run all 6 in parallel since dependencies are soft.

## Execution

```
User: /hushclaw-parallel-executor-v3

Claude: Launching Phase 3 workstreams for hushclaw gap closure...

1. Create worktrees for WS11-WS16
2. Dispatch 6 parallel agents
3. Monitor progress
```

## Implementation

### 1. Create Worktrees

```bash
cd /Users/connor/Medica/hushclaw
git worktree add ../hushclaw-ws11-cli-polish -b hushclaw/ws11-cli-polish
git worktree add ../hushclaw-ws12-wasm-publishing -b hushclaw/ws12-wasm-publishing
git worktree add ../hushclaw-ws13-python-enhancements -b hushclaw/ws13-python-enhancements
git worktree add ../hushclaw-ws14-daemon-auth -b hushclaw/ws14-daemon-auth
git worktree add ../hushclaw-ws15-testing-infra -b hushclaw/ws15-testing-infra
git worktree add ../hushclaw-ws16-devops-polish -b hushclaw/ws16-devops-polish
```

### 2. Agent Dispatch

For each workstream, spawn with Task tool:

```typescript
Task({
  subagent_type: "general-purpose",
  description: "Hushclaw WS{N}: {focus}",
  prompt: `
You are implementing workstream {N} of the hushclaw Phase 3 gap closure.

## Your Focus
{workstream_description}

## Working Directory
/Users/connor/Medica/hushclaw-ws{N}-{name}/

## Key References
- /Users/connor/Medica/glia-fab/docs/hushclaw-migration/PLAN.md
- /Users/connor/Medica/hushclaw/README.md

## Existing Repo
The hushclaw repo has WS1-WS10 merged. You're on branch hushclaw/ws{N}-{name}.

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

- [ ] All 6 worktrees created
- [ ] All 6 agents dispatched
- [ ] WS11: Shell completions work, 10+ CLI tests pass
- [ ] WS12: @hushclaw/wasm npm publishing works
- [ ] WS13: Merkle + canonical JSON in Python, PyO3 builds
- [ ] WS14: hushd has API key authentication
- [ ] WS15: 15+ proptest, 3+ fuzz targets, doc-tests run
- [ ] WS16: Dependabot, Docker Compose, SNI extraction

## Phase Summary

| Phase | Workstreams | Status |
|-------|-------------|--------|
| Phase 1 | WS1-WS5 | ✅ Complete |
| Phase 2 | WS6-WS10 | ✅ Complete |
| Phase 3 | WS11-WS16 | Ready to launch |

## Effort Estimates

| Priority | Workstreams | Est. Hours |
|----------|-------------|------------|
| P0 Critical | WS11, WS12, WS16 (partial) | 4-7 |
| P1 Important | WS13, WS14, WS15 (partial) | 16-28 |
| P2 Nice-to-have | WS15, WS16 (partial) | 10-20 |
| **Total** | **WS11-WS16** | **30-55** |

After Phase 3, hushclaw will be **100% ready for v0.1.0 release**.
