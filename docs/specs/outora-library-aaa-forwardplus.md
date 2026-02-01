# Outora Library AAA (Desktop Forward+) Build Spec

**Status**: Draft  
**Last updated**: 2026-01-13  
**Primary target**: Desktop (Godot 4.x, Vulkan **Forward+**)  
**Canonical world root**: `fab/worlds/outora_library/`  
**Related**: `docs/guides/outora-assets-textures-strategy.md`, `docs/specs/fab-godot-marker-contract.md`, `docs/specs/fab-world-schema.md`

This spec defines what “AAA-quality Outora Gothic Mega Library” means for this repo, and a concrete, PR-sized implementation plan to get there.

---

## 0) Scope + Principles

### Goals

- **Desktop-first AAA**: the Outora Library should look and feel “triple-A” on desktop using Godot’s **Forward+** renderer.
- **World-native pipeline**: the full build pipeline lives under `fab/worlds/outora_library/` and can run end-to-end via `fab-world build`.
- **Deterministic & auditable**: same seed + same versions ⇒ same outputs (hashes tracked in `.cyntra/runs/.../manifest.json`).
- **Engine-ready exports**: no “viewer-only hacks”; exports are structured for streaming, LOD, and budgets.
- **Gated quality**: visual realism gates + Godot integration/performance/playability gates are reliable and produce consistent artifacts.

### Non-goals (for this phase)

- Mobile/Web-first optimization (Web export remains optional/secondary).
- Perfect prop library coverage on day 1 (focus on architecture + core props).
- Overhauling the entire Fab gate system or kernel architecture (only targeted fixes).

### Canonicalization Policy

When this spec is complete:

- **Canonical**: `fab/worlds/outora_library/**` (templates, stage code, world assets, Godot overlay).
- **Shared libraries** (still canonical globally): `fab/materials/**`, `fab/meshes/**`, `fab/godot/template/**`.
- **Legacy / historical**: `fab/assets/blender/**` and `fab/outora-library/**` (no longer imported by Outora world stages).

---

## 1) Current Snapshot (Repo Reality)

These are the key blockers and mismatches discovered in the current tree:

### Hard blocker: missing template blend

- `fab/worlds/outora_library/world.yaml` points at `build.template_blend: blender/template.blend`.
- `fab/worlds/outora_library/blender/template.blend` is **missing** on disk.
- `fab/worlds/outora_library/ARCHIVE_NOTES.md` explicitly states it should be copied from `fab/assets/blender/outora_library_v0.4.0.blend`.

### “World stages still depend on legacy”

`fab/worlds/outora_library/blender/stages/{generate,bake,materials,lighting}.py` currently add `fab/assets/blender` to `sys.path` and import modules from there (e.g. `gothic_kit_generator`, `bake_gothic_v2`, `gothic_materials`, `gothic_lighting`).

### Parameters are read but not applied

- `lighting.preset` is passed into the lighting stage but is not used by the underlying `create_lighting_setup()` implementation.
- `lighting.window_emission` / `lighting.chandelier_count` exist in `world.yaml` but are not wired into the lighting system.
- `materials.stone_variant` / `materials.wood_variant` are surfaced in metadata, but aren’t mapped to texture-backed materials yet (see `docs/guides/outora-assets-textures-strategy.md`).

### Stage execution mismatch: schema supports `python`, executor doesn’t

- `kernel/src/cyntra/fab/world_schema.json` allows stage type `"python"`.
- `kernel/src/cyntra/fab/stage_executor.py` does **not** implement `"python"` in `execute_stage()`.
- Result: `fab/worlds/outora_library/stages/lod_generate.py` can’t run.

### Gate execution routing is unsafe

`kernel/src/cyntra/fab/stage_executor.py:execute_gate_stage()` currently treats any config with a top-level `godot:` key as a “godot gate”, which will incorrectly route:

- `fab/gates/godot_performance_v001.yaml` (`category: engine_performance`) → should run via `kernel/src/cyntra/fab/performance_gate.py`
- `fab/gates/gameplay_playability_v001.yaml` (`category: gameplay_quality`) → should run via `kernel/src/cyntra/fab/playability_gate.py`

### Export reality (why “AAA” needs streaming/LOD)

The existing viewer export at `fab/assets/viewer/assets/exports/outora_library.glb` is roughly:

- ~371 MB `.glb`
- ~1.5k nodes, ~784 meshes, ~29 materials, ~1.4k draw-call estimate
- ~32M vertices / ~16.5M faces (trimesh scene aggregation)
- Uses `KHR_draco_mesh_compression` as **required**

This is a strong “hero asset density” baseline, but it is not yet an engine-friendly runtime shape without chunking + LOD + sensible culling.

---

## 2) Definition of Done (AAA Desktop Forward+)

### A) World build works end-to-end

- `fab-world build --world fab/worlds/outora_library --output .cyntra/runs/outora_aaa --seed 42` succeeds through `validate` and can optionally run `godot` + perf/playability gates.
- No stage in the Outora world imports from `fab/assets/blender/**` or `fab/outora-library/**`.

### B) Visual quality (“AAA lookdev bar”)

- Architecture reads clearly as **cathedral-scale gothic library** across multiple viewpoints.
- Materials are **texture-backed PBR**, not flat/procedural-only stand-ins.
- Lighting supports multiple moods (dramatic/warm/cosmic) and is visibly parameterized by `world.yaml`.
- Decals/atlases exist for high-frequency detail (books/grime/wear), not 1000s of unique materials.

### C) Engine-friendly runtime shape

- Export is organized for streaming (chunks/sections), with **deterministic** chunk boundaries and a machine-readable chunk manifest.
- LODs exist and are used by the Godot runtime (or scenes/wrappers are generated for LOD switching).
- No Draco in engine export (Godot runtime does not support Draco).

### D) Forward+ desktop Godot integration is the default

- The Godot template defaults to `renderer/rendering_method="forward_plus"` for desktop.
- Web export (optional) forces compatibility renderer only when the export preset is Web (this behavior already exists in `kernel/src/cyntra/fab/godot.py`).

### E) Gates are reliable and correctly routed

- `fab/gates/interior_library_v001.yaml` passes.
- `fab/gates/godot_integration_v001.yaml` passes (at minimum contract+budgets; optionally import/export).
- Performance/playability gates run through their correct harnesses and produce standard verdict artifacts.

---

## 3) Target World Layout (Post-Migration)

Minimum target structure (canonical Outora world package):

```
fab/worlds/outora_library/
  world.yaml
  README.md
  ARCHIVE_NOTES.md
  gameplay.yaml
  dialogue/*.dialogue
  assets/
    licenses/
    textures/          # world-specific atlases/decals/uniques
    props/             # world-unique props (if not in fab/meshes)
  blender/
    template.blend
    lib/               # world-local Blender Python modules (no legacy imports)
    stages/*.py
  stages/
    lod_generate.py    # python stage (runs outside Blender)
  godot/
    overlay/           # world-specific Godot scenes/scripts/config
      assets/
      scenes/
      scripts/
```

Shared libraries remain:

- `fab/materials/` — canonical PBR material library (tileables + `.tres` generation).
- `fab/meshes/` — canonical mesh/prop library (as it matures).
- `fab/godot/template/` — canonical template project copied into runs by the harness.

---

## 4) Pipeline Spec (World Stages)

### Stage graph (recommended)

The current stage list in `fab/worlds/outora_library/world.yaml` is directionally right, but should evolve into a graph that cleanly separates:

1) **Authoring** (Blender stages)
2) **Runtime shaping** (chunking/LOD)
3) **Validation** (gates)
4) **Engine packaging** (Godot stage + perf/playtest)

Recommended stage IDs (order will be dependency-driven):

1. `prepare` (blender): open template, enable addons, seed determinism.
2. `generate` (blender): generate kit pieces.
3. `bake` (blender): instance/bake final layout; outputs `world/outora_library_baked.blend`.
4. `navmesh` (blender): generate `NAV_*` meshes for Godot.
5. `uv` (blender, new): ensure UV0 (tiling) + UV2 (lightmaps) on all exported meshes.
6. `materials` (blender): apply texture-backed PBR materials (from `fab/materials/`).
7. `lighting` (blender): parameterized lighting setup (for preview renders + mood validation).
8. `export` (blender): **engine export** (non-Draco) + chunk exports + metadata manifests.
9. `preview_render` (blender, optional): world preview renders to `render/previews/**` (not used by gates).
10. `lod` (python): generate LOD variants + optional Godot scene wrappers.
11. `validate_visual` (gate): `fab/gates/interior_library_v001.yaml` (let gate harness render).
12. `validate_engine` (gate): Godot integration gate (desktop preset).
13. `godot` (godot, optional): copy template + apply overlay + import GLB + export runnable build(s).
14. `perf` (gate, optional): run performance harness on the Godot project.
15. `playtest` (gate, optional): run playability harness on the Godot project.

### Key output contracts

- **Engine GLB**: `run/world/outora_library.glb`
  - Must be non-Draco.
  - Must include contract markers (spawn/colliders/etc).
- **Chunks**: `run/world/sections/*.glb` (or `run/world/chunks/*.glb`)
  - Must have deterministic naming + manifest.
- **LOD**: `run/world/lods/**` (+ optional Godot `.tscn` wrappers).
- **Preview renders**: `run/render/previews/beauty/*.png` and `run/render/previews/clay/*.png` (to avoid interfering with `fab-gate`’s own rendering).

---

## 5) Materials + Textures Spec (AAA Surface Quality)

This follows the strategy in `docs/guides/outora-assets-textures-strategy.md`.

### Principle: textures must exist in the exported GLB

Fab’s gate render harness detects missing textures (magenta / flatness) and the viewer/Godot should look correct without post-import “magic”. Therefore:

- Blender `materials` stage must assign texture-backed materials before `export`.
- Godot material override remains optional (nice for runtime tweaks), but not required for base quality.

### “Outora core set” (minimum viable AAA)

Start by mapping Outora’s needs to **existing** library IDs:

- Stone: `stone_castle`, `brick_weathered`
- Wood: `oak_planks`, `walnut_dark`
- Metal: `brass_polished`, `iron_rust`

Then fill missing stable IDs used by `world.yaml` defaults:

- `limestone_weathered` (architecture/stone)
- `oak_aged` (wood)

Second-pass additions (high value for “AAA” feel):

- Marble accents: `marble_polished_white` (or similar)
- Paper/leather/fabric tileables
- Stained glass approach (shader + texture combo; may not be pure PBR)
- Decals: soot, leaks, edge wear, cracks (small set, huge believability gain)
- Atlases: book spines/covers, scroll pages

### Resolution policy (desktop)

- Default tileables: **2048×2048**
- Hero/close-up accents: **4096×4096** (sparingly)
- Small props / low-importance: **1024×1024**

### UV + texel density

- UV0: required for all exported meshes that use tileable PBR.
- UV2: required if we bake lightmaps in Godot (optional but recommended for interior perf).
- Target texel density: define a simple rule of thumb (e.g. 512–1024 px per meter for hero surfaces; lower for distant).

### Implementation detail: material resolution

`fab/materials/manifest.json` currently stores absolute paths; for portability:

- Either migrate the manifest to store relative paths (preferred global fix), or
- Implement an Outora-local resolver that scans `fab/materials/materials/**/<id>/` and ignores manifest paths.

---

## 6) Geometry + Performance Spec (Desktop AAA Runtime)

### Constraints

- A cathedral-scale library is large; “AAA” requires:
  - streaming chunks
  - LODs
  - instancing/batching discipline
  - strict collider simplicity

### Chunking (“sections”) requirements

Replace hard-coded bounding boxes in `fab/worlds/outora_library/blender/stages/export.py` with deterministic chunking aligned to the world’s bay grid and wings/tier structure.

Deliverables:

- `world/sections/<chunk_id>.glb`
- `world/sections/manifest.json` containing:
  - chunk IDs, bounds, tier, adjacency/portal hints, and file names
  - per-chunk stats: triangle count, material count

### LOD requirements

Enable `fab/worlds/outora_library/stages/lod_generate.py` as a world stage.

- LOD preset: `"desktop"`
- Levels: at least LOD0/1/2 for chunk assets
- Output includes either:
  - GLB variants + naming convention, or
  - Godot `.tscn` wrappers that select LOD by distance

### Draco policy

- **Engine export**: Draco **off** (no `KHR_draco_mesh_compression` required/used).
- Viewer export (optional): Draco can be on for faster load and smaller disk.

### Collision + nav budgets

- Colliders must be named `COLLIDER_*` (simple convex-ish shells, few tris).
- Nav meshes must be named `NAV_*` and be simplified (avoid exporting huge high-poly nav surfaces).

---

## 7) Godot Forward+ Integration Spec

### Renderer defaults

- Desktop default: `renderer/rendering_method="forward_plus"` in `fab/godot/template/project.godot`.
- Web exports: forced to `gl_compatibility` by the harness when `export_preset: Web` (already implemented in `kernel/src/cyntra/fab/godot.py`).

### World overlay model

Introduce a world-local Godot overlay folder copied into the run’s Godot project:

- `fab/worlds/outora_library/godot/overlay/**` overlays:
  - `assets/gameplay.json` (generated from `gameplay.yaml`)
  - `assets/dialogue/*.dialogue` (copied from `fab/worlds/outora_library/dialogue/`)
  - Outora-specific scenes/scripts (streaming loader, chunk manifest loader, environment tuning)

### Gameplay packaging

The template uses `FabGameplayLoader.gd` which loads `res://assets/gameplay.json`.

Required work:

- Convert `fab/worlds/outora_library/gameplay.yaml` → `godot/project/assets/gameplay.json`.
- Ensure all dialogue references in gameplay exist (currently only `dialogue/librarian.dialogue` exists; `scholar.dialogue` / `archivist.dialogue` need to be added or removed from gameplay).
- Ensure marker names in the GLB match gameplay IDs:
  - NPCs: `NPC_SPAWN_librarian_*` → entity `librarian`
  - Triggers: `TRIGGER_entrance` → trigger `entrance`
  - Interactables: `INTERACT_bookshelf_ancient` → interaction `bookshelf_ancient`

---

## 8) Gates + QA Spec

### Visual realism gate

- Use `fab/gates/interior_library_v001.yaml`.
- Do **not** feed it Outora’s preview renders unless they match the gate’s required view counts and lookdev conventions. Prefer letting `fab-gate` render canonical beauty/clay views itself.

### Godot integration gate

- Use `fab/gates/godot_integration_v001.yaml` as baseline, but add a **desktop** variant:
  - `export_preset`: a desktop preset (Linux/mac/Windows)
  - No web renderer forcing
  - Budgets appropriate for desktop Forward+

### Performance + playability gates

Fix routing so these run through:

- `kernel/src/cyntra/fab/performance_gate.py` (`category: engine_performance`)
- `kernel/src/cyntra/fab/playability_gate.py` (`category: gameplay_quality`)

Standardize artifacts so all gates produce:

- `verdict/gate_verdict.json` (uniform schema)
- supporting logs + metrics JSON (perf/playability details)

---

## 9) Concrete Implementation Plan (PR Milestones)

Each milestone below should be shippable as a standalone PR.

### Milestone 1 — Unblock build + stop render-dir interference

**Changes**

- Add `fab/worlds/outora_library/blender/template.blend` (copied from `fab/assets/blender/outora_library_v0.4.0.blend`).
- Move Outora preview renders to `render/previews/**` (or expand them to gate-ready view counts).
- Consider updating `fab/worlds/outora_library/world.yaml` so `validate` explicitly depends on the correct stage(s) and never accidentally consumes preview renders.

**Acceptance**

- `fab-world build --world fab/worlds/outora_library --output .cyntra/runs/outora_m1 --until export` succeeds.

### Milestone 2 — World-local Blender lib (no legacy imports)

**Changes**

- Create `fab/worlds/outora_library/blender/lib/**` and migrate required modules from `fab/assets/blender/**`.
- Update `fab/worlds/outora_library/blender/stages/*.py` to import world-local modules only.

**Acceptance**

- `fab-world build ... --until bake` succeeds.
- No `sys.path` hacks referencing `fab/assets/blender` remain in Outora stages.

### Milestone 3 — Wire parameters (materials + lighting)

**Changes**

- Lighting presets and knobs:
  - `lighting.preset`
  - `lighting.window_emission`
  - `lighting.chandelier_count`
- Material variants:
  - map `materials.stone_variant` / `materials.wood_variant` to stable IDs and apply consistently.

**Acceptance**

- Two builds with different variants produce measurably different renders/material counts.

### Milestone 4 — Texture-backed PBR material application

**Changes**

- Implement Blender material builder that loads PBR maps from `fab/materials/`.
- Add/ingest missing stable IDs (`limestone_weathered`, `oak_aged`) per `docs/guides/outora-assets-textures-strategy.md`.
- Address `fab/materials/manifest.json` absolute-path portability (global fix or Outora-local resolver).

**Acceptance**

- `fab-gate --config fab/gates/interior_library_v001.yaml ...` shows reduced missing-texture/flat-surface failures.

### Milestone 5 — Engine export shape: non-Draco + chunk manifest

**Changes**

- Make engine export non-Draco.
- Replace hard-coded spatial sections with deterministic chunking + `manifest.json` describing chunks.
- Ensure marker export is complete (spawn/colliders/triggers/interacts).

**Acceptance**

- `cyntra.fab.godot` contract+budgets pass without requiring Draco decode.

### Milestone 6 — Enable python stages + LOD pipeline

**Changes**

- Add `"python"` support to `kernel/src/cyntra/fab/stage_executor.py:execute_stage()`.
- Add Outora `lod` stage to `fab/worlds/outora_library/world.yaml` to run `stages/lod_generate.py`.

**Acceptance**

- `fab-world build ... --until lod` produces LOD assets + (optional) Godot wrappers.

### Milestone 7 — Godot Forward+ desktop packaging + gameplay overlay

**Changes**

- Set Forward+ renderer defaults in `fab/godot/template/project.godot`.
- Add Outora `godot/overlay/**` and extend harness to copy it into the run project.
- Convert `gameplay.yaml` → `assets/gameplay.json` and package dialogue files.

**Acceptance**

- `fab-world build ... --until godot` produces a runnable desktop project/export with Outora gameplay config loaded.

### Milestone 8 — Fix gate routing + unify artifacts

**Changes**

- Route gates by `category:` in `execute_gate_stage()`:
  - `engine_integration` → `cyntra.fab.godot`
  - `engine_performance` → performance gate
  - `gameplay_quality` → playability gate
  - else → `cyntra.fab.gate`
- Make perf/playability gates write `verdict/gate_verdict.json`.

**Acceptance**

- `fab-world build ... --until playtest` runs the correct harnesses and outputs uniform verdict artifacts.

---

## 10) Open Questions (Decide Early)

- Do we want to bake lightmaps (Godot) as part of the pipeline (for interior perf), or rely on Forward+ dynamic lights + emissives?
- Should the canonical `world/outora_library.glb` be the engine export (recommended), and publish a separate Draco viewer export, or keep a single file for both?
- What is the performance bar for “AAA desktop” (30/60/120 FPS targets, and on what reference GPU)?

