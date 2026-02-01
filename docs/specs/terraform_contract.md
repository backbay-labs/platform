# Terraform Pipeline Contract

**Version:** 1.0.0
**Status:** Active
**Schema Version:** 1.0

This document defines the invariants, coordinate systems, file formats, and conventions for the Cyntra terraform pipeline - a cross-tool terrain + city pipeline producing deterministic, gated world artifacts.

---

## 1. Core Philosophy

### 1.1 Single Source of Truth

The authoritative state for any world is:

```
fab/terraform/worlds/<world_id>/
├── world.yaml           # World configuration
├── terrain_ops.jsonl    # Terrain operation log (append-only)
├── city_ops.jsonl       # City operation log (append-only)
├── sources/             # Immutable input data (DEM, OSM, etc.)
└── brushpacks/          # Local brush overrides (optional)
```

**Never** treat editor state (Blender scene, Godot terrain editor) as truth.
Editors **read** from and **write to** the ops logs.

### 1.2 Determinism Guarantee

Given identical inputs:
- Same `world.yaml`
- Same `terrain_ops.jsonl`
- Same `city_ops.jsonl`
- Same `sources/`
- Same `brushpacks/`
- Same seed

The compiler **MUST** produce byte-identical outputs.

---

## 2. Coordinate System Contract

### 2.1 World Units

| Property | Value |
|----------|-------|
| **Unit** | 1 unit = 1 meter |
| **Precision** | Float32 (mm precision at km scale) |
| **Max World Extent** | 16km × 16km (soft limit for performance) |

### 2.2 Axis Conventions

| System | Forward | Right | Up |
|--------|---------|-------|-----|
| **Terraform (canonical)** | +Y | +X | +Z |
| **Blender** | -Y | +X | +Z |
| **Godot** | -Z | +X | +Y |

**Conversion matrices** are applied at adapter boundaries, never in ops.

### 2.3 Origin Policy

| Mode | Description |
|------|-------------|
| **local** | Origin at world center (0, 0, 0) |
| **georeferenced** | Origin at specified lat/long, local tangent plane |

Georeferenced worlds store:
```yaml
origin:
  mode: georeferenced
  lat: 37.7749
  lon: -122.4194
  epsg: 4326
  local_rotation_deg: 0.0  # North alignment adjustment
```

---

## 3. Terrain Representation Contract

### 3.1 Heightmap Format

| Property | Value |
|----------|-------|
| **Format** | 16-bit unsigned integer (R16) or 32-bit float (R32F) |
| **File Extension** | `.r16`, `.r32f`, or `.exr` |
| **Value Range** | 0–65535 (R16) maps to `height_min`–`height_max` in world.yaml |
| **Endianness** | Little-endian |
| **Orientation** | Top-left = min X, min Y; rows = +X, columns = +Y |

### 3.2 Tile System

| Property | Default | Valid Range |
|----------|---------|-------------|
| **Tile Size** | 1024 × 1024 pixels | 256–4096 (power of 2) |
| **Meters per Pixel** | 1.0 | 0.25–4.0 |
| **Tile Extent** | 1024m × 1024m | Derived from above |
| **Overlap** | 1 pixel (for seamless blending) | 0–4 pixels |

### 3.3 Height Range

```yaml
height:
  min_m: -50.0    # Sea floor / valleys
  max_m: 500.0    # Mountain peaks
  base_m: 0.0     # Reference level (sea level / ground plane)
```

### 3.4 Layer Naming Convention

Terrain layers use canonical names for interoperability:

| Layer ID | Description |
|----------|-------------|
| `rock` | Bare rock / cliff face |
| `soil` | Exposed dirt / mud |
| `grass` | Grass / meadow |
| `sand` | Sandy terrain / beach |
| `snow` | Snow / ice |
| `gravel` | Gravel / loose stone |
| `road` | Road surface (asphalt, cobble) |
| `path` | Dirt path / trail |
| `water` | Water mask |
| `building_pad` | Building foundation area |
| `custom_01`–`custom_16` | User-defined layers |

### 3.5 Splatmap Format

| Property | Value |
|----------|-------|
| **Format** | 8-bit per channel PNG or 16-bit EXR |
| **Channels** | RGBA = 4 layers per texture |
| **Max Layers** | 16 (4 splatmaps) |
| **Normalization** | Sum of weights per pixel = 1.0 |

Splatmap naming: `splat_0.png` (layers 0–3), `splat_1.png` (layers 4–7), etc.

---

## 4. BrushPack Contract

### 4.1 Directory Structure

```
fab/terraform/brushpacks/<brush_id>/
├── brush.yaml         # Brush metadata and configuration
├── stamp_height.tif   # Height displacement (16-bit, signed optional)
├── stamp_mask.png     # Alpha mask for blending
├── preview.png        # Generated preview for catalog
└── variants/          # Optional stamp variants
    ├── v01.tif
    └── v02.tif
```

### 4.2 Brush Types

| Type | Description | Outputs |
|------|-------------|---------|
| `height` | Height displacement stamp | Height delta |
| `mask` | Layer/biome mask stamp | Layer weights |
| `spline` | Path-based (roads, rivers) | Height + mask along spline |
| `scatter` | Object placement | Scatter manifest |
| `compound` | Combines multiple types | All applicable |

### 4.3 Required Brush Fields

```yaml
schema_version: "1.0"
brush_id: cliffs_v1
brush_type: height
version: "1.0.0"

display_name: "Rocky Cliffs"
description: "Sharp cliff formation with terraced ledges"
author: "Cyntra Team"
license: CC0-1.0

stamp:
  file: stamp_height.tif
  mask: stamp_mask.png
  size_m: [64.0, 64.0]        # Native size in meters
  height_range_m: [-5.0, 25.0] # Min/max displacement

defaults:
  radius_m: 32.0
  strength: 1.0
  falloff: smoothstep         # smoothstep | linear | gaussian | ridge
  blend_mode: add             # add | subtract | max | min | blend
  rotation_deg: 0.0
  flip_x: false
  flip_y: false
```

### 4.4 Optional Brush Extensions

```yaml
# Biome rules (for mask brushes)
biome_rules:
  - layer: rock
    slope_min_deg: 45.0
    slope_max_deg: 90.0
    height_min_m: 0.0
    noise_scale: 0.1

# Scatter rules
scatter_rules:
  - prefab: rocks/boulder_01.glb
    density_per_m2: 0.05
    slope_max_deg: 30.0
    min_spacing_m: 2.0
    scale_range: [0.8, 1.2]
    rotation_randomize: true
```

---

## 5. Operations Log Contract

### 5.1 Format

Operations are stored in newline-delimited JSON (`.jsonl`):

```jsonl
{"op_id":"op_001","ts":"2025-01-10T12:00:00Z","brush_id":"cliffs_v1@1.0.0","brush_hash":"sha256:abc...","pos":[100.0,200.0],"rot_deg":45.0,"scale":1.0,"params":{"strength":0.8}}
{"op_id":"op_002","ts":"2025-01-10T12:01:00Z","brush_id":"dunes_v1@1.0.0","brush_hash":"sha256:def...","pos":[150.0,250.0],"rot_deg":0.0,"scale":1.5,"params":{}}
```

### 5.2 Operation Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `op_id` | string | yes | Unique operation identifier |
| `ts` | ISO8601 | yes | Timestamp of operation |
| `op_type` | enum | yes | `stamp`, `spline`, `scatter`, `undo`, `clear` |
| `brush_id` | string | yes | `<brush_id>@<version>` |
| `brush_hash` | string | yes | SHA256 of brush files at time of op |
| `pos` | [x, y] | yes | World position in meters |
| `rot_deg` | float | no | Rotation in degrees (default 0) |
| `scale` | float | no | Scale multiplier (default 1.0) |
| `params` | object | no | Override default brush parameters |
| `seed` | int | no | Random seed for this operation |
| `checksum` | string | no | Expected output hash (for validation) |

### 5.3 Spline Operations

For path-based brushes (roads, rivers):

```json
{
  "op_id": "op_003",
  "op_type": "spline",
  "brush_id": "road_cutfill_v1@1.0.0",
  "points": [
    {"pos": [0.0, 0.0], "width_m": 8.0},
    {"pos": [50.0, 10.0], "width_m": 8.0},
    {"pos": [100.0, 0.0], "width_m": 6.0}
  ],
  "params": {
    "cut_depth_m": 0.5,
    "fill_height_m": 0.3,
    "bank_angle_deg": 15.0
  }
}
```

### 5.4 Undo Operations

```json
{
  "op_id": "op_004",
  "op_type": "undo",
  "target_op_id": "op_002"
}
```

Undo marks an operation as reverted. The compiler skips undone operations.

---

## 6. City Pipeline Contract

### 6.1 City Artifacts

| File | Description |
|------|-------------|
| `roads.glb` | Road network geometry |
| `buildings_blockout.glb` | Building footprints extruded to height |
| `lots.json` | Parcel metadata with zoning |
| `city_ops.jsonl` | City operation log |

### 6.2 Lot Schema

```json
{
  "lot_id": "lot_001",
  "polygon": [[x1, y1], [x2, y2], ...],
  "zoning": "residential_medium",
  "height_m": 12.0,
  "floors": 4,
  "facade_style": "modern_glass",
  "metadata": {}
}
```

### 6.3 Zoning Types

| Zone | Description |
|------|-------------|
| `residential_low` | Single-family homes (1–2 floors) |
| `residential_medium` | Townhouses, low-rise (3–5 floors) |
| `residential_high` | Apartment buildings (6+ floors) |
| `commercial` | Shops, offices |
| `industrial` | Warehouses, factories |
| `civic` | Government, institutional |
| `park` | Green space |
| `plaza` | Hardscape public space |

---

## 7. Compiler Output Contract

### 7.1 Build Outputs

```
fab/terraform/worlds/<world_id>/build/
├── manifest.json           # Build manifest with hashes
├── height/
│   ├── tile_0_0.r16       # Compiled heightmaps
│   └── ...
├── splat/
│   ├── splat_0.png        # Layer splatmaps
│   └── ...
├── scatter/
│   └── scatter.json       # Object placements
├── city/
│   ├── roads.glb
│   ├── buildings.glb
│   └── lots.json
├── godot/
│   ├── terrain.tres       # Terrain3D resource
│   └── world.tscn         # Scene file
└── preview/
    └── orthographic.png   # Top-down preview
```

### 7.2 Manifest Schema

```json
{
  "schema_version": "1.0",
  "world_id": "city_testbed",
  "build_id": "20250110_120000_abc123",
  "seed": 42,
  "inputs": {
    "world_yaml_hash": "sha256:...",
    "terrain_ops_hash": "sha256:...",
    "city_ops_hash": "sha256:...",
    "brushpacks": {
      "cliffs_v1": "sha256:..."
    }
  },
  "outputs": {
    "height/tile_0_0.r16": "sha256:...",
    "splat/splat_0.png": "sha256:..."
  },
  "tool_versions": {
    "fab_terraform": "1.0.0",
    "python": "3.12.0",
    "blender": "4.2.0",
    "godot": "4.3.0"
  },
  "git_commit": "abc123def456"
}
```

---

## 8. Quality Gates

### 8.1 Required Gates

| Gate | Purpose |
|------|---------|
| `terraform_determinism` | Same inputs → identical hashes |
| `terraform_visual_regression` | Fixed cameras → SSIM within threshold |
| `terraform_playability` | Spawn → pathfind → N goals |
| `terraform_performance` | Draw calls, memory within budget |

### 8.2 Determinism Gate Protocol

1. Run `fab-terraform build` with seed 42
2. Record all output hashes
3. Run `fab-terraform build` again with identical inputs
4. Compare hashes
5. **FAIL** if any hash differs

### 8.3 Visual Regression Protocol

1. Compile world
2. Load in Godot at fixed camera positions
3. Render frames
4. Compare against baseline images using SSIM
5. Threshold: SSIM ≥ 0.98 (configurable)

---

## 9. Licensing Contract

### 9.1 Allowed Data Sources

| Source | License | Notes |
|--------|---------|-------|
| OpenStreetMap | ODbL | Requires attribution |
| USGS DEM | Public Domain | US coverage |
| Copernicus DEM | Open License | Global 30m |
| NASA SRTM | Public Domain | Global 30m |
| CC0 Textures | CC0 | No attribution required |

### 9.2 Attribution Manifest

Every build must emit `CREDITS.json`:

```json
{
  "data_sources": [
    {
      "name": "OpenStreetMap",
      "license": "ODbL-1.0",
      "url": "https://www.openstreetmap.org/copyright",
      "attribution": "© OpenStreetMap contributors"
    }
  ],
  "textures": [
    {
      "name": "Rock Diffuse",
      "source": "Poly Haven",
      "license": "CC0-1.0"
    }
  ]
}
```

---

## 10. Adapter Contracts

### 10.1 Blender Adapter

**Responsibilities:**
- Import GIS data (DEM, OSM) via BlenderGIS/Blosm
- Preview brush placement
- Write operations to `terrain_ops.jsonl`
- Export base sources

**NOT responsible for:**
- Final terrain compilation
- Runtime terrain loading

### 10.2 Godot Adapter (Terrain3D)

**Responsibilities:**
- Load compiled artifacts (height, splat, scatter)
- Runtime terrain rendering
- Optional in-editor brush placement (writes to ops log)
- Export Terrain3D `.tres` resources

**NOT responsible for:**
- GIS data import
- Brush compilation

---

## 11. Error Codes

| Code | Description |
|------|-------------|
| `TF_E_MISSING_SOURCE` | Required source file not found |
| `TF_E_INVALID_OP` | Malformed operation in ops log |
| `TF_E_BRUSH_NOT_FOUND` | Referenced brush pack missing |
| `TF_E_BRUSH_HASH_MISMATCH` | Brush files changed since operation |
| `TF_E_DETERMINISM_FAIL` | Build outputs differ between runs |
| `TF_E_TILE_OVERFLOW` | Tile exceeds maximum dimensions |
| `TF_E_LAYER_OVERFLOW` | Too many terrain layers |
| `TF_E_PERF_BUDGET` | Performance budget exceeded |
| `TF_E_NAV_UNREACHABLE` | Navigation path not found |
| `TF_E_SPAWN_BLOCKED` | Spawn point blocked by geometry |

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2025-01-10 | Initial contract |
