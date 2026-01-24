# Aegis Net Phase 1: Evidence Substrate

> **Benchmark corpus expansion, verifier harness, measurement reports**

## Overview

Establish Aegis Net's core credibility: third parties can verify work from portable artifacts, cheaply and reproducibly, for 2-3 job families.

**Duration:** 2-3 weeks equivalent work (70% already done)
**Working directory:** `.worktrees/aegis-phase-1`
**Branch:** `feature/aegis-phase1-substrate`

## Current Status (Already Implemented)

- [x] Receipt + bundle contract stabilized (CCJ v1)
- [x] `verify-bundle` CLI command
- [x] `verify-corpus` CLI command with JSON reports
- [x] Benchmark corpus with 12 bundles (3 job families)
- [x] Reproducible timestamps (context.json override)
- [x] 31 unit tests passing

## Remaining Work

### Workstream 1A: Benchmark Corpus Expansion

**Location:** `benchmarks/aegis-net-v1/`

Expand corpus from 12 to 50+ bundles with real-world examples:

Tasks:
1. Add 10+ code review bundles from actual kernel runs
2. Add 10+ fab asset bundles with realistic gate scores
3. Add 10+ play session bundles with actual telemetry
4. Add edge cases: large files, unicode, nested artifacts
5. Add failure mode bundles (corrupted hashes, missing files)
6. Update README with new bundle descriptions

### Workstream 1B: Verifier Harness Expansion

**Location:** `kernel/src/cyntra/trust/primitives/verifier.py`

Extend verifier to replay actual gates:

```python
# replay.py (new file)
class GateReplayer:
    """Replay gates from proof bundle to verify verdicts."""

    def replay_gate(self, bundle_dir: Path, gate_id: str) -> ReplayResult:
        """
        1. Load gate config from bundle
        2. Re-execute gate on artifacts
        3. Compare verdict to stored proof.json
        4. Return match/mismatch with timing
        """
```

Tasks:
1. Create `GateReplayer` class for deterministic gate replay
2. Add `cyntra trust replay-gate <bundle> --gate <id>` CLI
3. Implement replay for `pytest` gate type
4. Implement replay for `ruff` gate type
5. Implement replay for `fab-critics` gate type (if deterministic)
6. Add replay timing to corpus report

### Workstream 1C: Measurement Report Generator

**Location:** `kernel/src/cyntra/trust/primitives/reports.py`

Generate publishable distributions:

```python
# reports.py (new file)
@dataclass
class VerificationDistributions:
    """Publishable verification metrics."""

    time_to_verify: Distribution  # ms per bundle
    replay_cost_ratio: Distribution  # replay_time / original_time
    bundle_sizes: Distribution  # bytes
    pass_rates: dict[str, float]  # by job family
    availability_slos: dict[str, float]  # by storage type
```

Tasks:
1. Create `VerificationDistributions` dataclass
2. Add `cyntra trust report <corpus> --format [json|markdown|html]`
3. Generate time-to-verify distribution with percentiles
4. Generate replay cost ratio (if gate replay implemented)
5. Generate bundle size distribution
6. Add Markdown report template for publishing

### Workstream 1D: Multi-Region Availability Testing

**Location:** `kernel/src/cyntra/trust/availability/`

Test bundle availability SLOs:

Tasks:
1. Add `cyntra trust check-availability <pointer>` CLI
2. Implement multi-fetcher check (local, IPFS gateway, S3)
3. Add availability window verification
4. Create availability report for corpus
5. Add tests for availability checks

### Workstream 1E: Readiness Documentation

**Location:** `docs/analysis/aegis-net/`

Create implementation status documentation:

Tasks:
1. Create `readiness-table.md` with component status
2. Add repo paths for each implemented component
3. Add dates for each completion milestone
4. Create `phase-1-exit-criteria.md` checklist
5. Update `three-phase-plan.md` with Phase 1 completion status

## Execution Pattern

```
Subagent-driven parallel execution:

Workstream 1A (Corpus) ────────┐
Workstream 1B (Replay) ────────┤
Workstream 1C (Reports) ───────┼── Run in parallel
Workstream 1D (Availability) ──┤
Workstream 1E (Docs) ──────────┘

After all complete:
- Run full test suite: mise run test
- Use finishing-a-development-branch
```

## Exit Criteria (Gate to Phase 2)

- [ ] External party can reproduce receipt hash verification
- [ ] External party can reproduce deterministic gate verdicts
- [ ] Published distributions support "verification cheaper than dispute" thesis
- [ ] 50+ bundles in corpus covering 3+ job families
- [ ] Readiness table published with repo paths

## Commands

```bash
# Setup worktree
git worktree add .worktrees/aegis-phase-1 -b feature/aegis-phase1-substrate

# Verify corpus
cd .worktrees/aegis-phase-1
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --json

# Run tests
cd kernel && mise run test

# Generate report
cyntra trust report benchmarks/aegis-net-v1/bundles --format markdown
```

## Key Files

| Component | Path |
|-----------|------|
| Corpus | `benchmarks/aegis-net-v1/bundles/` |
| Generator | `benchmarks/aegis-net-v1/generate_corpus.py` |
| Verifier | `kernel/src/cyntra/trust/primitives/verifier.py` |
| CLI | `kernel/src/cyntra/infra/cli/main.py` |
| Tests | `kernel/tests/unit/trust/test_corpus_verification.py` |
| Plan | `docs/analysis/aegis-net/three-phase-plan.md` |
