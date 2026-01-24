# BAIA: The Living Sigil Network

> *Design Document — January 23, 2026*
> *Transform Baia from a sigil generator into a global memetic organism*

---

## Technical Consolidation Notice

> **This design reuses existing BackBay infrastructure wherever possible.**

After review, the following existing systems should be leveraged instead of building parallel implementations:

| Need | Existing System | Location |
|------|-----------------|----------|
| Identity + Keypairs | BayChat Identity | `packages/baychat-core/src/identity.ts` |
| Canonical Hashing | Membrane CCJ | `packages/membrane/src/lib/canonical.ts` |
| Receipt/Attestation | Membrane RunReceipt | `packages/membrane/src/types/receipt.ts` |
| P2P Transport | BayChat Net (libp2p) | `packages/baychat-net/src/transport.ts` |
| On-Chain Attestation | Membrane EAS (Base) | `packages/membrane/src/lib/eas.ts` |
| IPFS Storage | Membrane w3up | `packages/membrane/` |
| Embeddings | Cyntra Cognition | `kernel/src/cyntra/cognition/topics/embedding.py` |
| Sigil Types | Existing Baia lib | `apps/backbay/client/web/src/lib/sigil/types.ts` |

**What's actually new:** Epoch Engine, Sound Synthesis, 3D Mesh Extrusion, Ritual Coordinator, Game Asset Pipeline.

See [Section 11: Technical Stack](#11-technical-stack-consolidated-with-existing-infrastructure) for full consolidation mapping.

---

## Executive Summary

Baia evolves from a personal sigil generator into a **global memetic organism** — a system where visual intentions are created, spread, mutate, and manifest across reality.

Each sigil is born with:
- **Visual form** — procedural sacred geometry encoding intention
- **Sonic identity** — layered audio from seed, traits, and epoch
- **Spatial body** — 3D mesh for printing, AR, and game integration
- **Cryptographic soul** — self-certifying provenance, optionally on-chain

The experience is unified by a **living global aesthetic** that everyone shares simultaneously. The "theme" isn't a setting — it's a weather system. Epochs drift continuously, shaped by autonomous AI evolution, collective user behavior, curated seasonal anchors, and real-world signals.

Sigils spread through **four contagion mechanics**: passive exposure, synchronicity chains, remixing/forking, and collective rituals. In BackBay Imperium, sigils function as **tiered artifacts** — from cosmetic display to living familiar companions.

---

## Table of Contents

1. [Core Vision](#1-core-vision)
2. [System Architecture](#2-system-architecture)
3. [The Epoch Engine](#3-the-epoch-engine)
4. [The Forge (Creation System)](#4-the-forge-creation-system)
5. [Resonance (Social/Memetic Layer)](#5-resonance-socialmemetic-layer)
6. [Manifest (Cross-Media Output)](#6-manifest-cross-media-output)
7. [Provenance (Identity & Ownership)](#7-provenance-identity--ownership)
8. [Game Integration (BackBay Imperium)](#8-game-integration-backbay-imperium)
9. [UI/UX Flow](#9-uiux-flow)
10. [Implementation Phases](#10-implementation-phases)
11. [Technical Stack](#11-technical-stack)
12. [Success Metrics](#12-success-metrics)

---

## 1. Core Vision

### The Sigil as Living Meme

The sigil is not a static image but a **contagious meme** — designed to spread, carrying encoded intention that affects those who perceive it. Social virality is the mechanism of manifestation.

```
TRADITIONAL SIGIL MAGIC          MEMETIC SIGIL MAGIC
─────────────────────────        ─────────────────────────
Create → Charge → Forget         Create → Release → SPREAD
                                          │
Power from subconscious          Power from collective attention
                                          │
Works on YOU                     Works on EVERYONE WHO SEES IT
```

### The Four Pillars

| Pillar | Description |
|--------|-------------|
| **Deeper ritual experience** | Immersive spiritual/psychological loop with audio drones, contemplation modes, guided rituals |
| **AI-powered evolution** | LLMs interpret intentions, diffusion creates unique imagery, sigils evolve based on behavior |
| **Social/multiplayer layer** | Shared sigil spaces, resonance between users, collective rituals, forking/remixing |
| **Cross-media generativity** | Sigils generate music, 3D objects, game assets, physical talismans |

### Living Global Aesthetic

The aesthetic itself is alive and shared — not a setting you choose, but a world-state you inhabit together.

**Epochs** are 90-day aesthetic periods that everyone experiences simultaneously. The theme evolves through:
- **Autonomous drift** — AI slowly morphs parameters over time
- **Collective influence** — aggregate user behavior shapes the theme
- **Curated anchors** — designer-created seasonal keyframes
- **Reality signals** — lunar phases, news sentiment, world events

Every sigil carries the DNA of the exact moment it was born — epoch state, world mood, collective energy.

---

## 2. System Architecture

### The Five Pillars

```
                           ┌─────────────────┐
                           │  EPOCH ENGINE   │
                           │  (world state)  │
                           └────────┬────────┘
                                    │
         ┌──────────────────────────┼──────────────────────────┐
         │                          │                          │
         ▼                          ▼                          ▼
  ┌─────────────┐           ┌─────────────┐           ┌─────────────┐
  │   FORGE     │           │  RESONANCE  │           │  MANIFEST   │
  │  (create)   │◀─────────▶│  (connect)  │◀─────────▶│  (output)   │
  └─────────────┘           └─────────────┘           └─────────────┘
         │                          │                          │
         └──────────────────────────┼──────────────────────────┘
                                    │
                           ┌────────┴────────┐
                           │   PROVENANCE    │
                           │   (identity)    │
                           └─────────────────┘
```

1. **EPOCH ENGINE** — The living aesthetic layer. Continuous global state.
2. **FORGE** — The creation system. Intention → sigil entity.
3. **RESONANCE** — The social connection layer. Spread, sync, ritual.
4. **MANIFEST** — The output pipeline. Visual, sonic, spatial, game.
5. **PROVENANCE** — The identity layer. Cryptographic proof of creation.

---

## 3. The Epoch Engine

### EpochState Schema

```typescript
interface EpochState {
  // Identity
  epoch_id: string;              // "void-bloom-2026-q1"
  epoch_name: string;            // "VOID BLOOM"
  epoch_day: number;             // Day 47 of this epoch
  epoch_total_days: number;      // 90 day epochs typical

  // Aesthetic Parameters (0-1 normalized, continuously drifting)
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    void: string;
    glow: string;
  };

  geometry_bias: {
    curves_vs_angles: number;    // 0 = angular, 1 = curves
    density: number;
    symmetry_preference: number;
    style_weights: Record<SigilStyle, number>;
  };

  mood: {
    light_dark: number;
    energy: number;
    tempo_bpm: number;           // 40-120
  };

  // External signals
  signals: {
    lunar_phase: number;
    collective_creations_24h: number;
    dominant_traits_24h: string[];
    reality_sentiment: number;
  };

  updated_at: number;
  next_major_shift: number;
}
```

### Evolution Algorithm

Every 5 minutes:

1. **DRIFT** — Apply procedural noise to all parameters
2. **INFLUENCE** — Weight toward what users are creating
3. **ANCHOR** — Blend toward curated epoch keyframes
4. **REACT** — Ingest external signals (lunar, sentiment)
5. **BLEND** — Weighted combination, smooth interpolation

### Time Travel

Users can "tune" to past epochs (read-only). The engine stores daily snapshots. Historical sigils render in their birth epoch's aesthetic.

---

## 4. The Forge (Creation System)

### Input Modes

| Mode | Description |
|------|-------------|
| **TEXT** | Type intention → hash → seed → geometry |
| **SKETCH** | Draw strokes → analysis → AI enhancement |
| **UPLOAD** | Image/video/doc → content analysis → seed derivation |
| **FORK** | Start from existing sigil, add your layer |
| **RITUAL** | Collective input, merged intentions, shared ownership |

### Intelligence Pipeline

```
INPUT
  │
  ▼
┌─────────────────────────────────────────────────┐
│  LAYER 1: INSTANT GENERATION (<100ms, local)   │
│  • Hash → seed → geometry                       │
│  • Apply epoch biases                           │
│  • Detect traits, calculate rarity              │
│  • Generate base audio frequencies              │
└─────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────┐
│  LAYER 2: INTERPRETATION (1-3s, LLM)           │
│  • Parse intention for deeper meaning           │
│  • Generate sigil "reading"                     │
│  • Create epoch-aware narrative                 │
└─────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────┐
│  LAYER 3: ASCENSION (10-30s, Diffusion)        │
│  Triggered by: Mythic rarity, viral threshold, │
│  ritual completion, user-initiated             │
│  • Unique diffusion artwork                     │
│  • AI-composed audio theme                      │
│  • Enhanced 3D mesh                             │
└─────────────────────────────────────────────────┘
  │
  ▼
COMPLETE SIGIL ENTITY
```

### Sigil Entity Schema

```typescript
interface Sigil {
  // Identity
  id: string;                    // Content-addressed hash
  seed: string;
  intention: string;

  // Creation context
  creator: PublicKey;
  created_at: number;
  epoch_snapshot: EpochState;

  // Lineage
  parent_id?: string;
  fork_layer?: string;

  // Geometry
  geometry: SigilGeometry;
  style: SigilStyle;
  palette: SigilPalette;
  complexity: number;

  // Traits & Rarity
  traits: SigilTraits;
  rarity: RarityTier;

  // Interpretations (Layer 2)
  reading?: string;
  themes?: string[];
  narrative?: string;

  // Ascension (Layer 3)
  ascended?: {
    artwork_url: string;
    audio_url: string;
    mesh_enhanced_url: string;
    ascended_at: number;
  };

  // Provenance
  signature: Signature;
  attestation_chain: Attestation[];

  // Metrics
  views: number;
  forks: number;
  ritual_participations: number;
  resonance_connections: number;
}
```

---

## 5. Resonance (Social/Memetic Layer)

### The Four Contagion Mechanics

#### 1. Exposure (Passive Spread)

Every view is tracked. Every impression charges the sigil.

- View counting infrastructure
- Reach meter UI for creators
- Share links, embed widgets, video export
- Viral threshold (10K views) unlocks Ascension

#### 2. Synchronicity (Pattern Matching)

The system detects meaningful coincidences:

- Two strangers create sigils with same special element
- Multiple users generate same rarity within an hour
- Fork chains converge to similar geometry
- Intentions share semantic similarity (LLM-detected)

Synchronicity connections form the social graph organically. No following, no friending — just meaningful coincidence.

#### 3. Forking (Mutation/Lineage)

Any sigil can be forked. The original intention persists, but you add your own layer on top.

- Lineage chain preserved
- Original creator notified
- Lineage tree visualization
- Popular roots become cultural touchstones

#### 4. Ritual (Collective Ceremony)

Scheduled or spontaneous group activations:

| Ritual Type | Description |
|-------------|-------------|
| **Convergence** | Multiple users activate toward shared intention |
| **Epoch Transition** | Global ritual marks epoch shifts |
| **Lunar Ceremonies** | New/full moon rituals, automated scheduling |
| **Flash Rituals** | User-initiated, minimum 3 participants |

Group rituals create shared sigils with collective provenance.

### Resonance Graph

All connections form a living graph enabling:
- "Six degrees of resonance" — path between any two users
- Cluster detection — groups that naturally form
- Influence mapping — whose intentions spread furthest
- Trend detection — what's emerging in the collective

---

## 6. Manifest (Cross-Media Output)

### Visual Outputs

- Animated SVG (primary, instant)
- Video loop (6s, 1080x1080, for social sharing)
- Share card (1200x630 static with metadata)
- Embed widget (iframe/script for websites)

### Sonic Outputs

| Layer | Description | Availability |
|-------|-------------|--------------|
| **Seed Drone** | Web Audio synthesis from seed | Instant, local |
| **Trait Textures** | Sample-based style/element layers | Instant, local |
| **Epoch Atmosphere** | Shared ambient bed per epoch | Streaming |
| **Ascended Theme** | AI-composed 60s loop | Earned, cached |

### Spatial Outputs (3D)

- GLB/USDZ mesh export
- Multiple extrusion styles (flat, beveled, crystal, organic)
- Variants: pendant, desktop cube, monument, printable STL
- Animation rig: breathing, rotation, activation

### Physical Print Flow

1. Select form (pendant, ring, coin, cube)
2. Choose material (PLA, resin, steel, bronze, silver, gold)
3. Download STL or order from print service partner
4. Physical artifact embeds QR linking to digital sigil

---

## 7. Provenance (Identity & Ownership)

### Layer 0: Self-Certifying Identity

Every sigil is born with cryptographic proof — no server required to verify.

```typescript
interface SigilProvenance {
  sigil_id: string;  // = hash(canonical_sigil_data)

  canonical: {
    intention: string;
    seed: string;
    style: SigilStyle;
    complexity: number;
    palette: SigilPalette;
    epoch_id: string;
    epoch_state_hash: string;
    created_at: number;
    parent_id?: string;
    creator_pubkey: string;
  };

  signature: {
    algorithm: 'ed25519';
    value: string;
  };
}
```

Key generation uses Ed25519 with BIP-39 recovery phrases. Stored in browser IndexedDB, OS keychain, or secure enclave.

### Layer 1: BackBay Registry

Optional indexing for discovery:
- Sigil search + filter
- View counting
- Social metrics
- Full-text search

### Layer 2: On-Chain Crystallization

User-initiated minting to Base/Zora for:
- Permanent, immutable record
- Tradeable ownership token
- Verifiable on any chain explorer

Royalties: 5% to creator, 2.5% to BackBay, 2.5% split among lineage ancestors.

---

## 8. Game Integration (BackBay Imperium)

### Power by Rarity

| Rarity | Capabilities |
|--------|--------------|
| **Common** | Cosmetic only (wearable pendant, housing cube, profile display) |
| **Uncommon** | + Passive buff (trait → stat mapping) |
| **Rare** | + Active ability (element → power) |
| **Legendary** | + Enhanced buffs + Summoning catalyst |
| **Mythic** | + All powers doubled + Living familiar companion |

### Active Abilities (Rare+)

| Element | Ability | Description |
|---------|---------|-------------|
| Eye | Reveal | Pulse reveals hidden enemies/secrets, 8s, 45s CD |
| Spiral | Phase Dash | Short teleport through walls, 20s CD |
| Star | Radiant Burst | AoE blind + 15% ally damage buff, 60s CD |
| Void | Shadow Cloak | Invisibility 6s + 50% bonus on first attack, 40s CD |
| Flame | Immolation Aura | Damage aura 10s + freeze immunity, 50s CD |
| Crown | Rally | +20% attack speed, +10% movement for allies, 90s CD |

### Summons (Legendary+)

| Element | Summon | Description |
|---------|--------|-------------|
| Eye | Watcher Construct | Stationary turret, marks enemies, 30s |
| Spiral | Vortex Portal | Entrance/exit portals for team, 20s |
| Star | Guardian Prism | Heals allies, reflects projectiles, 15s |
| Void | Void Rift | Pulls and damages enemies, 10s |
| Flame | Inferno Elemental | Independent fire spirit, 25s |
| Crown | Banner of Dominion | +30% ability effectiveness zone, 20s |

### Familiar (Mythic)

A persistent AI companion that:
- Has unique name from sigil seed
- Follows across all sessions
- Has personality from traits
- Speaks via LLM-generated dialogue
- Assists in combat autonomously
- Evolves appearance based on play patterns
- Remembers your history together

Probability: ~1 in 10,000 sigils

### Synergy System

| Synergy | Requirement | Bonus |
|---------|-------------|-------|
| Same Epoch | All sigils from same epoch | +5% all stats |
| Element Mastery | 3+ sigils with same element | Element-specific bonus |
| Symmetry Set | One of each symmetry type | +10% all stats, knockback immunity |
| Lineage Chain | Sigil + one of its forks | No cooldown for 10s when either triggers |
| Ritual Bond | Sigil from shared ritual | +15% damage when near co-participant |

---

## 9. UI/UX Flow

### Adaptive Entry

| Context | Entry Experience |
|---------|------------------|
| First visit, direct | Cold open: dark void, "What do you want?" |
| First visit, from tutorial | Guided first ritual with narrative |
| Returning user, new day | Daily sigil hook + streak reminder |
| Shared link / viral entry | Sigil-first: see shared sigil, view count, "create your interpretation" |
| Ritual invitation | Ceremony immersion: countdown, participant count |
| Any visit | Epoch immersion (always present) |

### Core Screens

1. **Forge** — Creation interface with mode tabs, canvas, controls, activation
2. **Grimoire** — Personal archive with statistics and trait catalog
3. **Resonance** — Social graph, synchronicities, ritual schedule
4. **Epochs** — Timeline, current state, time travel to past

### Activation Sequence

1. **Charge** (2s) — Glow intensifies, particles gather, pulse accelerates
2. **Burn** (3s) — Edges ignite, lines dissolve to particles
3. **Compress** (2s) — Particles spiral inward to orb
4. **Release** (1s) — Orb shoots out of window
5. **Manifestation** — SigilCube fades in at landing point

---

## 10. Implementation Phases

### Phase 0: Foundation (2-3 weeks)

- Provenance Layer 0 (keypair, signing, verification)
- Sigil schema finalization
- Sound Layer 1 (seed drone)
- Geometry enhancement

### Phase 1: Living World (4-6 weeks)

- Epoch Engine core
- Epoch-aware UI theming
- Collective influence integration
- Reality signals (basic: lunar, time-of-day)
- First curated epoch (VOID BLOOM)
- Epoch atmosphere audio
- Time travel (read-only)

### Phase 2: Resonance (5-7 weeks)

- BackBay Registry (indexing, search)
- Exposure mechanics (views, sharing, embed)
- Synchronicity engine
- Resonance graph
- Forking system
- Ritual system (basic)
- LLM integration (Layer 2 intelligence)

### Phase 3: Manifestation (6-8 weeks)

- Sound Layers 2 + 4 (traits, ascension)
- 3D mesh generation
- Print flow
- Diffusion ascension (Layer 3)
- On-chain bridge (crystallization)
- Verification system

### Phase 4: Game Integration (8-10 weeks)

- Game asset pipeline
- Inventory system
- Cosmetic layer
- Passive buff system
- Active abilities
- Summoning system
- Familiar system
- Synergy system
- In-world discovery

### Phase 5: Scale & Polish (Ongoing)

- Scheduled rituals (lunar, epoch transition)
- Advanced reality signals
- AR presence
- Mobile apps
- API & developer access
- Content moderation

---

## 11. Technical Stack (Consolidated with Existing Infrastructure)

> **Key Principle:** Reuse existing BackBay infrastructure. Don't duplicate systems.

### What Already Exists (Reuse Directly)

| System | Existing Location | Use For |
|--------|-------------------|---------|
| **Identity (Ed25519 + BIP39)** | `packages/baychat-core/src/identity.ts` | Sigil creator identity, signing |
| **Canonical JSON + Hashing** | `packages/membrane/src/lib/canonical.ts` | Deterministic sigil hashing |
| **Receipt/Attestation Schema** | `packages/membrane/src/types/receipt.ts` | Sigil provenance receipts |
| **P2P Transport (libp2p)** | `packages/baychat-net/src/transport.ts` | Epoch broadcast, ritual sync |
| **EAS Attestations (Base L2)** | `packages/membrane/src/lib/eas.ts` | On-chain crystallization |
| **IPFS (w3up)** | `packages/membrane/` | Media storage (not Pinata) |
| **Aegis Spine Signing** | `crates/aegisnet/src/spine.rs` | Envelope signing for facts |
| **Embeddings Infrastructure** | `kernel/src/cyntra/cognition/topics/embedding.py` | Synchronicity detection |
| **BFF + Prisma + Postgres** | `apps/backbay/services/bff/` | Epoch registry, metrics, social |
| **Viem (not Wagmi)** | `packages/membrane/` | Wallet connection (already present) |

### Consolidation Mapping

#### Sigil Provenance (Don't Build New — Extend Existing)

```typescript
// WRONG: New parallel schema
interface SigilProvenance { ... }

// RIGHT: Extend existing Sigil interface + use Membrane patterns
// File: apps/backbay/client/web/src/lib/sigil/types.ts

interface Sigil {
  // ... existing fields ...

  // ADD: Provenance extension
  provenance?: {
    // Use BayChat identity (packages/baychat-core/src/identity.ts)
    creator_pubkey: string;  // From BayChatIdentity.publicKey
    signature: string;       // Ed25519 sig using existing identity

    // Use Membrane canonical hash (packages/membrane/src/lib/canonical.ts)
    content_hash: `0x${string}`;  // hashObject(canonical_sigil_data)

    // Epoch snapshot
    epoch_id: string;
    epoch_state_hash: string;

    // Lineage
    parent_id?: string;
  };

  // ADD: Attestation (after crystallization via Membrane EAS)
  attestation?: {
    uid: string;           // EAS attestation UID
    chain_id: number;      // Base L2
    ipfs_cid?: string;     // w3up CID
  };
}
```

#### Identity (Reuse BayChat — Don't Create "Baia Keychain")

```typescript
// WRONG: New identity system for Baia
async function generateBaiaIdentity() { ... }

// RIGHT: Import from baychat-core
import {
  generateIdentity,
  loadIdentity,
  saveIdentity,
  canSign,
} from '@baychat/core/identity';

// User's BayChat identity IS their Baia identity
// Same keypair signs messages AND sigils
```

#### Transport (Use Existing — Don't Add Redis)

```typescript
// WRONG: Add Redis pub/sub for epoch events
const redis = new Redis();

// RIGHT: Use existing baychat-net for P2P epoch events
import { createTransport } from '@baychat/net/transport';

// Create epoch topics using existing gossipsub infrastructure
const EPOCH_TOPICS = {
  state: '/baia/epoch/v1/state',
  rituals: '/baia/epoch/v1/rituals',
  synchronicity: '/baia/epoch/v1/sync',
};

// OR use existing BFF WebSocket for centralized fallback
// apps/backbay/services/bff already has WebSocket patterns
```

#### Synchronicity Detection (Use Cyntra Embeddings)

```typescript
// WRONG: New embedding API for semantic similarity
const response = await fetch('/api/embeddings', { ... });

// RIGHT: Use existing Cyntra embedding infrastructure
// kernel/src/cyntra/cognition/topics/embedding.py

// BFF calls kernel embedding service for:
// - Intention semantic similarity
// - Trait-based clustering
// - Synchronicity detection
```

#### On-Chain Crystallization (Use Membrane — Not New NFT Contract)

```typescript
// WRONG: New ERC-721 contract, Pinata, Wagmi
const nft = await mintSigilNFT(sigil);

// RIGHT: Use existing Membrane EAS + w3up pipeline
// 1. Create SigilReceipt (extends RunReceipt pattern)
// 2. Upload to IPFS via w3up (already in Membrane)
// 3. Create EAS attestation on Base (already in Membrane)
// 4. Optional: Register in bb-dojo for game integration

import { hashObject, canonicalize } from '@membrane/lib/canonical';
import { createAttestation } from '@membrane/lib/eas';
import { uploadToIPFS } from '@membrane/lib/ipfs';
```

### New Components (Actually Needed)

| Component | Description | Location |
|-----------|-------------|----------|
| **Epoch Engine** | Continuous state evolution, drift algorithm | `apps/backbay/services/bff/src/modules/epoch/` |
| **Sigil Registry** | Postgres tables for published sigils, metrics | `apps/backbay/services/bff/prisma/schema.prisma` |
| **Sound Synthesis** | Web Audio API seed → drone mapping | `apps/backbay/client/web/src/lib/sigil/audio/` |
| **3D Mesh Extrusion** | Geometry → GLB pipeline | `apps/backbay/client/web/src/lib/sigil/mesh/` |
| **Ritual Coordinator** | Flash ritual scheduling, participant sync | `apps/backbay/services/bff/src/modules/ritual/` |
| **Game Asset Pipeline** | Sigil → Godot resource pack | `fab/sigils/` or kernel adapter |

### Frontend (Minimal Changes)
- Next.js (existing BackBay web)
- React Three Fiber (existing)
- Styled Components (add epoch theming via CSS vars)
- Web Audio API (NEW: sound synthesis)
- IndexedDB via baychat-core (existing)

### Backend (Extend BFF)
- Bun (existing BFF runtime)
- PostgreSQL + Prisma (existing, add epoch/sigil tables)
- baychat-net OR BFF WebSocket (existing, add epoch topics)
- w3up for IPFS (existing in Membrane)

### AI/ML (Add to Kernel)
- Claude API (NEW: interpretation, narratives)
- Replicate / Modal (NEW: diffusion for ascension)
- AudioCraft / MusicGen (NEW: ascended audio)
- Cyntra embeddings (existing: semantic similarity)

### Blockchain (Use Membrane)
- Base L2 via EAS (existing in Membrane)
- Viem (existing in Membrane — NOT Wagmi)
- w3up for IPFS (existing — NOT Pinata)
- bb-dojo for game state (existing)

### Game (Godot 4)
- GDScript (existing patterns)
- HTTP client → BFF (existing)
- Resource packs (add sigil loading)
- Behavior trees (NEW: familiar AI)

---

## 12. Success Metrics

| Metric | Target | Rationale |
|--------|--------|-----------|
| Daily active creators | 10K+ | Core engagement health |
| Sigils created / day | 50K+ | Content velocity |
| Avg views per sigil | 100+ | Memetic spread working |
| Fork rate | 5%+ | Mutation/evolution active |
| Ritual participation | 500+ avg | Collective magic alive |
| Epoch retention | 70%+ return | World continuity compelling |
| Crystallization rate | 1-2% | Provenance valued |
| Game equip rate | 80%+ | Integration successful |
| Mythic discovery | ~1/10K | Rarity feels real |

---

## Core Principles

| Principle | Implementation |
|-----------|----------------|
| **Sigils are alive** | Sound, form, provenance, power that grows with spread |
| **The world is shared** | Everyone sees the same epoch, aesthetic, sky |
| **Connection is emergent** | Synchronicity, not following. Meaning, not metrics |
| **Rarity is earned** | Discovery, not gambling. Creation, not purchase |
| **Time matters** | Epoch DNA is permanent. Witness the past, can't change it |
| **Ownership is real** | Cryptographic from birth, optional chain for permanence |
| **Power scales with depth** | Common = cosmetic → Mythic = living familiar |

---

## The Vision in One Frame

You open Baia.

The void breathes in VOID BLOOM, day 47. Deep indigo. A drone hums at 52 bpm. The world is contemplative today.

You type: "I am infinite potential"

Sacred geometry spirals into existence. LEGENDARY rarity. The Eye manifests at center. Six-fold symmetry. Your sigil has its own harmonic tone, derived from its seed.

You activate. The sigil burns, compresses into light, shoots through your screen. A cube appears on your desktop, breathing, rotating, containing your crystallized intention.

A notification: "You and @void_wanderer both manifested THE EYE within 3 minutes. You are now connected."

Your sigil spreads. 1,000 views. 10,000. It ascends — AI generates unique artwork, a 60-second ambient theme. Someone in Tokyo forks it: "We are infinite potential."

In BackBay Imperium, you equip your sigil. The Eye reveals hidden paths. At legendary tier, you summon a Watcher Construct that marks enemies. Your familiar, AETHON, a crystalline serpent born from mythic rarity, remembers everything you've done together.

A lunar ritual approaches. 3,000 participants committed. You join. Synchronized activation creates a collective sigil that belongs to all of you — and grants power to all of you.

You crystallize your original sigil on-chain. It's now permanently yours, tradeable, provable, immortal.

You order a bronze pendant. When it arrives, scanning the QR code shows the full history: your intention, the moment of creation, the epoch state, every fork, every view.

43 days until VOID BLOOM ends.
No one knows what comes next.
But everyone will experience it together.

---

*This is not an app. This is a living system for manifesting intention at global scale.*
