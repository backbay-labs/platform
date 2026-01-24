# BAIA Phase 2: Resonance

> **Social/memetic layer - Registry, synchronicity, forking, rituals**

## Overview

Build the social connection layer where sigils spread, users connect through synchronicity, and collective rituals manifest group intention.

**Duration:** 5-7 weeks equivalent work
**Working directory:** `.worktrees/baia-phase-2`
**Branch:** `feature/baia-phase2-resonance`

## Prerequisites

- Phase 0 merged (provenance, signing)
- Existing BFF infrastructure (`apps/backbay/services/bff/`)

## Workstreams (Execute in Parallel with Subagents)

### Workstream 2A: BackBay Sigil Registry

**Location:** `apps/backbay/services/bff/src/modules/sigils/`

Create the indexed sigil database:

```prisma
// schema.prisma additions
model Sigil {
  id            String   @id // content-addressed hash
  seed          String
  intention     String
  style         String
  complexity    Int
  rarity        String
  creatorPubkey String
  signature     String
  contentHash   String
  epochId       String
  parentId      String?  // Fork lineage
  createdAt     DateTime

  // Metrics
  views         Int      @default(0)
  forks         Int      @default(0)

  // Relations
  parent        Sigil?   @relation("Lineage", fields: [parentId], references: [id])
  children      Sigil[]  @relation("Lineage")

  @@index([creatorPubkey])
  @@index([epochId])
  @@index([rarity])
  @@index([createdAt])
}
```

Tasks:
1. Add Sigil model to Prisma schema
2. Create `SigilsRepository` with CRUD operations
3. Add `POST /api/sigils/publish` endpoint
4. Add `GET /api/sigils/search` with filters
5. Add `GET /api/sigils/:id` with view counting
6. Tests for repository and endpoints

### Workstream 2B: Exposure Mechanics

**Location:** `apps/backbay/client/web/src/lib/sigil/exposure/`

Track views and enable sharing:

```typescript
// exposure.ts
interface ExposureMetrics {
  views: number;
  uniqueViewers: number;
  shares: number;
  embedViews: number;
  viralThreshold: number; // 10K for ascension
}

// Share formats
type ShareFormat = 'link' | 'embed' | 'video' | 'card';
```

Tasks:
1. Create view tracking (debounced, unique)
2. Add share link generation with OG metadata
3. Create embed widget (iframe-safe component)
4. Add video export (6s loop, 1080x1080)
5. Create share card generator (1200x630)
6. Add "Reach Meter" UI component

### Workstream 2C: Synchronicity Engine

**Location:** `apps/backbay/services/bff/src/modules/synchronicity/`

Detect meaningful coincidences between users:

```typescript
// synchronicity.ts
interface SynchronicityEvent {
  type: 'same_element' | 'same_rarity' | 'semantic_match' | 'fork_convergence';
  sigils: string[];  // Sigil IDs
  creators: string[]; // Public keys
  strength: number;  // 0-1
  detectedAt: Date;
}
```

Tasks:
1. Create synchronicity detector service
2. Add same-element detection (within time window)
3. Add same-rarity detection (within time window)
4. Add semantic similarity via kernel embeddings
5. Create synchronicity notification system
6. Add synchronicity graph edges to database

### Workstream 2D: Forking System

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Fork/`

Enable sigil remixing with lineage:

Tasks:
1. Add "Fork" button to sigil viewer
2. Create fork dialog (add your intention layer)
3. Implement forked sigil generation (parent_id preserved)
4. Add lineage tree visualization component
5. Notify original creator on fork
6. Add fork count to sigil metrics

### Workstream 2E: Ritual System (Basic)

**Location:** `apps/backbay/services/bff/src/modules/rituals/`

Enable collective ceremonies:

```typescript
// ritual.ts
interface Ritual {
  id: string;
  type: 'convergence' | 'lunar' | 'epoch_transition' | 'flash';
  intention: string;
  scheduledAt: Date;
  minParticipants: number;
  participants: string[];  // Public keys
  status: 'pending' | 'active' | 'completed' | 'failed';
  resultSigilId?: string;  // Collective sigil
}
```

Tasks:
1. Add Ritual model to Prisma schema
2. Create ritual scheduler service
3. Add `POST /api/rituals/create` (flash ritual)
4. Add `POST /api/rituals/:id/join`
5. Create ritual lobby UI with countdown
6. Implement collective sigil generation (merged intentions)
7. Add ritual broadcast via WebSocket

### Workstream 2F: LLM Integration (Layer 2)

**Location:** `apps/backbay/services/bff/src/modules/interpretation/`

Add AI interpretation to sigils:

Tasks:
1. Create interpretation service (Claude API)
2. Add `POST /api/sigils/:id/interpret`
3. Generate sigil "reading" from intention + traits
4. Generate epoch-aware narrative
5. Add themes extraction
6. Cache interpretations in database

## Execution Pattern

```
Subagent-driven parallel execution:

Phase 2A (Registry) ───────┐
Phase 2B (Exposure) ───────┤
Phase 2C (Synchronicity) ──┼── Run in parallel
Phase 2D (Forking) ────────┤
Phase 2E (Rituals) ────────┤
Phase 2F (LLM) ────────────┘

After all complete:
- Integration testing
- Use finishing-a-development-branch
```

## Success Criteria

- [ ] Sigils can be published to registry
- [ ] Views are tracked, shares work
- [ ] Synchronicities detected and notified
- [ ] Forking preserves lineage
- [ ] Basic rituals can be created/joined
- [ ] LLM generates readings
- [ ] All tests pass (target: 80+ new tests)

## Commands

```bash
# Setup worktree
git worktree add .worktrees/baia-phase-2 -b feature/baia-phase2-resonance

# BFF tests
cd .worktrees/baia-phase-2/apps/backbay/services/bff
bun test --no-watch

# Client tests
cd .worktrees/baia-phase-2/apps/backbay/client/web
bun test src/lib/sigil src/components/apps/Baia --no-watch
```
