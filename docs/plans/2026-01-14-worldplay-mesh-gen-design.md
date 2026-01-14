# WorldPlay + Multi-Model Mesh Generation Integration

**Date:** 2026-01-14
**Status:** Draft
**Author:** Claude (brainstorming session)

## Overview

This design integrates AI-powered 3D mesh generation into Cyntra Fab, enabling a coherent flow from concept art through interactive world exploration to game-ready assets:

```
idea → WorldPlay capture → mesh generation → quality gates → repair → Godot export
```

### Key Decisions

1. **Multi-model adapter** with swappable backends (not single-model lock-in)
2. **Two new stage types**: `capture` (WorldPlay) and `mesh_gen` (generation backends)
3. **New geometry critics** for AI-generated mesh validation
4. **Auto-repair + agent-driven repair loop** for gate failures

### Supported Backends

| Backend | Output | VRAM | Best For |
|---------|--------|------|----------|
| Hunyuan3D-2 | GLB + texture | 6-16GB | Production single objects |
| TripoSG | GLB | 8GB | Efficient props |
| CraftsMan3D | OBJ/GLB | 12GB | Interactive refinement |
| MIDI-3D | GLB | 16-30GB | Multi-object scenes |
| Gen3R | PLY→mesh | 24GB | Video reconstruction |
| UltraShape | GLB (refined) | 16GB | Geometry refinement layer |

---

## Architecture

### Stage Types

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         FAB PIPELINE STAGES                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│  EXISTING                          │  NEW                                   │
│  ├─ blender                        │  ├─ capture (WorldPlay, static)        │
│  ├─ python                         │  └─ mesh_gen (hunyuan3d, triposg, etc) │
│  ├─ comfyui                        │                                        │
│  ├─ audio                          │  REFINEMENT (optional post-processor)  │
│  ├─ godot                          │  └─ ultrashape                         │
│  └─ gate                           │                                        │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Directory Structure

```
kernel/src/cyntra/fab/
├── mesh_gen/
│   ├── __init__.py
│   ├── registry.py            # BackendRegistry, selection logic
│   ├── executor.py            # execute_mesh_gen_stage
│   └── backends/
│       ├── base.py            # MeshGenBackend ABC
│       ├── hunyuan3d.py
│       ├── triposg.py
│       ├── craftsman.py
│       ├── midi.py
│       ├── gen3r.py
│       └── ultrashape.py
├── capture/
│   ├── __init__.py
│   ├── controller.py          # CaptureController orchestrator
│   ├── trajectory.py          # Trajectory recording & serialization
│   ├── server.py              # WorldPlayServer process manager
│   └── backends/
│       ├── base.py            # Abstract CaptureBackend
│       ├── worldplay.py       # HY-WorldPlay integration
│       └── static.py          # Pass-through for existing images
├── repair/
│   ├── __init__.py
│   ├── router.py              # Decides auto vs agent repair
│   ├── auto_repair.py         # Executes Blender repair scripts
│   ├── agent_repair.py        # Spawns workcell for LLM repair
│   ├── fallback.py            # Handles exhausted attempts
│   └── history.py             # RepairHistory tracking
└── critics/
    ├── manifold.py            # Watertight, non-manifold detection
    ├── topology.py            # Triangle quality, sliver detection
    ├── image_alignment.py     # DINOv2/CLIP render-and-compare
    ├── silhouette.py          # IoU between render mask and reference
    └── game_ready.py          # UV coverage, material slots, format

fab/blender/repairs/
├── make_watertight.py
├── fill_holes.py
├── auto_uv.py
├── fix_normals.py
├── remove_degenerates.py
├── decimate.py
├── center_origin.py
└── cleanup_materials.py
```

---

## Stage Specifications

### 1. Capture Stage (`type: capture`)

WorldPlay integration for interactive or scripted world exploration.

```yaml
- id: world_explore
  type: capture
  backend: worldplay
  mode: scripted  # interactive | scripted | auto_explore
  inputs:
    seed_image: "concept_art.png"
  params:
    model: "ar_distilled"
    resolution: [848, 480]
    trajectory: "w-10, right-2, w-5"  # for scripted mode
    keyframe_interval: 12
  outputs:
    frames_dir: "captures/frames/"
    trajectory: "captures/trajectory.json"
    keyframes: "captures/keyframes/"
```

**Capture Modes:**

| Mode | Description | Use Case |
|------|-------------|----------|
| `interactive` | User controls camera, marks keyframes | Creative exploration |
| `scripted` | Predefined trajectory from config | Deterministic builds |
| `auto_explore` | Agent-driven with coverage heuristics | Autonomous pipeline |

**Trajectory Output Schema:**

```json
{
  "seed_image": "concept_art.png",
  "model": "ar_distilled",
  "frames": [
    {
      "frame_id": 0,
      "timestamp_ms": 0,
      "pose": {
        "rotation": [1, 0, 0, 0, 1, 0, 0, 0, 1],
        "translation": [0, 0, 0]
      },
      "intrinsics": { "fx": 525, "fy": 525, "cx": 424, "cy": 240 },
      "is_keyframe": true
    }
  ]
}
```

### 2. Mesh Generation Stage (`type: mesh_gen`)

Multi-backend mesh generation with automatic fallback.

```yaml
- id: generate_mesh
  type: mesh_gen
  backend: hunyuan3d
  inputs:
    image: "captures/hero_shot.png"
    # OR: images, video, segmentation
  refine: ultrashape  # optional refinement pass
  params:
    num_inference_steps: 50
    guidance_scale: 7.5
    generate_texture: true
  outputs: ["mesh.glb"]
```

**Backend Capabilities:**

| Capability | hunyuan3d | triposg | craftsman | midi | gen3r | ultrashape |
|------------|-----------|---------|-----------|------|-------|------------|
| single_image | ✓ | ✓ | ✓ | ✓ | ✓ | - |
| multi_view | ✓ | - | ✓ | - | ✓ | - |
| text_prompt | ✓ | - | ✓ | - | - | - |
| video_input | - | - | - | - | ✓ | - |
| scene_composition | - | - | - | ✓ | - | - |
| texture_synthesis | ✓ | - | - | ✓ | - | - |
| refines_geometry | - | - | - | - | - | ✓ |

---

## Backend Registry & Selection

### Configuration (`.cyntra/config.yaml`)

```yaml
fab:
  mesh_gen:
    default_backend: hunyuan3d
    auto_select_by_vram: true
    weights_cache: ~/.cache/cyntra/mesh_gen_weights

    backends:
      hunyuan3d:
        enabled: true
        priority: 1
        model_id: "tencent/Hunyuan3D-2"
        variant: "hunyuan3d-dit-v2-0-turbo"
        requirements:
          vram_gb: 6
          vram_gb_with_texture: 16
        capabilities: [single_image, multi_view, text_prompt, texture_synthesis]

      triposg:
        enabled: true
        priority: 2
        model_id: "VAST-AI/TripoSG"
        requirements:
          vram_gb: 8
        capabilities: [single_image]

      ultrashape:
        enabled: true
        priority: 10  # Refinement only
        type: refinement
        requires_base: hunyuan3d
        requirements:
          vram_gb: 16
        capabilities: [refines_geometry]

    fallback_chains:
      default: [hunyuan3d, triposg, craftsman]
      high_quality: [hunyuan3d, ultrashape]
      low_vram: [triposg, craftsman]
      scene: [midi, gen3r]

  capture:
    default_backend: worldplay
    backends:
      worldplay:
        enabled: true
        model_id: "tencent/HY-WorldPlay"
        variant: "ar_distilled"
        requirements:
          vram_gb: 28
```

### Backend Base Class

```python
class BackendCapability(Enum):
    SINGLE_IMAGE = "single_image"
    MULTI_VIEW = "multi_view"
    TEXT_PROMPT = "text_prompt"
    VIDEO_INPUT = "video_input"
    SCENE_COMPOSITION = "scene_composition"
    TEXTURE_SYNTHESIS = "texture_synthesis"
    REFINES_GEOMETRY = "refines_geometry"

@dataclass
class BackendRequirements:
    vram_gb: float
    vram_gb_with_texture: Optional[float] = None
    cuda: bool = True

class MeshGenBackend(ABC):
    name: str
    capabilities: List[BackendCapability]
    requirements: BackendRequirements

    @abstractmethod
    async def load_model(self) -> None: ...

    @abstractmethod
    async def unload_model(self) -> None: ...

    @abstractmethod
    async def generate(
        self,
        inputs: MeshGenInput,
        output_dir: Path,
        params: dict
    ) -> MeshGenOutput: ...
```

### Selection Logic

```python
class BackendRegistry:
    def select_backend(
        self,
        required_capabilities: List[BackendCapability] = None,
        preferred_backend: str = None,
        available_vram_gb: float = None,
    ) -> BackendSelection:
        # 1. Filter by VRAM requirements
        # 2. Filter by required capabilities
        # 3. Sort by priority
        # 4. Prefer user-specified backend if available
        # 5. Return with fallback chain
```

---

## Quality Gates

### New Gate Config (`fab/gates/mesh_gen_quality_v001.yaml`)

```yaml
gate_id: mesh_gen_quality_v001
description: Quality validation for AI-generated meshes

critics:
  # Geometry critics
  manifold:
    enabled: true
    weight: 0.20
    checks:
      - watertight: true
      - non_manifold_edges: { max: 0 }
      - degenerate_faces: { max: 0 }
    hard_fail_codes: [MESH_NOT_WATERTIGHT, MESH_HAS_HOLES]

  topology:
    enabled: true
    weight: 0.15
    checks:
      - triangle_count: { min: 1000, max: 500000 }
      - normal_consistency: { min: 0.95 }

  # Alignment critics
  image_alignment:
    enabled: true
    weight: 0.25
    model: dinov2_vitl14
    method: render_and_compare
    thresholds:
      cosine_similarity: { min: 0.75 }
      lpips: { max: 0.35 }

  silhouette_iou:
    enabled: true
    weight: 0.10
    thresholds:
      iou: { min: 0.6 }

  # Game-readiness critics
  godot_compatible:
    enabled: true
    weight: 0.15
    checks:
      - has_uvs: true
      - uv_coverage: { min: 0.8 }
      - material_slots: { max: 8 }

decision:
  pass_threshold: 0.70
  subscore_floors:
    manifold: 0.90
    image_alignment: 0.65

repair_playbooks:
  MESH_NOT_WATERTIGHT:
    auto_repair: true
    repair_script: blender/repairs/make_watertight.py
  MISSING_UVS:
    auto_repair: true
    repair_script: blender/repairs/auto_uv.py
  ALIGNMENT_MISMATCH:
    auto_repair: false
    suggested_action: regenerate
```

---

## Repair Loop

### Flow

```
[gate] ──FAIL──► [repair_router]
                      │
               ┌──────┴──────┐
               │             │
          auto_repair    agent_repair
               │             │
               ▼             ▼
     [blender_script]  [spawn_workcell]
               │             │
               └──────┬──────┘
                      ▼
              [re-validate gate]
                      │
               ┌──────┴──────┐
             PASS          FAIL
               │             │
               ▼             ▼
          [continue]   [fallback strategy]
```

### Stage Configuration

```yaml
- id: gate_mesh_quality
  type: gate
  config: fab/gates/mesh_gen_quality_v001.yaml
  repair:
    enabled: true
    max_attempts: 3
    strategy: auto_then_agent
    auto_repair_codes:
      - MESH_NOT_WATERTIGHT
      - MISSING_UVS
    agent_repair_codes:
      - ALIGNMENT_MISMATCH
      - TOPOLOGY_ISSUES
    fallback_on_exhaust: regenerate  # skip | fail | use_best
```

### Auto-Repair Script Example

```python
# fab/blender/repairs/make_watertight.py
def execute(run_dir: Path, stage_dir: Path, inputs: dict, params: dict, manifest: dict) -> dict:
    mesh_path = Path(inputs["mesh"])

    bpy.ops.import_scene.gltf(filepath=str(mesh_path))
    obj = bpy.context.selected_objects[0]

    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)

    # Remove internal faces, fill holes, recalculate normals, merge doubles
    # ...

    output_path = stage_dir / "repaired.glb"
    bpy.ops.export_scene.gltf(filepath=str(output_path), export_format='GLB')

    return {
        "success": is_watertight,
        "outputs": [str(output_path)],
        "metadata": {"repairs_made": repairs_made}
    }
```

### Agent-Driven Repair

For complex failures, spawn a workcell with repair instructions:

```python
async def spawn_repair_workcell(mesh_path, reference_image, gate_verdict, config):
    issue = BeadIssue(
        id=f"mesh-repair-{uuid4().hex[:8]}",
        title=f"Repair mesh: {', '.join(gate_verdict['issues'])}",
        body=format_repair_prompt(mesh_path, reference_image, gate_verdict),
        labels=["fab:mesh-repair"],
        dk_tool_hint="claude",
    )

    manager = WorkcellManager()
    return await manager.run_issue(issue, timeout=600)
```

---

## End-to-End Example

Complete `world.yaml` for a crystal cave environment:

```yaml
# fab/worlds/crystal_cave/world.yaml
name: crystal_cave
version: "1.0.0"
seed: 42
deterministic: true

mesh_gen:
  preferred_backend: hunyuan3d
  refine_with: ultrashape

stages:
  # Stage 1: WorldPlay capture
  - id: explore_cave
    type: capture
    backend: worldplay
    mode: scripted
    inputs:
      seed_image: "inputs/crystal_cave_concept.png"
    params:
      model: "ar_distilled"
      trajectory: "w-15, look_down-5, w-10, right-8, w-12"
      keyframe_interval: 12
    outputs:
      keyframes: "capture/keyframes/"
      trajectory: "capture/trajectory.json"

  # Stage 2: Generate hero asset
  - id: gen_cave_structure
    type: mesh_gen
    backend: hunyuan3d
    depends_on: [explore_cave]
    inputs:
      image: "capture/keyframes/keyframe_best.png"
    refine:
      backend: ultrashape
    outputs: ["cave_structure.glb"]

  # Stage 3: Generate props (parallel)
  - id: gen_crystals
    type: mesh_gen
    backend: triposg
    depends_on: [explore_cave]
    batch: true
    inputs:
      images: ["inputs/crystal_blue.png", "inputs/crystal_purple.png"]
    outputs: ["props/crystal_blue.glb", "props/crystal_purple.glb"]

  # Stage 4: Quality gate with repair
  - id: gate_mesh_quality
    type: gate
    depends_on: [gen_cave_structure, gen_crystals]
    config: "fab/gates/mesh_gen_quality_v001.yaml"
    repair:
      enabled: true
      max_attempts: 3
      auto_repair: [MESH_NOT_WATERTIGHT, MISSING_UVS]
      agent_repair: [ALIGNMENT_MISMATCH]

  # Stage 5: Blender assembly
  - id: assemble_scene
    type: blender
    depends_on: [gate_mesh_quality]
    script: "blender/stages/assemble_cave.py"
    outputs: ["assembled/crystal_cave_scene.glb"]

  # Stage 6: Final gate
  - id: gate_godot
    type: gate
    depends_on: [assemble_scene]
    config: "fab/gates/godot_integration_v001.yaml"

  # Stage 7: Export
  - id: export_godot
    type: godot
    depends_on: [gate_godot]
    params:
      generate_collision: true
      generate_navmesh: true
      lod_levels: [1.0, 0.5, 0.25]
    outputs: ["export/crystal_cave.tscn", "export/crystal_cave.glb"]

manifest:
  track_inputs: true
  track_outputs: true
  include_hashes: true
```

---

## Implementation Phases

### Phase 1: Core Infrastructure
- [ ] `MeshGenBackend` ABC and `BackendRegistry`
- [ ] Hunyuan3D backend implementation
- [ ] `mesh_gen` stage executor integration
- [ ] Basic configuration schema

### Phase 2: Additional Backends
- [ ] TripoSG backend
- [ ] CraftsMan3D backend
- [ ] UltraShape refinement backend
- [ ] MIDI-3D and Gen3R backends

### Phase 3: Quality Gates
- [ ] Manifold critic
- [ ] Topology critic
- [ ] Image alignment critic (DINOv2)
- [ ] Game-ready critic

### Phase 4: Repair Loop
- [ ] Auto-repair scripts (make_watertight, auto_uv, etc.)
- [ ] Repair router and history tracking
- [ ] Agent-driven repair via workcell

### Phase 5: WorldPlay Capture
- [ ] `CaptureBackend` ABC
- [ ] WorldPlayServer process manager
- [ ] Trajectory recording and serialization
- [ ] Interactive/scripted/auto modes

### Phase 6: Desktop Integration
- [ ] Capture session UI in Mission Control
- [ ] Backend status monitoring
- [ ] Repair workflow visualization

---

## References

- [Hunyuan3D-2](https://github.com/Tencent/Hunyuan3D-2)
- [HY-WorldPlay](https://github.com/Tencent-RTC/HY-WorldPlay)
- [TripoSG](https://github.com/VAST-AI-Research/TripoSG)
- [CraftsMan3D](https://github.com/HKUST-SAIL/CraftsMan3D)
- [MIDI-3D](https://github.com/MIDI-3D/MIDI-3D)
- [Gen3R](https://github.com/JaceyH919/Gen3R)
- [UltraShape](https://huggingface.co/infinith/UltraShape)
