# Fab Legacy Migration Plan

**Date:** 2026-01-15
**Status:** Draft
**Context:** Completing the fab architecture migration from legacy monolithic code to the new hexagonal architecture defined in `2026-01-14-fab-architecture-proposal.md`

---

## Executive Summary

The new fab architecture (`core/`, `stages/`, `critics/`, `adapters/`, `domain/`, `infra/`, `api/`) is implemented and functional. However, ~58 legacy files remain at `kernel/src/cyntra/fab/*.py` that need migration. This plan defines:

1. **What moves where** - Complete file-by-file mapping
2. **What gets deleted** - Superseded code removal
3. **Migration order** - Phased approach with testing gates
4. **Risk mitigation** - Rollback strategies

---

## Current State

### New Architecture (Implemented)

```
kernel/src/cyntra/fab/
├── core/           # ✅ Complete - Stage, backend, artifact, gate, repair, pipeline abstractions
├── stages/         # ✅ Complete - 11 stage executors registered
├── critics/        # ✅ Complete - Geometry, visual, game-ready, scene critics
├── adapters/       # ✅ Partial - Blender, Godot, ML, ComfyUI, RunPod, Nitrogen
├── domain/         # ✅ Partial - Materials, themes, scaffolds, outora
├── infra/          # ✅ Complete - Config, logging, storage
└── api/            # ✅ Complete - WorldRunner, gate, CLI
```

### Legacy Code (To Migrate)

```
kernel/src/cyntra/fab/*.py  # 58 files at top level
```

**Breakdown:**
- Core pipeline (7 files) - `world_runner.py`, `stage_executor.py`, etc.
- Themes (4 files) - Not yet in `domain/themes/`
- Materials (2 files) - Not yet in `domain/materials/`
- Mesh utilities (6 files) - No `domain/meshes/`
- RunPod/External (7 files) - Not consolidated in `adapters/`
- Playtest (5 files) - Scattered
- Infrastructure (10 files) - Not in `infra/`
- Domain-specific (17 files) - Various utilities

---

## Design Principles

### 1. No Shims - Direct Migration
Legacy files are moved directly to new locations. No backward-compatibility shims. External code must update imports.

### 2. Delete Superseded Code
If new implementation exists, delete the legacy version entirely.

### 3. Consolidate by Domain
Group related functionality into cohesive modules.

### 4. Adapter Pattern for External Services
All external service integrations (RunPod, Nitrogen, GameVLA) become adapters with protocol interfaces.

### 5. Feature Flag for Pipeline Selection
During transition, `FAB_PIPELINE` env var selects `core` (new) or `legacy` (old).

---

## Migration Phases

### Phase 1: Flip Pipeline Default

**Goal:** Make `core` pipeline the default, validate stability.

**Changes:**
```python
# fab/world_runner.py line 617
def run_world(
    ...
    pipeline: str = "core",  # Changed from "legacy"
) -> bool:
```

**Environment Override:**
```bash
FAB_PIPELINE=legacy fab-world build ...  # Force legacy if needed
```

**Validation:**
- Run full test suite with `pipeline=core`
- Build 3+ world configs end-to-end
- Compare outputs between legacy and core

**Exit Criteria:** Core pipeline passes all tests, produces equivalent outputs.

---

### Phase 2: Delete Core Pipeline Legacy Files

Once core pipeline is validated, delete legacy implementations that are superseded.

| File | Action | Reason |
|------|--------|--------|
| `stage_executor.py` | DELETE | Superseded by `core/stage/registry.py` + `stages/*/executor.py` |
| `world_runner.py` | KEEP (reduced) | Keep `run_world()` entry point, remove `WorldRunner` class |
| `world.py` | KEEP | CLI entry point, delegates to `api/` |
| `iteration.py` | DELETE | Superseded by `core/repair/` |

**Reduced `world_runner.py`:**
```python
"""World runner entry points."""

from pathlib import Path
from typing import Any

def run_world(
    world_path: Path,
    output_dir: Path,
    seed: int | None = None,
    param_overrides: dict[str, Any] | None = None,
    until_stage: str | None = None,
    from_stage: str | None = None,
    resume: bool = False,
    prune_intermediates: bool = False,
) -> bool:
    """Run a world build using the core pipeline."""
    from cyntra.fab.api.runner import WorldRunner
    from cyntra.fab.core.pipeline import load_world_config

    config = load_world_config(world_path)
    runner = WorldRunner(
        world_config=config,
        run_dir=output_dir,
        seed=seed,
        param_overrides=param_overrides,
        until_stage=until_stage,
        from_stage=from_stage,
        resume=resume,
        prune_intermediates=prune_intermediates,
    )
    return runner.run()
```

---

### Phase 3: Consolidate Domain Modules

#### 3a. Themes → `domain/themes/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `theme_analytics.py` | `domain/themes/analytics.py` | MOVE |
| `theme_gate.py` | `domain/themes/gate.py` | MOVE |
| `theme_preview_server.py` | `domain/themes/preview_server.py` | MOVE |
| `theme_report.py` | `domain/themes/report.py` | MOVE |

**Update `domain/themes/__init__.py`:**
```python
from .theme import Theme, ThemeConfig
from .discovery import discover_themes
from .inheritance import resolve_theme_chain
from .prompts import generate_theme_prompt
from .analytics import ThemeAnalytics
from .gate import ThemeGate
from .preview_server import ThemePreviewServer
from .report import generate_theme_report
```

#### 3b. Materials → `domain/materials/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `material_postprocess.py` | `domain/materials/postprocess.py` | MOVE |
| `procedural_material_batch.py` | `domain/materials/procedural_batch.py` | MOVE |

#### 3c. Create `domain/meshes/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `mesh_generator.py` | — | DELETE (superseded by `stages/mesh_gen/`) |
| `mesh_batch.py` | `domain/meshes/batch.py` | MOVE |
| `mesh_library.py` | `domain/meshes/library.py` | MOVE |
| `mesh_optimizer.py` | `domain/meshes/optimizer.py` | MOVE |
| `mesh_critic.py` | — | DELETE (superseded by `critics/geometry/`) |
| `point_cloud.py` | `domain/geometry/point_cloud.py` | MOVE |

**Create `domain/meshes/__init__.py`:**
```python
"""Mesh domain utilities."""

from .batch import MeshBatch, batch_process_meshes
from .library import MeshLibrary
from .optimizer import MeshOptimizer, optimize_mesh

__all__ = [
    "MeshBatch",
    "MeshLibrary",
    "MeshOptimizer",
    "batch_process_meshes",
    "optimize_mesh",
]
```

#### 3d. Create `domain/generators/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `concept_generator.py` | `domain/generators/concept.py` | MOVE |
| `moodboard_generator.py` | `domain/generators/moodboard.py` | MOVE |
| `realm_generator.py` | `domain/generators/realm.py` | MOVE |
| `reference_generation.py` | `domain/generators/reference.py` | MOVE |
| `moodboard.py` | `domain/generators/moodboard_types.py` | MOVE |

#### 3e. Create `domain/publishing/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `asset_proof.py` | `domain/publishing/proof.py` | MOVE |
| `publish_asset.py` | `domain/publishing/publish.py` | MOVE |

#### 3f. Create `domain/analysis/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `trajectory_space.py` | `domain/analysis/trajectory.py` | MOVE |
| `temporal_packager.py` | `domain/analysis/temporal.py` | MOVE |
| `ab_testing.py` | `domain/testing/ab.py` | MOVE |
| `regression.py` | `domain/testing/regression.py` | MOVE |

---

### Phase 4: Consolidate Adapters

#### 4a. RunPod → `adapters/runpod/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `gen3r_runpod.py` | `adapters/runpod/gen3r.py` | MOVE |
| `nitrogen_runpod.py` | `adapters/runpod/nitrogen.py` | MOVE |
| `realm_runpod.py` | `adapters/runpod/realm.py` | MOVE |
| `worldplay_runpod.py` | `adapters/runpod/worldplay.py` | MOVE |
| `runpod_manager.py` | `adapters/runpod/manager.py` | MOVE |

**Create `adapters/runpod/__init__.py`:**
```python
"""RunPod GPU compute adapters."""

from .manager import RunPodManager, PodConfig, PodHandle
from .gen3r import Gen3RRunPodAdapter
from .nitrogen import NitrogenRunPodAdapter
from .realm import RealmRunPodAdapter
from .worldplay import WorldPlayRunPodAdapter

__all__ = [
    "RunPodManager",
    "PodConfig",
    "PodHandle",
    "Gen3RRunPodAdapter",
    "NitrogenRunPodAdapter",
    "RealmRunPodAdapter",
    "WorldPlayRunPodAdapter",
]
```

#### 4b. Nitrogen → `adapters/nitrogen/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `nitrogen_client.py` | `adapters/nitrogen/client.py` | MOVE |
| `nitrogen_benchmark.py` | `adapters/nitrogen/benchmark.py` | MOVE |

#### 4c. GameVLA/Playtest → `adapters/gamevla/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `gamevla_bridge.py` | `adapters/gamevla/bridge.py` | MOVE |
| `policy_providers.py` | `adapters/gamevla/policy.py` | MOVE |
| `playability_metrics.py` | `adapters/godot/metrics.py` | MOVE |

#### 4d. Consolidate Godot Adapters

| Legacy File | Target | Action |
|-------------|--------|--------|
| `godot.py` | `adapters/godot/export_gate.py` | MOVE |
| `playability_gate.py` | `adapters/godot/playability_gate.py` | MERGE with existing `playability.py` |

---

### Phase 5: Consolidate Infrastructure

#### 5a. Config → `infra/config/`

| Legacy File | Target | Action |
|-------------|--------|--------|
| `config.py` | `infra/config/fab_config.py` | MOVE |
| `gameplay_config.py` | `infra/config/gameplay.py` | MOVE |
| `world_config.py` | — | DELETE (use `core/pipeline/world_config.py`) |
| `world_manifest.py` | — | DELETE (use `core/pipeline/manifest.py`) |

#### 5b. Storage/Logging

| Legacy File | Target | Action |
|-------------|--------|--------|
| `vault.py` | — | DELETE (use `infra/storage/vault.py`) |
| `dynamics_logger.py` | — | DELETE (use `infra/logging/dynamics.py`) |

#### 5c. Clients

| Legacy File | Target | Action |
|-------------|--------|--------|
| `comfyui_client.py` | — | DELETE (use `adapters/comfyui/client.py`) |

---

### Phase 6: Playtest Integration

Move playtest-related code to proper locations:

| Legacy File | Target | Action |
|-------------|--------|--------|
| `episode_trace.py` | `core/playtest/episode_trace.py` | MOVE |
| `state.py` | — | MERGE into `core/state/` |

**Create `core/playtest/`:**
```
core/playtest/
├── __init__.py
├── episode_trace.py      # EpisodeTrace schema
├── metrics.py            # Playtest metrics
└── policy.py             # Policy providers protocol
```

---

### Phase 7: Delete Remaining Legacy Files

After all migrations, evaluate remaining files:

| File | Action | Reason |
|------|--------|--------|
| `styleframe.py` | DELETE | Unused |
| `lod_generator.py` | MOVE to `domain/meshes/lod.py` | Still used |
| `multi_category.py` | DELETE | Unused |
| `vote_pack.py` | MOVE to `core/speculation/` | Used by kernel |
| `workflow_registry.py` | DELETE | Unused |
| `performance_gate.py` | MOVE to `critics/performance/` | Still used |
| `templates.py` | DELETE | Superseded by `stages/template/` |
| `render.py` | DELETE | Superseded by `adapters/blender/render_harness.py` |
| `gate.py` | KEEP (reduced) | Entry point for `api/gate.py` |

---

## Complete File Migration Matrix

### DELETE (Superseded)

| File | Superseded By |
|------|---------------|
| `stage_executor.py` | `core/stage/` + `stages/` |
| `iteration.py` | `core/repair/` |
| `mesh_generator.py` | `stages/mesh_gen/` |
| `mesh_critic.py` | `critics/geometry/` |
| `world_config.py` | `core/pipeline/world_config.py` |
| `world_manifest.py` | `core/pipeline/manifest.py` |
| `vault.py` | `infra/storage/vault.py` |
| `dynamics_logger.py` | `infra/logging/dynamics.py` |
| `comfyui_client.py` | `adapters/comfyui/client.py` |
| `templates.py` | `stages/template/` |
| `render.py` | `adapters/blender/render_harness.py` |
| `styleframe.py` | Unused |
| `multi_category.py` | Unused |
| `workflow_registry.py` | Unused |

**Total: 14 files to delete**

### MOVE (To New Locations)

| File | Target |
|------|--------|
| `theme_analytics.py` | `domain/themes/analytics.py` |
| `theme_gate.py` | `domain/themes/gate.py` |
| `theme_preview_server.py` | `domain/themes/preview_server.py` |
| `theme_report.py` | `domain/themes/report.py` |
| `material_postprocess.py` | `domain/materials/postprocess.py` |
| `procedural_material_batch.py` | `domain/materials/procedural_batch.py` |
| `mesh_batch.py` | `domain/meshes/batch.py` |
| `mesh_library.py` | `domain/meshes/library.py` |
| `mesh_optimizer.py` | `domain/meshes/optimizer.py` |
| `point_cloud.py` | `domain/geometry/point_cloud.py` |
| `concept_generator.py` | `domain/generators/concept.py` |
| `moodboard_generator.py` | `domain/generators/moodboard.py` |
| `moodboard.py` | `domain/generators/moodboard_types.py` |
| `realm_generator.py` | `domain/generators/realm.py` |
| `reference_generation.py` | `domain/generators/reference.py` |
| `asset_proof.py` | `domain/publishing/proof.py` |
| `publish_asset.py` | `domain/publishing/publish.py` |
| `trajectory_space.py` | `domain/analysis/trajectory.py` |
| `temporal_packager.py` | `domain/analysis/temporal.py` |
| `ab_testing.py` | `domain/testing/ab.py` |
| `regression.py` | `domain/testing/regression.py` |
| `gen3r_runpod.py` | `adapters/runpod/gen3r.py` |
| `nitrogen_runpod.py` | `adapters/runpod/nitrogen.py` |
| `realm_runpod.py` | `adapters/runpod/realm.py` |
| `worldplay_runpod.py` | `adapters/runpod/worldplay.py` |
| `runpod_manager.py` | `adapters/runpod/manager.py` |
| `nitrogen_client.py` | `adapters/nitrogen/client.py` |
| `nitrogen_benchmark.py` | `adapters/nitrogen/benchmark.py` |
| `gamevla_bridge.py` | `adapters/gamevla/bridge.py` |
| `policy_providers.py` | `adapters/gamevla/policy.py` |
| `playability_metrics.py` | `adapters/godot/metrics.py` |
| `playability_gate.py` | `adapters/godot/playability_gate.py` |
| `godot.py` | `adapters/godot/export_gate.py` |
| `config.py` | `infra/config/fab_config.py` |
| `gameplay_config.py` | `infra/config/gameplay.py` |
| `episode_trace.py` | `core/playtest/episode_trace.py` |
| `lod_generator.py` | `domain/meshes/lod.py` |
| `vote_pack.py` | `core/speculation/vote_pack.py` |
| `performance_gate.py` | `critics/performance/gate.py` |
| `state.py` | `core/state/fab_state.py` |

**Total: 40 files to move**

### KEEP (Entry Points)

| File | Purpose |
|------|---------|
| `world.py` | CLI entry point |
| `world_runner.py` | `run_world()` entry point (reduced) |
| `gate.py` | Gate CLI entry point (reduced) |
| `__init__.py` | Package init |

**Total: 4 files to keep**

---

## New Directory Structure After Migration

```
kernel/src/cyntra/fab/
├── __init__.py
├── world.py                    # CLI entry
├── world_runner.py             # run_world() entry (thin)
├── gate.py                     # Gate CLI entry (thin)
│
├── api/                        # Public API (existing)
│   ├── __init__.py
│   ├── runner.py
│   ├── gate.py
│   └── cli.py
│
├── core/                       # Core abstractions (existing)
│   ├── artifact/
│   ├── backend/
│   ├── gate/
│   ├── pipeline/
│   ├── playtest/               # NEW
│   │   ├── __init__.py
│   │   └── episode_trace.py
│   ├── repair/
│   ├── speculation/            # NEW
│   │   ├── __init__.py
│   │   └── vote_pack.py
│   ├── stage/
│   └── state/
│
├── stages/                     # Stage executors (existing)
│
├── critics/                    # Quality critics (existing)
│   ├── geometry/
│   ├── visual/
│   ├── game_ready/
│   ├── scene/
│   └── performance/            # NEW
│       ├── __init__.py
│       └── gate.py
│
├── adapters/                   # External integrations
│   ├── blender/                # existing
│   ├── godot/                  # existing + expanded
│   │   ├── __init__.py
│   │   ├── exporter.py
│   │   ├── playability.py
│   │   ├── playability_gate.py # NEW
│   │   ├── metrics.py          # NEW
│   │   ├── export_gate.py      # NEW
│   │   └── template_injector.py
│   ├── comfyui/                # existing
│   ├── ml/                     # existing
│   ├── runpod/                 # NEW (consolidated)
│   │   ├── __init__.py
│   │   ├── manager.py
│   │   ├── gen3r.py
│   │   ├── nitrogen.py
│   │   ├── realm.py
│   │   └── worldplay.py
│   ├── nitrogen/               # NEW (consolidated)
│   │   ├── __init__.py
│   │   ├── client.py
│   │   └── benchmark.py
│   ├── gamevla/                # NEW
│   │   ├── __init__.py
│   │   ├── bridge.py
│   │   └── policy.py
│   └── coordinates.py
│
├── domain/                     # Domain modules
│   ├── materials/              # existing + expanded
│   │   ├── __init__.py
│   │   ├── library.py
│   │   ├── generator.py
│   │   ├── batch.py
│   │   ├── postprocess.py      # NEW
│   │   └── procedural_batch.py # NEW
│   ├── themes/                 # existing + expanded
│   │   ├── __init__.py
│   │   ├── theme.py
│   │   ├── discovery.py
│   │   ├── inheritance.py
│   │   ├── prompts.py
│   │   ├── analytics.py        # NEW
│   │   ├── gate.py             # NEW
│   │   ├── preview_server.py   # NEW
│   │   └── report.py           # NEW
│   ├── scaffolds/              # existing
│   ├── outora/                 # existing
│   ├── meshes/                 # NEW
│   │   ├── __init__.py
│   │   ├── batch.py
│   │   ├── library.py
│   │   ├── optimizer.py
│   │   └── lod.py
│   ├── geometry/               # NEW
│   │   ├── __init__.py
│   │   └── point_cloud.py
│   ├── generators/             # NEW
│   │   ├── __init__.py
│   │   ├── concept.py
│   │   ├── moodboard.py
│   │   ├── moodboard_types.py
│   │   ├── realm.py
│   │   └── reference.py
│   ├── publishing/             # NEW
│   │   ├── __init__.py
│   │   ├── proof.py
│   │   └── publish.py
│   ├── analysis/               # NEW
│   │   ├── __init__.py
│   │   ├── trajectory.py
│   │   └── temporal.py
│   └── testing/                # NEW
│       ├── __init__.py
│       ├── ab.py
│       └── regression.py
│
└── infra/                      # Infrastructure
    ├── config/                 # existing + expanded
    │   ├── __init__.py
    │   ├── loader.py
    │   ├── gate_config.py
    │   ├── world_config.py
    │   ├── fab_config.py       # NEW
    │   └── gameplay.py         # NEW
    ├── logging/                # existing
    └── storage/                # existing
```

---

## Validation Checklist

### Phase 1 Exit Criteria
- [ ] `FAB_PIPELINE=core` passes all existing tests
- [ ] World builds produce equivalent outputs
- [ ] No regressions in build times

### Phase 2 Exit Criteria
- [ ] `stage_executor.py` deleted, no import errors
- [ ] `iteration.py` deleted, repair works via `core/repair/`

### Phase 3 Exit Criteria
- [ ] All domain modules consolidated
- [ ] `domain/` exports work correctly
- [ ] No broken imports

### Phase 4 Exit Criteria
- [ ] All adapters consolidated
- [ ] RunPod integrations work
- [ ] Nitrogen benchmarks work

### Phase 5 Exit Criteria
- [ ] Config loading works from `infra/config/`
- [ ] No duplicate config code

### Phase 6 Exit Criteria
- [ ] `core/playtest/` exists with EpisodeTrace
- [ ] Playability gate works

### Phase 7 Exit Criteria
- [ ] No orphaned files at top level
- [ ] Import analysis shows no dead code
- [ ] All tests pass

---

## Rollback Strategy

### During Migration
```bash
# Revert to legacy pipeline
export FAB_PIPELINE=legacy
fab-world build ...
```

### Git-Based Rollback
Each phase is a separate commit/PR. Revert specific phase if needed:
```bash
git revert <phase-N-commit>
```

---

## Timeline

| Phase | Duration | Dependencies |
|-------|----------|--------------|
| Phase 1 | 2 days | None |
| Phase 2 | 1 day | Phase 1 |
| Phase 3 | 3 days | Phase 2 |
| Phase 4 | 2 days | Phase 2 |
| Phase 5 | 1 day | Phase 2 |
| Phase 6 | 1 day | Phase 3 |
| Phase 7 | 1 day | All previous |
| **Total** | **~11 days** | |

---

## Success Metrics

1. **File Count**: Top-level `fab/*.py` reduced from 58 → 4
2. **Test Coverage**: No decrease in test coverage
3. **Build Performance**: No regression in build times
4. **Import Clarity**: All imports follow `cyntra.fab.{api,core,stages,critics,adapters,domain,infra}` pattern
