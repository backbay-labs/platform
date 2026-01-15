# Offline Pipeline for Simulation-Ready Godot Assets (Fab "SimReady")

**Date:** 2026-01-15  
**Status:** Draft  
**Motivation:** Ground the “simulation-ready asset” research into Fab’s existing Godot templates + gates, and define the missing “physics compiler” layer for AI-generated meshes.

This spec is intended to be read alongside:

- `docs/plans/2026-01-14-worldplay-mesh-gen-design.md` (pipeline plan)
- `docs/plans/2026-01-14-fab-architecture-proposal.md` (future refactor plan)
- `docs/fab-godot-marker-contract.md` (current Blender→Godot marker contract)

---

## Repo Reality (What Already Exists)

Fab already has most of the *validation* and *integration* plumbing needed for “sim-ready” assets; what’s missing is an **offline compilation step** that reliably produces the required physics markup (colliders, spawns, metadata) from AI meshes.

**Existing building blocks we should lean on (do not rewrite):**

- **Marker contract (authoring → runtime conversion)**
  - Contract: `docs/fab-godot-marker-contract.md`
  - Runtime loader: `fab/vault/godot/templates/fab_game_template/project/scripts/FabLevelLoader.gd`
  - Import-time post-process: `fab/vault/godot/templates/fab_game_template/project/addons/fab_importer/post_import.gd`
- **Engine integration harness (GLB → playable Godot build)**
  - Harness: `kernel/src/cyntra/fab/godot.py` (invoked by `type: godot` stage)
  - Gate configs: `fab/gates/godot_integration_v001.yaml`, `fab/gates/godot_integration_desktop_v001.yaml`
- **Runtime validation gates**
  - Playability/telemetry: `kernel/src/cyntra/fab/playability_gate.py` + `FabPlaytest.gd`
  - Physics regression scene: `fab/vault/godot/templates/fab_game_template/project/scenes/physics_tests/physics_stability.tscn`
  - Physics stability gate config: `fab/gates/physics_stability_v001.yaml`
  - Performance gate: `kernel/src/cyntra/fab/performance_gate.py` + `fab/gates/godot_performance_v001.yaml`
- **AI mesh generation**
  - Mesh-gen backends + routing live in `kernel/src/cyntra/fab/mesh_gen/`

---

## The Gap: “Physics Compiler” for Generated Meshes

The research doc’s key insight is still correct for our stack:

> The generator produces *visual geometry*, but a “simulation-ready” asset needs explicit, engine-friendly physics representation and defaults.

In Fab terms, we need an **offline compiler stage** that converts:

`generated_visual_mesh.glb` → `sim_ready_mesh.glb` + physics sidecars  
…so that existing gates (`fab-godot`, playability, physics stability, performance) can run deterministically and reliably.

---

## Proposed Addition: `sim_ready_compile` (“Physics Compiler”) Stage

### Stage Type

Start as `type: blender` (Blender is already our geometry workhorse and is available in the deterministic harnesses). Later we can split out non-Blender geometry tooling if needed.

### Inputs

- `mesh`: GLB (single object, prop pack, or full scene)
- Optional:
  - `spawn_analysis`: `scene/spawn_analysis.json` (from scene understanding)
  - `scene_graph`: `scene/hierarchy.json` (for grouping/semantic placement)
  - `theme/material hints`: from prompts or classifier outputs

### Outputs

- `mesh_sim_ready`: GLB with required markers present (see “Markers” below)
- `sim_ready_report.json`: deterministic report of what was added/derived
- Optional sidecars copied into the Godot project by the harness:
  - `water_volumes.json` (already supported by `kernel/src/cyntra/fab/godot.py`)
  - `physics.json` (new; see “Physical defaults”)

### Minimal Contract (MVP)

For “basic playability” we must satisfy the current `fab-godot` expectations:

- Exactly one `SPAWN_PLAYER` marker
- At least one `COLLIDER_*` mesh marker

These are defined in `docs/fab-godot-marker-contract.md` and enforced (at minimum) by:

- `kernel/src/cyntra/fab/godot.py` contract/budget checks
- `fab/assets/blender/export_fab_game_glb.py` (author-side validation)

---

## Collision Generation (Grounded in Godot/Fab Reality)

The research doc recommends convex decomposition (CoACD/V-HACD) as SOTA for *dynamic* bodies. That maps cleanly to our needs, but we must separate two cases:

### 1) Worlds / Environment (Mostly Static)

**Goal:** produce stable collision for player navigation + triggers.

**Encoding (today):**

- `COLLIDER_*` meshes are converted to `StaticBody3D` with a trimesh collision shape by:
  - `FabLevelLoader.gd` (runtime) and/or
  - `post_import.gd` (import time)

**Compiler responsibilities:**

- Generate a small set of simplified collider meshes:
  - Prefer planar “floor” and “wall” shells over full-res triangle soup.
  - Avoid thin slivers and non-manifold pieces that lead to jitter.
- Ensure colliders are exported in the same GLB as the visual scene (so the loader sees them).

**Validation:**

- `fab/gates/godot_integration_v001.yaml` (contract + import/export)
- `fab/gates/gameplay_playability_v001.yaml` (player motion + basic exploration)

### 2) Props / Items (Dynamic or Interactable)

**Goal:** stable rigid-body simulation (stacking, drop tests, pickup/throw).

**What changes vs worlds:**

- Dynamic bodies should generally use **convex** collision, not concave trimesh.
- We need an explicit place to store *physics defaults* (mass/damping/friction).

**Compiler responsibilities (proposed):**

- Generate convex collision:
  - Start with single convex hull for simple shapes.
  - Escalate to convex decomposition when fidelity matters (CoACD preferred; V-HACD acceptable fallback).
- Emit colliders in a form that Godot can consume deterministically:
  - Option A (MVP): export convex hull meshes and keep marker naming, then update loader/importer to use `create_convex_shape()` for those markers when tagged as dynamic.
  - Option B (later): emit a prop `.tscn` with `RigidBody3D` + `CollisionShape3D` directly.

**Validation:**

- Extend `physics_stability_v001.yaml` (or add a new `physics_asset_drop_v001.yaml`) to load the prop(s) and run deterministic drop/stack tests, using existing physics metrics in `FabPlaytest.gd`.

---

## Physical Defaults (Mass, Friction, Damping)

The research doc’s “mass from volume × density” heuristic is a good starting point and fits Fab’s determinism goals if we make it explicit and reproducible.

### Proposed `physics.json` Sidecar (MVP)

Add a sidecar next to the exported GLB (copied into the template like `water_volumes.json`):

- `physics.json` (per-node overrides keyed by marker/object name)
  - body type: `static | rigid | kinematic`
  - collider mode: `trimesh | convex | convex_decomposition`
  - mass / density
  - linear/angular damping
  - friction / restitution
  - optional center-of-mass offset

**Why sidecar (vs glTF extras) for MVP:**

- Avoids dependency on importers preserving glTF extras consistently.
- Mirrors the existing `water_volumes.json` pattern already supported by the harness and loader.

### Where It Gets Applied

Two equivalent application points (pick one per asset to avoid double-processing):

- Import-time: `post_import.gd` reads `physics.json` and builds nodes/resources.
- Runtime: `FabLevelLoader.gd` reads `physics.json` and configures nodes after instancing.

---

## Validation Gates (How “SimReady” Becomes “Won’t Break The Game”)

We already have the gate primitives needed; the spec is mainly about **standardizing when to run which** and **what artifacts to emit**.

### Proposed Gate Sequence (World)

1. `godot_integration_v001` (GLB contract + import/export determinism)
2. `gameplay_playability_v001` (baseline movement + exploration)
3. `physics_stability_v001` (physics regression metrics)
4. `godot_performance_v001` (runtime perf budgets)

### Proposed Gate Sequence (Prop Pack / Dynamic Assets)

1. `mesh_gen_quality_v001` (geometry + UV/material sanity)
2. `godot_integration_v001` (import sanity + budgets)
3. **NEW:** `physics_asset_drop_v001` (drop/stack tests; uses existing telemetry plumbing)

All gates should emit machine-readable artifacts:

- `godot_report.json` from `kernel/src/cyntra/fab/godot.py`
- playtest JSON outputs from `FabPlaytest.gd` (already produced by playability/physics configs)
- a `sim_ready_report.json` from `sim_ready_compile` (what was added and why)

---

## Repair Loop Integration (Auto-Repair Targets)

This spec intentionally targets failure modes that we can auto-repair deterministically:

- Collider too coarse → regenerate with tighter settings / more pieces
- Collider too complex → simplify / reduce hull count
- Penetration too high → adjust collider thickness, remove self-intersections, tweak margins
- “Physics explosion” (velocity spikes) → increase damping, adjust mass, improve collider fit

Repair actions should be encoded in Fab terms as:

- a Blender-side recompile (same stage, different params)
- a regen of the mesh-gen stage (if geometry itself is unfixable)

---

## Open Questions (Deliberate)

1. **Dynamic marker encoding:** do we extend the marker contract (new prefixes), or keep prefixes stable and add per-node `physics.json` metadata?
2. **Convex decomposition tooling:** do we vendor CoACD/V-HACD into the pipeline, or call out to an external binary in a controlled environment?
3. **Single source of truth:** align the contract enforcement in `kernel/src/cyntra/fab/godot.py` with `kernel/src/cyntra/fab/outora/game_contract.py` so gate configs can require navmesh/NPC markers reliably.

---

## Implementation Plan (MVP → v1)

**MVP (unblocks WorldPlay + mesh-gen → Godot reliably):**

1. Add `sim_ready_compile.py` as a shared Blender stage script (inject `SPAWN_PLAYER`, generate ≥1 `COLLIDER_*`, emit `sim_ready_report.json`).
2. Update the WorldPlay pipeline example(s) to call `sim_ready_compile` before `gate_godot`/`type: godot` (done in planning docs).
3. Add `physics.json` plumbing end-to-end:
   - Copy sidecar into the Godot project in `kernel/src/cyntra/fab/godot.py` (parallel to `water_volumes.json`).
   - Apply it in either `post_import.gd` or `FabLevelLoader.gd` (pick one per asset to avoid double-processing).

**v1 (simulation-ready props, not just levels):**

4. Add dynamic collision support (convex hull / convex decomposition) for prop bodies.
5. Add a new “asset drop/stack” playtest scene and gate config using existing telemetry (`FabPlaytest.gd`) and thresholds similar to `fab/gates/physics_stability_v001.yaml`.
6. Wire physics failures into the existing repair loop as deterministic recompile actions (change collision params / damping / mass, re-run).
