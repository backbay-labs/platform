# Sigil Art Pipeline Design

**Date**: 2026-01-16
**Status**: Draft
**Author**: Connor + Claude

## Overview

A hybrid pipeline for generating techno-gothic sigil art:
1. **Seed** → Deterministic sigil spec (style, palette, traits, elements)
2. **Spec** → FLUX.2-klein prompt (2D concept art)
3. **2D** → Hunyuan3D mesh (3D geometry)
4. **Mesh** → Textured asset (game-ready GLB)

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Sigil Spec Generator (existing Baia system)                    │
│  intention/seed → style, palette, traits, specialElement        │
└─────────────────────────────┬───────────────────────────────────┘
                              │ SigilSpec
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Prompt Composer                                                │
│  Maps sigil spec to FLUX-optimized prompt with:                 │
│  - Aesthetic keywords (techno-gothic, sacred geometry)          │
│  - Style-specific vocabulary (gothic/circuit/runic/organic)     │
│  - Palette color guidance                                       │
│  - Trait-driven composition rules                               │
└─────────────────────────────┬───────────────────────────────────┘
                              │ prompt + seed
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  FLUX.2-klein (A40 48GB) - cyntra-flux-klein pod                │
│  - 4-step inference (~0.5s)                                     │
│  - 1024x1024 output                                             │
│  - Deterministic via seed                                       │
└─────────────────────────────┬───────────────────────────────────┘
                              │ sigil_concept.png
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Hunyuan3D (RTX A5000) - day8ltgy7vtvm8 pod                     │
│  - Image-to-3D mesh generation                                  │
│  - ~30-60s per asset                                            │
│  - Outputs: mesh + texture                                      │
└─────────────────────────────┬───────────────────────────────────┘
                              │ sigil.glb + sigil_texture.png
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Quality Gate (optional)                                        │
│  - Geometry critic (manifold, scale)                            │
│  - Alignment critic (CLIP: prompt vs render)                    │
│  - Aesthetic critic (composition, detail)                       │
└─────────────────────────────────────────────────────────────────┘
```

## Sigil Spec → Prompt Mapping

### Style Vocabulary

| Style | Keywords | Composition |
|-------|----------|-------------|
| **gothic** | cathedral, rose window, stained glass, sacred geometry, pointed arches, tracery | Concentric circles, radial symmetry, ornate borders |
| **circuit** | circuit board, traces, nodes, data flow, neural pathways, digital veins | Grid-aligned paths, junction nodes, terminal points |
| **runic** | ancient runes, staves, bindrunes, carved stone, nordic symbols | Bilateral symmetry, vertical spines, angular marks |
| **organic** | vines, roots, cellular, mycelium, flowing tendrils, bioluminescent | Curved paths, spiral forms, fractal branching |

### Palette to Color Guidance

| Palette | FLUX Prompt Fragment |
|---------|---------------------|
| **gold** | `golden light, warm amber glow, gilded edges, holy radiance, (#d4a84b)` |
| **steel** | `cold blue steel, metallic sheen, chrome accents, industrial glow, (#4a6fa5)` |
| **mono** | `monochrome, silver and shadow, high contrast, clean lines, (#cccccc on #0a0a0a)` |
| **ember** | `burning orange, fire glow, molten edges, volcanic energy, (#e85d04)` |
| **void** | `deep purple, cosmic darkness, nebula wisps, abyss glow, (#7b2cbf on #010100)` |

### Special Element Prompts

| Element | FLUX Prompt Addition |
|---------|---------------------|
| **eye** | `central all-seeing eye, divine gaze, iris with geometric pupil` |
| **spiral** | `fibonacci spiral, golden spiral emanating from center` |
| **star** | `radiant star burst, five-pointed sacred star` |
| **void** | `central void portal, empty center pulling inward, event horizon` |
| **flame** | `sacred flame, eternal fire at center, phoenix fire` |
| **crown** | `royal crown motif, sovereignty symbol, divine authority` |

### Trait-Driven Composition

```typescript
function buildPromptFromSpec(sigil: Sigil): string {
  const parts: string[] = [];

  // Base aesthetic
  parts.push('techno-gothic sacred sigil, dark mystical art');

  // Style
  parts.push(STYLE_PROMPTS[sigil.style]);

  // Palette
  parts.push(PALETTE_PROMPTS[sigil.palette]);

  // Symmetry
  if (sigil.traits.symmetry === 'perfect' || sigil.traits.symmetry === 'radial8') {
    parts.push('perfect radial symmetry, mandala-like precision');
  } else if (sigil.traits.symmetry === 'bilateral') {
    parts.push('bilateral symmetry, vertical mirror');
  }

  // Special element
  if (sigil.traits.specialElement) {
    parts.push(ELEMENT_PROMPTS[sigil.traits.specialElement]);
  }

  // Complexity
  if (sigil.complexity >= 8) {
    parts.push('intricate detail, dense layering, maximum complexity');
  } else if (sigil.complexity <= 3) {
    parts.push('minimalist, clean lines, sparse elegance');
  }

  // Rarity flair
  if (sigil.rarity === 'mythic') {
    parts.push('transcendent, divine artifact, otherworldly presence');
  } else if (sigil.rarity === 'legendary') {
    parts.push('legendary aura, powerful presence');
  }

  // Technical
  parts.push('centered composition, isolated on pure black background #010100');
  parts.push('4K detail, professional digital art, trending on artstation');

  return parts.join(', ');
}
```

## Infrastructure

### Pods

| Pod ID | Name | GPU | Purpose | SSH |
|--------|------|-----|---------|-----|
| `2zlc7ke1xipd8n` | cyntra-flux-klein | A40 48GB | FLUX.2-klein image gen | `ssh 2zlc7ke1xipd8n-644113db@ssh.runpod.io -i ~/.ssh/id_ed25519` |
| `day8ltgy7vtvm8` | cyntra-hunyuan3d-test-migration | RTX A5000 24GB | Hunyuan3D mesh gen | `ssh day8ltgy7vtvm8-64410e12@ssh.runpod.io -i ~/.ssh/id_ed25519` |

### Setup Scripts

Located in `fab/scripts/`:
- `setup_flux_pod.sh` - Run on FLUX pod to install dependencies and create inference server
- `setup_hunyuan3d_pod.sh` - Run on Hunyuan3D pod to set up 3D generation

### FLUX Pod Setup Script

```bash
# SSH into pod
ssh 2zlc7ke1xipd8n-<hash>@ssh.runpod.io -i ~/.ssh/id_ed25519

# Install dependencies
pip install -U diffusers transformers accelerate torch

# Login to HuggingFace (for gated model)
huggingface-cli login --token $HUGGINGFACE_TOKEN

# Download model (one-time, ~20GB)
python -c "
from diffusers import Flux2KleinPipeline
import torch
pipe = Flux2KleinPipeline.from_pretrained(
    'black-forest-labs/FLUX.2-klein-9B',
    torch_dtype=torch.bfloat16
)
pipe.save_pretrained('/workspace/flux2-klein')
"

# Create inference server
cat > /workspace/flux_server.py << 'EOF'
from fastapi import FastAPI
from pydantic import BaseModel
import torch
from diffusers import Flux2KleinPipeline

app = FastAPI()
pipe = Flux2KleinPipeline.from_pretrained(
    '/workspace/flux2-klein',
    torch_dtype=torch.bfloat16
)
pipe.enable_model_cpu_offload()

class GenerateRequest(BaseModel):
    prompt: str
    seed: int = 0
    width: int = 1024
    height: int = 1024
    steps: int = 4

@app.post('/generate')
def generate(req: GenerateRequest):
    generator = torch.Generator('cuda').manual_seed(req.seed)
    image = pipe(
        req.prompt,
        height=req.height,
        width=req.width,
        guidance_scale=1.0,
        num_inference_steps=req.steps,
        generator=generator
    ).images[0]

    path = f'/workspace/outputs/sigil_{req.seed}.png'
    image.save(path)
    return {'path': path, 'seed': req.seed}

if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='0.0.0.0', port=8888)
EOF
```

## Kernel Integration

### New Adapter: `sigil-art`

Location: `kernel/src/cyntra/core/adapters/sigil_art.py`

```python
class SigilArtAdapter(ToolchainAdapter):
    name = 'sigil-art'
    supports_mcp = False
    supports_streaming = False

    async def execute(self, manifest, workcell_path, timeout):
        # 1. Extract sigil spec from manifest
        sigil_spec = manifest['sigil_config']

        # 2. Build FLUX prompt
        prompt = self.build_prompt(sigil_spec)

        # 3. Call FLUX pod
        concept_image = await self.flux_client.generate(
            prompt=prompt,
            seed=int(sigil_spec['seed'], 16) % (2**32),
            width=1024,
            height=1024,
        )

        # 4. Call Hunyuan3D pod
        mesh = await self.hunyuan_client.image_to_3d(
            image_path=concept_image,
            output_format='glb',
        )

        # 5. Package results
        return PatchProof(
            success=True,
            artifacts=[concept_image, mesh],
        )
```

### Routing Rule

```yaml
# .cyntra/config.yaml
toolchains:
  sigil-art:
    enabled: true
    timeout_minutes: 10
    config:
      flux_pod_id: "2zlc7ke1xipd8n"
      hunyuan_pod_id: "day8ltgy7vtvm8"
      flux_port: 8888
      hunyuan_port: 8080

routing:
  rules:
    - match: { tags_any: ["pipeline:sigil-art", "asset:sigil"] }
      use: [sigil-art]
```

### Bead Issue Example

```json
{
  "id": "sigil-gen-001",
  "title": "Generate techno-gothic sigil #42",
  "tags": ["pipeline:sigil-art", "asset:sigil"],
  "sigil_config": {
    "seed": "0x2a7f8c3e",
    "intention": "protection ward",
    "style": "gothic",
    "palette": "gold",
    "complexity": 7
  }
}
```

## Quality Gates

### Sigil Aesthetic Gate

```yaml
# fab/gates/sigil_aesthetic_v001.yaml
critics:
  alignment:
    enabled: true
    model: "ViT-L/14"
    min_score: 0.25  # CLIP similarity to prompt

  aesthetic:
    enabled: true
    min_score: 0.6  # LAION aesthetic predictor

  composition:
    enabled: true
    checks:
      - centered  # Sigil should be centered
      - isolated  # Clean background
      - symmetric # Expected symmetry type

decision:
  overall_pass_min: 0.7
```

## Output Artifacts

Each sigil generation produces:

```
sigil_<seed>/
├── spec.json           # Input sigil spec
├── prompt.txt          # Generated FLUX prompt
├── concept.png         # 2D concept art (1024x1024)
├── mesh.glb            # 3D geometry
├── texture_diffuse.png # Diffuse texture
├── texture_normal.png  # Normal map (if available)
├── render_preview.png  # Blender render of 3D
└── manifest.json       # Full pipeline manifest
```

## Next Steps

1. **Immediate**: Wait for pods to finish provisioning, then set up FLUX
2. **Today**: Run first test sigil generation
3. **This week**: Implement kernel adapter and routing
4. **Future**: Add quality gates, batch generation, NFT minting integration
