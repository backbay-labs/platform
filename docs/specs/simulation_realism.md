# Simulation Realism Spec (v0.1)

## Purpose

Define the minimal, deterministic contracts for physics and water realism in Cyntra Fab.
This spec is additive to `docs/specs/cyntra-autonomous-playtest-loop.md` (EpisodeTrace)
and `docs/specs/fab-world-schema.md` (world.yaml).

## Goals

- Deterministic, replayable physics playtests suitable for gates.
- Water representation that is simple to author, fast to simulate, and easy to audit.
- EpisodeTrace instrumentation that makes physics and water regressions measurable.

## Non-goals

- Bitwise-deterministic physics across different CPUs/OSes.
- Full fluid simulation.
- Art-driven water shading details (handled by asset packs or lookdev).

## Determinism Contract

1. Fixed physics timestep (e.g., 1/60) and fixed substep settings.
2. Seeded random sources for any stochastic forces/effects.
3. Pinned execution environment for physics gates (same OS/build config).
4. Gate assertions are invariant-based (threshold metrics), not pixel-perfect.

Record reproducibility metadata inside EpisodeTrace:

- `reproducibility.physics_dt`
- `reproducibility.physics_engine_version`
- `reproducibility.physics_substeps`

These fields fit within EpisodeTrace v0 because `reproducibility` allows
additional properties.

## Water Contract

### Tiers

- Tier 0: Visual surface + collision volume + "in water" detection.
- Tier 1: Buoyancy + drag + currents + splash/ripple events.
- Tier 2: Boats + AI/nav + shoreline exit points (future).
- Tier 3: Full fluid simulation (out of scope).

### Runtime Components (Godot)

- `WaterBody` node
  - Binds a render surface mesh to a physics volume.
  - Provides flow query API (constant or sampled vector field).
- `BuoyantBody` component
  - Sample points or AABB slices for submerged volume approximation.
  - Applies buoyancy force + drag; emits stability events.

### World Artifacts

World builds should emit deterministic water artifacts alongside the main GLB:

```
fab/worlds/<world_id>/export/
  water_surfaces.glb
  water_volumes.json
  water_flow.png   # optional, Tier 1+
```

#### `water_volumes.json` (proposed)

```json
{
  "version": "1.0",
  "bodies": [
    {
      "id": "river_main",
      "volume_type": "box",
      "bounds_m": [0.0, 0.0, 0.0, 32.0, 6.0, 256.0],
      "surface_mesh_ref": "water_surfaces.glb#RiverMain",
      "flow_mps": [1.2, 0.0, 0.0],
      "tags": ["river"]
    }
  ]
}
```

#### `water_flow.png` (optional)

Grid-aligned vector field for currents. Suggested encoding:

- RGB 8-bit or 16-bit PNG
- R: flow_x (mapped from -1..1)
- G: flow_z (mapped from -1..1)
- B: optional speed scale or turbulence

## EpisodeTrace Extensions (v0-compatible)

EpisodeTrace v0 forbids new top-level fields, so physics/water data must live
inside `metrics` (which allows additional properties) and optional `events.jsonl`.

### Aggregated Metrics (episode.json)

```json
{
  "metrics": {
    "physics": {
      "active_body_count": 0,
      "contact_count": 0,
      "max_penetration_m": 0.0,
      "max_linear_velocity_mps": 0.0,
      "max_angular_velocity_rps": 0.0,
      "impulse_sum": 0.0,
      "sleep_ratio": 0.0
    },
    "water": {
      "player_in_water": false,
      "submerged_body_count": 0,
      "water_enter_count": 0,
      "water_exit_count": 0,
      "buoyancy_unstable_count": 0
    }
  }
}
```

### Event Stream (events.jsonl)

Optional per-event timeline for gate analysis and DRQ fitness signals.
Flatten common identifiers at the top level (`body_id`, `water_id`,
`max_linear_velocity_mps`) and keep any additional context under `metadata` so
downstream tools can parse events without nested lookups. This matches the
FabPlaytest output described in `docs/specs/cyntra-autonomous-playtest-loop.md`.

```
{"t": 12.4, "event": "water_enter", "body_id": "player", "water_id": "river_main"}
{"t": 12.7, "event": "buoyancy_unstable", "body_id": "crate_12", "water_id": "river_main"}
{"t": 31.8, "event": "physics_explosion", "body_id": "stack_3", "max_linear_velocity_mps": 42.1}
```

Recommended event types:

- `water_enter`, `water_exit`
- `buoyancy_unstable`
- `drowning`, `swimming_state`
- `physics_explosion`, `stack_jitter`, `tunnel_hit`

## Physics Stability Gate

Add a new gate config:

- `fab/gates/physics_stability_v001.yaml`
- Runs deterministic test scenes (stacking, ramps, ragdoll, buoyancy).
- Fails on threshold regressions (penetration, velocity spikes, settle time).

Gate output should include:

- settle_time_p95
- max_penetration_m
- max_linear_velocity_mps
- contact_count_peak
- sleep_ratio_min

## Integration Points

- Godot harness: `fab/vault/godot/templates/fab_game_template/project/scripts/FabPlaytest.gd`
  - Emit `metrics.physics`, `metrics.water`, and `events.jsonl`.
- World compiler: emit `water_surfaces.glb`, `water_volumes.json`, optional `water_flow.png`.
- Gates: physics stability gate runs in a pinned environment and writes metrics to EpisodeTrace.

## Roadmap

1. Tier 0 water + collision volumes + "in water" detection.
2. Tier 1 buoyancy + drag + currents + stability events.
3. Physics stability gate for deterministic regression coverage.
4. Tier 2 (boats/nav/shoreline exits) once playability gates depend on water.
