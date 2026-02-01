# Kernel Architecture Migration - Handoff Document

**Date:** 2026-01-15
**Status:** In Progress (Phases 1-5 Complete)
**Plan Reference:** `docs/plans/2026-01-15-kernel-architecture-spec.md`

---

## Executive Summary

We are executing a large-scale restructuring of `kernel/src/cyntra/` from 50 flat packages into 7 super-packages with enforced dependency rules. This is a "big-bang" migration with no deprecation shims.

**Progress: 5 of 9 phases complete.**

---

## Completed Phases

### Pre-work: Fab Hexagonal Migration
- **Commit:** `cec5bad3`
- Committed existing fab internal restructuring (282 files)
- Fab now has hexagonal architecture: `core/`, `stages/`, `critics/`, `adapters/`, `domain/`, `infra/`, `api/`

### Phase 1: Create Super-Package Structure
- **Commit:** `219982ee`
- Created 6 new super-package directories with `__init__.py` files
- Structure: `core/`, `cognition/`, `eval/`, `infra/`, `domain/`, `trust/` (fab already existed)

### Phase 2: Move trust/ Packages
- **Commit:** `3aba3fb7`
- Moved 8 packages into `trust/`:
  - `attestation/`, `shields/`, `aegis/`, `membrane/`, `federation/`, `settlement/`, `network/`, `ledger/`
- Existing `trust/*.py` files moved to `trust/primitives/`
- Updated 106 files with new import paths

### Phase 3: Move domain/ Packages
- **Commit:** `c265fca3`
- Moved 8 packages into `domain/`:
  - `skills/`, `terraform/`, `ui/`, `audio/`, `backbay/`, `cockpit/`, `research/`, `immersa/`
- Updated 230 files

### Phase 4: Move cognition/ Packages
- **Commit:** `5605dd9e`
- Moved 7 packages into `cognition/`:
  - `memory/`, `dynamics/`, `evolve/`, `sleeptime/`, `planner/`, `rollouts/`, `topics/`
- Updated 167 files

### Phase 5: Move eval/ Packages
- **Commit:** `8c40b2a5`
- Moved 8 packages into `eval/`:
  - `bench/`, `benches/`, `playtest/`, `universe/`, `scenarios/`, `tournaments/`, `critics/`, `strategy/`
- Updated 160 files

---

## Remaining Phases

### Phase 6: Move core/ Packages + Split Large Files (HIGH RISK)

**Packages to move:**
```
kernel/scheduler.py   → core/scheduler/scheduler.py
kernel/dispatcher.py  → core/dispatcher/dispatcher.py
kernel/verifier.py    → core/verifier/verifier.py
kernel/runner.py      → core/runner/ (SPLIT: runner.py, context.py, loop.py)
kernel/sentinel.py    → core/sentinel/ (SPLIT into multiple files)
kernel/config.py      → core/scheduler/routing.py
state/                → core/state/
workcell/             → core/workcell/
adapters/             → core/adapters/
gates/                → core/gates/
control/              → core/control/
manifests/            → core/manifests/
providers/            → core/providers/
```

**Large file splits required:**
| File | Lines | Split Into |
|------|-------|------------|
| `kernel/runner.py` | ~2,145 | `runner.py`, `context.py`, `loop.py` |
| `kernel/sentinel.py` | ~2,019 | `base.py`, `bead_gardener.py`, `doc_sync.py`, `memory_gardener.py`, `security.py`, `manager.py` |

**Import pattern:**
```python
from cyntra.kernel → from cyntra.core
from cyntra.state → from cyntra.core.state
from cyntra.workcell → from cyntra.core.workcell
from cyntra.adapters → from cyntra.core.adapters
from cyntra.gates → from cyntra.core.gates
```

### Phase 7: Move infra/ Packages + Decompose CLI (HIGH RISK)

**Packages to move:**
```
api/           → infra/api/
mcp/           → infra/mcp/
observability/ → infra/observability/
hooks/         → infra/hooks/
prompts/       → infra/prompts/
cloud/         → infra/cloud/
gpu_pool/      → infra/gpu_pool/
indexing/      → infra/indexing/
```

**CLI decomposition (7,384 lines):**
| Command Group | Target File |
|---------------|-------------|
| `run`, `status`, `workcell` | `infra/cli/kernel.py` |
| `gate`, `render`, `world`, `fab-*` | `infra/cli/fab.py` |
| `test`, `lint`, `bench`, `check` | `infra/cli/dev.py` |
| `keys`, `config`, `init` | `infra/cli/admin.py` |
| `evolve`, `genome`, `pareto` | `infra/cli/evolve.py` |
| Shared utilities | `infra/cli/common.py` |

**Root `cli.py` becomes thin wrapper:**
```python
from cyntra.infra.cli import main
if __name__ == "__main__":
    main()
```

**Entry points in `pyproject.toml` must be updated.**

### Phase 8: Complete fab/ Internal Migration

Reference: `docs/plans/2026-01-15-fab-legacy-migration.md`

- Delete 14 superseded legacy files
- Move remaining 40 legacy files to proper locations within fab/
- Keep 4 thin entry points

### Phase 9: Cleanup and Validation

1. Verify no orphaned files at top level
2. Run `python scripts/check_all_exports.py` (all `__all__` defined)
3. Run `lint-imports` (dependency rules pass)
4. Run full test suite
5. Verify all entry points work

---

## Current Directory State

```
kernel/src/cyntra/
├── core/           ✅ Created (empty, awaiting Phase 6)
├── cognition/      ✅ Complete (7 sub-packages)
├── eval/           ✅ Complete (8 sub-packages)
├── infra/          ✅ Created (empty, awaiting Phase 7)
├── domain/         ✅ Complete (8 sub-packages)
├── trust/          ✅ Complete (9 sub-packages)
├── fab/            ✅ Hexagonal architecture in place
│
├── kernel/         ⏳ Awaiting Phase 6 → core/
├── state/          ⏳ Awaiting Phase 6 → core/state/
├── workcell/       ⏳ Awaiting Phase 6 → core/workcell/
├── adapters/       ⏳ Awaiting Phase 6 → core/adapters/
├── gates/          ⏳ Awaiting Phase 6 → core/gates/
├── control/        ⏳ Awaiting Phase 6 → core/control/
├── manifests/      ⏳ Awaiting Phase 6 → core/manifests/
├── providers/      ⏳ Awaiting Phase 6 → core/providers/
│
├── api/            ⏳ Awaiting Phase 7 → infra/api/
├── mcp/            ⏳ Awaiting Phase 7 → infra/mcp/
├── observability/  ⏳ Awaiting Phase 7 → infra/observability/
├── hooks/          ⏳ Awaiting Phase 7 → infra/hooks/
├── prompts/        ⏳ Awaiting Phase 7 → infra/prompts/
├── cloud/          ⏳ Awaiting Phase 7 → infra/cloud/
├── gpu_pool/       ⏳ Awaiting Phase 7 → infra/gpu_pool/
├── indexing/       ⏳ Awaiting Phase 7 → infra/indexing/
│
└── cli.py          ⏳ Awaiting Phase 7 → infra/cli/ (decomposed)
```

---

## Migration Commands Reference

**Move packages:**
```bash
git mv <source> <dest>/
```

**Update imports (example for core):**
```bash
cd /Users/connor/Medica/glia-fab
find kernel/src kernel/tests -name "*.py" -print0 | xargs -0 perl -i -pe \
  's/from cyntra\.kernel\b/from cyntra.core/g;
   s/from cyntra\.state\b/from cyntra.core.state/g;
   s/from cyntra\.workcell\b/from cyntra.core.workcell/g'
```

**Verify imports:**
```bash
cd kernel && python -c "import cyntra.core; print('OK')"
```

**Commit pattern:**
```bash
git add -A && git commit -m "$(cat <<'EOF'
refactor(kernel): <description>

<details>

This is Phase N of the kernel architecture migration per:
docs/plans/2026-01-15-kernel-architecture-spec.md

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>
EOF
)"
```

---

## Risks and Considerations

### Phase 6 Risks
- `kernel/` package contains core scheduler/dispatcher/verifier - many imports
- Large file splits require careful seam identification
- The `kernel/runner.py` split needs to maintain the main loop logic

### Phase 7 Risks
- CLI decomposition is the largest single-file change (7,384 lines)
- Entry points in `pyproject.toml` must be updated atomically
- MCP server and API server have many consumers

### Testing Strategy
After each phase:
1. `python -c "import cyntra.<package>"` for basic import test
2. `pytest kernel/tests/ -x` for quick validation (stop on first failure)
3. Full test suite before final commit

---

## Git Commit History

```
8c40b2a5 refactor(kernel): consolidate eval packages into eval/ super-package
5605dd9e refactor(kernel): consolidate cognition packages into cognition/ super-package
c265fca3 refactor(kernel): consolidate domain packages into domain/ super-package
3aba3fb7 refactor(kernel): consolidate trust packages into trust/ super-package
219982ee refactor(kernel): create super-package directory structure
cec5bad3 refactor(fab): implement hexagonal architecture migration
```

---

## Next Steps for Continuing Agent

1. **Read the full plan:** `docs/plans/2026-01-15-kernel-architecture-spec.md`
2. **Start Phase 6:** Move core/ packages (highest risk phase)
   - Begin with simpler moves (`state/`, `workcell/`, `adapters/`, `gates/`)
   - Then tackle `kernel/` package moves
   - Finally, split large files (`runner.py`, `sentinel.py`)
3. **Use TodoWrite** to track progress within the phase
4. **Commit after each logical chunk** for easier rollback if needed
5. **Report progress** after completing Phase 6 before starting Phase 7
