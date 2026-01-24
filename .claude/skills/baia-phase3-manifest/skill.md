# BAIA Phase 3: Manifestation

> **Cross-media output - 3D mesh, advanced sound, print flow, crystallization**

## Overview

Enable sigils to manifest across media: 3D meshes for printing/AR, advanced sound synthesis, physical print flow, and on-chain crystallization.

**Duration:** 6-8 weeks equivalent work
**Working directory:** `.worktrees/baia-phase-3`
**Branch:** `feature/baia-phase3-manifestation`

## Prerequisites

- Phase 0 merged (basic sound synthesis in `src/lib/sigil/audio/`)
- Membrane package available for EAS/IPFS

## Workstreams (Execute in Parallel with Subagents)

### Workstream 3A: 3D Mesh Generation

**Location:** `apps/backbay/client/web/src/lib/sigil/mesh/`

Extrude 2D sigil geometry to 3D:

```typescript
// mesh.ts
type ExtrusionStyle = 'flat' | 'beveled' | 'crystal' | 'organic';
type MeshVariant = 'pendant' | 'cube' | 'monument' | 'ring' | 'coin';

interface SigilMesh {
  geometry: THREE.BufferGeometry;
  style: ExtrusionStyle;
  variant: MeshVariant;
  animationRig?: {
    breathing: boolean;
    rotation: boolean;
    activation: boolean;
  };
}
```

Tasks:
1. Create `extrudeSigil(geometry, style)` function
2. Implement flat extrusion (basic depth)
3. Implement beveled extrusion (chamfered edges)
4. Implement crystal extrusion (faceted)
5. Implement organic extrusion (smooth/flowing)
6. Create mesh variant generators (pendant, cube, etc.)
7. Add animation rig (breathing, rotation)
8. Export to GLB/USDZ formats
9. Create `useSigilMesh` hook
10. Tests for mesh generation

### Workstream 3B: Advanced Sound Layers

**Location:** `apps/backbay/client/web/src/lib/sigil/audio/`

Extend sound synthesis (traits + ascension):

```typescript
// layers.ts
interface SoundLayer {
  type: 'seed_drone' | 'trait_texture' | 'epoch_atmosphere' | 'ascended_theme';
  audioNode: AudioNode;
  volume: number;
  active: boolean;
}

// Trait textures use samples based on style/element
// Ascended themes are AI-composed (stored as URL)
```

Tasks:
1. Create sample-based trait texture layer
2. Add element-specific audio samples
3. Create layer mixer with crossfade
4. Add ascended theme streaming support
5. Create `useSigilAudioLayers` hook
6. Add audio visualization component
7. Tests for layer mixing

### Workstream 3C: Physical Print Flow

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Print/`

Enable physical artifact creation:

```typescript
// print.ts
type PrintForm = 'pendant' | 'ring' | 'coin' | 'cube' | 'custom';
type PrintMaterial = 'pla' | 'resin' | 'steel' | 'bronze' | 'silver' | 'gold';

interface PrintOrder {
  sigilId: string;
  form: PrintForm;
  material: PrintMaterial;
  scale: number;
  qrEmbed: boolean;  // QR links to digital sigil
}
```

Tasks:
1. Create print form selector UI
2. Create material selector with pricing
3. Generate STL export for download
4. Add QR code embedding option
5. Create print preview (3D viewer)
6. Integrate with print service API (Shapeways/i.materialise)
7. Add order tracking

### Workstream 3D: Diffusion Ascension (Layer 3)

**Location:** `apps/backbay/services/bff/src/modules/ascension/`

AI-generated artwork for special sigils:

```typescript
// ascension.ts
interface AscensionTrigger {
  type: 'viral' | 'mythic_rarity' | 'ritual_completion' | 'user_initiated';
  sigilId: string;
}

interface AscendedAssets {
  artworkUrl: string;    // Diffusion-generated image
  audioUrl: string;      // AI-composed 60s theme
  meshEnhancedUrl: string; // Enhanced 3D mesh
  ascendedAt: number;
}
```

Tasks:
1. Create ascension trigger service
2. Add diffusion job queue (Replicate/Modal)
3. Create prompt generation from sigil traits
4. Add audio generation job (AudioCraft/MusicGen)
5. Create enhanced mesh generation
6. Store ascended assets (IPFS via Membrane)
7. Add ascension notification

### Workstream 3E: On-Chain Crystallization

**Location:** `apps/backbay/client/web/src/lib/sigil/crystallize/`

Mint sigils on-chain via Membrane:

```typescript
// crystallize.ts
import { createAttestation } from '@membrane/lib/eas';
import { uploadToIPFS } from '@membrane/lib/ipfs';

interface CrystallizationResult {
  attestationUid: string;
  chainId: number;  // 8453 = Base
  ipfsCid: string;
  txHash: string;
}
```

Tasks:
1. Create crystallization flow UI
2. Implement IPFS upload via Membrane w3up
3. Create EAS attestation via Membrane
4. Add wallet connection (viem, not wagmi)
5. Create crystallization confirmation UI
6. Add verification/lookup by attestation UID
7. Tests for crystallization flow

### Workstream 3F: Verification System

**Location:** `apps/backbay/client/web/src/lib/sigil/verify/`

Verify sigil authenticity:

Tasks:
1. Create `verifySigilComplete` function
2. Check signature (Layer 0)
3. Check registry existence (Layer 1)
4. Check on-chain attestation (Layer 2)
5. Create verification badge UI
6. Add public verification page (`/verify/:id`)

## Execution Pattern

```
Subagent-driven parallel execution:

3A (Mesh) ──────────────────┐
3B (Sound) ─────────────────┤
3C (Print) ─────────────────┼── Run in parallel
3D (Ascension) ─────────────┤   (independent subsystems)
3E (Crystallization) ───────┤
3F (Verification) ──────────┘

After all complete:
- Integration testing
- Use finishing-a-development-branch
```

## Success Criteria

- [ ] Sigils can be extruded to 3D mesh
- [ ] GLB/STL export works
- [ ] Advanced sound layers play
- [ ] Print flow generates STL
- [ ] Ascension triggers generate AI assets
- [ ] Crystallization mints on Base
- [ ] Verification shows full provenance
- [ ] All tests pass (target: 100+ new tests)

## Commands

```bash
# Setup worktree
git worktree add .worktrees/baia-phase-3 -b feature/baia-phase3-manifestation

# Client tests
cd .worktrees/baia-phase-3/apps/backbay/client/web
bun test src/lib/sigil --no-watch

# BFF tests
cd .worktrees/baia-phase-3/apps/backbay/services/bff
bun test --no-watch
```
