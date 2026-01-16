# Backbay Creator Suite Design

**Status:** Draft
**Version:** 0.1.0
**Date:** 2026-01-16
**Audience:** implementers, architects, product

---

## 1. Overview & Principles

### 1.1 Purpose

The Creator Suite is a dedicated area in Backbay's taskbar providing production-grade creative apps. Each app:

- Provides a **native workbench** for its domain (art/music/writing/code+design)
- Can **hire models/agents** through Backbay's platform with explicit runs and budgets
- Can **mint outputs** into sellable goods (licenses, assets, experiences, services)
- Preserves **provenance** via the existing RunReceipt + proof bundle system

### 1.2 Apps

| App | Domain | Status |
|-----|--------|--------|
| **BAIA** | Visual art, generative refinement, style systems | Exists (sigil-only, needs upgrade) |
| **MUSICAE** | Music creation, stems, arrangement, mastering | Exists (player-only, needs upgrade) |
| **CANON** | Creative writing, continuity, voice, research | New |
| **FORGE** | Code + design, spec-to-ship, design systems | New |

### 1.3 Design Principles

1. **Tool-first, economy-native:** creation → verification/provenance → mint → list → sell
2. **Receipt-native:** Every agent run produces a `RunReceipt` following `docs/specs/backbay/run-receipt.md`
3. **Human-in-control:** Agents propose, user commits. Nothing silently overwrites.
4. **Cross-app composability:** Artifacts flow between apps via workspace linking
5. **Full royalty chain:** Collaborator splits + resale royalties + agent/model provider cuts

### 1.4 Architecture Alignment

The Creator Suite integrates with existing Backbay infrastructure:

- **Kernel** (`kernel/`) - Schedules agent runs, produces proof bundles
- **Membrane** (`packages/membrane/`) - Publishes to IPFS, mints EAS attestations
- **Verify** (`packages/verify/`) - Client-side verification (EAS/Solana/Rekor)
- **BFF** (`apps/backbay/services/bff/`) - Backend APIs for marketplace, verify, live

---

## 2. Data Model

### 2.1 Hierarchy

```
Workspace (container)
├── BaiaProject (art)
│   ├── Artifact: concept_v1.png
│   ├── Artifact: hero_final.png
│   └── ...
├── CanonProject (writing)
│   ├── Artifact: script_s01e01.md
│   ├── Artifact: character_bible.json
│   └── ...
├── MusicaeProject (music)
│   └── ...
└── ForgeProject (code+design)
    └── ...
```

**Workspace** is a lightweight container that groups related app-specific projects. It provides:
- Unified view for minting/provenance across apps
- Cross-project artifact linking
- Shared collaborator/permissions model
- Aggregated spend tracking

**Projects** are app-native and evolve independently. Each app defines its own project structure.

### 2.2 Workspace Schema

```typescript
interface Workspace {
  id: string;                    // UUID
  name: string;                  // "Show S1", "Album EP", "Brand Kit"
  owner_id: string;              // User ID
  collaborators: Collaborator[];
  projects: ProjectRef[];        // Links to app-specific projects
  created_at: string;            // ISO timestamp
  updated_at: string;

  // Provenance
  universe_id: string;           // Maps to RunReceipt.universe.id

  // Budget
  spend_cap_usd: number | null;
  spend_current_usd: number;
}

interface Collaborator {
  user_id: string;
  role: 'owner' | 'editor' | 'reviewer' | 'viewer';
  royalty_split_bps: number;     // Basis points (e.g., 1000 = 10%)
}

interface ProjectRef {
  project_id: string;
  app: 'baia' | 'musicae' | 'canon' | 'forge';
  name: string;
}
```

### 2.3 Project Schema (App-Specific)

Each app extends a base project schema:

```typescript
interface BaseProject {
  id: string;
  workspace_id: string;
  app: 'baia' | 'musicae' | 'canon' | 'forge';
  name: string;
  created_at: string;
  updated_at: string;

  // Provenance - maps to RunReceipt.world
  world_id: string;
  world_version: string;

  // Artifacts
  artifacts: Artifact[];

  // Agent run history
  runs: RunRef[];
}

// App-specific extensions
interface BaiaProject extends BaseProject {
  app: 'baia';
  style_library: StyleLibrary;
  palettes: Palette[];
}

interface CanonProject extends BaseProject {
  app: 'canon';
  canon_graph: CanonGraph;       // Entities + links
  output_format: 'screenplay' | 'manuscript' | 'research' | 'pitch';
}

interface MusicaeProject extends BaseProject {
  app: 'musicae';
  bpm: number;
  key: string;
  stems: Stem[];
}

interface ForgeProject extends BaseProject {
  app: 'forge';
  design_system: DesignSystem;
  specs: SpecSheet[];
  modules: CodeModule[];
}
```

### 2.4 Artifact Schema

Artifacts are the atomic units that can be minted:

```typescript
interface Artifact {
  id: string;
  project_id: string;

  // Identity
  name: string;
  type: ArtifactType;            // 'image' | 'audio' | 'document' | 'code' | ...
  mime_type: string;

  // Storage
  storage_uri: string;           // Local path or remote URI
  size_bytes: number;

  // Integrity (matches proof bundle conventions)
  sha256: string;                // 0x-prefixed

  // Versioning
  version: number;
  parent_id: string | null;      // Previous version

  // Provenance
  created_by: CreatorRef;        // Human or agent
  created_at: string;
  run_id: string | null;         // Links to RunReceipt if agent-created

  // Rights
  license: License | null;
  mintable: boolean;
  minted_listing_id: string | null;

  // Metadata (app-specific)
  metadata: Record<string, unknown>;
}

interface CreatorRef {
  type: 'human' | 'agent';
  id: string;                    // User ID or agent/model ID
  name: string;
}

type ArtifactType =
  | 'image' | 'texture' | 'sprite_sheet'      // BAIA
  | 'audio' | 'stem' | 'loop' | 'track'       // MUSICAE
  | 'document' | 'script' | 'outline'         // CANON
  | 'component' | 'module' | 'design_token';  // FORGE
```

### 2.5 Storage

Artifacts and project data support multiple storage backends:

| Backend | URI Scheme | Use Case |
|---------|------------|----------|
| **Local** | `file://~/.backbay/...` | Development, offline work |
| **Backbay Cloud** (Supabase) | `backbay://...` | Default for logged-in users |
| **IPFS** | `ipfs://<cid>` | Immutable, content-addressed storage |
| **S3/R2** | `s3://<bucket>/<key>` | Custom cloud deployments |
| **Starknet** | `starknet://<contract>/<token_id>` | On-chain asset registration |

**Local layout** (when using `file://`):

```
~/.backbay/
├── workspaces/
│   └── <workspace_id>/
│       ├── workspace.json
│       └── projects/
│           └── <project_id>/
│               ├── project.json
│               └── artifacts/
└── runs/                            # Symlink to .cyntra/runs/
    └── <run_id>/
        ├── context.json
        ├── manifest.json
        ├── receipt.json
        └── proof.json
```

**Storage resolution**: The `storage_uri` field on Artifact determines where bytes live. Metadata (project.json, workspace.json) can be local or synced to Backbay Cloud. Proof bundles follow existing `.cyntra/runs/` conventions and can be uploaded to IPFS via Membrane.

---

## 3. Provenance & Receipt Integration

### 3.1 Receipt-Native Design

Every agent run in the Creator Suite produces a full `RunReceipt` following `docs/specs/backbay/run-receipt.md`. This ensures:

- Complete audit trail for all AI-assisted creation
- Verifiable provenance at any tier (L0 local → L3 Solana)
- Consistent tooling across kernel fab runs and creator app runs

### 3.2 Mapping to RunReceipt Structure

```
Workspace     →  RunReceipt.universe     (container identity)
Project       →  RunReceipt.world        (app-specific context)
Agent Run     →  RunReceipt.run          (execution metadata)
Output        →  RunReceipt.artifacts    (hashes, pointers)
Quality Check →  RunReceipt.verdict      (pass/fail + scores)
```

Example receipt for a BAIA "generate variations" run:

```json
{
  "version": "2.0.0",
  "receipt_id": "run-baia-2026-01-16-abc123",
  "universe": {
    "id": "workspace-show-s1",
    "name": "Show S1"
  },
  "world": {
    "id": "baia-project-concept-art",
    "name": "Concept Art",
    "version": "1.0.0"
  },
  "run": {
    "id": "run-baia-2026-01-16-abc123",
    "timestamp": "2026-01-16T14:30:00Z",
    "git_sha": "0000000000000000000000000000000000000000",
    "toolchain": "baia-generate"
  },
  "artifacts": {
    "manifest_hash": "0x...",
    "proof_hash": "0x...",
    "primary_asset_hash": "0x..."
  },
  "verdict": {
    "passed": true,
    "gate_id": "baia-quality-v1",
    "scores": {
      "style_consistency": 0.92,
      "resolution_check": true
    }
  },
  "provenance": {
    "kernel_version": "0.8.0",
    "provider": "local",
    "policy_hash": "0x..."
  }
}
```

### 3.3 Toolchain Values

Creator apps use distinct `run.toolchain` values:

| App | Toolchain | Description |
|-----|-----------|-------------|
| BAIA | `baia-generate` | Image generation (concept, variations) |
| BAIA | `baia-refine` | Style transfer, upscaling, editing |
| MUSICAE | `musicae-generate` | Stem/melody generation |
| MUSICAE | `musicae-arrange` | Arrangement, mixing |
| MUSICAE | `musicae-master` | Mastering pass |
| CANON | `canon-draft` | Scene/chapter drafting |
| CANON | `canon-check` | Continuity/style checking |
| CANON | `canon-rewrite` | Targeted rewrites |
| FORGE | `forge-scaffold` | Code scaffolding |
| FORGE | `forge-refactor` | Code refactoring |
| FORGE | `forge-design` | Design token/component generation |

### 3.4 Proof Bundle Contents

Each Creator run produces a proof bundle at `.cyntra/runs/<run_id>/`:

```
<run_id>/
├── context.json          # Workspace/project/run metadata
├── manifest.json         # File listing with sha256 hashes
├── receipt.json          # RunReceipt (attestable)
├── proof.json            # Agent execution proof
│
├── input/                # Input artifacts (copied or referenced)
│   └── source.png
├── output/               # Generated artifacts
│   ├── variation_1.png
│   ├── variation_2.png
│   └── variation_3.png
│
├── agent/                # Agent execution details
│   ├── prompt.txt        # Full prompt sent to model
│   ├── response.json     # Model response
│   └── parameters.json   # Generation parameters (seed, temp, etc.)
│
└── gate/                 # Quality gate results
    └── quality_report.json
```

### 3.5 Verification Tiers

Creator artifacts support the same verification tiers as kernel runs:

| Tier | What | How |
|------|------|-----|
| **L0** | Local integrity | Hash manifest files, recompute `receipt_hash` |
| **L1** | Transparency log | Publish to Rekor (optional) |
| **L2** | Public attestation | Mint EAS attestation on Base via Membrane |
| **L3** | Settlement | Register on Solana Aegis Registry |

**Mint-time attestation**: When an artifact is minted for sale, L2 (EAS) attestation is automatically triggered. L3 (Solana) is optional based on listing type.

### 3.6 Artifact Provenance Chain

An artifact's full provenance is the chain of runs that produced it:

```typescript
interface ArtifactProvenance {
  artifact_id: string;

  // Direct creator
  created_by: CreatorRef;
  run_id: string | null;           // Null if human-created

  // Full history
  lineage: ProvenanceEntry[];

  // Attestations
  attestations: AttestationRef[];
}

interface ProvenanceEntry {
  run_id: string;
  receipt_hash: string;
  toolchain: string;
  timestamp: string;

  // What this run did
  action: 'create' | 'refine' | 'transform' | 'combine';

  // Inputs used
  input_artifact_ids: string[];

  // Model/agent used
  agent: AgentRef;
}
```

This chain is serialized and attached to listings for buyer transparency.

---

## 4. Agent/Model Hiring System

### 4.1 Overview

Every Creator app includes a standard "Hire" panel for discovering and running models/agents. The system enforces:

- Explicit "Run now" action (no silent execution)
- Project-scoped access by default, optional workspace access
- Budget controls with spend caps and approval thresholds
- Full run logging with receipts

### 4.2 Agent Registry

```typescript
interface AgentListing {
  id: string;
  name: string;
  provider: string;              // 'openai' | 'anthropic' | 'stability' | 'replicate' | ...

  // Capabilities
  domains: ('art' | 'music' | 'writing' | 'code')[];
  tasks: string[];               // ['generate', 'refine', 'upscale', ...]

  // Pricing
  price_model: 'per_run' | 'per_token' | 'per_minute' | 'per_artifact';
  price_usd: number;

  // Trust signals
  verification_status: 'verified' | 'community' | 'experimental';
  reputation_score: number;      // 0-100
  reproducibility: 'exact' | 'partial' | 'non_deterministic';
  safety_tier: 'safe' | 'moderate' | 'unrestricted';

  // Metadata
  description: string;
  example_outputs: string[];
  documentation_url: string;
}
```

### 4.3 Run Execution Flow

```
┌─────────────────────────────────────────────────────────────┐
│  1. User selects agent from Hire panel                      │
├─────────────────────────────────────────────────────────────┤
│  2. Configure run:                                          │
│     - Select input artifacts                                │
│     - Set parameters (prompt, style, etc.)                  │
│     - Review access scope (project only / workspace)        │
│     - Review estimated cost                                 │
├─────────────────────────────────────────────────────────────┤
│  3. User clicks "Run now" (explicit action)                 │
├─────────────────────────────────────────────────────────────┤
│  4. System creates run directory, writes context.json       │
├─────────────────────────────────────────────────────────────┤
│  5. Agent executes with policy enforcement                  │
│     - Inputs: only selected artifacts + approved scope      │
│     - Outputs: written to run output/ directory             │
│     - All calls logged to telemetry.jsonl                   │
├─────────────────────────────────────────────────────────────┤
│  6. Quality gates run (if configured)                       │
├─────────────────────────────────────────────────────────────┤
│  7. Results appear as SUGGESTIONS (not auto-applied)        │
│     - User reviews outputs                                  │
│     - User accepts → artifacts added to project             │
│     - User rejects → outputs discarded                      │
├─────────────────────────────────────────────────────────────┤
│  8. Receipt generated, spend recorded                       │
└─────────────────────────────────────────────────────────────┘
```

### 4.4 Access Scopes

| Scope | What agent can access | When to use |
|-------|----------------------|-------------|
| **Artifact-only** | Only explicitly selected artifacts | Single-file operations |
| **Project** (default) | All artifacts in current project | Most creative tasks |
| **Workspace** | All projects in workspace | Cross-app pipelines |

Access scope is shown in the run configuration UI and recorded in `context.json`.

### 4.5 Budget Controls

```typescript
interface BudgetConfig {
  // Per-workspace limits
  workspace_spend_cap_usd: number | null;
  workspace_spend_current_usd: number;

  // Per-run limits
  run_spend_cap_usd: number;           // Default: $5
  approval_threshold_usd: number;       // Require confirmation above this

  // Auto-stop
  auto_stop_on_cap: boolean;           // Default: true
}
```

**Budget enforcement:**
- Runs that would exceed workspace cap are blocked
- Runs above `approval_threshold_usd` require explicit confirmation
- Spend is recorded immediately when run starts (pessimistic)
- Refunds issued if run fails or is cancelled

---

## 5. Minting & Marketplace

### 5.1 Minting Flow

Any artifact with `mintable: true` can be minted into a Listing:

```
┌─────────────────────────────────────────────────────────────┐
│  1. Select artifact(s) to mint                              │
├─────────────────────────────────────────────────────────────┤
│  2. Configure listing:                                      │
│     - Title, description, preview media                     │
│     - Listing type (asset / blueprint / service / bundle)   │
│     - License (personal / commercial / exclusive / custom)  │
│     - Price and currency                                    │
├─────────────────────────────────────────────────────────────┤
│  3. Configure royalties:                                    │
│     - Creator split (auto-populated from collaborators)     │
│     - Agent/model provider cut (if applicable)              │
│     - Resale royalty percentage                             │
├─────────────────────────────────────────────────────────────┤
│  4. Attach provenance:                                      │
│     - Public summary (human-readable)                       │
│     - Full trace (optional, for transparency)               │
│     - Verification tier (L0/L1/L2/L3)                       │
├─────────────────────────────────────────────────────────────┤
│  5. Security scan (for code artifacts):                     │
│     - Malware scan                                          │
│     - Secrets detection                                     │
│     - Suspicious pattern check                              │
├─────────────────────────────────────────────────────────────┤
│  6. Submit for minting:                                     │
│     - Upload to storage (IPFS / Backbay Cloud)              │
│     - Generate final RunReceipt for mint action             │
│     - Mint EAS attestation (L2)                             │
│     - Register on Solana (L3, if selected)                  │
├─────────────────────────────────────────────────────────────┤
│  7. Listing goes live on marketplace                        │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Listing Schema

```typescript
interface Listing {
  id: string;
  seller_id: string;

  // Content
  title: string;
  description: string;
  preview_uris: string[];

  // Type
  listing_type: 'asset' | 'blueprint' | 'service' | 'bundle';
  artifact_ids: string[];

  // Pricing
  price: Price;

  // License
  license: License;

  // Royalties (full chain)
  royalties: RoyaltyConfig;

  // Provenance
  provenance_summary: string;
  provenance_full_uri: string | null;   // IPFS link to full trace
  receipt_hash: string;
  attestation_uid: string | null;        // EAS UID
  solana_pda: string | null;             // Solana receipt PDA

  // Trust card
  trust_card: TrustCard;

  // Status
  status: 'draft' | 'pending_review' | 'active' | 'sold' | 'delisted';
  created_at: string;
  updated_at: string;
}

interface RoyaltyConfig {
  // Primary sale splits (must sum to 10000 bps)
  creator_splits: { user_id: string; bps: number }[];
  agent_provider_bps: number;            // Cut to model provider
  platform_bps: number;                  // Backbay platform fee

  // Resale
  resale_royalty_bps: number;            // e.g., 500 = 5%
}

interface TrustCard {
  created_by: 'human' | 'ai_assisted' | 'ai_generated';
  models_used: string[];
  reproducibility: 'exact' | 'partial' | 'none';
  safety_checks: SafetyCheck[];
  verification_tier: 'L0' | 'L1' | 'L2' | 'L3';
}

interface SafetyCheck {
  check: 'malware' | 'plagiarism' | 'copyright' | 'secrets';
  status: 'passed' | 'warning' | 'failed';
  details: string | null;
}
```

### 5.3 Listing Types

| Type | Description | Examples |
|------|-------------|----------|
| **Asset** | Standalone creative artifact | Art prints, music tracks, scripts, UI kits |
| **Blueprint** | Reusable workflow/template | Style systems, prompt kits, pipelines |
| **Service** | Commissioned work commitment | Custom writing, design work, dev tasks |
| **Bundle** | Multi-artifact package | Album packs, brand kits, starter apps |

### 5.4 License Types

| License | Personal Use | Commercial Use | Resale | Exclusivity |
|---------|--------------|----------------|--------|-------------|
| **Personal** | Yes | No | No | No |
| **Commercial** | Yes | Yes | No | No |
| **Commercial+Resale** | Yes | Yes | Yes | No |
| **Exclusive** | Yes | Yes | Yes | Yes (delisted after sale) |
| **Custom** | Configurable | Configurable | Configurable | Configurable |

### 5.5 Buyer Flow

```
┌─────────────────────────────────────────────────────────────┐
│  1. Browse marketplace / search                             │
├─────────────────────────────────────────────────────────────┤
│  2. View listing:                                           │
│     - Preview (watermarked if configured)                   │
│     - Trust card (provenance, AI disclosure, safety)        │
│     - License terms                                         │
│     - Price and royalty info                                │
├─────────────────────────────────────────────────────────────┤
│  3. Purchase:                                               │
│     - Payment (crypto / fiat via Backbay)                   │
│     - Escrow (optional, for services)                       │
├─────────────────────────────────────────────────────────────┤
│  4. Delivery:                                               │
│     - Download artifacts                                    │
│     - Receive license certificate                           │
│     - Receipt of purchase recorded                          │
└─────────────────────────────────────────────────────────────┘
```

---

## 6. App Specifications

### 6.1 BAIA (Art)

**Positioning:** Visual creation + generative refinement + style systems.

**Upgrade from current:** Expand from sigil-only to full canvas + generative art.

#### Core Objects

```typescript
interface BaiaProject extends BaseProject {
  app: 'baia';
  style_library: StyleLibrary;
  palettes: Palette[];
  brush_systems: BrushSystem[];
}

interface StyleLibrary {
  styles: Style[];
  prompt_kits: PromptKit[];
}

interface Style {
  id: string;
  name: string;
  reference_images: string[];
  prompt_modifiers: string[];
  parameters: Record<string, unknown>;
}
```

#### Features

| Feature | Description | Agent Tasks |
|---------|-------------|-------------|
| **Canvas** | Layers, basic editing, masks | - |
| **Generate** | Concept → Variations → Finalize | `baia-generate` |
| **Refine** | Style transfer, upscaling, inpainting | `baia-refine` |
| **Style Library** | Palettes, textures, prompt kits | - |
| **Export** | Web/social, print, game textures | - |

#### Mintable Outputs
- Digital art / prints
- Textures / sprite sheets
- Style systems / prompt kits
- Brand asset packs

---

### 6.2 MUSICAE (Music)

**Positioning:** Music creation with stems, arrangement, and mastering.

**Upgrade from current:** Expand from player-only to full creation suite.

#### Core Objects

```typescript
interface MusicaeProject extends BaseProject {
  app: 'musicae';
  bpm: number;
  key: string;
  time_signature: string;
  stems: Stem[];
  arrangements: Arrangement[];
}

interface Stem {
  id: string;
  name: string;
  type: 'drums' | 'bass' | 'melody' | 'harmony' | 'vocals' | 'fx';
  artifact_id: string;
  muted: boolean;
  solo: boolean;
  volume: number;
  pan: number;
}

interface Arrangement {
  id: string;
  name: string;
  sections: Section[];        // intro, verse, chorus, bridge, outro
}
```

#### Features

| Feature | Description | Agent Tasks |
|---------|-------------|-------------|
| **Timeline** | Clips, regions, multi-track | - |
| **Stems** | Generate, split, import | `musicae-generate` |
| **Arrange** | Structure (intro/verse/chorus) | `musicae-arrange` |
| **Mix/Master** | Non-destructive suggestions | `musicae-master` |
| **Export** | Stems, full mix, sync-ready | - |

#### Mintable Outputs
- Full tracks
- Stem packs / loops
- Sound design kits
- Sync-ready cues

---

### 6.3 CANON (Creative Writing)

**Positioning:** Writing OS with continuity, voice, and research support.

**Status:** New app.

#### Core Objects

```typescript
interface CanonProject extends BaseProject {
  app: 'canon';
  canon_graph: CanonGraph;
  output_format: OutputFormat;
  voice_profile: VoiceProfile | null;
}

interface CanonGraph {
  entities: Entity[];
  links: Link[];
}

interface Entity {
  id: string;
  type: 'character' | 'location' | 'event' | 'claim' | 'theme' | 'object';
  name: string;
  description: string;
  attributes: Record<string, unknown>;
  first_appearance: string | null;      // Artifact ID
}

interface Link {
  id: string;
  type: 'timeline' | 'causality' | 'relationship' | 'evidence' | 'contradiction';
  source_id: string;
  target_id: string;
  description: string;
}

type OutputFormat = 'screenplay' | 'manuscript' | 'research_paper' | 'pitch_deck' | 'serial_fiction';
```

#### Features

| Feature | Description | Agent Tasks |
|---------|-------------|-------------|
| **Editor** | Rich text with versioning | - |
| **Canon Graph** | Entities + links visualization | - |
| **Canon Checks** | Continuity, drift, gaps | `canon-check` |
| **Draft** | Beat sheets, scene drafts | `canon-draft` |
| **Rewrite** | Dialogue, style, tightening | `canon-rewrite` |
| **Research** | Citations, fact-checking | `canon-research` |
| **Export** | Screenplay, manuscript, PDF | - |

#### Mintable Outputs
- Scripts / screenplays
- Outlines / beat sheets
- World bibles / character guides
- Research reports
- Serialized fiction chapters

---

### 6.4 FORGE (Code + Design)

**Positioning:** Unified workbench for design systems, specs, and code.

**Status:** New app.

#### Core Objects

```typescript
interface ForgeProject extends BaseProject {
  app: 'forge';
  design_system: DesignSystem;
  specs: SpecSheet[];
  modules: CodeModule[];
  boards: Board[];
}

interface DesignSystem {
  tokens: DesignTokens;
  components: ComponentDef[];
}

interface DesignTokens {
  colors: Record<string, string>;
  typography: Record<string, TypographyToken>;
  spacing: Record<string, string>;
  radii: Record<string, string>;
  shadows: Record<string, string>;
}

interface ComponentDef {
  id: string;
  name: string;
  description: string;
  props: PropDef[];
  variants: string[];
  preview_uri: string;
  code_module_id: string | null;
}

interface SpecSheet {
  id: string;
  name: string;
  user_story: string;
  acceptance_criteria: string[];
  edge_cases: string[];
  api_contracts: APIContract[];
  analytics_events: string[];
  error_states: string[];
}

interface CodeModule {
  id: string;
  name: string;
  type: 'component' | 'service' | 'util' | 'hook' | 'script';
  language: string;
  artifact_id: string;
  spec_id: string | null;
  tests_artifact_id: string | null;
}

interface Board {
  id: string;
  name: string;
  frames: Frame[];           // Figma-like frames for UI layouts
}
```

#### Features

| Feature | Description | Agent Tasks |
|---------|-------------|-------------|
| **Tokens** | Color, typography, spacing editor | `forge-design` |
| **Components** | Catalog with props/variants | `forge-design` |
| **Boards** | Lightweight UI frames | - |
| **Specs** | Feature specs with contracts | - |
| **Scaffold** | Generate code from specs | `forge-scaffold` |
| **Refactor** | Safe refactoring with diffs | `forge-refactor` |
| **Tests** | Generate test plans/code | `forge-test` |
| **Review Gates** | Design review, code review, security | - |

#### Safety Requirements (Code)

All agent code outputs MUST:
- Be patch-based (diff view before apply)
- Pass secrets detection scan
- Pass suspicious pattern check (obfuscation, network calls)
- Require explicit user approval before applying

#### Mintable Outputs
- Design systems / token packages
- Component libraries / UI kits
- Templates / starter apps
- Feature modules (drop-in functionality)
- Plugins / automations

---

## 7. Cross-App Pipelines

### 7.1 "Send to..." Action

Any artifact can be sent to another app in the workspace:

```typescript
interface SendToAction {
  source_artifact_id: string;
  source_app: App;
  target_app: App;
  target_project_id: string;

  // Mapping rules
  mapping: ArtifactMapping;
}

interface ArtifactMapping {
  // How source artifact translates to target
  type_transform: Record<ArtifactType, ArtifactType>;
  metadata_mapping: Record<string, string>;
}
```

### 7.2 Standard Pipelines

| Pipeline | Flow | Use Case |
|----------|------|----------|
| **Story → Art** | CANON → BAIA | Character descriptions → character sheets |
| **Story → Music** | CANON → MUSICAE | Scene beats → trailer cues |
| **Art → Design** | BAIA → FORGE | Brand assets → design tokens |
| **Design → Code** | FORGE boards → FORGE modules | UI mockups → components |
| **Spec → Docs** | FORGE specs → CANON | Feature specs → release notes |

### 7.3 Pipeline Runs

Cross-app pipelines are recorded as linked runs:

```typescript
interface PipelineRun {
  id: string;
  name: string;
  workspace_id: string;

  // Linked runs
  runs: {
    run_id: string;
    app: App;
    order: number;
  }[];

  // Provenance
  receipt_hash: string;          // Hash of combined receipts
}
```

### 7.4 "Create Pack" Action

Bundle artifacts from multiple apps into a single listing:

```
CANON (world bible) + BAIA (character art) + MUSICAE (theme music)
    ↓
Bundle Listing: "Show S1 Creator Pack"
    - World bible PDF
    - Character sheet PNGs
    - Theme music stems
    - Combined provenance chain
```

---

## 8. MVP Scope & Phasing

### 8.1 MVP (v0.1) - Foundation

**Goal:** Prove the receipt-native creation → mint flow works.

#### Must Have

| Component | Scope |
|-----------|-------|
| **Workspace/Project model** | Create, list, basic CRUD |
| **Artifact model** | Upload, version, hash, link to runs |
| **Provenance** | RunReceipt generation for agent runs |
| **Agent hiring** | Single "Hire" panel, project-scoped access, basic budget |
| **CANON** | Editor + basic Canon Graph + `canon-draft` agent |
| **FORGE** | Token editor + component catalog + `forge-scaffold` agent |
| **Minting** | Basic flow: artifact → listing → EAS attestation |
| **Marketplace** | List, browse, purchase (no escrow) |

#### Deferred

- BAIA/MUSICAE upgrades (keep existing functionality)
- Cross-app pipelines
- Workspace-scoped agent access
- L3 Solana settlement
- Resale royalties
- Escrow / services

### 8.2 v0.2 - Apps & Trust

| Component | Scope |
|-----------|-------|
| **BAIA upgrade** | Canvas + layers + `baia-generate` |
| **MUSICAE upgrade** | Timeline + stems + `musicae-generate` |
| **Trust cards** | Full safety checks, verification display |
| **Collaboration** | Invite collaborators, role-based access |
| **Budget controls** | Workspace caps, approval thresholds |

### 8.3 v0.3 - Pipelines & Settlement

| Component | Scope |
|-----------|-------|
| **Cross-app pipelines** | "Send to...", standard mappings |
| **Bundles** | Multi-artifact listings |
| **L3 settlement** | Solana registration for high-value listings |
| **Resale royalties** | On-chain tracking |
| **Services** | Escrow, delivery confirmation |

### 8.4 v1.0 - Full Suite

| Component | Scope |
|-----------|-------|
| **Creator HUD** | Global overlay with runs, spend, status |
| **Rooms** | Real-time collaboration (TV rooms / design reviews) |
| **Advanced pipelines** | One-click "Create pack" |
| **Disputes** | Incident reporting, resolution flow |
| **Federation** | Cross-platform verification |

---

## 9. Non-Functional Requirements

### 9.1 Security & Privacy

- **Least-privilege agent access:** Project-scoped by default
- **Secrets detection:** Scan all code artifacts before minting
- **Policy enforcement:** All agent runs mediated by Aegis guards
- **Content policy:** Centralized disallowed content rules

### 9.2 Performance

- **Fast local editing:** No network dependency for basic operations
- **Async agent runs:** Non-blocking UI during generation
- **Large project support:** Efficient handling of 1000+ artifacts

### 9.3 Auditability

Every run produces:
- `context.json` (inputs, scope, parameters)
- `manifest.json` (file hashes)
- `receipt.json` (attestable summary)
- `proof.json` (execution details)
- `telemetry.jsonl` (event stream)

Replay link provided when deterministic reproduction is possible.

---

## 10. Open Questions

1. **Agent provider revenue share:** What percentage goes to model providers when their models are used in minted artifacts?

2. **Plagiarism detection:** How deep should similarity checks go? Reference existing works database?

3. **Versioning UX:** How do users navigate artifact version history? Git-like branches or simpler linear history?

4. **Offline support:** How much functionality works without network? Local-only mode?

5. **Import/export:** Standard formats for moving projects between Backbay and external tools?

---

## Appendix A: BFF API Routes (New)

```
# Workspaces
POST   /api/workspaces
GET    /api/workspaces
GET    /api/workspaces/:id
PATCH  /api/workspaces/:id
DELETE /api/workspaces/:id

# Projects (app-specific)
POST   /api/workspaces/:id/projects
GET    /api/workspaces/:id/projects
GET    /api/projects/:id
PATCH  /api/projects/:id
DELETE /api/projects/:id

# Artifacts
POST   /api/projects/:id/artifacts
GET    /api/projects/:id/artifacts
GET    /api/artifacts/:id
GET    /api/artifacts/:id/provenance
PATCH  /api/artifacts/:id
DELETE /api/artifacts/:id

# Agent Runs
POST   /api/projects/:id/runs
GET    /api/projects/:id/runs
GET    /api/runs/:id
GET    /api/runs/:id/receipt
GET    /api/runs/:id/stream          # SSE

# Listings
POST   /api/listings
GET    /api/listings
GET    /api/listings/:id
PATCH  /api/listings/:id
POST   /api/listings/:id/mint
POST   /api/listings/:id/purchase

# Agent Registry
GET    /api/agents
GET    /api/agents/:id
```

---

## Appendix B: Taskbar Integration

### Creator Section

```typescript
// In processRegistry.ts
const creatorApps = {
  baia: { icon: '◈', size: [600, 500], singleton: false },
  musicae: { icon: '♫', size: [700, 500], singleton: false },
  canon: { icon: '✎', size: [800, 600], singleton: false },
  forge: { icon: '⚒', size: [900, 650], singleton: false },
};
```

### Right-Click Menu

```
[App Icon] Right-click:
├── New Project
├── Open Recent →
│   ├── Project 1
│   ├── Project 2
│   └── ...
├── Templates →
│   ├── Blank
│   ├── [Template 1]
│   └── ...
├── Marketplace
├── ───────────
└── Settings
```

### Badges

- 🔵 Active background run
- 🟡 Pending agent suggestions
- 🟢 Sale/royalty notification

---

*End of design document.*

