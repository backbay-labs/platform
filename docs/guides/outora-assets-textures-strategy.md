# Outora Library: Assets + Textures Strategy

This document outlines a practical strategy for finishing the **Outora Gothic Mega Library** with enough **materials, textures, and props** to pass Fab gates and ship a playable Godot 4 Web build, while staying deterministic and license-safe.

## What We Already Have in This Repo

- **Material library (PBR)**: `fab/materials/` (maps + `metadata.json` + Godot `.tres` resources + `manifest.json`).
- **Mesh library (props)**: `fab/meshes/` (small reusable GLBs/meshes + manifest).
- **Deterministic texture generation**: `fab/workflows/comfyui/` (notably `chord_image_to_material.json` for PBR map extraction).
- **Quality gates that enforce material detail**:
  - `fab/gates/material_quality_v001.yaml` (PBR map sanity + tileability).
  - `fab/gates/interior_library_v001.yaml` (penalizes “missing texture”/flat-looking surfaces in renders).

## Goal: “Minimum Viable AAA” for Outora

For this world, the biggest visual wins come from a small number of strong, reusable texture sets + a modest prop kit. Prioritize:

### A) Core tileable materials (first pass)

- **Stone (hero)**: warm weathered limestone blocks, darker soot-stained stone, polished marble accents.
- **Wood (hero)**: aged oak planks/parquet, dark walnut trim/rails, rough structural beams.
- **Metal**: wrought iron (rails), brass (fixtures), aged copper (optional accents).
- **Paper/leather/fabric**: parchment paper, book leather, cloth for banners/upholstery.
- **Glass**: stained glass base (often better as a *shader + texture* combo than pure PBR).

### B) Decals + atlases (second pass)

- **Decals**: grime, leaks, soot near chandeliers, edge wear, cracks (small texture set, huge believability gain).
- **Atlases**: book spines/covers and “scroll pages” atlases to avoid thousands of unique materials.

### C) Props (parallel)

- **High-frequency**: book stacks, candles/lanterns, small clutter (inkpots, quills), wall plaques/signage.
- **Medium**: chairs/desks variants, ladders, rails details.
- **Hero**: chandelier(s), statues, “knowledge core” artifacts.

## Recommended Strategy (Hybrid)

### 1) Reuse what exists first

Start by mapping Outora needs to existing library IDs:

- `fab/materials/materials/architecture/stone_castle`
- `fab/materials/materials/architecture/brick_weathered`
- `fab/materials/materials/wood/oak_planks`
- `fab/materials/materials/wood/walnut_dark`
- `fab/materials/materials/metal/brass_polished`
- `fab/materials/materials/metal/iron_rust`

This gets you “good enough” quickly and avoids early pipeline churn.

### 2) Fill gaps with deterministic ComfyUI generation (tileables)

Use **CHORD** (`fab/workflows/comfyui/chord_image_to_material.json`) to generate the missing Outora-specific tileables (e.g. `limestone_weathered`, `oak_aged`) and then ingest them into `fab/materials/`.

Two repo-supported paths:

1) **Batch generation from a world config** (recommended when you want a curated list):
   - Tool: `kernel/src/cyntra/fab/material_batch.py`
2) **Per-stage generation inside a world build** (good when you want textures tied to the world seed):
   - Stage type: `comfyui` in `world.yaml` (see `fab/worlds/texture_pack/world.yaml` for an example).

After generation, ingest into the material library:

- Tool: `kernel/src/cyntra/fab/material_postprocess.py` (CLI included).

### 3) Buy/download sparingly (hero props + specialty)

Use external assets when the cost-to-quality ratio is favorable:

- **Hero props** are often better purchased (or scanned) than generated.
- Prefer **CC0** where possible; otherwise keep licenses/attribution tidy.
- Track any third-party license files under `fab/assets/licenses/` (and/or the world’s `assets/licenses/`).

## How This Connects to the Outora World Pipeline

- Outora’s world recipe: `fab/worlds/outora_library/world.yaml`
- Godot integration constraints: `docs/fab-godot-marker-contract.md`

Current reality (important):

- The Outora **Blender materials stage** uses procedural materials from `fab/assets/blender/gothic_materials.py`.
- The `materials.stone_variant` / `materials.wood_variant` parameters in `fab/worlds/outora_library/world.yaml` are not yet wired into a texture-backed library mapping.

Practical implication:

- You can start building out `fab/materials/` now (fast, parallelizable), and later decide whether:
  - to bake those textures into Blender materials before GLB export, or
  - to keep GLB materials as stable IDs and override them in Godot (post-import/runtime) using the `.tres` library.

## Suggested Next Actions

1) Decide the “Outora core set” (6–12 tileables + 4–8 decals + 2 atlases).
2) Add missing materials with stable IDs that match Outora parameters (e.g. create `limestone_weathered` and `oak_aged` under `fab/materials/`).
3) Expand the prop kit by extending `fab/meshes/meshes/props/` with library-relevant items (book variants, candles, etc).
4) Make licensing auditable early (license file + a short note in `metadata.json` for each ingested material/mesh).

