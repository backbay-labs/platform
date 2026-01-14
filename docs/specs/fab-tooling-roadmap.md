# Fab Tooling Roadmap (Pre-Modeling)

## Summary

This spec defines a concrete, 8-week roadmap to harden the existing Fab pipeline
before building a custom modeling tool. The focus is to make asset production,
verification, and publishing deterministic, repeatable, and trust-bearing.

Primary outcome: a single, reliable path from asset input to verifiable publish
bundle (renders + gate verdict + asset-proof + receipt) that can be run locally
or in workcells.

## Goals

- Provide a unified asset publish spine: gates -> renders -> proof -> receipt -> publish.
- Make lookdev rendering deterministic and real (not placeholder output).
- Ensure world builds can run validation gates as part of deterministic runs.
- Add a canonical asset "cook" pipeline for normalization, optimization, LODs, and export.
- Improve creator UX with a single CLI or entrypoint for asset ingestion.
- Add repeatable metrics and regression coverage for pipeline reliability.

## Non-goals

- Building a custom CAD/DCC modeling tool.
- Replacing Blender or ComfyUI backends.
- Expanding into new asset categories beyond existing gate configs.
- Major refactors of world pipeline architecture.

## Decisions / Constraints

- **Meshy-first for multi-view**: use Meshy API for multi-view asset generation when available.
- **Multi-view inputs**: prefer 8-16 view turntable or multi-angle captures.
- **Godot-first**: treat Godot integration/budgets as the primary runtime target.

## Current System Inventory (Existing Code)

### Pipeline and World Orchestration

- `kernel/src/cyntra/fab/world_runner.py`: orchestrates stages, manages manifest.
- `kernel/src/cyntra/fab/stage_executor.py`: stage execution and gating integration.
- `kernel/src/cyntra/fab/world_config.py`: world config loading and validation.
- `kernel/src/cyntra/fab/world_manifest.py`: run manifest and artifact hashing.
- `kernel/src/cyntra/fab/world_schema.json`: world.yaml schema.

### Rendering

- `kernel/src/cyntra/fab/render.py`: Blender render harness with lookdev presets.
- `kernel/src/cyntra/fab/blender_scripts/render_harness.py`: Blender script.
- `fab/lookdev/presets/*.yaml`: lighting presets.

### Gates and Critics

- `kernel/src/cyntra/fab/gate.py`: fab gate runner and verdict structure.
- `kernel/src/cyntra/fab/critics/*`: category, realism, geometry, consistency.
- `fab/gates/*.yaml`: gate configs.
- `kernel/src/cyntra/fab/performance_gate.py`: Godot perf gate.
- `kernel/src/cyntra/fab/playability_gate.py`: headless playability gate.

### Mesh and Material Tooling

- `kernel/src/cyntra/fab/mesh_optimizer.py`: decimate + UV generation.
- `kernel/src/cyntra/fab/lod_generator.py`: LOD generation + Godot scene.
- `kernel/src/cyntra/fab/material_generator.py`: material generation.
- `kernel/src/cyntra/fab/material_batch.py`: batch material creation.
- `kernel/src/cyntra/fab/material_postprocess.py`: ComfyUI output packaging.
- `kernel/src/cyntra/fab/material_library.py`: material metadata registry.
- `kernel/src/cyntra/fab/mesh_generator.py`: image/text -> mesh backends.
- `kernel/src/cyntra/fab/mesh_batch.py`: batch mesh generation from world.yaml.

### Packaging / Proof

- `kernel/src/cyntra/skills/fab/asset-proof-packager.py`: creates asset-proof.json.
- `kernel/src/cyntra/membrane/receipt.py`: receipt creation from run_dir.
- `packages/membrane/*`: publish + attestation flows for receipts.

## Asset Generation Strategy (Meshy + Open-Source)

### Preferred Routing (Multi-view, Godot-first)

1. **Meshy API (primary)**: multi-view image-to-3D for hero assets and character prototypes.
2. **Hunyuan3D-2.1 (fallback)**: open-source, ComfyUI-based multi-view generation.
3. **TripoSR (fast fallback)**: single-image fast reconstruction when multi-view is unavailable.
4. **PIFuHD (human fallback)**: single-image human reconstruction for base bodies when needed.
5. **CHORD (materials)**: PBR material estimation from reference images.

### Multi-view Capture Standard

- 8-16 views, evenly spaced around subject.
- Consistent lighting, neutral background.
- Fixed focal length where possible to reduce reprojection artifacts.

### Godot-first QA Targets

- Use `kernel/src/cyntra/skills/fab/godot-integration-validator.py` for marker/budget checks.
- Enforce mesh budgets (triangles, nodes, texture sizes) early in the cook step.
- Favor GLB outputs compatible with Godot import pipeline.

### Meshy Credit Usage Strategy

- Use Meshy for high-value or visually critical assets (characters, hero props).
- Use open-source backends for bulk/background assets to conserve credits.
- If Meshy outputs include usable textures, accept as-is; otherwise regenerate via CHORD.

## Gaps / Issues

- Lookdev skill is placeholder (no real Blender execution).
- Deterministic world builder validation is stubbed.
- No unified asset publish command; publishing is split across modules.
- No canonical "asset cook" entrypoint for non-world assets.
- Creator UX is fragmented across scripts and skills.

## Roadmap

### Phase 1 (Week 1): Asset Publish Spine

**Deliverable**: One command that takes an asset and produces a publish bundle.

- Create a new module (e.g., `kernel/src/cyntra/fab/publish_asset.py`).
- Flow: gate -> render -> asset-proof -> receipt -> optional membrane publish.
- Reuse existing code:
  - Gate: `kernel/src/cyntra/fab/gate.py`
  - Render: `kernel/src/cyntra/fab/render.py`
  - Proof: `kernel/src/cyntra/skills/fab/asset-proof-packager.py`
  - Receipt: `kernel/src/cyntra/membrane/receipt.py`
  - Publish: `packages/membrane/*` (optional, flagged by CLI)

**Acceptance criteria**:
- Produces `verdict.json`, render outputs, `asset-proof.json`, `receipt.json`.
- Run directory is deterministic and hashable.

### Phase 2 (Week 2): Lookdev Render Harness Completion

**Deliverable**: `lookdev-render-harness` executes real Blender renders.

- Replace placeholder logic in `kernel/src/cyntra/skills/fab/lookdev-render-harness.py`.
- Drive Blender via `kernel/src/cyntra/fab/render.py` and lookdev presets.
- Ensure seed control and CPU-only determinism.

**Acceptance criteria**:
- Produces actual PNG renders and a render manifest.
- Same seed + input -> identical hashes.

### Phase 3 (Week 3): Deterministic World Build Validation

**Deliverable**: Deterministic world builds can run gates.

- Wire validation into `kernel/src/cyntra/skills/fab/deterministic-world-builder.py`.
- Optional flags for perf/playability gates.
- Capture verdict artifacts in the run directory.

**Acceptance criteria**:
- Build fails when gates fail and surfaces errors.
- Gate artifacts are included in manifest or receipts.

### Phase 4 (Weeks 4-5): Asset "Cook" Pipeline

**Deliverable**: Canonical asset normalization pipeline for uploads.

- Create a top-level cook command that:
  - Normalizes scale/axis/material names.
  - Optimizes mesh budgets.
  - Generates LODs.
  - Writes canonical GLB + stats.
- Reuse `mesh_optimizer.py`, `lod_generator.py`, and material postprocess.

**Acceptance criteria**:
- Input asset produces standardized output layout and stats.
- Mesh budgets are enforced and recorded.

### Phase 5 (Week 6): Creator UX Entry Point

**Deliverable**: A simple CLI entrypoint for creators.

- Provide a single `cyntra fab asset` command or equivalent wrapper.
- Document a one-page quickstart for creators.

**Acceptance criteria**:
- One command from asset directory produces a publish bundle.

### Phase 6 (Weeks 7-8): Hardening and Metrics

**Deliverable**: Regression coverage and pipeline metrics.

- Add golden fixtures for pipeline steps.
- Add timing and size metrics in run summaries.
- Track pass/fail rates and performance.

**Acceptance criteria**:
- CI-friendly tests for key steps.
- Consistent metrics in run artifacts.

## Target Asset Run Layout (Proposed)

```
.cyntra/runs/asset_<run_id>/
├── input/                        # original asset and metadata
├── cook/                         # normalized outputs + stats
├── render/                       # beauty/clay/temporal renders
├── gate/                         # verdict + critic reports
├── proof/                        # asset-proof.json
├── receipt.json                  # RunReceipt
└── manifest.json                 # unified run manifest
```

## Metrics

- Median wall-clock time per asset publish run.
- Pass rate by gate config.
- Render time (per view).
- Asset bundle size (MB).
- Deterministic hash stability (% of runs with stable hash).

## Risks and Mitigations

- **Blender availability**: gate the pipeline with clear error messages and fallbacks.
- **Determinism drift**: enforce CPU-only and fixed seeds; hash outputs.
- **Complex gate configs**: start with a small set of gate presets per asset type.
- **Fragmented workflows**: keep one CLI entrypoint as the canonical UX.

## Open Questions

- Priority asset types for Meshy usage (characters first vs props/environment)?
- Required fidelity thresholds before manual Blender repair (per asset class)?
- Required trust tier outputs (which proofs must be mandatory)?
- Where should publish bundles live (local vs cloud vs membrane publish)?

## Appendix: Related Specs

- `docs/specs/fab-world-system.md`
- `docs/specs/fab-world-schema.md`
- `docs/specs/cyntra-ui-fab-loop.md`
