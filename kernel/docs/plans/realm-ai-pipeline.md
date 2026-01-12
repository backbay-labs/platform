# Realm AI Asset Generation Pipeline

## Vision

Build a production-ready AI-powered 3D asset generation system for user realms that combines:
- **OpenAI DALL-E 3** for fast, high-quality concept generation
- **Self-hosted SDXL** for batch processing and custom styles
- **Trellis** for high-quality image-to-3D mesh generation
- **TripoSR** as a fast fallback
- **Blender fab pipeline** for post-processing and game-ready export

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Realm Asset Request                               │
│   { type: "structure", mood: "mystical", tags: ["ancient", "glowing"] } │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Prompt Engineering Layer                            │
│                                                                          │
│   "Low-poly stylized mystical spire tower, game asset, ancient          │
│    glowing runes, floating crystals, fantasy architecture,              │
│    clean topology, stylized proportions, emissive glow areas,           │
│    isometric view, white background, concept art"                       │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
┌───────────────────────────────┐ ┌───────────────────────────────┐
│      OpenAI DALL-E 3          │ │      SDXL (RunPod)            │
│                               │ │                               │
│  - $0.04/image (1024x1024)    │ │  - Self-hosted, ~$0.01/image  │
│  - Fast (~5s)                 │ │  - LoRA support               │
│  - Excellent prompt following │ │  - Batch capable              │
│  - No GPU needed              │ │  - Full control               │
└───────────────┬───────────────┘ └───────────────┬───────────────┘
                │                                 │
                └─────────────┬───────────────────┘
                              │
                              ▼ concept.png (1024x1024)
                              │
┌─────────────────────────────────────────────────────────────────────────┐
│                       Image-to-3D Layer (RunPod)                         │
│                                                                          │
│   ┌─────────────────────────┐     ┌─────────────────────────┐           │
│   │        Trellis          │     │        TripoSR          │           │
│   │   (Primary - Quality)   │     │    (Fallback - Speed)   │           │
│   │                         │     │                         │           │
│   │  - Microsoft SOTA       │     │  - Stability AI         │           │
│   │  - ~30s per mesh        │     │  - ~5s per mesh         │           │
│   │  - Clean topology       │     │  - Good for iterations  │           │
│   │  - Direct GLB output    │     │  - Lower poly quality   │           │
│   └────────────┬────────────┘     └────────────┬────────────┘           │
│                └─────────────┬─────────────────┘                        │
└──────────────────────────────┼──────────────────────────────────────────┘
                               │
                               ▼ raw_mesh.glb (~50k polys)
                               │
┌─────────────────────────────────────────────────────────────────────────┐
│                    Blender Post-Processing Stage                         │
│                                                                          │
│   1. Mesh Cleanup                                                        │
│      - Remove internal faces                                             │
│      - Fix normals                                                       │
│      - Merge by distance                                                 │
│                                                                          │
│   2. Decimation                                                          │
│      - Target: 5000 polys (structures)                                   │
│      - Target: 3000 polys (companions)                                   │
│      - Target: 2000 polys (terrain)                                      │
│                                                                          │
│   3. UV Unwrapping                                                       │
│      - Smart UV project                                                  │
│      - Pack islands                                                      │
│                                                                          │
│   4. Material Application                                                │
│      - Style-based materials (mystical, dark, light, etc.)               │
│      - Emission for glow areas                                           │
│      - Color from request hue                                            │
│                                                                          │
│   5. Animation (companions only)                                         │
│      - Idle bob/float                                                    │
│      - Breathing scale                                                   │
│      - Bake to NLA                                                       │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼ processed.blend
                                  │
┌─────────────────────────────────────────────────────────────────────────┐
│                         Quality Gate                                     │
│                                                                          │
│   ✓ Poly count within budget                                            │
│   ✓ UV coverage > 90%                                                   │
│   ✓ No degenerate faces                                                 │
│   ✓ Materials assigned                                                  │
│   ✓ File size < 5MB                                                     │
│   ✓ CLIP similarity to prompt > 0.7 (optional)                          │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
                          asset.glb (game-ready)
```

## Component Design

### 1. Concept Generation Backends

#### OpenAI DALL-E 3 Client
```python
class DallE3ConceptGenerator:
    """Generate concept art using OpenAI DALL-E 3."""

    async def generate(
        self,
        prompt: str,
        size: str = "1024x1024",
        quality: str = "standard",  # or "hd"
        style: str = "vivid",  # or "natural"
    ) -> ConceptResult:
        """Generate a concept image."""

    def build_prompt(self, request: RealmAssetRequest) -> str:
        """Build optimized prompt for DALL-E 3."""
        # DALL-E 3 works best with detailed, specific prompts
        # Include: style, view angle, background, purpose
```

#### SDXL RunPod Client
```python
class SDXLConceptGenerator:
    """Generate concept art using self-hosted SDXL."""

    def __init__(self, runpod_manager: RealmRunPodManager):
        self.runpod = runpod_manager

    async def generate(
        self,
        prompt: str,
        negative_prompt: str = "",
        steps: int = 30,
        cfg_scale: float = 7.5,
        seed: int | None = None,
        lora: str | None = None,  # For custom styles
    ) -> ConceptResult:
        """Generate concept image via RunPod SDXL server."""
```

### 2. Mesh Generation Backends

#### Trellis Client
```python
class TrellisMeshGenerator:
    """Generate 3D meshes using Microsoft Trellis."""

    async def generate(
        self,
        image: PIL.Image | Path,
        output_format: str = "glb",
        texture_resolution: int = 1024,
    ) -> MeshResult:
        """
        Generate mesh from concept image.

        Trellis produces high-quality meshes with:
        - Clean quad topology
        - Automatic UV mapping
        - PBR textures
        """
```

#### TripoSR Client (Fast Fallback)
```python
class TripoSRMeshGenerator:
    """Fast mesh generation using TripoSR."""

    async def generate(
        self,
        image: PIL.Image | Path,
        foreground_ratio: float = 0.85,
        resolution: int = 256,
    ) -> MeshResult:
        """
        Fast mesh generation (~5s).
        Lower quality but good for iterations.
        """
```

### 3. RunPod Infrastructure

#### Docker Container
```dockerfile
# realm-asset-models container
FROM nvidia/cuda:12.1-devel-ubuntu22.04

# Install Python and dependencies
RUN apt-get update && apt-get install -y python3.11 python3-pip git

# Install PyTorch
RUN pip install torch torchvision --index-url https://download.pytorch.org/whl/cu121

# Install SDXL dependencies
RUN pip install diffusers transformers accelerate safetensors

# Install Trellis
RUN pip install trellis-3d  # or clone from repo

# Install TripoSR
RUN pip install triposr

# Install inference server
RUN pip install fastapi uvicorn pillow

# Download model weights (cached in volume)
COPY download_models.py /app/
RUN python /app/download_models.py

# Copy inference servers
COPY serve_sdxl.py /app/
COPY serve_trellis.py /app/
COPY serve_triposr.py /app/

EXPOSE 8000 8001 8002

CMD ["python", "/app/start_servers.py"]
```

#### Pod Configuration
```python
@dataclass
class RealmPodConfig:
    """Configuration for realm asset generation pods."""

    # GPU selection (in order of preference)
    gpu_types: list[str] = field(default_factory=lambda: [
        "NVIDIA A100 40GB",      # Best: runs all models well
        "NVIDIA A10G",           # Good: 24GB, cost-effective
        "NVIDIA L4",             # Budget: 24GB, slower
        "NVIDIA RTX A6000",      # Alternative: 48GB
    ])

    # Resources
    volume_gb: int = 100  # For model weights
    container_disk_gb: int = 20

    # Ports
    sdxl_port: int = 8000
    trellis_port: int = 8001
    triposr_port: int = 8002

    # Lifecycle
    idle_timeout_minutes: int = 30
    max_lifetime_hours: int = 12
```

### 4. Fab Pipeline Stages

#### Updated world.yaml
```yaml
# fab/worlds/realm_assets/world.yaml (additions)

stages:
  # --- AI Generation Path ---

  # Generate concept art
  - id: concept_generate
    type: python
    script: stages/concept_generate.py
    params:
      - concept.backend      # openai | sdxl | auto
      - concept.prompt
      - concept.style
      - concept.seed
    outputs: ["stages/concept/"]
    settings:
      backends:
        openai:
          model: "dall-e-3"
          size: "1024x1024"
          quality: "standard"
        sdxl:
          steps: 30
          cfg_scale: 7.5

  # Generate mesh from concept
  - id: mesh_generate
    type: python
    script: stages/mesh_generate.py
    requires: [concept_generate]
    params:
      - mesh.backend         # trellis | triposr | auto
      - mesh.quality
    outputs: ["stages/mesh/"]
    settings:
      backends:
        trellis:
          texture_resolution: 1024
        triposr:
          resolution: 256

  # Process mesh in Blender
  - id: mesh_process
    type: blender
    script: blender/stages/mesh_process.py
    requires: [mesh_generate]
    params:
      - process.target_polys
      - process.style
      - process.color_hue
    outputs: ["stages/processed/"]

  # Export final asset
  - id: ai_export
    type: blender
    script: blender/stages/export_asset.py
    requires: [mesh_process]
    params: ["output.format", "output.draco_compression"]
    outputs: ["exports/"]

  # Quality validation
  - id: quality_gate
    type: gate
    requires: [ai_export]
    gates: ["gates/realm_asset_quality.yaml"]
```

### 5. Quality Gate Configuration

```yaml
# fab/worlds/realm_assets/gates/realm_asset_quality.yaml

gate_id: realm_asset_quality
version: "1.0.0"

checks:
  # Geometry checks
  - name: poly_count
    type: mesh_budget
    params:
      max_vertices: 10000
      max_faces: 5000
    severity: error

  - name: degenerate_faces
    type: mesh_validity
    params:
      max_degenerate_faces: 0
    severity: error

  - name: manifold
    type: mesh_manifold
    params:
      require_manifold: false  # Game meshes don't need to be manifold
    severity: warning

  # UV checks
  - name: uv_coverage
    type: uv_coverage
    params:
      min_coverage: 0.8
    severity: warning

  - name: uv_overlap
    type: uv_overlap
    params:
      max_overlap_ratio: 0.1
    severity: warning

  # Material checks
  - name: materials_assigned
    type: material_presence
    params:
      require_materials: true
    severity: error

  # File size
  - name: file_size
    type: file_size
    params:
      max_size_mb: 5
    severity: error

  # Optional: Visual similarity (requires CLIP)
  - name: visual_similarity
    type: clip_similarity
    params:
      min_similarity: 0.6
      reference: concept_image
    severity: warning
    optional: true
```

## Implementation Phases

### Phase 1: RunPod Infrastructure
**Files to create:**
- `kernel/src/cyntra/fab/realm_runpod.py` - Pod lifecycle manager
- `fab/worlds/realm_assets/docker/Dockerfile` - Container definition
- `fab/worlds/realm_assets/docker/serve_sdxl.py` - SDXL inference server
- `fab/worlds/realm_assets/docker/serve_trellis.py` - Trellis inference server
- `fab/worlds/realm_assets/docker/serve_triposr.py` - TripoSR inference server

### Phase 2: Client Libraries
**Files to create:**
- `kernel/src/cyntra/fab/concept_generator.py` - Concept generation (OpenAI + SDXL)
- `kernel/src/cyntra/fab/mesh_generator.py` - Mesh generation (Trellis + TripoSR)

### Phase 3: Fab Pipeline Stages
**Files to create:**
- `fab/worlds/realm_assets/stages/concept_generate.py` - Concept stage
- `fab/worlds/realm_assets/stages/mesh_generate.py` - Mesh stage
- `fab/worlds/realm_assets/blender/stages/mesh_process.py` - Post-processing
- `fab/worlds/realm_assets/gates/realm_asset_quality.yaml` - Quality gate

### Phase 4: Integration
**Files to modify:**
- `kernel/src/cyntra/fab/realm_generator.py` - Wire up new pipeline
- `fab/worlds/realm_assets/world.yaml` - Add new stages
- `apps/desktop/src/features/realm/api/realmAssetApi.ts` - Add backend selection

## Cost Analysis

| Component | OpenAI Path | Self-hosted Path |
|-----------|-------------|------------------|
| Concept (1 image) | $0.040 | ~$0.010 |
| Mesh (Trellis) | ~$0.020 | ~$0.020 |
| Post-processing | ~$0.005 | ~$0.005 |
| **Per Asset** | **~$0.065** | **~$0.035** |

**RunPod costs (A100 40GB):**
- ~$1.50/hour
- 1 asset takes ~2 minutes
- ~30 assets/hour = ~$0.05/asset in GPU time

**At scale (1000 assets/month):**
- OpenAI path: ~$65/month
- Self-hosted: ~$35/month + ~$50 RunPod = ~$85/month
- Break-even: ~1500 assets/month

## API Usage

```python
# High-level API
from cyntra.fab.realm_generator import RealmAssetGenerator, Backend, Quality

generator = RealmAssetGenerator()

# Generate with auto backend selection
result = await generator.generate(
    asset_type="structure",
    structure_type="spire",
    mood="mystical",
    tags=["ancient", "glowing"],
    color_hue=180,
)

# Force specific backends
result = await generator.generate(
    asset_type="companion",
    form="elemental",
    personality="serene",
    concept_backend=Backend.OPENAI,  # Use DALL-E 3
    mesh_backend=Backend.TRELLIS,    # Use Trellis
    quality=Quality.HIGH,
)

# Batch generation (uses SDXL for cost efficiency)
results = await generator.generate_batch([
    request1, request2, request3
], concept_backend=Backend.SDXL)
```

## Fallback Strategy

```
                    ┌─────────────┐
                    │   Request   │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │ Try OpenAI  │
                    │  DALL-E 3   │
                    └──────┬──────┘
                           │
              ┌────────────┴────────────┐
              │ Success?                │
              │                         │
         Yes  │                    No   │
              ▼                         ▼
        ┌───────────┐           ┌───────────┐
        │ Try       │           │ Try SDXL  │
        │ Trellis   │           │ on RunPod │
        └─────┬─────┘           └─────┬─────┘
              │                       │
         ┌────┴────┐             ┌────┴────┐
         │Success? │             │Success? │
    Yes  │    No   │        Yes  │    No   │
         ▼         ▼             ▼         ▼
    ┌────────┐ ┌────────┐  ┌────────┐ ┌────────────┐
    │ Done!  │ │TripoSR │  │Trellis │ │ Procedural │
    └────────┘ └────────┘  └────────┘ │  Blender   │
                                      └────────────┘
```

## Success Metrics

1. **Generation Success Rate**: >95% of requests produce valid assets
2. **Average Generation Time**: <2 minutes per asset
3. **Cost per Asset**: <$0.10 (including all backends and processing)
4. **Visual Quality Score**: CLIP similarity >0.7 to prompt
5. **Game-Ready**: All assets pass quality gate on first try >90%
