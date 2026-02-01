---
name: hushclaw-parallel-executor
description: Launch all hushclaw implementation workstreams in parallel
---

# Hushclaw Parallel Executor

Launch all hushclaw × OpenClaw integration workstreams in parallel using isolated git worktrees.

## Important: Existing Repository

**The hushclaw OSS repository already exists at `../hushclaw`** (sibling to glia-fab).
Workstreams should work within this existing repo structure rather than creating from scratch.

## Workstreams

| ID | Skill | Focus Area | Priority |
|----|-------|------------|----------|
| WS1 | `/hushclaw-ws1-oss-repo` | Create hushclaw OSS repository structure | P0 |
| WS2 | `/hushclaw-ws2-plugin-scaffold` | OpenClaw plugin scaffold (PR 1) | P0 |
| WS3 | `/hushclaw-ws3-guards` | Full guard suite implementation (PR 2) | P1 |
| WS4 | `/hushclaw-ws4-agent-security` | Agent-aware security + CLI (PR 3) | P1 |
| WS5 | `/hushclaw-ws5-docs` | Documentation site + examples | P1 |

## Execution

```
User: /hushclaw-parallel-executor

Claude: Launching 5 parallel workstreams for hushclaw implementation...

[Spawn 5 Task agents with subagent_type=general-purpose, each invoking their respective skill]
```

## Implementation

1. **Create worktrees** for each workstream:
   ```bash
   git worktree add ../hushclaw-ws1-oss-repo -b hushclaw/ws1-oss-repo
   git worktree add ../hushclaw-ws2-plugin -b hushclaw/ws2-plugin-scaffold
   git worktree add ../hushclaw-ws3-guards -b hushclaw/ws3-guards
   git worktree add ../hushclaw-ws4-agent -b hushclaw/ws4-agent-security
   git worktree add ../hushclaw-ws5-docs -b hushclaw/ws5-docs
   ```

2. **Dispatch parallel agents** with Task tool:
   - Each agent receives its skill prompt
   - Agents work in isolated worktrees
   - Progress tracked via task system

3. **Coordination**:
   - WS1 (OSS repo) and WS2 (plugin) can run fully in parallel
   - WS3 (guards) depends on WS1 for crate structure
   - WS4 (agent security) depends on WS2 for plugin structure
   - WS5 (docs) can run in parallel with all

## Dependencies

```
WS1 (OSS repo) ──────────────────┐
                                 ├──→ WS3 (guards)
WS2 (plugin) ────────────────────┤
                                 └──→ WS4 (agent security)

WS5 (docs) ──────────────────────────→ (independent)
```

## Methodology

Each workstream agent MUST follow this workflow using superpowers skills:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan before coding
2. **`/superpowers:subagent-driven-development`** - Execute plan with fast iteration + thorough review
3. **`/superpowers:executing-plans`** - Follow plan with review checkpoints
4. **`/superpowers:verification-before-completion`** - Verify all work before marking complete

## Agent Dispatch Template

For each workstream, spawn with:

```typescript
Task({
  subagent_type: "general-purpose",
  description: "Hushclaw WS{N}: {focus}",
  prompt: `
You are implementing workstream {N} of the hushclaw × OpenClaw integration.

## Your Focus
{workstream_description}

## Working Directory
../hushclaw-ws{N}-{name}/

## Key References
- OPENCLAW_HUSHCLAW_INTEGRATION_REPORT.md (synthesis)
- HUSH_ENGINE_INTEGRATION.md (API design)
- RUNTIME_ENFORCEMENT_PLAN.md (guards)
- docs/hushclaw-migration/OPENCLAW_CUTLINES.md (boundaries)

## Existing Repo
The hushclaw repo already exists at ../hushclaw. Work within that structure.

## Your Deliverables
{deliverables}

## Constraints
- Stay within your workstream scope
- Create working code, not stubs
- Include tests for all new code
- Follow existing code patterns

## Required Workflow
1. First use /superpowers:writing-plans to create your implementation plan
2. Then use /superpowers:subagent-driven-development to execute with fast iteration
3. Use /superpowers:verification-before-completion before marking done

Begin by invoking the writing-plans skill.
`,
  run_in_background: true
})
```

## Success Criteria

- [ ] All 5 worktrees created
- [ ] All 5 agents dispatched
- [ ] Each workstream has clear deliverables
- [ ] No blocking dependencies in initial dispatch
