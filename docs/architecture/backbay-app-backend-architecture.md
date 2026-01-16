# Backbay App Backend Architecture (Proposal)

**Status:** Proposal
**Version:** 0.2.0
**Last updated:** 2026-01-16
**Audience:** Backbay app implementers (web + desktop), backend engineers, security reviewers

This document proposes a concrete backend architecture for `apps/backbay/client/web/` (“Backbay OS”) by reusing proven building blocks already in this repo:

- **Supabase**: Auth + Postgres + Storage + Realtime
- **Backbay BFF** (new): Bun + Elysia API (pattern from `apps/medica/services/bff/`)
- **Membrane**: Web3 bridge (`packages/membrane/`)
- **Verify**: client-side receipt verification (`packages/verify/`, `packages/verify-react/`)
- **Cyntra Kernel**: control/execution plane (existing, see `docs/architecture/backbay-platform-architecture.md`)

This is **application-plane** architecture: it complements the control/execution/verification planes described in:
- `docs/architecture/backbay-platform-architecture.md`
- `docs/specs/backbay/marketplace.md`
- `docs/specs/openapi/aegis-marketplace.yaml`

---

## 0. Goals / Non-goals

**Goals**
- Provide durable, queryable state for Backbay app surfaces (EXCHANGE / OPS / VERIFY / NODES / LIVE / VAULT / PORTFOLIO / PLAY).
- Use **Supabase Auth** (JWT) as the primary auth primitive; support **wallet auth** (EVM SIWE + Starknet/Cartridge) as a first-class login and linkable identity.
- Make “verified autonomy” UX real: jobs → receipts → proof bundles → attestations → disputes, with a unified LIVE feed.
- Reuse existing repo patterns: Elysia module architecture, Prisma on Supabase Postgres, Membrane’s Web3 endpoints, Verify’s WASM verification.

**Non-goals (v0)**
- Replacing the Cyntra Kernel execution model.
- Forcing onchain settlement (Solana) or onchain worlds (Dojo) on day 1.
- Storing full proof bundles in Postgres (store pointers + hashes; bundles belong in storage/IPFS).

---

## 1. What already exists (and what to copy)

### 1.1 Backbay web app domain model
- Entity shapes are already sketched in `apps/backbay/client/web/src/types/entities.ts`.
- LIVE event model exists in `apps/backbay/client/web/src/types/events.ts`.

### 1.2 Proven “BFF” backend pattern (Supabase + Prisma + Elysia)
`apps/medica/services/bff/` provides a ready-to-copy blueprint:
- **Module-first router composition**: `apps/medica/services/bff/src/app/routes.ts`
- **Supabase JWT verification via JWKS**: `apps/medica/services/bff/src/core/auth.ts`
- **Guest identity cookie** (optional, useful for “boot into OS without signup”): `apps/medica/services/bff/src/core/identity.ts`
- **Prisma on Supabase Postgres**: `apps/medica/services/bff/src/core/db.ts`
- **SSE proxy pattern** (useful for job/log streams): `apps/medica/services/bff/src/modules/agent_ui/agent_ui.routes.ts`

### 1.3 Web3 bridge and verification primitives
- **Membrane service** (IPFS + EAS + Starknet Controller + Tableland, etc.): `packages/membrane/`
- **Browser verification** (receipt hashing/signatures + chain fetchers): `packages/verify/`
- **React verification UI building blocks**: `packages/verify-react/`

### 1.4 Desktop precedent (optional)
If Backbay grows a desktop surface, `apps/origin/client/desktop/` shows:
- local HTTP server patterns,
- secure file serving (path traversal protection),
- keychain-backed secrets (`GLOBAL_ENV_SERVICE`) and IPC schema discipline.

---

## 2. Proposed architecture (services + responsibilities)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Backbay Web (Next.js)                                                    │
│  - OS UI + app surfaces (EXCHANGE/OPS/VERIFY/...)                        │
│  - Client-side verification via @cyntra/verify (WASM)                    │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ HTTPS (typed client)
                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ Backbay BFF (new) — Bun + Elysia                                         │
│  - Auth (Supabase JWT + wallet session tokens)                            │
│  - App-plane CRUD + queries (nodes, offers, tasks, receipts, events, …)   │
│  - Job orchestration + streaming (SSE/WS)                                 │
│  - Ingest receipts/proofs metadata from Kernel                            │
└───────┬───────────────┬──────────────────────────┬───────────────────────┘
        │               │                          │
        ▼               ▼                          ▼
┌───────────────┐  ┌──────────────────┐   ┌───────────────────────────────┐
│ Supabase      │  │ Membrane         │   │ Cyntra Kernel                 │
│  - Auth       │  │  - IPFS + EAS    │   │  - execution + gates          │
│  - Postgres   │  │  - wallet bridge │   │  - receipts + bundles         │
│  - Storage    │  │  - Tableland…    │   │  - optional marketplace API   │
│  - Realtime   │  └──────────────────┘   └───────────────────────────────┘
└───────────────┘
```

**Key principle:** The Backbay BFF is the **application-plane state/API**, not the executor. Execution remains in Cyntra Kernel + fabs; public anchoring remains Membrane + (optional) Solana/Dojo.

---

## 3. Backbay BFF: proposed repo layout

Create a new service under `apps/backbay/services/` (currently empty):

```txt
apps/backbay/services/bff/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── app/              # createApp(), plugins, routes aggregator
│   ├── core/             # db, auth, identity, errors, logger
│   ├── modules/
│   │   ├── auth/         # login + wallet link/unlink + sessions
│   │   ├── nodes/        # node registry + offers + health
│   │   ├── exchange/     # listings, leases, venues
│   │   ├── ops/          # jobs, steps, logs, streams
│   │   ├── verify/       # receipts, disputes, gate summaries, attestation status cache
│   │   ├── live/         # event feed + subscriptions
│   │   ├── vault/        # credits, collateral, tier, withdrawals
│   │   └── portfolio/    # positions, PnL, exposure (derived)
│   └── server.ts
└── package.json
```

This should mirror patterns in `apps/medica/services/bff/src/` so code can be copied with minimal refactors.

---

## 4. Contracts and typed clients (recommended)

Follow the existing pattern:
- Contract package (types): `packages/oos-contract/`
- Typed API client: `packages/oos-api-client/` (Eden Treaty over the Elysia app type)

**Proposal for Backbay:**
- `packages/backbay-contract/` — shared types for the Backbay BFF API (mirrors `apps/backbay/client/web/src/types/*` but becomes the source of truth).
- `packages/backbay-api-client/` — Eden Treaty client for web/desktop.

This gives Backbay web:
- typed routes and payloads,
- consistent DTO evolution,
- less glue code than OpenAPI client generation.

---

## 5. Data model (Supabase Postgres)

Backbay needs two kinds of data:
1) **Protocol objects by hash** (receipts, bundles, attestations)  
2) **App state** (users, nodes, offers/tasks, jobs, disputes, UI events)

### 5.1 Identity and access

**Tables**
- `users` — app profile row keyed by Supabase `auth.users.id` (same pattern as `apps/medica/services/bff/prisma/schema.prisma` `User` model).
- `user_identities` — linked addresses per user:
  - `evm_address` (0x…)
  - `starknet_address` (0x…)
  - `solana_pubkey` (base58)
  - `ens_name` (optional)
  - `verified_at`, `proof` (e.g., signature, membrane session id)

**Auth**
- Primary: Supabase JWT verified via JWKS (copy `apps/medica/services/bff/src/core/auth.ts`).
- Wallet: support “wallet token” sessions that are validated against Membrane sessions (copy the `wallet:<address>:<sessionId>` pattern from `apps/medica/services/bff/src/core/auth.ts`).
- Optional: guest identities for “boot without signup” (copy `apps/medica/services/bff/src/core/identity.ts`).

### 5.2 NODES

Map `apps/backbay/client/web/src/types/entities.ts` `Node` and `NodeOffer` into normalized tables:
- `nodes` (id, type, status, trust_tier, capabilities, policies, joined_at, uptime stats)
- `node_offers` (node_id, resource_type, rate, min_term, max_term, status)
- `node_heartbeats` (node_id, timestamp, metrics json) for uptime calculation

### 5.3 Marketplace (EXCHANGE + tasking)

There are two overlapping concepts:
- **Aegis Marketplace semantics** (`docs/specs/backbay/marketplace.md`)
- **Backbay app “Exchange” UX** (`Listing`, `LeaseOffer`, `Venue`)

**Proposal:** implement the Aegis Marketplace as the durable substrate, and derive Exchange views from it.

Core tables (aligned with `docs/specs/openapi/aegis-marketplace.yaml`):
- `market_offers` (offer_id, owner_identity, offer_type, price_model, policy hashes, status…)
- `market_tasks` (task_id, offer_id, manifest_hash, policy_hash, escrow, status, receipt_hash, bundle_uri…)
- `market_attestations` (receipt_hash, verifier_identity, verdict, proof_pointer, timestamp…)
- `market_incidents` (incident_id, reporter_identity, severity, category, bundle_hash, bundle_uri, status…)

Derived tables / materialized views (Backbay UI convenience):
- `exchange_listings` (asset-oriented representation, includes `verified` computed from receipt/attestations)
- `exchange_leases`, `exchange_venues`

### 5.4 OPS (jobs)

OPS is the UI for execution. It needs stable identifiers, progress, logs, and links to receipts.

Tables:
- `ops_jobs` (job_id, type, status, progress, node_id, cost_estimate, priority, created_at, updated_at, receipt_id)
- `ops_job_steps` (job_id, index, name, status, duration_ms)
- `ops_job_logs` (job_id, timestamp, line, stream)

**Execution integration**
- v0 can be “optimistic metadata + stubbed execution”.
- v1+ should integrate with Cyntra Kernel as the executor (see §6).

### 5.5 VERIFY (receipts, bundles, disputes)

Tables:
- `receipts` (receipt_id, job_id/task_id, node_id, status, created_at, receipt_hash, canonical_receipt_json, verdict summary)
- `proof_bundles` (bundle_hash, storage_uri, ipfs_cid, size_bytes, created_at)
- `receipt_anchors` (receipt_hash, provider: rekor|eas|solana|ipfs, ref fields, anchored_at)
- `disputes` (dispute_id, receipt_hash, status, reason, opened_at, resolution…)

Important: store **pointers + hashes**, not full bundle contents.

### 5.6 LIVE (event feed)

Tables:
- `live_events` (event_id, category, severity, title, timestamp, ref_app, ref_entity_type, ref_entity_id, metadata json)

Sources:
- OPS state transitions (job queued/running/completed)
- VERIFY events (receipt published, gate fail, dispute opened)
- MARKET events (offer created, task claimed, settled)
- SECURITY events (node quarantined, policy violation)

Deliver to clients via:
- Supabase Realtime on `live_events`, or
- BFF SSE/WS (`/api/v1/live/stream`) for deterministic ordering + filtering.

### 5.7 Reference Prisma schema

```prisma
// apps/backbay/services/bff/prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─────────────────────────────────────────────────────────────────────────────
// Identity
// ─────────────────────────────────────────────────────────────────────────────

model User {
  id            String   @id @default(cuid())
  supabaseId    String   @unique @map("supabase_id")
  username      String?  @unique
  displayName   String?  @map("display_name")
  avatarUrl     String?  @map("avatar_url")
  tier          UserTier @default(FREE)
  createdAt     DateTime @default(now()) @map("created_at")
  updatedAt     DateTime @updatedAt @map("updated_at")

  identities    UserIdentity[]
  jobs          OpsJob[]
  disputes      Dispute[]

  @@map("users")
}

enum UserTier {
  FREE
  PRO
  OPERATOR
  VERIFIER
}

model UserIdentity {
  id              String   @id @default(cuid())
  userId          String   @map("user_id")
  chain           Chain
  address         String
  ensName         String?  @map("ens_name")
  verifiedAt      DateTime @map("verified_at")
  proof           Json?    // signature or membrane session reference

  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([chain, address])
  @@map("user_identities")
}

enum Chain {
  EVM
  STARKNET
  SOLANA
}

// ─────────────────────────────────────────────────────────────────────────────
// Nodes
// ─────────────────────────────────────────────────────────────────────────────

model Node {
  id            String     @id @default(cuid())
  operatorId    String?    @map("operator_id")
  name          String
  type          NodeType
  status        NodeStatus @default(PENDING)
  trustTier     Int        @default(1) @map("trust_tier")
  capabilities  Json       @default("[]")
  policies      Json       @default("{}")
  endpoint      String?
  publicKey     String?    @map("public_key")
  joinedAt      DateTime   @default(now()) @map("joined_at")
  lastSeenAt    DateTime?  @map("last_seen_at")

  offers        NodeOffer[]
  heartbeats    NodeHeartbeat[]
  jobs          OpsJob[]

  @@map("nodes")
}

enum NodeType {
  COMPUTE
  STORAGE
  VERIFIER
  GATEWAY
}

enum NodeStatus {
  PENDING
  ACTIVE
  MAINTENANCE
  QUARANTINED
  OFFLINE
}

model NodeOffer {
  id            String          @id @default(cuid())
  nodeId        String          @map("node_id")
  resourceType  String          @map("resource_type")
  rate          Decimal         @db.Decimal(18, 8)
  currency      String          @default("USD")
  minTermHours  Int             @default(1) @map("min_term_hours")
  maxTermHours  Int?            @map("max_term_hours")
  status        OfferStatus     @default(ACTIVE)
  createdAt     DateTime        @default(now()) @map("created_at")

  node          Node            @relation(fields: [nodeId], references: [id], onDelete: Cascade)

  @@map("node_offers")
}

enum OfferStatus {
  ACTIVE
  PAUSED
  EXPIRED
}

model NodeHeartbeat {
  id            String   @id @default(cuid())
  nodeId        String   @map("node_id")
  timestamp     DateTime @default(now())
  metrics       Json     // { cpu, memory, latency, etc. }

  node          Node     @relation(fields: [nodeId], references: [id], onDelete: Cascade)

  @@index([nodeId, timestamp(sort: Desc)])
  @@map("node_heartbeats")
}

// ─────────────────────────────────────────────────────────────────────────────
// Marketplace
// ─────────────────────────────────────────────────────────────────────────────

model MarketOffer {
  id              String            @id @default(cuid())
  ownerIdentity   String            @map("owner_identity")
  offerType       MarketOfferType   @map("offer_type")
  priceModel      Json              @map("price_model")
  policyHashes    String[]          @map("policy_hashes")
  status          MarketOfferStatus @default(ACTIVE)
  metadata        Json              @default("{}")
  createdAt       DateTime          @default(now()) @map("created_at")
  expiresAt       DateTime?         @map("expires_at")

  tasks           MarketTask[]

  @@map("market_offers")
}

enum MarketOfferType {
  COMPUTE
  STORAGE
  VERIFICATION
  BUNDLE
}

enum MarketOfferStatus {
  ACTIVE
  PAUSED
  FULFILLED
  EXPIRED
  CANCELLED
}

model MarketTask {
  id              String          @id @default(cuid())
  offerId         String          @map("offer_id")
  manifestHash    String          @map("manifest_hash")
  policyHash      String          @map("policy_hash")
  escrowAmount    Decimal?        @db.Decimal(18, 8) @map("escrow_amount")
  status          TaskStatus      @default(PENDING)
  receiptHash     String?         @unique @map("receipt_hash")
  bundleUri       String?         @map("bundle_uri")
  createdAt       DateTime        @default(now()) @map("created_at")
  completedAt     DateTime?       @map("completed_at")

  offer           MarketOffer     @relation(fields: [offerId], references: [id])
  attestations    MarketAttestation[]

  @@map("market_tasks")
}

enum TaskStatus {
  PENDING
  CLAIMED
  RUNNING
  COMPLETED
  FAILED
  DISPUTED
}

model MarketAttestation {
  id                String   @id @default(cuid())
  taskId            String   @map("task_id")
  receiptHash       String   @map("receipt_hash")
  verifierIdentity  String   @map("verifier_identity")
  verdict           Verdict
  proofPointer      String?  @map("proof_pointer")
  attestedAt        DateTime @default(now()) @map("attested_at")

  task              MarketTask @relation(fields: [taskId], references: [id])

  @@unique([receiptHash, verifierIdentity])
  @@map("market_attestations")
}

enum Verdict {
  PASS
  FAIL
  INCONCLUSIVE
}

// ─────────────────────────────────────────────────────────────────────────────
// OPS (Jobs)
// ─────────────────────────────────────────────────────────────────────────────

model OpsJob {
  id            String      @id @default(cuid())
  userId        String      @map("user_id")
  nodeId        String?     @map("node_id")
  type          String
  status        JobStatus   @default(QUEUED)
  progress      Int         @default(0)
  costEstimate  Decimal?    @db.Decimal(18, 8) @map("cost_estimate")
  costActual    Decimal?    @db.Decimal(18, 8) @map("cost_actual")
  priority      Int         @default(0)
  manifest      Json        @default("{}")
  receiptId     String?     @unique @map("receipt_id")
  error         String?
  createdAt     DateTime    @default(now()) @map("created_at")
  startedAt     DateTime?   @map("started_at")
  completedAt   DateTime?   @map("completed_at")

  user          User        @relation(fields: [userId], references: [id])
  node          Node?       @relation(fields: [nodeId], references: [id])
  steps         OpsJobStep[]
  logs          OpsJobLog[]
  receipt       Receipt?    @relation(fields: [receiptId], references: [id])

  @@index([userId, status])
  @@index([nodeId, status])
  @@map("ops_jobs")
}

enum JobStatus {
  QUEUED
  ASSIGNED
  RUNNING
  COMPLETED
  FAILED
  CANCELLED
}

model OpsJobStep {
  id          String        @id @default(cuid())
  jobId       String        @map("job_id")
  index       Int
  name        String
  status      StepStatus    @default(PENDING)
  durationMs  Int?          @map("duration_ms")
  output      String?

  job         OpsJob        @relation(fields: [jobId], references: [id], onDelete: Cascade)

  @@unique([jobId, index])
  @@map("ops_job_steps")
}

enum StepStatus {
  PENDING
  RUNNING
  COMPLETED
  FAILED
  SKIPPED
}

model OpsJobLog {
  id          String   @id @default(cuid())
  jobId       String   @map("job_id")
  timestamp   DateTime @default(now())
  stream      String   @default("stdout") // stdout | stderr
  line        String

  job         OpsJob   @relation(fields: [jobId], references: [id], onDelete: Cascade)

  @@index([jobId, timestamp])
  @@map("ops_job_logs")
}

// ─────────────────────────────────────────────────────────────────────────────
// Verify (Receipts & Disputes)
// ─────────────────────────────────────────────────────────────────────────────

model Receipt {
  id              String          @id @default(cuid())
  receiptHash     String          @unique @map("receipt_hash")
  nodeId          String?         @map("node_id")
  status          ReceiptStatus   @default(PENDING)
  verdict         Verdict?
  canonicalJson   Json            @map("canonical_json")
  createdAt       DateTime        @default(now()) @map("created_at")

  anchors         ReceiptAnchor[]
  bundle          ProofBundle?
  job             OpsJob?
  disputes        Dispute[]

  @@map("receipts")
}

enum ReceiptStatus {
  PENDING
  ANCHORED
  VERIFIED
  DISPUTED
  REVOKED
}

model ReceiptAnchor {
  id          String        @id @default(cuid())
  receiptId   String        @map("receipt_id")
  provider    AnchorProvider
  reference   String        // EAS UID, Rekor UUID, IPFS CID, Solana signature
  anchoredAt  DateTime      @default(now()) @map("anchored_at")
  confirmed   Boolean       @default(false)

  receipt     Receipt       @relation(fields: [receiptId], references: [id], onDelete: Cascade)

  @@unique([receiptId, provider])
  @@map("receipt_anchors")
}

enum AnchorProvider {
  REKOR
  EAS
  IPFS
  SOLANA
}

model ProofBundle {
  id          String   @id @default(cuid())
  receiptId   String   @unique @map("receipt_id")
  bundleHash  String   @unique @map("bundle_hash")
  storageUri  String   @map("storage_uri")
  ipfsCid     String?  @map("ipfs_cid")
  sizeBytes   Int      @map("size_bytes")
  createdAt   DateTime @default(now()) @map("created_at")

  receipt     Receipt  @relation(fields: [receiptId], references: [id])

  @@map("proof_bundles")
}

model Dispute {
  id            String        @id @default(cuid())
  receiptId     String        @map("receipt_id")
  reporterId    String        @map("reporter_id")
  status        DisputeStatus @default(OPENED)
  reason        String
  evidence      Json          @default("[]")
  resolution    String?
  resolvedBy    String?       @map("resolved_by")
  openedAt      DateTime      @default(now()) @map("opened_at")
  resolvedAt    DateTime?     @map("resolved_at")

  receipt       Receipt       @relation(fields: [receiptId], references: [id])
  reporter      User          @relation(fields: [reporterId], references: [id])

  @@map("disputes")
}

enum DisputeStatus {
  OPENED
  INVESTIGATING
  RESOLVED_VALID
  RESOLVED_INVALID
  ESCALATED
}

// ─────────────────────────────────────────────────────────────────────────────
// LIVE (Events)
// ─────────────────────────────────────────────────────────────────────────────

model LiveEvent {
  id            String        @id @default(cuid())
  category      EventCategory
  severity      EventSeverity @default(INFO)
  title         String
  description   String?
  refApp        String?       @map("ref_app")
  refEntityType String?       @map("ref_entity_type")
  refEntityId   String?       @map("ref_entity_id")
  metadata      Json          @default("{}")
  timestamp     DateTime      @default(now())

  @@index([timestamp(sort: Desc)])
  @@index([category, timestamp(sort: Desc)])
  @@map("live_events")
}

enum EventCategory {
  OPS
  VERIFY
  MARKET
  SECURITY
  SYSTEM
}

enum EventSeverity {
  DEBUG
  INFO
  WARNING
  ERROR
  CRITICAL
}
```

---

## 6. Integration points (Kernel / Membrane / Verify / Onchain)

### 6.1 Cyntra Kernel (execution plane)

Backbay OPS should not re-implement scheduling/execution; it should orchestrate and observe.

**Recommended approach**
- Backbay BFF creates `ops_jobs` rows and dispatches work to Kernel (HTTP or CLI-driven adapter).
- Kernel emits receipts/bundle metadata; Backbay BFF ingests via an explicit endpoint (pattern exists in medica BFF `cyntra` module):
  - Ledger ingest: `apps/medica/services/bff/src/modules/cyntra/cyntra.dto.ts` (`LedgerIngestRequest`)
  - Receipt ingest: `apps/medica/services/bff/src/modules/cyntra/cyntra.dto.ts` (`ReceiptIngestRequest`)

This keeps the BFF as the **source of truth for UI state**, while the Kernel remains the **source of truth for execution/proofs**.

### 6.2 Membrane (Web3 bridge)

Backbay BFF should treat Membrane as a trusted internal service for:
- wallet session creation/verification (Cartridge Controller),
- SIWE login (optional),
- publishing proof bundles to IPFS and minting EAS attestations (`POST /publish`),
- Tableland interactions (optional).

Backbay BFF already has a good pattern for wallet-session auth verification:
- `apps/medica/services/bff/src/core/auth.ts` (`verifyWalletSession()` via `GET ${MEMBRANE_URL}/controller/session/:id`).

### 6.3 Verify (client-side verification)

Backbay web should use `@cyntra/verify` for end-user verification, not trust server assertions.

Backend responsibilities:
- Provide canonical receipt JSON + public keys registry + anchor references.
- Optionally cache chain fetch results for speed (still verifiable in the client).

---

## 7. API surface (sketch)

Version everything under `/api/v1`.

**Identity/Auth**
- `GET /api/v1/me`
- `POST /api/v1/auth/wallet/connect` (initiates Membrane controller flow)
- `POST /api/v1/auth/wallet/link` / `POST /api/v1/auth/wallet/unlink`

**Nodes**
- `GET /api/v1/nodes`
- `GET /api/v1/nodes/:id`
- `POST /api/v1/nodes/:id/offers`

**Exchange / Marketplace**
- Implement `docs/specs/openapi/aegis-marketplace.yaml` either:
  - as-is under `/api/market/*` (compat with Kernel routes), or
  - versioned under `/api/v1/market/*` with a gateway shim.

**Ops**
- `GET /api/v1/ops/jobs`
- `POST /api/v1/ops/jobs` (enqueue/dispatch)
- `GET /api/v1/ops/jobs/:id`
- `GET /api/v1/ops/jobs/:id/stream` (SSE logs + state)

**Verify**
- `GET /api/v1/verify/receipts`
- `GET /api/v1/verify/receipts/:id`
- `POST /api/v1/verify/disputes` / `GET /api/v1/verify/disputes`

**Live**
- `GET /api/v1/live/events`
- `GET /api/v1/live/stream` (SSE or WS)

---

## 8. Delivery plan (phased)

Each phase includes deliverables, success criteria, dependencies, and estimated effort complexity (S/M/L/XL).

---

### Phase 0 — Scaffold (Complexity: M)

**Deliverables**
- `apps/backbay/services/bff/` scaffolded from Medica BFF skeleton
- Supabase JWT verification, Prisma connection, health/docs endpoints
- `packages/backbay-contract/` and `packages/backbay-api-client/` created
- CI/CD pipeline for the BFF

**Success criteria**
- [ ] `GET /health` returns 200 on deployed staging instance
- [ ] `GET /api/v1/me` returns 401 without token, user object with valid JWT
- [ ] Prisma migrations run successfully against Supabase Postgres
- [ ] TypeScript client can call endpoints with full type safety

**Dependencies**
- Supabase project created (staging + production)
- Membrane dev instance running
- GitHub Actions access to deploy targets

**Risks & mitigations**
| Risk | Mitigation |
|------|------------|
| Auth complexity with multi-provider | Copy proven patterns from Medica BFF |
| Schema drift between contract and BFF | Add CI check to verify type alignment |

---

### Phase 1 — Read-models for UI (Complexity: M)

**Deliverables**
- Identity tables and auth flows (Supabase + wallet)
- LIVE events feed with SSE streaming
- Nodes module with listings and stats
- Verify module (read-only receipts listing)
- Backbay web integration for LIVE and NODES apps

**Success criteria**
- [ ] User can login via Supabase Auth and see their profile
- [ ] User can link a wallet address via Membrane flow
- [ ] LIVE app shows real-time events via SSE (< 500ms latency)
- [ ] NODES app displays node listings with working filters
- [ ] VERIFY app lists receipts with anchor status

**Dependencies**
- Phase 0 complete
- Backbay web app stable (can replace stubs without breaking)

**Risks & mitigations**
| Risk | Mitigation |
|------|------------|
| SSE connection limits at scale | Implement heartbeat + reconnection logic |
| UI regression when removing stubs | Parallel run: stubs fallback if API fails |

---

### Phase 2 — Marketplace substrate (Complexity: L)

**Deliverables**
- Marketplace tables aligned with `aegis-marketplace.yaml`
- Exchange module (listings, leases, venues)
- Market module (Aegis Marketplace API endpoints)
- Derived views for UI convenience
- EXCHANGE app integration

**Success criteria**
- [ ] Node operators can create, update, pause offers
- [ ] Users can browse marketplace listings with search/filter
- [ ] Market API passes contract tests against OpenAPI spec
- [ ] EXCHANGE app fully functional (no stubs)

**Dependencies**
- Phase 1 complete
- `docs/specs/openapi/aegis-marketplace.yaml` finalized

**Risks & mitigations**
| Risk | Mitigation |
|------|------------|
| Marketplace spec changes mid-implementation | Version endpoints, maintain backwards compat |
| Complex derived view refresh | Start with simple queries, add materialization later |

---

### Phase 3 — Ops orchestration (Complexity: L)

**Deliverables**
- OPS jobs tables and state machine
- Job dispatch to Cyntra Kernel
- Real-time job streaming (logs + state)
- Receipt ingest from Kernel
- OPS app integration

**Success criteria**
- [ ] User can submit a job and see it queued
- [ ] Job progress updates stream in real-time (< 1s latency)
- [ ] Job completion creates a receipt record
- [ ] Failed jobs show error details and allow retry
- [ ] OPS app shows job history with drill-down

**Dependencies**
- Phase 2 complete
- Cyntra Kernel HTTP API available
- Webhook endpoint for Kernel callbacks

**Risks & mitigations**
| Risk | Mitigation |
|------|------------|
| Kernel unavailability | Queue jobs locally, retry with backoff |
| Log volume overwhelming DB | Partition logs table, add retention policy |
| Job timeout handling | Implement watchdog with configurable timeouts |

---

### Phase 4 — Web3 anchoring + trust tiers (Complexity: L)

**Deliverables**
- IPFS publishing via Membrane
- EAS attestation minting
- Attestation status worker
- Disputes module
- Trust tier calculation
- Client-side verification in VERIFY app

**Success criteria**
- [ ] Receipt bundles publish to IPFS (CID stored)
- [ ] EAS attestations mint successfully (UID stored)
- [ ] Client can verify receipts without server trust
- [ ] Users can open disputes on receipts
- [ ] Node trust tiers display in UI and affect marketplace ranking

**Dependencies**
- Phase 3 complete
- Membrane `POST /publish` and EAS endpoints stable
- `@cyntra/verify` and `@cyntra/verify-react` packages ready

**Risks & mitigations**
| Risk | Mitigation |
|------|------------|
| IPFS pinning reliability | Use multiple pinning services, verify availability |
| EAS gas costs | Batch attestations, use L2 where possible |
| Verification UX complexity | Progressive disclosure: simple badge → full details |

---

### Phase 5 — Onchain optionality (Complexity: XL)

**Deliverables**
- Vault module (credits, deposits, withdrawals)
- Collateral management for node operators
- Portfolio module (positions, PnL, exposure)
- Dojo integration for verified asset consumption
- Solana settlement (optional)

**Success criteria**
- [ ] Users can deposit credits and track balance
- [ ] Node operators can stake collateral
- [ ] Portfolio shows accurate PnL calculations
- [ ] Verified assets can be consumed by Dojo worlds
- [ ] (Optional) Solana settlement executes successfully

**Dependencies**
- Phase 4 complete
- `packages/bb-dojo/` Dojo bindings ready
- Solana program deployed (if settlement enabled)
- Legal/compliance review for payment flows

**Risks & mitigations**
| Risk | Mitigation |
|------|------------|
| Payment flow complexity | Start with credits-only, add fiat later |
| Dojo integration instability | Feature flag, graceful degradation |
| Solana congestion | Implement retry logic, consider priority fees |

---

### Phase summary

| Phase | Complexity | Key Deliverable | Primary Risk |
|-------|------------|-----------------|--------------|
| 0 | M | BFF scaffold + CI/CD | Auth complexity |
| 1 | M | Read-models + LIVE streaming | SSE scale |
| 2 | L | Marketplace substrate | Spec changes |
| 3 | L | Ops orchestration | Kernel availability |
| 4 | L | Web3 anchoring | IPFS/EAS reliability |
| 5 | XL | Onchain settlement | Payment compliance |

---

## 9. Open questions (need decisions)

1) **RLS strategy:** use Supabase RLS + PostgREST for some surfaces, or keep BFF as the only DB writer/reader using service role and enforce auth in code? (Medica BFF currently implies “auth in code, DB via Prisma”.)

2) **Identity unification:** do we allow wallet-only identities without Supabase Auth, or always bind wallet sessions to a Supabase user row?

3) **Marketplace backing:** do we treat Supabase as the durable offchain marketplace indefinitely, or as a staging layer until Solana settlement is production-ready?

4) **Streaming:** prefer Supabase Realtime subscriptions or BFF-managed SSE/WS for OPS/LIVE?

---

## 10. Security considerations

### 10.1 Authentication & authorization

**Auth flows**
- Supabase JWT as primary auth (copy JWKS verification from `apps/medica/services/bff/src/core/auth.ts`)
- Wallet session tokens validated via Membrane (`GET /controller/session/:id`)
- Guest identity cookies for anonymous "boot" experience (optional)

**Authorization model**
- Role-based: `user`, `node_operator`, `verifier`, `admin`
- Resource-based: users can only access their own jobs, receipts, disputes
- Node operators can manage their own nodes and offers
- Verifiers can submit attestations on any receipt

**Token handling**
- JWTs verified server-side on every request (no client-side trust)
- Wallet session tokens are short-lived; refresh via Membrane
- Sensitive operations require re-authentication (wallet sign for withdrawals)

### 10.2 Secrets management

| Secret | Storage | Notes |
|--------|---------|-------|
| `SUPABASE_SERVICE_ROLE_KEY` | Environment variable | Never expose to client |
| `DATABASE_URL` | Environment variable | Connection pooling via Supabase |
| `MEMBRANE_URL` + `MEMBRANE_API_KEY` | Environment variable | Internal service auth |
| Wallet private keys | Never on BFF | Signing happens client-side or in Membrane |

### 10.3 Input validation & sanitization

- All request bodies validated via Elysia schemas (Zod-like)
- SQL injection prevention via Prisma parameterized queries
- XSS prevention: never render user content as HTML on server
- Rate limiting: per-user and per-IP limits on sensitive endpoints

### 10.4 API security

- CORS: restrict to known origins (`backbay.industries`, `localhost:3000`)
- HTTPS only in production
- Request size limits (1MB default, 10MB for bundle metadata)
- Webhook signatures for Kernel callbacks

---

## 11. Observability

### 11.1 Logging

**Structured logging** (JSON format for aggregation):
```typescript
// src/core/logger.ts
import { pino } from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level: (label) => ({ level: label }),
  },
});
```

**Log levels by context:**
- `error`: Unhandled exceptions, DB connection failures, auth failures
- `warn`: Rate limiting triggered, validation failures, retries
- `info`: Request/response lifecycle, job state transitions
- `debug`: Query details, cache hits/misses (dev only)

**Correlation IDs:**
- Generate `x-request-id` for every request
- Propagate to Kernel/Membrane calls for distributed tracing

### 11.2 Metrics

Expose `/metrics` (Prometheus format) with:

| Metric | Type | Description |
|--------|------|-------------|
| `http_requests_total` | Counter | Total requests by method, path, status |
| `http_request_duration_seconds` | Histogram | Request latency |
| `db_query_duration_seconds` | Histogram | Prisma query latency |
| `jobs_total` | Counter | Jobs by status (queued, running, completed, failed) |
| `receipts_total` | Counter | Receipts by status and verification state |
| `ws_connections_active` | Gauge | Active WebSocket/SSE connections |

### 11.3 Tracing

- Use OpenTelemetry SDK for distributed tracing
- Propagate trace context to Kernel and Membrane
- Sample 10% of requests in production, 100% in staging

### 11.4 Alerting (recommended thresholds)

| Alert | Condition |
|-------|-----------|
| High error rate | `http_requests_total{status=~"5.."}` > 1% of traffic |
| Slow requests | p95 latency > 2s |
| Job queue backlog | `jobs_total{status="queued"}` > 100 for 5m |
| DB connection exhaustion | Pool utilization > 80% |

---

## 12. Testing strategy

### 12.1 Test pyramid

```
          ╱╲
         ╱  ╲      E2E (5%)
        ╱────╲     Cypress: critical flows
       ╱      ╲
      ╱        ╲   Integration (25%)
     ╱──────────╲  Supertest: API contracts, auth flows
    ╱            ╲
   ╱              ╲ Unit (70%)
  ╱────────────────╲ Vitest: business logic, validators, utils
```

### 12.2 Unit tests

**Location:** `apps/backbay/services/bff/src/**/*.test.ts`

**Coverage targets:**
- Business logic in `modules/*/` services: 90%+
- DTOs and validators: 100%
- Utils: 100%

**Patterns:**
```typescript
// modules/verify/verify.service.test.ts
describe('VerifyService', () => {
  describe('computeReceiptHash', () => {
    it('produces deterministic hash from canonical JSON', () => { ... });
    it('rejects malformed receipt', () => { ... });
  });
});
```

### 12.3 Integration tests

**Location:** `apps/backbay/services/bff/tests/integration/`

**Scope:**
- API endpoint contracts (request/response shapes)
- Auth flows (JWT, wallet sessions, guest tokens)
- Database operations (CRUD, transactions, constraints)

**Setup:**
- Use Supabase local dev stack (`supabase start`)
- Seed test data via Prisma
- Mock Membrane/Kernel for isolation

### 12.4 E2E tests

**Location:** `apps/backbay/client/web/cypress/`

**Critical flows:**
- Boot → Login → Dashboard
- Submit job → Track progress → View receipt
- Link wallet → Verify receipt client-side
- Open dispute → Resolution flow

### 12.5 Contract tests

- `packages/backbay-contract/` types must stay in sync with BFF
- CI check: generate types from Elysia app, diff against contract package

---

## 13. Error handling

### 13.1 Error taxonomy

| Category | HTTP Status | Code Prefix | Example |
|----------|-------------|-------------|---------|
| Validation | 400 | `VAL_*` | `VAL_INVALID_RECEIPT_HASH` |
| Authentication | 401 | `AUTH_*` | `AUTH_TOKEN_EXPIRED` |
| Authorization | 403 | `AUTHZ_*` | `AUTHZ_NOT_OWNER` |
| Not Found | 404 | `NOT_FOUND_*` | `NOT_FOUND_JOB` |
| Conflict | 409 | `CONFLICT_*` | `CONFLICT_DUPLICATE_OFFER` |
| Rate Limited | 429 | `RATE_*` | `RATE_LIMIT_EXCEEDED` |
| Internal | 500 | `INTERNAL_*` | `INTERNAL_DB_ERROR` |
| Upstream | 502 | `UPSTREAM_*` | `UPSTREAM_KERNEL_UNAVAILABLE` |

### 13.2 Error response format

```typescript
interface ErrorResponse {
  error: {
    code: string;           // Machine-readable code
    message: string;        // Human-readable message
    details?: unknown;      // Additional context (validation errors, etc.)
    requestId: string;      // For support/debugging
  };
}
```

### 13.3 Error handling patterns

```typescript
// src/core/errors.ts
export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number = 500,
    public details?: unknown
  ) {
    super(message);
  }
}

// Usage in routes
throw new AppError('NOT_FOUND_JOB', `Job ${id} not found`, 404);
```

---

## 14. Deployment & infrastructure

### 14.1 Environments

| Environment | Purpose | Supabase | Kernel | Membrane |
|-------------|---------|----------|--------|----------|
| `local` | Development | Local stack | Local/mock | Local |
| `staging` | Integration testing | Staging project | Staging | Staging |
| `production` | Live traffic | Prod project | Prod | Prod |

### 14.2 Infrastructure (recommended)

```
┌─────────────────────────────────────────────────────────────────────┐
│  Cloudflare (CDN + WAF + DDoS protection)                           │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────────┐
│  Railway / Fly.io / Render (BFF hosting)                            │
│   - Auto-scaling (2-10 instances)                                   │
│   - Health checks on /health                                        │
│   - Zero-downtime deploys                                           │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │                           │                           │
    ▼                           ▼                           ▼
┌─────────────┐         ┌─────────────┐         ┌─────────────────────┐
│ Supabase    │         │ Membrane    │         │ Cyntra Kernel       │
│ (managed)   │         │ (co-locate) │         │ (internal network)  │
└─────────────┘         └─────────────┘         └─────────────────────┘
```

### 14.3 CI/CD pipeline

```yaml
# .github/workflows/backbay-bff.yml
name: Backbay BFF

on:
  push:
    paths:
      - 'apps/backbay/services/bff/**'
      - 'packages/backbay-contract/**'

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: supabase/postgres:15
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install
      - run: bun run test
      - run: bun run typecheck

  deploy-staging:
    needs: test
    if: github.ref == 'refs/heads/main'
    # ... deploy to staging

  deploy-production:
    needs: deploy-staging
    if: github.ref == 'refs/heads/main'
    environment: production
    # ... deploy to production with approval
```

### 14.4 Database migrations

- Prisma migrations stored in `apps/backbay/services/bff/prisma/migrations/`
- Run migrations before deploy: `bunx prisma migrate deploy`
- Rollback strategy: write reverse migrations, never `migrate reset` in production

---

## 15. Developer experience

### 15.1 Local development setup

```bash
# 1. Start Supabase local stack
cd apps/backbay/services/bff
supabase start

# 2. Apply migrations
bunx prisma migrate dev

# 3. Seed test data (optional)
bunx prisma db seed

# 4. Start BFF in dev mode
bun run dev

# 5. Start Backbay web (separate terminal)
cd apps/backbay/client/web
bun run dev
```

### 15.2 Environment variables

```bash
# apps/backbay/services/bff/.env.local
DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres"
SUPABASE_URL="http://localhost:54321"
SUPABASE_ANON_KEY="<from supabase start output>"
SUPABASE_SERVICE_ROLE_KEY="<from supabase start output>"
MEMBRANE_URL="http://localhost:3001"
KERNEL_URL="http://localhost:8080"
LOG_LEVEL="debug"
```

### 15.3 Code generation

```bash
# Generate Prisma client after schema changes
bunx prisma generate

# Generate Eden Treaty client for web app
cd packages/backbay-api-client
bun run generate  # Exports types from BFF app
```

### 15.4 Useful scripts

```json
// apps/backbay/services/bff/package.json
{
  "scripts": {
    "dev": "bun --watch src/server.ts",
    "build": "bun build src/server.ts --outdir dist",
    "start": "bun dist/server.js",
    "test": "bun test",
    "typecheck": "tsc --noEmit",
    "lint": "eslint src/",
    "db:migrate": "prisma migrate dev",
    "db:seed": "prisma db seed",
    "db:studio": "prisma studio"
  }
}
```

---

## 16. Implementation checklist (complete)

This section provides a comprehensive checklist organized by delivery phase (see §8).

---

### Phase 0 — Scaffold

**Infrastructure setup**
- [ ] Create Supabase project for `backbay-staging` and `backbay-production`
- [ ] Configure connection pooling (PgBouncer mode)
- [ ] Set up Supabase Storage buckets: `receipts`, `bundles`, `avatars`
- [ ] Document RLS strategy decision in `apps/backbay/services/bff/README.md`
- [ ] Stand up Membrane dev instance and configure `MEMBRANE_URL`
- [ ] Set up CI/CD pipeline (GitHub Actions)

**Repo scaffolding**
- [ ] Create `apps/backbay/services/bff/` by copying `apps/medica/services/bff/`
- [ ] Remove Medica-specific modules (agent_ui, etc.)
- [ ] Update package.json with backbay-specific metadata
- [ ] Create initial Prisma schema with `users` and `user_identities` tables
- [ ] Create `packages/backbay-contract/` (shared types)
- [ ] Create `packages/backbay-api-client/` (Eden Treaty client)

**Core infrastructure code**
- [ ] Port `src/core/auth.ts` (Supabase JWT + wallet session verification)
- [ ] Port `src/core/db.ts` (Prisma client singleton)
- [ ] Port `src/core/identity.ts` (guest identity cookies)
- [ ] Create `src/core/errors.ts` (AppError class, error taxonomy)
- [ ] Create `src/core/logger.ts` (structured logging with pino)
- [ ] Set up request ID middleware for correlation

**Basic endpoints**
- [ ] `GET /health` — liveness check
- [ ] `GET /ready` — readiness check (DB connection, Membrane reachable)
- [ ] `GET /docs` — OpenAPI/Swagger UI
- [ ] `GET /api/v1/me` — current user profile

**Testing foundation**
- [ ] Set up Vitest for unit tests
- [ ] Set up Supertest for integration tests
- [ ] Create test utilities (mock auth, test DB setup)
- [ ] Add pre-commit hooks (lint, typecheck)

---

### Phase 1 — Read-models for UI

**Database: Identity tables**
- [ ] `users` table (id, supabase_id, username, avatar_url, tier, created_at)
- [ ] `user_identities` table (user_id, chain, address, verified_at, proof)
- [ ] Indexes on frequently queried columns

**Database: LIVE events**
- [ ] `live_events` table (see §5.6)
- [ ] Index on (timestamp DESC, category)
- [ ] Retention policy: archive events older than 30 days

**Database: Nodes**
- [ ] `nodes` table (see §5.2)
- [ ] `node_offers` table
- [ ] `node_heartbeats` table (for uptime calculation)

**Database: Receipts (read-only)**
- [ ] `receipts` table (see §5.5)
- [ ] `receipt_anchors` table
- [ ] `proof_bundles` table (metadata only, not content)

**Auth module**
- [ ] `POST /api/v1/auth/wallet/connect` — initiate Membrane controller flow
- [ ] `POST /api/v1/auth/wallet/verify` — verify wallet session
- [ ] `POST /api/v1/auth/wallet/link` — link wallet to existing user
- [ ] `POST /api/v1/auth/wallet/unlink` — unlink wallet from user
- [ ] Unit tests for all auth flows

**LIVE module**
- [ ] `GET /api/v1/live/events` — paginated event list with filters
- [ ] `GET /api/v1/live/stream` — SSE endpoint for real-time events
- [ ] Event publishing utility for internal use
- [ ] Integration tests for event streaming

**Nodes module**
- [ ] `GET /api/v1/nodes` — list nodes with filtering (type, status, tier)
- [ ] `GET /api/v1/nodes/:id` — single node details
- [ ] `GET /api/v1/nodes/:id/offers` — node's active offers
- [ ] `GET /api/v1/nodes/:id/stats` — uptime and performance stats
- [ ] Integration tests for node queries

**Verify module (read-only)**
- [ ] `GET /api/v1/verify/receipts` — list receipts with filters
- [ ] `GET /api/v1/verify/receipts/:id` — single receipt with anchors
- [ ] `GET /api/v1/verify/receipts/:id/bundle` — redirect to bundle storage
- [ ] Integration tests for receipt queries

**Backbay web integration**
- [ ] Create API client wrapper in `apps/backbay/client/web/src/lib/api.ts`
- [ ] Replace `eventStore` mock data with API-backed queries
- [ ] Replace nodes mock data in relevant components
- [ ] Add loading states and error handling
- [ ] Add optimistic updates where appropriate

---

### Phase 2 — Marketplace substrate

**Database: Marketplace tables**
- [ ] `market_offers` table (aligned with aegis-marketplace.yaml)
- [ ] `market_tasks` table
- [ ] `market_attestations` table
- [ ] `market_incidents` table
- [ ] Foreign key relationships and constraints
- [ ] Indexes for common query patterns

**Database: Exchange views (derived)**
- [ ] `exchange_listings` materialized view
- [ ] `exchange_leases` materialized view
- [ ] `exchange_venues` materialized view
- [ ] Refresh strategy (trigger-based or scheduled)

**Exchange module**
- [ ] `GET /api/v1/exchange/listings` — browse listings
- [ ] `GET /api/v1/exchange/listings/:id` — listing details
- [ ] `POST /api/v1/exchange/listings` — create listing (node operators)
- [ ] `PATCH /api/v1/exchange/listings/:id` — update listing
- [ ] `DELETE /api/v1/exchange/listings/:id` — remove listing

**Market module (Aegis Marketplace API)**
- [ ] Implement `/api/market/offers` endpoints per `aegis-marketplace.yaml`
- [ ] Implement `/api/market/tasks` endpoints
- [ ] Implement `/api/market/attestations` endpoints
- [ ] Implement `/api/market/incidents` endpoints
- [ ] OpenAPI validation middleware
- [ ] Contract tests against `aegis-marketplace.yaml`

**Nodes module extensions**
- [ ] `POST /api/v1/nodes/:id/offers` — create offer
- [ ] `PATCH /api/v1/nodes/:id/offers/:offerId` — update offer
- [ ] `DELETE /api/v1/nodes/:id/offers/:offerId` — remove offer

**Event integration**
- [ ] Publish LIVE events on offer created/updated/removed
- [ ] Publish LIVE events on task state transitions
- [ ] Publish LIVE events on listing changes

**Backbay web integration**
- [ ] Wire EXCHANGE app to `/api/v1/exchange/*` endpoints
- [ ] Implement listing creation flow for node operators
- [ ] Add search and filtering UI

---

### Phase 3 — Ops orchestration

**Database: OPS tables**
- [ ] `ops_jobs` table (see §5.4)
- [ ] `ops_job_steps` table
- [ ] `ops_job_logs` table (with partitioning for scale)
- [ ] Indexes on (user_id, status), (node_id, status)

**OPS module**
- [ ] `GET /api/v1/ops/jobs` — list user's jobs with filters
- [ ] `POST /api/v1/ops/jobs` — enqueue new job
- [ ] `GET /api/v1/ops/jobs/:id` — job details with steps
- [ ] `GET /api/v1/ops/jobs/:id/logs` — paginated logs
- [ ] `GET /api/v1/ops/jobs/:id/stream` — SSE for real-time logs/state
- [ ] `POST /api/v1/ops/jobs/:id/cancel` — cancel running job

**Kernel integration**
- [ ] Adapter to dispatch jobs to Cyntra Kernel
- [ ] Webhook endpoint for Kernel callbacks (state updates)
- [ ] Receipt ingest endpoint (copy from Medica BFF)
- [ ] Retry logic for transient Kernel failures

**Job orchestration**
- [ ] Job state machine (queued → assigned → running → completed/failed)
- [ ] Job timeout handling
- [ ] Cost estimation before dispatch
- [ ] Priority queue implementation

**Event integration**
- [ ] Publish LIVE events on job state transitions
- [ ] Publish LIVE events on step completions
- [ ] Publish LIVE events on job failures

**Backbay web integration**
- [ ] Wire OPS app to `/api/v1/ops/*` endpoints
- [ ] Real-time job progress with SSE
- [ ] Log streaming UI
- [ ] Job cancellation UI

---

### Phase 4 — Web3 anchoring + trust tiers

**Membrane integration**
- [ ] `POST /api/v1/verify/publish` — publish bundle to IPFS via Membrane
- [ ] `POST /api/v1/verify/attest` — mint EAS attestation via Membrane
- [ ] Store IPFS CID and EAS UID on receipt records
- [ ] Retry logic for IPFS/EAS failures

**Verify module extensions**
- [ ] `GET /api/v1/verify/receipts/:id/anchors` — list all anchors
- [ ] `POST /api/v1/verify/receipts/:id/verify` — server-side verification
- [ ] `GET /api/v1/verify/keys` — public keys registry for client verification

**Attestation worker**
- [ ] Background job to refresh attestation status
- [ ] Poll EAS for attestation confirmations
- [ ] Update `receipt_anchors` with confirmed status
- [ ] Alert on attestation failures

**Disputes module**
- [ ] `POST /api/v1/verify/disputes` — open dispute
- [ ] `GET /api/v1/verify/disputes` — list disputes (filtered by status)
- [ ] `GET /api/v1/verify/disputes/:id` — dispute details
- [ ] `POST /api/v1/verify/disputes/:id/resolve` — admin resolution
- [ ] Dispute state machine (opened → investigating → resolved)

**Trust tiers**
- [ ] `GET /api/v1/nodes/:id/trust` — compute trust tier
- [ ] Trust tier calculation based on uptime, attestations, disputes
- [ ] Node tier update triggers
- [ ] Tier display in node listings

**Backbay web integration**
- [ ] Integrate `@cyntra/verify` for client-side verification
- [ ] Integrate `@cyntra/verify-react` UI components
- [ ] Receipt verification flow in VERIFY app
- [ ] Dispute submission UI
- [ ] Trust tier badges in node cards

---

### Phase 5 — Onchain optionality

**Dojo integration**
- [ ] Adapter for Dojo world state queries
- [ ] Sync verified assets to Dojo worlds
- [ ] Event bridge: Dojo → LIVE events
- [ ] Documentation in `packages/bb-dojo/`

**Solana settlement**
- [ ] Escrow account management via `infra/solana/`
- [ ] Settlement transaction submission
- [ ] Transaction confirmation tracking
- [ ] Refund/dispute resolution on-chain

**Vault module**
- [ ] `GET /api/v1/vault/balance` — user's credit balance
- [ ] `POST /api/v1/vault/deposit` — initiate deposit (fiat or crypto)
- [ ] `POST /api/v1/vault/withdraw` — initiate withdrawal
- [ ] `GET /api/v1/vault/transactions` — transaction history

**Collateral management**
- [ ] Collateral locking for node operators
- [ ] Slashing on verified policy violations
- [ ] Collateral release on clean exit

**Portfolio module**
- [ ] `GET /api/v1/portfolio/positions` — current positions
- [ ] `GET /api/v1/portfolio/pnl` — profit/loss calculations
- [ ] `GET /api/v1/portfolio/exposure` — risk exposure summary
- [ ] Historical performance charts data

**Backbay web integration**
- [ ] VAULT app connected to vault endpoints
- [ ] Deposit/withdrawal flows
- [ ] PORTFOLIO app with positions and PnL
- [ ] PLAY app integration with Dojo worlds

---

### Cross-cutting (all phases)

**Documentation**
- [ ] API reference documentation (auto-generated from Elysia)
- [ ] Architecture decision records (ADRs) for key decisions
- [ ] Runbook for common operations
- [ ] Incident response playbook

**Security hardening**
- [ ] Security audit of auth flows
- [ ] Penetration testing
- [ ] Dependency vulnerability scanning (Snyk/Dependabot)
- [ ] Rate limiting tuned per endpoint

**Performance**
- [ ] Database query optimization (EXPLAIN ANALYZE)
- [ ] Connection pooling configuration
- [ ] Response caching where appropriate
- [ ] Load testing (target: 1000 RPS)

**Observability**
- [ ] Prometheus metrics endpoint
- [ ] Grafana dashboards for key metrics
- [ ] Alerting rules configured
- [ ] Log aggregation (Loki or similar)

---

## 17. Migration strategy

### 17.1 Data migration from stubs

Current Backbay web uses stub data in `src/state/*`. Migration approach:

1. **Export stub data** — snapshot current mock entities
2. **Transform to schema** — map to Prisma schema shapes
3. **Seed staging** — load transformed data
4. **Validate** — ensure UI renders correctly
5. **Clear stubs** — remove mock data, rely on API

### 17.2 Zero-downtime migrations

For schema changes in production:

1. **Expand** — add new columns/tables (nullable or with defaults)
2. **Migrate** — backfill data in batches
3. **Contract** — update app to use new schema
4. **Cleanup** — remove old columns/tables in future migration

### 17.3 Rollback procedures

- Keep last 5 migration checksums for quick rollback
- Test rollback in staging before production deploys
- Document manual rollback steps for each migration
