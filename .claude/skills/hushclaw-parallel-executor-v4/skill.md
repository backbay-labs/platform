---
name: hushclaw-parallel-executor-v4
description: Launch Phase 4 hushclaw workstreams (WS17-WS23) to complete v0.1.0 release
---

# Hushclaw Parallel Executor v4

Launch Phase 4 hushclaw workstreams (WS17-WS23) to complete v0.1.0 release.

## Important: Existing Repository

**The hushclaw repo exists at `../hushclaw`** with WS1-WS16 merged into main.

## Phase 4 Workstreams

| ID | Skill | Focus Area | Priority |
|----|-------|------------|----------|
| WS17 | `/hushclaw-ws17-oss-files` | SECURITY.md, CHANGELOG.md, CONTRIBUTING.md | P0 |
| WS18 | `/hushclaw-ws18-clippy-fixes` | Fix 4 clippy warnings | P1 |
| WS19 | `/hushclaw-ws19-typescript-sdk` | @hushclaw/sdk npm package | P1 |
| WS20 | `/hushclaw-ws20-cli-commands` | hush hash/sign/merkle commands | P2 |
| WS21 | `/hushclaw-ws21-policy-merge` | Policy extends/inheritance | P2 |
| WS22 | `/hushclaw-ws22-ci-hardening` | Integration tests + rate limiting | P1 |
| WS23 | `/hushclaw-ws23-service-files` | systemd + launchd service files | P2 |

## Dependencies

```
WS17 (OSS Files) ────────────→ (independent, P0)

WS18 (Clippy) ───────────────→ (independent, P1)

WS19 (TypeScript SDK) ───────→ (independent, P1)

WS20 (CLI Commands) ─────────→ (independent, P2)

WS21 (Policy Merge) ─────────→ (independent, P2)

WS22 (CI Hardening) ─────────→ (independent, P1)

WS23 (Service Files) ────────→ (independent, P2)
```

**All workstreams are independent - can run all 7 in parallel.**

## Recommended Execution Order

**Batch 1 (P0/P1 - Critical Path):**
- WS17: OSS Files (P0 - release blocker)
- WS18: Clippy Fixes (P1)
- WS19: TypeScript SDK (P1)
- WS22: CI Hardening (P1)

**Batch 2 (P2 - Nice-to-Have):**
- WS20: CLI Commands
- WS21: Policy Merge
- WS23: Service Files

Or run all 7 in parallel since they're independent.

## Execution

```
User: /hushclaw-parallel-executor-v4

Claude: Launching Phase 4 workstreams for v0.1.0 release completion...

1. Create worktrees for WS17-WS23
2. Dispatch 7 parallel agents
3. Monitor progress
```

## Implementation

### 1. Create Worktrees

```bash
cd /Users/connor/Medica/hushclaw
git worktree add ../hushclaw-ws17-oss-files -b hushclaw/ws17-oss-files
git worktree add ../hushclaw-ws18-clippy-fixes -b hushclaw/ws18-clippy-fixes
git worktree add ../hushclaw-ws19-typescript-sdk -b hushclaw/ws19-typescript-sdk
git worktree add ../hushclaw-ws20-cli-commands -b hushclaw/ws20-cli-commands
git worktree add ../hushclaw-ws21-policy-merge -b hushclaw/ws21-policy-merge
git worktree add ../hushclaw-ws22-ci-hardening -b hushclaw/ws22-ci-hardening
git worktree add ../hushclaw-ws23-service-files -b hushclaw/ws23-service-files
```

### 2. Agent Dispatch

For each workstream, spawn with Task tool:

```typescript
Task({
  subagent_type: "general-purpose",
  description: "Hushclaw WS{N}: {focus}",
  prompt: `
You are implementing workstream {N} of the hushclaw Phase 4 release completion.

## Your Focus
{workstream_description}

## Working Directory
/Users/connor/Medica/hushclaw-ws{N}-{name}/

## Key References
- /Users/connor/Medica/glia-fab/docs/hushclaw-migration/PLAN.md
- /Users/connor/Medica/hushclaw/README.md

## Existing Repo
The hushclaw repo has WS1-WS16 merged. You're on branch hushclaw/ws{N}-{name}.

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

- [ ] All 7 worktrees created
- [ ] All 7 agents dispatched
- [ ] WS17: SECURITY.md, CHANGELOG.md, CONTRIBUTING.md exist
- [ ] WS18: `cargo clippy` produces zero warnings
- [ ] WS19: @hushclaw/sdk builds and tests pass
- [ ] WS20: `hush hash/sign/merkle` commands work
- [ ] WS21: Policy `extends` field works
- [ ] WS22: Integration tests run in CI, rate limiting works
- [ ] WS23: systemd and launchd files exist

## Phase Summary

| Phase | Workstreams | Status |
|-------|-------------|--------|
| Phase 1 | WS1-WS5 | ✅ Complete |
| Phase 2 | WS6-WS10 | ✅ Complete |
| Phase 3 | WS11-WS16 | ✅ Complete |
| Phase 4 | WS17-WS23 | Ready to launch |

## Effort Estimates

| Priority | Workstreams | Est. Hours |
|----------|-------------|------------|
| P0 Critical | WS17 | 1-2 |
| P1 Important | WS18, WS19, WS22 | 8-12 |
| P2 Nice-to-have | WS20, WS21, WS23 | 8-12 |
| **Total** | **WS17-WS23** | **17-26** |

After Phase 4, hushclaw will be **100% complete for stable v0.1.0 release**.
