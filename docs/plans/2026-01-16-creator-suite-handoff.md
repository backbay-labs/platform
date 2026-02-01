# Creator Suite Implementation Handoff

## Context

You are implementing the **Backbay Creator Suite** - a set of production-grade creative apps (BAIA, MUSICAE, CANON, FORGE) with shared infrastructure for agent hiring, provenance tracking, and marketplace minting.

**Design document:** `docs/plans/2026-01-16-creator-suite-design.md`

Read the full design doc before starting. It contains schemas, flows, and requirements you must follow.

---

## Codebase Orientation

### Existing Infrastructure (USE THESE)

| Component | Location | Purpose |
|-----------|----------|---------|
| **RunReceipt** | `kernel/src/cyntra/trust/membrane/receipt.py` | Receipt generation - follow this pattern |
| **Proof Bundle** | `kernel/src/cyntra/trust/primitives/bundle.py` | Bundle manifest helpers |
| **Membrane (EAS)** | `packages/membrane/src/lib/eas.ts` | EAS attestation minting |
| **Verify** | `packages/verify/src/` | Client-side verification (EAS/Solana/Rekor) |
| **BFF** | `apps/backbay/services/bff/src/` | Backend API - add new routes here |
| **Frontend Apps** | `apps/backbay/client/web/src/components/apps/` | Existing BAIA, MUSICAE, etc. |
| **Process Registry** | `apps/backbay/client/web/src/state/processRegistry.ts` | App definitions for taskbar |
| **Theme** | `apps/backbay/client/web/src/lib/theme.ts` | Design system tokens |

### Key Specs (FOLLOW THESE)

- `docs/specs/backbay/run-receipt.md` - Receipt schema (v2.0.0)
- `docs/specs/backbay/proof-bundle.md` - Bundle layout
- `docs/specs/backbay/marketplace.md` - Marketplace semantics
- `docs/architecture/verifier-playbook.md` - Verification tiers (L0-L3)

---

## MVP Scope (v0.1)

Implement these components in order:

### Phase 1: Data Model & Backend

1. **Workspace/Project/Artifact models** in BFF
   - Add Prisma schema for Workspace, Project (polymorphic), Artifact
   - Location: `apps/backbay/services/bff/prisma/schema.prisma`
   - Follow schemas from design doc Section 2

2. **BFF API routes** (see Appendix A in design doc)
   ```
   /api/workspaces/*
   /api/projects/*
   /api/artifacts/*
   /api/runs/*
   /api/listings/*
   /api/agents
   ```
   - Follow existing patterns in `apps/backbay/services/bff/src/modules/`

3. **Receipt generation for Creator runs**
   - Extend `generate_receipt()` to handle Creator toolchains
   - Toolchains: `baia-generate`, `canon-draft`, `forge-scaffold`, etc.

### Phase 2: CANON App (New)

1. **Create Canon app component**
   - Location: `apps/backbay/client/web/src/components/apps/Canon/`
   - Core features: Editor, Canon Graph visualization, basic checks

2. **Canon project schema** - entities, links, output formats

3. **`canon-draft` agent integration**
   - Hire panel UI
   - Run execution with receipt generation
   - Results as suggestions (user accepts/rejects)

### Phase 3: FORGE App (New)

1. **Create Forge app component**
   - Location: `apps/backbay/client/web/src/components/apps/Forge/`
   - Core features: Token editor, component catalog, spec sheets

2. **Forge project schema** - design system, specs, modules

3. **`forge-scaffold` agent integration**
   - Patch-based output with diff view
   - Security scan before apply

### Phase 4: Minting Flow

1. **Mint modal component** - shared across all Creator apps
   - Artifact selection
   - License configuration
   - Royalty splits
   - Provenance attachment

2. **Integration with Membrane**
   - Upload to storage (IPFS/Backbay Cloud)
   - Mint EAS attestation
   - Create marketplace listing

3. **Marketplace listing display**
   - Trust card component
   - Provenance viewer

---

## Implementation Guidelines

### Provenance (CRITICAL)

Every agent run MUST produce:
```
.cyntra/runs/<run_id>/
├── context.json      # Workspace/project/run metadata
├── manifest.json     # File hashes
├── receipt.json      # RunReceipt (attestable)
├── proof.json        # Execution details
├── input/            # Input artifacts
├── output/           # Generated artifacts
└── agent/            # Prompt, response, parameters
```

Use existing `generate_receipt()` and `build_bundle_manifest()` helpers.

### Agent Runs (CRITICAL)

1. **Explicit action required** - User clicks "Run now"
2. **Project-scoped access by default** - Agent sees only current project
3. **Results as suggestions** - Never auto-apply, user must accept
4. **Budget tracking** - Record spend, enforce caps

### Frontend Patterns

- Follow existing app patterns (see `Atlas.tsx`, `Portfolio.tsx`)
- Use styled-components with theme tokens
- Register in `processRegistry.ts`
- Add to Creator section in `Taskbar.tsx`

### Code Quality

- TypeScript strict mode
- Prisma for database
- Zod for validation
- Follow existing module structure in BFF

---

## Files to Create

```
# Backend
apps/backbay/services/bff/src/modules/workspaces/
apps/backbay/services/bff/src/modules/projects/
apps/backbay/services/bff/src/modules/artifacts/
apps/backbay/services/bff/src/modules/runs/
apps/backbay/services/bff/src/modules/listings/
apps/backbay/services/bff/src/modules/agents/

# Frontend - Canon
apps/backbay/client/web/src/components/apps/Canon/
├── Canon.tsx
├── CanonEditor.tsx
├── CanonGraph.tsx
├── CanonChecks.tsx
├── hooks/
└── types.ts

# Frontend - Forge
apps/backbay/client/web/src/components/apps/Forge/
├── Forge.tsx
├── TokenEditor.tsx
├── ComponentCatalog.tsx
├── SpecSheet.tsx
├── hooks/
└── types.ts

# Frontend - Shared
apps/backbay/client/web/src/components/creator/
├── HirePanel.tsx
├── MintModal.tsx
├── TrustCard.tsx
├── ProvenanceViewer.tsx
└── BudgetIndicator.tsx
```

---

## Success Criteria

MVP is complete when:

1. User can create a Workspace with CANON and FORGE projects
2. User can upload/create artifacts in projects
3. User can hire an agent (e.g., `canon-draft`) and run it
4. Run produces valid RunReceipt with proof bundle
5. User can accept agent output as new artifact
6. User can mint artifact to marketplace with EAS attestation
7. Listing displays trust card with provenance

---

## Commands

```bash
# Run BFF in dev mode
cd apps/backbay/services/bff && bun run dev

# Run frontend
cd apps/backbay/client/web && bun run dev

# Run tests
cd apps/backbay/services/bff && bun test

# Generate Prisma client after schema changes
cd apps/backbay/services/bff && bunx prisma generate
```

---

## Questions to Resolve During Implementation

1. Which agent providers to integrate first? (OpenAI, Anthropic, Replicate?)
2. Storage backend for MVP? (Local + Backbay Cloud recommended)
3. How to handle agent API keys? (User-provided vs platform keys)

Start with Phase 1 (Data Model & Backend), then proceed sequentially.
