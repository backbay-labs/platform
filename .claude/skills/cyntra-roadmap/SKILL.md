# Cyntra Roadmap Executor

> **Run the full Cyntra kernel roadmap (3 phases) with reproducible worktrees, subagents, and verification gates**

This is a meta-skill to execute the roadmap in:

- `kernel/docs/architecture/three-phase-roadmap.md`
- `kernel/docs/architecture/three-phase-roadmap.md` (links to all deep dives)

Supporting deep-dive docs:

- `kernel/docs/architecture/decision-theoretic-framing.md`
- `kernel/docs/architecture/kernel-mdp-spec.md`
- `kernel/docs/architecture/speculation-budgeting.md`
- `kernel/docs/architecture/hsm-policy-learning.md`
- `kernel/docs/architecture/closed-loop-stability.md`

## Commands

```
/cyntra-roadmap status
/cyntra-roadmap phase1
/cyntra-roadmap phase2
/cyntra-roadmap phase3
/cyntra-roadmap all
```

## Execution Model (recommended)

### Worktrees (one per phase)

Create long-lived worktrees so each phase can run in parallel without trampling:

1. `.worktrees/cyntra-roadmap-phase1` → `feature/cyntra-roadmap-phase1`
2. `.worktrees/cyntra-roadmap-phase2` → `feature/cyntra-roadmap-phase2`
3. `.worktrees/cyntra-roadmap-phase3` → `feature/cyntra-roadmap-phase3`

### Subagents (parallel workstreams)

Each phase decomposes into workstreams that can be executed in parallel. Use:

- `subagent-driven-development` for “FAST → THOROUGH” implementation
- `systematic-debugging` for failures
- `quality-gate-runner` / `deterministic-test-suite` for verification

## Global Guardrails (do not violate)

- **Never commit** runtime logs under `.cyntra/` or `kernel/.cyntra/`.
- Treat forbidden paths and security gates as **hard constraints** (no “tradeoffs”).
- Any policy/controller change must be behind **off/log/enforce** flags.
- Add structured logging **before** adding learning (Phase 1 precedes Phase 3).

## Phase Entrypoints

- Phase 1 skill: `/cyntra-roadmap-phase1`
- Phase 2 skill: `/cyntra-roadmap-phase2`
- Phase 3 skill: `/cyntra-roadmap-phase3`

## Verification Commands (baseline)

From repo root:

```bash
mise run test
```

Kernel loop sanity (Python):

```bash
mise run kernel-py
```

## Output Contract

For every phase, produce:

1. A concise PR-ready patch on its feature branch.
2. A phase report section updated in `kernel/docs/architecture/three-phase-roadmap.md`:
   - what shipped
   - invariants checked
   - measurable objective deltas (cost/throughput/safety) if available

