# WorldPlay + Multi-Model Mesh Generation Integration

**Date:** 2026-01-14
**Status:** Draft
**Author:** Claude (brainstorming session)

## Overview

This design integrates AI-powered 3D mesh generation into Cyntra Fab, enabling a coherent flow from concept art through interactive world exploration to game-ready assets:

> **NOTE:** This design builds on substantial existing infrastructure in `kernel/src/cyntra/fab/`. See [Existing Code Integration](#existing-code-integration) for what's already implemented.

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
│  ├─ python                         │  ├─ reconstruction (Gen3R video→geo)   │
│  ├─ comfyui                        │  ├─ mesh_gen (hunyuan3d, triposg, etc) │
│  ├─ audio                          │  ├─ scene_understanding (semantics)    │
│  ├─ godot                          │  └─ template (game instantiation)      │
│  └─ gate                           │                                        │
│                                    │  REFINEMENT (optional post-processor)  │
│                                    │  └─ ultrashape                         │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Pipeline Flow (Integrated)

The key architectural insight: WorldPlay→Gen3R→Game-ready forms a **vertically integrated pipeline** for environment generation, distinct from the single-image-to-mesh flow for hero assets.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    ENVIRONMENT GENERATION FLOW                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  concept_art.png                                                             │
│        │                                                                     │
│        ▼                                                                     │
│  ┌──────────────┐     ┌─────────────────┐     ┌──────────────────┐          │
│  │   CAPTURE    │────►│ RECONSTRUCTION  │────►│  SCENE ASSEMBLY  │          │
│  │  (WorldPlay) │     │    (Gen3R)      │     │    (Blender)     │          │
│  └──────────────┘     └─────────────────┘     └──────────────────┘          │
│        │                     │                        │                      │
│   video.mp4             point_cloud.ply         environment.glb             │
│   trajectory.json       depth_maps/                   │                      │
│   keyframes/            poses.json                    ▼                      │
│        │                                     ┌──────────────────┐           │
│        │                                     │      GATES       │           │
│        ▼                                     │ (manifold, topo) │           │
│  ┌──────────────┐                            └──────────────────┘           │
│  │   MESH_GEN   │ (hero assets from keyframes)       │                      │
│  │ (Hunyuan3D)  │────────────────────────────────────┤                      │
│  └──────────────┘                                    │                      │
│                                                      ▼                      │
│                                        ┌─────────────────────────┐          │
│                                        │  SCENE UNDERSTANDING    │          │
│                                        │ (semantic labels, spawn │          │
│                                        │  points, scene graph)   │          │
│                                        └─────────────────────────┘          │
│                                                      │                      │
│                                                      ▼                      │
│                                        ┌─────────────────────────┐          │
│                                        │  TEMPLATE INSTANTIATION │          │
│                                        │ (fps_explorer, survival,│          │
│                                        │  ctf_micro, etc.)       │          │
│                                        └─────────────────────────┘          │
│                                                      │                      │
│                                                      ▼                      │
│                                              playable_game.tscn             │
│                                                                              │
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
│       └── ultrashape.py      # Refinement backend
├── capture/
│   ├── __init__.py
│   ├── controller.py          # CaptureController orchestrator
│   ├── trajectory.py          # Trajectory recording & serialization
│   ├── server.py              # WorldPlayServer process manager
│   └── backends/
│       ├── base.py            # Abstract CaptureBackend
│       ├── worldplay.py       # HY-WorldPlay integration
│       └── static.py          # Pass-through for existing images
├── reconstruction/            # NEW: Video-to-geometry pipeline
│   ├── __init__.py
│   ├── executor.py            # execute_reconstruction_stage
│   ├── point_cloud.py         # Point cloud processing utilities
│   └── backends/
│       ├── base.py            # ReconstructionBackend ABC
│       └── gen3r.py           # Gen3R video reconstruction
├── scene_graph/               # NEW: Scene understanding
│   ├── __init__.py
│   ├── executor.py            # execute_scene_understanding_stage
│   ├── semantic_labeler.py    # Vision model classification
│   ├── spawn_analyzer.py      # Spawn point inference
│   ├── hierarchy_builder.py   # Scene graph assembly
│   └── models/
│       ├── base.py            # SemanticModel ABC
│       ├── grounded_sam.py    # Grounded-SAM integration
│       └── clip_classifier.py # CLIP-based fallback
├── templates/                 # NEW: Game template instantiation
│   ├── __init__.py
│   ├── executor.py            # execute_template_stage
│   ├── registry.py            # TemplateRegistry
│   ├── instantiator.py        # Template application logic
│   └── presets/
│       ├── base.py            # GameTemplate ABC
│       ├── fps_explorer.py    # First-person exploration
│       ├── survival_vignette.py
│       ├── ctf_micro.py
│       └── third_person_adventure.py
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
    ├── game_ready.py          # UV coverage, material slots, format
    └── scene_coverage.py      # NEW: Semantic label coverage critic

fab/blender/repairs/
├── make_watertight.py
├── fill_holes.py
├── auto_uv.py
├── fix_normals.py
├── remove_degenerates.py
├── decimate.py
├── center_origin.py
└── cleanup_materials.py

fab/templates/                 # NEW: Game template assets
├── fps_explorer/
│   ├── template.yaml          # Template manifest
│   ├── player_controller.tscn
│   ├── camera_rig.tscn
│   └── basic_ui.tscn
├── survival_vignette/
│   ├── template.yaml
│   ├── player_controller.tscn
│   ├── inventory_system.tscn
│   └── enemy_spawner.tscn
└── ctf_micro/
    ├── template.yaml
    ├── team_controller.tscn
    ├── flag_system.tscn
    └── score_ui.tscn
```

---

## Stage Specifications

### 1. Capture Stage (`type: capture`)

WorldPlay integration for interactive or scripted world exploration. Outputs both **video** (for Gen3R reconstruction) and **keyframes** (for single-image mesh generation).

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
    fps: 24
    trajectory: "w-10, right-2, w-5"  # for scripted mode
    keyframe_interval: 12
    keyframe_selection: "coverage"  # coverage | uniform | manual
  outputs:
    video: "capture/exploration.mp4"        # Full video for Gen3R
    frames_dir: "capture/frames/"           # All frames
    trajectory: "capture/trajectory.json"   # Camera poses + intrinsics
    keyframes: "capture/keyframes/"         # Selected keyframes for mesh_gen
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

**Backend Capabilities (Mesh Generation):**

| Capability | hunyuan3d | triposg | craftsman | midi | ultrashape |
|------------|-----------|---------|-----------|------|------------|
| single_image | ✓ | ✓ | ✓ | ✓ | - |
| multi_view | ✓ | - | ✓ | - | - |
| text_prompt | ✓ | - | ✓ | - | - |
| scene_composition | - | - | - | ✓ | - |
| texture_synthesis | ✓ | - | - | ✓ | - |
| refines_geometry | - | - | - | - | ✓ |

### 3. Reconstruction Stage (`type: reconstruction`)

Video-to-geometry reconstruction using Gen3R. This stage is architecturally distinct from `mesh_gen`—it consumes **video sequences** to produce point clouds with RGB.

**Gen3R Task Modes:**

| Task | Input | Use Case |
|------|-------|----------|
| `1view` | Single image | Quick 3D from concept art |
| `2view` | First + last frame | Interpolated exploration |
| `allview` | Full video/frame sequence | **WorldPlay integration** |

```yaml
- id: reconstruct_environment
  type: reconstruction
  backend: gen3r
  depends_on: [world_explore]
  inputs:
    # For allview task: video or folder of frames
    video: "capture/exploration.mp4"
    # Optional: custom camera poses (JSON), or use presets
    cameras: "capture/trajectory.json"  # or: zoom_out, arc_left, free
    # Optional: text prompt for generation guidance
    prompt: "A crystal cave with glowing formations"
  params:
    task: "allview"              # 1view | 2view | allview
    resolution: [560, 560]       # Fixed, auto resize/crop applied
    camera_mode: "free"          # free | zoom_in | zoom_out | arc_left | arc_right | custom
    remove_far_points: true      # Filter outliers
  outputs:
    point_cloud: "reconstruction/scene.ply"
    video_output: "reconstruction/generated.mp4"  # If synthesizing views
```

**Integration Notes:**

1. **Resolution**: Gen3R operates at 560×560. Input is auto-resized and center-cropped.
2. **Camera estimation**: Uses [VGGT](https://github.com/facebookresearch/vggt) for intrinsic estimation when using preset trajectories.
3. **Local checkpoint required**: `from_pretrained("JaceyH919/Gen3R")` not yet supported—must download via git-lfs.
4. **Output is point cloud**: Meshing happens in a subsequent Blender stage (Poisson reconstruction).

```bash
# Example Gen3R inference command (for reference)
python infer.py \
    --pretrained_model_name_or_path ./checkpoints \
    --task allview \
    --prompts "Crystal cave interior" \
    --frame_path capture/exploration.mp4 \
    --output_dir ./reconstruction \
    --remove_far_points
```

**Reconstruction Output Schema:**

The Gen3R output is a colored point cloud (PLY format). Our executor wraps this with metadata:

```json
{
  "backend": "gen3r",
  "task": "allview",
  "input_video": "capture/exploration.mp4",
  "input_frames": 240,
  "resolution": [560, 560],
  "outputs": {
    "point_cloud": "reconstruction/scene.ply",
    "point_count": 1500000
  },
  "camera_estimation": {
    "method": "vggt",
    "intrinsics": { "fx": 280, "fy": 280, "cx": 280, "cy": 280 }
  }
}
```

### 4. Scene Understanding Stage (`type: scene_understanding`)

Semantic analysis of generated environments. Classifies regions, infers spawn points, and builds scene hierarchy for game integration.

```yaml
- id: analyze_scene
  type: scene_understanding
  depends_on: [gate_mesh_quality]
  inputs:
    mesh: "assembled/environment.glb"
    reference_images: "capture/keyframes/"
  params:
    semantic_model: "grounded-sam"   # grounded-sam | clip-classifier
    categories:
      - floor
      - wall
      - ceiling
      - prop
      - interactive
      - hazard
      - water
      - vegetation
    spawn_analysis:
      enabled: true
      min_clearance: 2.0             # Meters above floor
      min_area: 4.0                  # Square meters
      prefer_near_walls: true
    hierarchy:
      enabled: true
      grouping_strategy: "spatial"   # spatial | semantic | hybrid
      max_depth: 4
  outputs:
    labels: "scene/semantic_labels.json"
    spawn_candidates: "scene/spawn_analysis.json"
    scene_graph: "scene/hierarchy.json"
    debug_renders: "scene/debug/"
```

**Semantic Labels Schema (`semantic_labels.json`):**

```json
{
  "mesh_path": "assembled/environment.glb",
  "model_used": "grounded-sam",
  "regions": [
    {
      "region_id": "floor_001",
      "category": "floor",
      "confidence": 0.94,
      "bounds": {
        "min": [-10, 0, -10],
        "max": [10, 0.1, 10]
      },
      "face_indices": [0, 1, 2, 3, ...],
      "area_m2": 400.0,
      "properties": {
        "walkable": true,
        "material_hint": "stone"
      }
    }
  ],
  "coverage": {
    "labeled_faces": 0.92,
    "unlabeled_faces": 0.08,
    "category_distribution": {
      "floor": 0.35,
      "wall": 0.40,
      "ceiling": 0.15,
      "prop": 0.10
    }
  }
}
```

**Spawn Analysis Schema (`spawn_analysis.json`):**

```json
{
  "analysis_params": {
    "min_clearance": 2.0,
    "min_area": 4.0
  },
  "spawn_candidates": [
    {
      "candidate_id": "spawn_001",
      "position": [5.2, 0.1, -3.8],
      "rotation": [0, 45, 0],
      "score": 0.89,
      "reasons": ["large_floor_area", "near_wall", "good_visibility"],
      "clearance_height": 3.2,
      "floor_area": 12.5,
      "nearby_regions": ["floor_001", "wall_012"]
    }
  ],
  "team_zones": [
    {
      "zone_id": "team_a",
      "spawns": ["spawn_001", "spawn_003"],
      "centroid": [5.0, 0.1, -4.0]
    }
  ]
}
```

### 5. Template Instantiation Stage (`type: template`)

Transforms analyzed scenes into playable games by injecting game systems, controllers, and UI.

```yaml
- id: instantiate_game
  type: template
  depends_on: [analyze_scene, export_godot]
  inputs:
    scene: "export/environment.tscn"
    labels: "scene/semantic_labels.json"
    spawn_analysis: "scene/spawn_analysis.json"
  template: "fps_explorer"           # Template preset name
  params:
    auto_place_spawns: true
    spawn_count: 4
    auto_light: true
    lighting_style: "atmospheric"    # atmospheric | bright | dramatic
    add_ambient_audio: true
    post_processing:
      enabled: true
      profile: "cinematic"
  outputs:
    game_scene: "playable/crystal_cave.tscn"
    game_project: "playable/project.godot"
```

**Available Templates:**

| Template | Description | Requirements | Injects |
|----------|-------------|--------------|---------|
| `fps_explorer` | First-person exploration | navmesh, spawns, lighting | Player controller, camera rig, basic UI |
| `survival_vignette` | Survival gameplay loop | navmesh, spawns, item_spawns | Player, inventory, enemy spawner, day/night |
| `ctf_micro` | Capture-the-flag mini-game | navmesh, team_zones, flag_positions | Team controller, flag system, score UI |
| `third_person_adventure` | Third-person action | navmesh, spawns, interactables | Player, camera, interaction system |
| `walking_simulator` | Narrative exploration | navmesh, waypoints | Player, camera, dialogue triggers |

**Template Manifest Schema (`template.yaml`):**

```yaml
name: fps_explorer
version: "1.0.0"
description: First-person exploration template

requirements:
  - navmesh
  - spawn_candidates
  - lighting

injects:
  scenes:
    - path: "player_controller.tscn"
      attach_to: "root"
      at_spawn: true
    - path: "camera_rig.tscn"
      attach_to: "Player"
    - path: "basic_ui.tscn"
      attach_to: "CanvasLayer"

  scripts:
    - path: "game_manager.gd"
      attach_to: "root"

  resources:
    - path: "default_environment.tres"
      type: "WorldEnvironment"

configuration:
  player:
    move_speed: 5.0
    sprint_multiplier: 1.8
    jump_height: 1.2
  camera:
    fov: 75
    mouse_sensitivity: 0.3
  ui:
    show_crosshair: true
    show_fps: false
```

---

## Backend Registry & Selection

### Configuration (`.cyntra/config.yaml`)

The backend registry is organized by **stage type**, reflecting the distinct architectural roles:

```yaml
fab:
  # ─────────────────────────────────────────────────────────────
  # CAPTURE: World exploration and video generation
  # ─────────────────────────────────────────────────────────────
  capture:
    default_backend: worldplay
    backends:
      worldplay:
        enabled: true
        model_id: "tencent/HY-WorldPlay"
        variant: "ar_distilled"
        capabilities: [video_generation, trajectory_control, interactive]
        requirements:
          vram_gb: 28
        params:
          default_resolution: [848, 480]
          default_fps: 24
          max_duration_seconds: 60

      static:
        enabled: true
        capabilities: [passthrough]
        requirements:
          vram_gb: 0
        description: "Pass-through for existing images/videos"

  # ─────────────────────────────────────────────────────────────
  # RECONSTRUCTION: Video-to-geometry (Gen3R pipeline)
  # ─────────────────────────────────────────────────────────────
  reconstruction:
    default_backend: gen3r
    backends:
      gen3r:
        enabled: true
        model_id: "JaceyH919/Gen3R"
        # NOTE: Must download locally, from_pretrained() not yet supported
        local_path: "./checkpoints/gen3r"
        capabilities: [video_input, multi_view_synthesis, point_fusion]
        requirements:
          # Trained on H20 96GB, inference requirements TBD
          vram_gb: 24  # Conservative estimate
        params:
          resolution: [560, 560]  # Fixed resolution, auto resize/crop
          camera_mode: "free"     # free | zoom_in | zoom_out | arc_left | arc_right | custom
          # Uses VGGT for camera intrinsic estimation
        tasks:
          1view: "First frame to 3D"
          2view: "First-last frames to 3D"
          allview: "Full video reconstruction"  # Primary task for WorldPlay integration
        description: "Video-to-geometry reconstruction. Released 2026-01-14. MIT license."

  # ─────────────────────────────────────────────────────────────
  # MESH_GEN: Single/multi-image to mesh (hero assets)
  # ─────────────────────────────────────────────────────────────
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
        capabilities: [single_image, multi_view, text_prompt, texture_synthesis]
        requirements:
          vram_gb: 6
          vram_gb_with_texture: 16

      triposg:
        enabled: true
        priority: 2
        model_id: "VAST-AI/TripoSG"
        capabilities: [single_image]
        requirements:
          vram_gb: 8

      craftsman:
        enabled: true
        priority: 3
        model_id: "HKUST-SAIL/CraftsMan3D"
        capabilities: [single_image, multi_view, text_prompt, interactive_refinement]
        requirements:
          vram_gb: 12

      midi:
        enabled: true
        priority: 4
        model_id: "MIDI-3D/MIDI-3D"
        capabilities: [single_image, scene_composition, texture_synthesis]
        requirements:
          vram_gb: 16
          vram_gb_max: 30
        description: "Multi-object scene generation"

    refinement:
      ultrashape:
        enabled: true
        model_id: "infinith/UltraShape"
        type: refinement
        requires_base: [hunyuan3d, triposg, craftsman]
        capabilities: [refines_geometry]
        requirements:
          vram_gb: 16

    fallback_chains:
      default: [hunyuan3d, triposg, craftsman]
      high_quality: [hunyuan3d, ultrashape]
      low_vram: [triposg, craftsman]
      scene: [midi]

  # ─────────────────────────────────────────────────────────────
  # SCENE_UNDERSTANDING: Semantic analysis
  # ─────────────────────────────────────────────────────────────
  scene_understanding:
    default_model: grounded-sam
    models:
      grounded-sam:
        enabled: true
        model_id: "IDEA-Research/Grounded-SAM"
        capabilities: [segmentation, classification, grounding]
        requirements:
          vram_gb: 8

      clip-classifier:
        enabled: true
        model_id: "openai/clip-vit-large-patch14"
        capabilities: [classification]
        requirements:
          vram_gb: 4
        description: "Lightweight fallback for classification only"

    spawn_analysis:
      min_clearance_default: 2.0
      min_area_default: 4.0
      prefer_near_walls: true

  # ─────────────────────────────────────────────────────────────
  # TEMPLATES: Game instantiation presets
  # ─────────────────────────────────────────────────────────────
  templates:
    registry_path: fab/templates/
    default_template: fps_explorer
    available:
      fps_explorer:
        requirements: [navmesh, spawn_candidates, lighting]
        description: "First-person exploration"
      survival_vignette:
        requirements: [navmesh, spawn_candidates, item_spawns]
        description: "Survival gameplay loop"
      ctf_micro:
        requirements: [navmesh, team_zones, flag_positions]
        description: "Capture-the-flag mini-game"
      third_person_adventure:
        requirements: [navmesh, spawn_candidates, interactables]
        description: "Third-person action"
      walking_simulator:
        requirements: [navmesh, waypoints]
        description: "Narrative exploration"
```

### Backend Base Classes

Each stage type has its own abstract base class:

```python
# ─────────────────────────────────────────────────────────────
# CAPABILITIES (shared across stage types)
# ─────────────────────────────────────────────────────────────
class CaptureCapability(Enum):
    VIDEO_GENERATION = "video_generation"
    TRAJECTORY_CONTROL = "trajectory_control"
    INTERACTIVE = "interactive"
    PASSTHROUGH = "passthrough"

class ReconstructionCapability(Enum):
    VIDEO_INPUT = "video_input"
    MULTI_VIEW_SYNTHESIS = "multi_view_synthesis"
    DEPTH_ESTIMATION = "depth_estimation"
    POINT_FUSION = "point_fusion"

class MeshGenCapability(Enum):
    SINGLE_IMAGE = "single_image"
    MULTI_VIEW = "multi_view"
    TEXT_PROMPT = "text_prompt"
    SCENE_COMPOSITION = "scene_composition"
    TEXTURE_SYNTHESIS = "texture_synthesis"
    REFINES_GEOMETRY = "refines_geometry"

class SceneUnderstandingCapability(Enum):
    SEGMENTATION = "segmentation"
    CLASSIFICATION = "classification"
    GROUNDING = "grounding"

# ─────────────────────────────────────────────────────────────
# REQUIREMENTS
# ─────────────────────────────────────────────────────────────
@dataclass
class BackendRequirements:
    vram_gb: float
    vram_gb_max: Optional[float] = None
    cuda: bool = True

# ─────────────────────────────────────────────────────────────
# BASE CLASSES
# ─────────────────────────────────────────────────────────────
class CaptureBackend(ABC):
    name: str
    capabilities: List[CaptureCapability]
    requirements: BackendRequirements

    @abstractmethod
    async def capture(
        self,
        seed_image: Path,
        output_dir: Path,
        params: CaptureParams
    ) -> CaptureOutput: ...

class ReconstructionBackend(ABC):
    """Video-to-geometry reconstruction (Gen3R)."""
    name: str
    capabilities: List[ReconstructionCapability]
    requirements: BackendRequirements

    @abstractmethod
    async def load_model(self) -> None: ...

    @abstractmethod
    async def unload_model(self) -> None: ...

    @abstractmethod
    async def reconstruct(
        self,
        video: Path,
        trajectory: Path,
        output_dir: Path,
        params: ReconstructionParams
    ) -> ReconstructionOutput: ...

@dataclass
class ReconstructionOutput:
    point_cloud: Path
    depth_maps: Path
    poses: Path
    stats: dict

class MeshGenBackend(ABC):
    """Single/multi-image to mesh (hero assets)."""
    name: str
    capabilities: List[MeshGenCapability]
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

class SemanticModel(ABC):
    """Scene understanding model."""
    name: str
    capabilities: List[SceneUnderstandingCapability]
    requirements: BackendRequirements

    @abstractmethod
    async def load_model(self) -> None: ...

    @abstractmethod
    async def analyze(
        self,
        mesh: Path,
        reference_images: List[Path],
        categories: List[str],
        params: dict
    ) -> SemanticAnalysisOutput: ...

@dataclass
class SemanticAnalysisOutput:
    labels: dict           # semantic_labels.json content
    spawn_candidates: dict # spawn_analysis.json content
    scene_graph: dict      # hierarchy.json content
```

### Selection Logic

```python
class StageRegistry:
    """Unified registry for all stage backends."""

    capture: BackendRegistry[CaptureBackend]
    reconstruction: BackendRegistry[ReconstructionBackend]
    mesh_gen: BackendRegistry[MeshGenBackend]
    scene_understanding: BackendRegistry[SemanticModel]
    templates: TemplateRegistry

    def select_for_stage(
        self,
        stage_type: str,
        required_capabilities: List[Any] = None,
        preferred_backend: str = None,
        available_vram_gb: float = None,
    ) -> BackendSelection:
        """Select appropriate backend for stage type."""
        registry = getattr(self, stage_type)
        return registry.select(
            required_capabilities=required_capabilities,
            preferred_backend=preferred_backend,
            available_vram_gb=available_vram_gb,
        )

class BackendRegistry(Generic[T]):
    """Generic registry for a single stage type."""

    def select(
        self,
        required_capabilities: List[Any] = None,
        preferred_backend: str = None,
        available_vram_gb: float = None,
    ) -> BackendSelection:
        # 1. Filter by VRAM requirements
        # 2. Filter by required capabilities
        # 3. Sort by priority
        # 4. Prefer user-specified backend if available
        # 5. Return with fallback chain
        ...

class TemplateRegistry:
    """Registry for game templates."""

    def get_template(self, name: str) -> GameTemplate: ...

    def validate_requirements(
        self,
        template: str,
        scene_analysis: SemanticAnalysisOutput
    ) -> ValidationResult: ...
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

## End-to-End Examples

### Example 1: Environment Generation (Full Pipeline)

Complete `world.yaml` using the integrated WorldPlay→Gen3R→Template pipeline:

```yaml
# fab/worlds/crystal_cave/world.yaml
name: crystal_cave
version: "2.0.0"
seed: 42
deterministic: true

# Pipeline configuration
capture:
  backend: worldplay
reconstruction:
  backend: gen3r
mesh_gen:
  preferred_backend: hunyuan3d
  refine_with: ultrashape
template: fps_explorer

stages:
  # ═══════════════════════════════════════════════════════════════
  # PHASE 1: IMAGINATION (WorldPlay capture)
  # ═══════════════════════════════════════════════════════════════
  - id: explore_cave
    type: capture
    backend: worldplay
    mode: scripted
    inputs:
      seed_image: "inputs/crystal_cave_concept.png"
    params:
      model: "ar_distilled"
      resolution: [848, 480]
      fps: 24
      trajectory: "w-15, look_down-5, w-10, right-8, w-12, look_up-3, w-8"
      keyframe_interval: 12
      keyframe_selection: "coverage"
    outputs:
      video: "capture/exploration.mp4"
      trajectory: "capture/trajectory.json"
      keyframes: "capture/keyframes/"

  # ═══════════════════════════════════════════════════════════════
  # PHASE 2: RECONSTRUCTION (Gen3R video-to-geometry)
  # ═══════════════════════════════════════════════════════════════
  - id: reconstruct_environment
    type: reconstruction
    backend: gen3r
    depends_on: [explore_cave]
    inputs:
      video: "capture/exploration.mp4"
      prompt: "Crystal cave with glowing blue and purple formations, stalactites"
    params:
      task: "allview"
      resolution: [560, 560]       # Gen3R fixed resolution
      camera_mode: "free"          # Let Gen3R estimate cameras
      remove_far_points: true
    outputs:
      point_cloud: "reconstruction/scene.ply"

  - id: mesh_from_pointcloud
    type: blender
    depends_on: [reconstruct_environment]
    script: "blender/stages/point_cloud_to_mesh.py"
    inputs:
      point_cloud: "reconstruction/scene.ply"
      poses: "reconstruction/poses.json"
    params:
      meshing_method: "poisson"  # poisson | ball_pivot | alpha_shape
      depth: 10
      simplify_ratio: 0.5
    outputs: ["reconstruction/environment_raw.glb"]

  # ═══════════════════════════════════════════════════════════════
  # PHASE 2b: HERO ASSETS (from keyframes, parallel with reconstruction)
  # ═══════════════════════════════════════════════════════════════
  - id: gen_crystal_hero
    type: mesh_gen
    backend: hunyuan3d
    depends_on: [explore_cave]
    inputs:
      image: "capture/keyframes/keyframe_002.png"  # Best crystal view
    refine:
      backend: ultrashape
    params:
      num_inference_steps: 50
      generate_texture: true
    outputs: ["assets/crystal_hero.glb"]

  - id: gen_props
    type: mesh_gen
    backend: triposg
    depends_on: [explore_cave]
    batch: true
    inputs:
      images:
        - "inputs/crystal_cluster_blue.png"
        - "inputs/crystal_cluster_purple.png"
        - "inputs/stalactite.png"
    outputs:
      - "props/crystal_blue.glb"
      - "props/crystal_purple.glb"
      - "props/stalactite.glb"

  # ═══════════════════════════════════════════════════════════════
  # PHASE 3: QUALITY GATES
  # ═══════════════════════════════════════════════════════════════
  - id: gate_environment
    type: gate
    depends_on: [mesh_from_pointcloud]
    config: "fab/gates/mesh_gen_quality_v001.yaml"
    repair:
      enabled: true
      max_attempts: 3
      auto_repair: [MESH_NOT_WATERTIGHT, MISSING_UVS, DEGENERATE_FACES]
      agent_repair: [TOPOLOGY_ISSUES]
      fallback_on_exhaust: use_best

  - id: gate_assets
    type: gate
    depends_on: [gen_crystal_hero, gen_props]
    config: "fab/gates/mesh_gen_quality_v001.yaml"
    repair:
      enabled: true
      max_attempts: 2
      auto_repair: [MESH_NOT_WATERTIGHT, MISSING_UVS]

  # ═══════════════════════════════════════════════════════════════
  # PHASE 4: ASSEMBLY
  # ═══════════════════════════════════════════════════════════════
  - id: assemble_scene
    type: blender
    depends_on: [gate_environment, gate_assets]
    script: "blender/stages/assemble_cave.py"
    inputs:
      environment: "reconstruction/environment_raw.glb"
      hero_asset: "assets/crystal_hero.glb"
      props:
        - "props/crystal_blue.glb"
        - "props/crystal_purple.glb"
        - "props/stalactite.glb"
    params:
      prop_placement: "procedural"
      density: 0.3
      seed: 42
    outputs: ["assembled/crystal_cave_scene.glb"]

  # ═══════════════════════════════════════════════════════════════
  # PHASE 5: SCENE UNDERSTANDING
  # ═══════════════════════════════════════════════════════════════
  - id: analyze_scene
    type: scene_understanding
    depends_on: [assemble_scene]
    inputs:
      mesh: "assembled/crystal_cave_scene.glb"
      reference_images: "capture/keyframes/"
    params:
      semantic_model: "grounded-sam"
      categories:
        - floor
        - wall
        - ceiling
        - crystal        # Custom category
        - stalactite     # Custom category
        - water
        - hazard
      spawn_analysis:
        enabled: true
        min_clearance: 2.0
        min_area: 4.0
        avoid_categories: [water, hazard, crystal]
      hierarchy:
        enabled: true
        grouping_strategy: "hybrid"
    outputs:
      labels: "scene/semantic_labels.json"
      spawn_candidates: "scene/spawn_analysis.json"
      scene_graph: "scene/hierarchy.json"
      debug_renders: "scene/debug/"

  # ═══════════════════════════════════════════════════════════════
  # PHASE 6: GODOT EXPORT
  # ═══════════════════════════════════════════════════════════════
  # NOTE (repo reality): `type: godot` currently invokes the `fab-godot` harness
  # (`kernel/src/cyntra/fab/godot.py`) which expects the Blender→Godot marker
  # contract (`docs/fab-godot-marker-contract.md`). Collision generation and
  # marker injection should happen *before* this stage. See:
  # `docs/plans/2026-01-15-godot-simready-offline-pipeline.md`
  - id: sim_ready_compile
    type: blender
    depends_on: [assemble_scene, analyze_scene]
    script: ../_shared/blender/stages/sim_ready_compile.py
    inputs:
      mesh: "assembled/crystal_cave_scene.glb"
      spawn_analysis: "scene/spawn_analysis.json"
      scene_graph: "scene/hierarchy.json"
    params:
      markers:
        inject_player_spawn: true
      collision:
        mode: trimesh            # worlds: static colliders via COLLIDER_* markers
        emit_marker_meshes: true # COLLIDER_* meshes consumed by FabLevelLoader/post_import
      physics_defaults:
        write_sidecar: true      # physics.json (MVP) + any existing sidecars (e.g. water_volumes.json)
    outputs:
      mesh: "assembled/crystal_cave_scene_simready.glb"
      physics: "assembled/physics.json"

  - id: gate_godot
    type: gate
    depends_on: [sim_ready_compile]
    config: "fab/gates/godot_integration_v001.yaml"

  - id: export_godot
    type: godot
    depends_on: [gate_godot]
    inputs:
      mesh: "assembled/crystal_cave_scene_simready.glb"
      scene_graph: "scene/hierarchy.json"
    params:
      export_preset: "Web"
    outputs:
      scene: "export/crystal_cave.tscn"
      mesh: "export/crystal_cave.glb"
      navmesh: "export/crystal_cave_navmesh.tres"

  # ═══════════════════════════════════════════════════════════════
  # PHASE 7: TEMPLATE INSTANTIATION (THE MOAT)
  # ═══════════════════════════════════════════════════════════════
  - id: instantiate_game
    type: template
    depends_on: [export_godot, analyze_scene]
    inputs:
      scene: "export/crystal_cave.tscn"
      labels: "scene/semantic_labels.json"
      spawn_analysis: "scene/spawn_analysis.json"
    template: "fps_explorer"
    params:
      auto_place_spawns: true
      spawn_count: 4
      auto_light: true
      lighting_style: "atmospheric"
      lighting_params:
        ambient_color: [0.1, 0.15, 0.25]
        fog_enabled: true
        fog_density: 0.02
      add_ambient_audio: true
      audio_preset: "cave_drips"
      post_processing:
        enabled: true
        profile: "cinematic"
        bloom_intensity: 0.3
        tone_mapping: "filmic"
    outputs:
      game_scene: "playable/crystal_cave.tscn"
      game_project: "playable/project.godot"

manifest:
  track_inputs: true
  track_outputs: true
  include_hashes: true
  provenance:
    capture_video: true
    reconstruction_pointcloud: true
```

### Example 2: Hero Asset Only (Simple Pipeline)

For generating individual assets without full environment reconstruction:

```yaml
# fab/worlds/crystal_prop/world.yaml
name: crystal_prop
version: "1.0.0"
seed: 42

mesh_gen:
  preferred_backend: hunyuan3d

stages:
  - id: generate_crystal
    type: mesh_gen
    backend: hunyuan3d
    inputs:
      image: "inputs/crystal_reference.png"
    refine:
      backend: ultrashape
    params:
      num_inference_steps: 50
      generate_texture: true
    outputs: ["crystal.glb"]

  - id: gate_quality
    type: gate
    depends_on: [generate_crystal]
    config: "fab/gates/mesh_gen_quality_v001.yaml"
    repair:
      enabled: true
      max_attempts: 3

  - id: sim_ready_compile
    type: blender
    depends_on: [gate_quality]
    script: ../_shared/blender/stages/sim_ready_compile.py
    inputs:
      mesh: "crystal.glb"
    params:
      # For prop/rigid-body use cases, prefer convex collision (decomposition if needed).
      collision:
        mode: convex_decomposition
        emit_marker_meshes: true
      # Minimal wrapper to satisfy `fab-godot` harness expectations (spawn + collider markers).
      markers:
        inject_player_spawn: true
      physics_defaults:
        write_sidecar: true
    outputs:
      mesh: "crystal_simready.glb"
      physics: "physics.json"

  - id: gate_godot
    type: gate
    depends_on: [sim_ready_compile]
    config: "fab/gates/godot_integration_v001.yaml"

  - id: godot
    type: godot
    depends_on: [gate_godot]
    outputs: ["godot/project/", "godot/index.html", "godot/godot_report.json"]
```

### Example 3: Multi-Object Scene (MIDI-3D)

For generating composed scenes with multiple objects:

```yaml
# fab/worlds/market_stall/world.yaml
name: market_stall
version: "1.0.0"
seed: 42

mesh_gen:
  preferred_backend: midi

stages:
  - id: generate_scene
    type: mesh_gen
    backend: midi
    inputs:
      image: "inputs/market_stall_concept.png"
    params:
      scene_composition: true
      object_segmentation: true
      generate_textures: true
    outputs:
      scene: "scene/market_stall.glb"
      objects: "scene/objects/"       # Individual object GLBs

  - id: gate_quality
    type: gate
    depends_on: [generate_scene]
    config: "fab/gates/mesh_gen_quality_v001.yaml"

  - id: analyze_scene
    type: scene_understanding
    depends_on: [gate_quality]
    inputs:
      mesh: "scene/market_stall.glb"
    params:
      categories: [structure, prop, interactive, container]
      spawn_analysis:
        enabled: true
    outputs:
      labels: "scene/labels.json"
      spawn_candidates: "scene/spawns.json"

  - id: instantiate_game
    type: template
    depends_on: [analyze_scene]
    template: "third_person_adventure"
    outputs:
      game_scene: "playable/market_stall.tscn"
```

---

## Implementation Phases

### Vertical Slice (Completed 2026-01-14)
- [x] `MeshGenBackend` ABC and `BackendRegistry`
- [x] `CaptureBackend` ABC with `StaticCaptureBackend`
- [x] Hunyuan3D backend implementation (via RunPod)
- [x] `mesh_gen` and `capture` stage executors
- [x] Manifold critic for geometry validation
- [x] Repair router with auto-repair support
- [x] `make_watertight.py` Blender repair script
- [x] `mesh_gen_quality_v001.yaml` gate config
- [x] Example world.yaml (`fab/worlds/mesh_gen_example/`)

### Phase 1: Core Infrastructure
**Status: Partially Complete**

| Task | Status | Notes |
|------|--------|-------|
| `MeshGenBackend` ABC and `BackendRegistry` | ✅ | |
| Hunyuan3D backend implementation | ✅ | Via RunPod |
| `mesh_gen` stage executor | ✅ | |
| Configuration schema in `.cyntra/config.yaml` | ⬜ | New taxonomy required |
| `StageRegistry` unified registry | ⬜ | Replaces per-type registries |

### Phase 2: Reconstruction Pipeline (NEW)
**Status: Not Started**

This is the critical integration enabling WorldPlay→Gen3R→Mesh flow.

**Gen3R Status (as of 2026-01-14):**
- ✅ Checkpoint released on HuggingFace
- ✅ Inference code released (`infer.py`)
- ✅ MIT license
- ⚠️ Must download locally (git-lfs), `from_pretrained()` not working yet
- ⚠️ Training code not yet released

| Task | Status | Notes |
|------|--------|-------|
| `ReconstructionBackend` ABC | ⬜ | |
| Gen3R backend implementation | ⬜ | Wrap `infer.py --task allview` |
| `reconstruction` stage executor | ⬜ | |
| Point cloud to mesh (Blender script) | ⬜ | Poisson reconstruction |
| Gen3R checkpoint download script | ⬜ | `git lfs clone` automation |
| VGGT integration (camera estimation) | ⬜ | Used by Gen3R internally |

**Key Dependency:** Requires WorldPlay video output (Phase 5).

**Gen3R Task Mapping:**
- `1view` → Single image generation (alternative to Hunyuan3D)
- `2view` → First-last frame interpolation
- `allview` → **Primary task for WorldPlay video reconstruction**

### Phase 3: Additional Mesh Gen Backends
**Status: Not Started**

| Task | Status | Notes |
|------|--------|-------|
| TripoSG backend | ⬜ | Low-VRAM option |
| CraftsMan3D backend | ⬜ | Interactive refinement |
| UltraShape refinement backend | ⬜ | Geometry refinement layer |
| MIDI-3D backend | ⬜ | Multi-object scenes |

### Phase 4: Quality Gates
**Status: Partially Complete**

| Task | Status | Notes |
|------|--------|-------|
| Manifold critic | ✅ | |
| Topology critic | ⬜ | Separate from manifold |
| Image alignment critic (DINOv2) | ⬜ | Render-and-compare |
| Silhouette IoU critic | ⬜ | |
| Game-ready critic | ⬜ | UV, materials, format |
| Scene coverage critic | ⬜ | For scene understanding |

### Phase 5: WorldPlay Capture
**Status: Partially Complete**

| Task | Status | Notes |
|------|--------|-------|
| `CaptureBackend` ABC | ✅ | |
| WorldPlayServer process manager | ⬜ | |
| Trajectory recording | ⬜ | |
| **Video output** (for Gen3R) | ⬜ | Critical for reconstruction |
| Keyframe selection algorithms | ⬜ | Coverage-based |
| Interactive/scripted/auto modes | ⬜ | |

### Phase 6: Scene Understanding (NEW)
**Status: Not Started**

This is the semantic layer that enables intelligent game instantiation.

| Task | Status | Notes |
|------|--------|-------|
| `SemanticModel` ABC | ⬜ | |
| Grounded-SAM integration | ⬜ | Primary model |
| CLIP classifier fallback | ⬜ | Lightweight option |
| `scene_understanding` stage executor | ⬜ | |
| Semantic labeling pipeline | ⬜ | |
| Spawn point analysis | ⬜ | Clearance, area, walls |
| Scene hierarchy builder | ⬜ | Spatial/semantic grouping |

### Phase 7: Template System (NEW - THE MOAT)
**Status: Not Started**

This transforms "cool demo" into "playable game."

| Task | Status | Notes |
|------|--------|-------|
| `GameTemplate` ABC | ⬜ | |
| `TemplateRegistry` | ⬜ | |
| `template` stage executor | ⬜ | |
| Template manifest schema | ⬜ | YAML definition |
| **fps_explorer** template | ⬜ | First template |
| survival_vignette template | ⬜ | |
| ctf_micro template | ⬜ | |
| third_person_adventure template | ⬜ | |
| walking_simulator template | ⬜ | |
| Auto-lighting system | ⬜ | Atmospheric/bright/dramatic |
| Auto-audio system | ⬜ | Ambient presets |
| Post-processing profiles | ⬜ | |

### Phase 8: Repair Loop
**Status: Partially Complete**

| Task | Status | Notes |
|------|--------|-------|
| Auto-repair scripts (make_watertight) | ✅ | |
| Repair router and history tracking | ✅ | |
| auto_uv.py | ⬜ | |
| fix_normals.py | ⬜ | |
| remove_degenerates.py | ⬜ | |
| decimate.py | ⬜ | |
| Agent-driven repair via workcell | ⬜ | Complex failures |

### Phase 9: Desktop Integration
**Status: Not Started**

| Task | Status | Notes |
|------|--------|-------|
| Capture session UI | ⬜ | WorldPlay interactive mode |
| Backend status monitoring | ⬜ | VRAM, progress |
| Repair workflow visualization | ⬜ | |
| Scene understanding preview | ⬜ | Semantic labels overlay |
| Template selection UI | ⬜ | |
| Playtest launcher | ⬜ | Launch Godot with generated game |

---

## Priority Order

Based on the "moat" insight, recommended implementation order:

```
1. Phase 5 (WorldPlay video output)     ← Enables reconstruction
2. Phase 2 (Gen3R reconstruction)       ← Core pipeline integration
3. Phase 6 (Scene understanding)        ← Enables templates
4. Phase 7 (Template system)            ← THE DIFFERENTIATOR
5. Phase 4 (Quality gates)              ← Ensure output quality
6. Phase 8 (Repair loop)                ← Handle failures gracefully
7. Phase 3 (Additional backends)        ← Options and fallbacks
8. Phase 9 (Desktop integration)        ← User experience
```

The template system is the **strategic moat**—it's what turns Cyntra from "another mesh gen wrapper" into "a game factory."

---

## Existing Code Integration

> **Critical**: The fab system already has substantial infrastructure. This plan extends it, not replaces it.

### Already Implemented (Use, Don't Rewrite)

| Component | Location | What It Does |
|-----------|----------|--------------|
| **WorldManifest** | `fab/world_manifest.py` | SHA256 hashes, version tracking, stage progress, determinism config |
| **FabAssetState** | `fab/state.py` | Formal state representation with `state_id`, bucketing, transition logging |
| **BackendRegistry** | `fab/mesh_gen/registry.py` | VRAM selection, fallback chains, capability filtering |
| **RepairRouter** | `fab/repair/router.py` | Routes to AUTO_REPAIR/AGENT_REPAIR/REGENERATE/ESCALATE |
| **StageExecutor** | `fab/stage_executor.py` | Dispatches blender/mesh_gen/capture/gate/comfyui stages |
| **WorldRunner** | `fab/world_runner.py` | Topological stage ordering, seed overrides, resume support |
| **GateConfig** | `fab/config.py` | Gate/critic/decision/iteration/dynamics configuration |
| **RenderHarness** | `fab/render.py` | Deterministic CPU-only Blender rendering |
| **PlayabilityGate** | `fab/playability_gate.py` | Godot gameplay testing with NitroGen policy |
| **Hunyuan3DBackend** | `fab/mesh_gen/backends/hunyuan3d.py` | RunPod-based mesh generation |
| **StaticCaptureBackend** | `fab/capture/backends/static.py` | Pass-through for existing images |

### Implemented Critics

| Critic | Status | Notes |
|--------|--------|-------|
| `CategoryCritic` | ✅ Full | CLIP/YOLO zero-shot classification |
| `AlignmentCritic` | ✅ Full | CLIP semantic alignment |
| `RealismCritic` | ✅ Full | NIQE, artifact detection |
| `GeometryCritic` | ✅ Full | Bounds, tri count, manifoldness |
| `FurnitureCritic` | 🔶 Partial | Library-specific |
| `StructuralRhythmCritic` | 🔶 Partial | Library-specific |
| `ManifoldCritic` | ✅ Full | Watertight, non-manifold edges |

### Integration Points for New Stages

New stages should integrate with existing infrastructure:

```python
# DON'T: Create new manifest system
# DO: Use WorldManifest
manifest = WorldManifest.open_or_create(run_dir=run_dir, world_config=config, seed=seed, params=params)

# DON'T: Create new backend registry
# DO: Extend BackendRegistry
from cyntra.fab.mesh_gen.registry import BackendRegistry, create_default_registry
registry = create_default_registry()
registry.register("gen3r", Gen3RBackend(), BackendConfig(enabled=True, priority=2))

# DON'T: Create new repair routing
# DO: Extend RepairRouter
from cyntra.fab.repair.router import RepairRouter, RepairAction
router = RepairRouter.from_gate_config(gate_config)

# DON'T: Create new state tracking
# DO: Use FabAssetState
from cyntra.fab.state import FabAssetState, FabTransition
state = FabAssetState.from_gate_result(result, asset_path, iteration_index)
```

---

## Reviewer Feedback & Responses

### 1. Determinism Concerns

> "WorldPlay/Gen3R/remote backends will still need strict seeding + pinned versions + provenance"

**Already Addressed:**
- `WorldManifest` tracks: `blender_version`, `dev_kernel_version`, `git_commit`, `python_version`
- `RenderConfig` enforces: `device=CPU`, `seed` propagation, `PYTHONHASHSEED`
- Stage outputs include SHA256 hashes

**Additional Measures Needed:**

```yaml
# Add to .cyntra/config.yaml
fab:
  determinism:
    worldplay:
      pinned_version: "tencent/HY-WorldPlay@v1.0.0"
      require_seed_propagation: true
    gen3r:
      pinned_version: "JaceyH919/Gen3R@732892f"  # Git commit
      local_checkpoint: "./checkpoints/gen3r"   # Avoid HF downloads
    model_cache:
      path: ~/.cache/cyntra/models
      verify_hashes: true
```

**Manifest Extension:**

```python
# Add to WorldManifest._collect_versions()
versions["worldplay_version"] = self._get_worldplay_version()
versions["gen3r_commit"] = self._get_gen3r_commit()
versions["model_hashes"] = {
    "hunyuan3d": "sha256:abc123...",
    "gen3r": "sha256:def456...",
}
```

### 2. Data Contracts Need Precision

> "Pose rotation convention, coordinate system, units/scale should be part of every stage output"

**Current State:** WorldManifest tracks paths/hashes but not geometric conventions.

**Proposed: Stage Artifact Contract**

```python
@dataclass
class StageArtifactContract:
    """Geometric conventions for stage outputs."""

    # Coordinate system
    coordinate_system: str = "blender"  # blender | godot | opencv
    up_axis: str = "Z"                  # Z | Y
    forward_axis: str = "-Y"            # -Y | Z | -Z
    handedness: str = "right"           # right | left

    # Units
    unit: str = "meters"                # meters | centimeters | units
    scale: float = 1.0                  # Multiplier to meters

    # Pose conventions
    rotation_order: str = "XYZ"         # Euler order
    rotation_format: str = "matrix"     # matrix | quaternion | euler
    matrix_layout: str = "row_major"    # row_major | column_major

    # Transform origin
    origin: str = "world"               # world | object_center | object_bottom

# Add to stage output metadata
stage_entry["metadata"]["artifact_contract"] = StageArtifactContract(
    coordinate_system="blender",
    up_axis="Z",
    unit="meters",
).to_dict()
```

**Coordinate System Transformations:**

```python
# fab/transforms.py
COORDINATE_TRANSFORMS = {
    ("blender", "godot"): {
        "rotation": [[1, 0, 0], [0, 0, 1], [0, -1, 0]],  # Z-up to Y-up
        "scale": 1.0,
    },
    ("opencv", "blender"): {
        "rotation": [[1, 0, 0], [0, -1, 0], [0, 0, -1]],  # Y-down to Z-up
        "scale": 1.0,
    },
    ("gen3r", "blender"): {
        "rotation": "identity",  # Gen3R outputs in OpenCV convention
        "post_transform": "opencv_to_blender",
    },
}
```

### 3. Scene Understanding Scope Risk

> "Mapping 2D segmentations back onto 3D faces/regions is non-trivial and can dominate scope"

**Valid Concern.** The plan proposes Grounded-SAM on renders → 3D face mapping. This requires:
1. Multi-view rendering with known camera matrices
2. Ray casting from 2D pixels to 3D faces
3. Voting/consensus across views
4. Handling occlusions and ambiguity

**De-risked Approach: Progressive Disclosure**

```yaml
scene_understanding:
  # Level 1: Godot-side heuristics (NO ML, fast)
  level_1_heuristics:
    enabled: true
    methods:
      floor_detection: "raycast_down"      # Flat surfaces below spawn height
      wall_detection: "normal_threshold"   # Surfaces with horizontal normals
      spawn_inference: "navmesh_sampling"  # Random navmesh points with clearance

  # Level 2: Render-based classification (CLIP, simple)
  level_2_classification:
    enabled: true
    model: "clip-vit-large"
    method: "render_and_classify"          # Classify whole views, not per-pixel
    categories: [interior, exterior, cave, forest, urban]
    # NOTE: Does NOT map to faces, just scene-level tags

  # Level 3: Full 2D→3D mapping (complex, optional)
  level_3_semantic_mesh:
    enabled: false                         # Off by default
    model: "grounded-sam"
    method: "multiview_raycasting"
    min_views: 8
    consensus_threshold: 0.6
    # WARNING: Expensive, may dominate pipeline time
```

**Template Fallback (Per Reviewer Suggestion):**

```python
# fab/templates/instantiator.py
def instantiate_template(scene, labels, spawn_analysis, template_config):
    """Template works with partial/missing inputs."""

    # If spawn_analysis is missing or low-confidence, use Godot heuristics
    if not spawn_analysis or spawn_analysis.get("confidence", 0) < 0.5:
        spawn_analysis = _godot_navmesh_sampling(scene, template_config)

    # If labels are missing, use scene-level classification only
    if not labels:
        labels = {"scene_type": "generic", "confidence": 0.0}

    # Proceed with whatever data we have
    return _apply_template(scene, labels, spawn_analysis, template_config)
```

### 4. Gate Thresholds Are Prop-Shaped

> "Environments/multi-object scenes likely need different budgets"

**Already Supported:** Multiple gate configs exist in `fab/gates/`:
- `car_realism_v001.yaml` - Single object, high detail
- `furniture_realism_v001.yaml` - Single object, medium detail
- `architecture_realism_v001.yaml` - Larger structures
- `mesh_gen_quality_v001.yaml` - Generic mesh gen

**Proposed: Asset Class Routing**

```yaml
# fab/gates/routing.yaml
asset_class_routing:
  prop:
    gate_config: mesh_gen_quality_v001.yaml
    budgets:
      max_triangles: 50000
      max_materials: 4
      require_watertight: true

  environment:
    gate_config: environment_quality_v001.yaml
    budgets:
      max_triangles: 500000
      max_materials: 32
      require_watertight: false         # Environments can have holes
      require_navmesh: true

  multi_object_scene:
    gate_config: scene_quality_v001.yaml
    budgets:
      max_triangles: 1000000
      max_materials: 64
      require_watertight: false
      max_objects: 100
      per_object_triangle_budget: 10000
```

**New Gate Config: `environment_quality_v001.yaml`**

```yaml
gate_id: environment_quality_v001
description: Quality validation for AI-generated environments

critics:
  manifold:
    enabled: true
    weight: 0.10                         # Lower weight - environments can have gaps
    checks:
      - watertight: false                # NOT required for environments
      - degenerate_faces: { max: 100 }   # More lenient
    hard_fail_codes: []                  # No hard fails for manifold

  topology:
    enabled: true
    weight: 0.15
    checks:
      - triangle_count: { min: 10000, max: 1000000 }  # Much higher budget
      - normal_consistency: { min: 0.85 }              # More lenient

  coverage:                               # NEW: Environment-specific
    enabled: true
    weight: 0.20
    checks:
      - has_floor: true
      - has_walls: true
      - walkable_area: { min: 100 }       # Square meters
      - ceiling_coverage: { min: 0.5 }    # Optional

  godot_compatible:
    enabled: true
    weight: 0.20
    checks:
      - has_uvs: true
      - uv_coverage: { min: 0.6 }         # More lenient
      - material_slots: { max: 32 }       # Higher budget

decision:
  pass_threshold: 0.60                    # Lower than props
  subscore_floors:
    topology: 0.50
    coverage: 0.60
```

### 5. Model Weight Management / Worker Abstraction

> "Load/unload costs probably require a job/worker abstraction early"

**Current State:** Hunyuan3D backend spawns RunPod instances per-request.

**Proposed: Worker Pool**

```python
# fab/workers/pool.py
class ModelWorkerPool:
    """Manages GPU workers for model inference."""

    def __init__(self, config: WorkerPoolConfig):
        self.workers: dict[str, Worker] = {}
        self.loaded_models: dict[str, str] = {}  # worker_id -> model_id

    async def acquire_worker(
        self,
        model_id: str,
        vram_required: float,
        timeout: float = 300,
    ) -> Worker:
        """Get a worker with model loaded, starting one if needed."""

        # Check if model already loaded somewhere
        for worker_id, loaded_model in self.loaded_models.items():
            if loaded_model == model_id:
                return self.workers[worker_id]

        # Find worker with capacity
        worker = self._find_available_worker(vram_required)

        if not worker:
            # Start new worker (RunPod, local GPU, etc.)
            worker = await self._start_worker(vram_required)

        # Load model
        await worker.load_model(model_id)
        self.loaded_models[worker.id] = model_id

        return worker

    async def release_worker(self, worker: Worker, keep_loaded: bool = True):
        """Release worker, optionally keeping model loaded for reuse."""
        if not keep_loaded:
            await worker.unload_model()
            del self.loaded_models[worker.id]

# Usage in backend
class Gen3RBackend(ReconstructionBackend):
    def __init__(self, worker_pool: ModelWorkerPool):
        self.worker_pool = worker_pool

    async def reconstruct(self, video, trajectory, output_dir, params):
        worker = await self.worker_pool.acquire_worker(
            model_id="gen3r",
            vram_required=24,
        )
        try:
            result = await worker.run_inference(...)
        finally:
            await self.worker_pool.release_worker(worker, keep_loaded=True)
```

---

## Risk Matrix

| Risk | Severity | Mitigation | Status |
|------|----------|------------|--------|
| **Determinism drift** | High | Pinned versions, hash verification, manifest provenance | 🔶 Partial |
| **2D→3D mapping scope** | High | Progressive disclosure, heuristic fallbacks | 📋 Planned |
| **Gate threshold mismatch** | Medium | Asset class routing, environment-specific configs | 📋 Planned |
| **Model load/unload costs** | Medium | Worker pool abstraction | 📋 Planned |
| **Coordinate system bugs** | Medium | Explicit artifact contracts, transform utilities | 📋 Planned |
| **Gen3R inference requirements** | Low | Local checkpoint, tested on H20 | ✅ Verified |
| **Template partial inputs** | Low | Godot-side fallbacks, graceful degradation | 📋 Planned |

---

## References

### Core Models

| Model | GitHub | HuggingFace | Status |
|-------|--------|-------------|--------|
| Hunyuan3D-2 | [Tencent/Hunyuan3D-2](https://github.com/Tencent/Hunyuan3D-2) | [tencent/Hunyuan3D-2](https://huggingface.co/tencent/Hunyuan3D-2) | ✅ Released |
| HY-WorldPlay | [Tencent-RTC/HY-WorldPlay](https://github.com/Tencent-RTC/HY-WorldPlay) | - | ✅ Released |
| Gen3R | [JaceyHuang/Gen3R](https://github.com/JaceyHuang/Gen3R) | [JaceyH919/Gen3R](https://huggingface.co/JaceyH919/Gen3R) | ✅ **Released 2026-01-14** |
| TripoSG | [VAST-AI-Research/TripoSG](https://github.com/VAST-AI-Research/TripoSG) | [VAST-AI/TripoSG](https://huggingface.co/VAST-AI/TripoSG) | ✅ Released |
| CraftsMan3D | [HKUST-SAIL/CraftsMan3D](https://github.com/HKUST-SAIL/CraftsMan3D) | - | ✅ Released |
| MIDI-3D | [MIDI-3D/MIDI-3D](https://github.com/MIDI-3D/MIDI-3D) | - | ✅ Released |
| UltraShape | - | [infinith/UltraShape](https://huggingface.co/infinith/UltraShape) | ✅ Released |

### Supporting Tools

- [VGGT](https://github.com/facebookresearch/vggt) - Camera intrinsic estimation (used by Gen3R)
- [Grounded-SAM](https://github.com/IDEA-Research/Grounded-Segment-Anything) - Semantic segmentation
- [Metric3D](https://github.com/YvanYin/Metric3D) - Monocular depth estimation

### Papers

- Gen3R: [arXiv 2601.04090](https://arxiv.org/abs/2601.04090) - "3D Scene Generation Meets Feed-Forward Reconstruction"
