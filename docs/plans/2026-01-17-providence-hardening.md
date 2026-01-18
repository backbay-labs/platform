# Providence Hardening Plan

**Date:** 2026-01-17
**Status:** Complete

## Overview

Address security, persistence, and operational gaps identified in Providence MVP.

## Phase 1: Security Foundation

### 1.1 Authentication Enforcement
- [ ] Create `requireIdentity()` helper in `providence.routes.ts`
- [ ] Replace all `identity?.userId ?? "user-demo"` with `requireIdentity(identity)`
- [ ] Add proper error responses for unauthenticated requests

### 1.2 Ed25519 Signature Verification
- [ ] Create `providence.crypto.ts` with `verifyReceipt()` function
- [ ] Port canonical JSON and hash functions from Aegis CLI
- [ ] Integrate verification into `createListing()` - reject invalid signatures
- [ ] Add public key lookup for registered nodes

### 1.3 Artifact Path Security
- [ ] Add `validateAndSanitizePath()` function
- [ ] Use `path.resolve()` to prevent directory traversal
- [ ] Add unit tests for path traversal attempts

## Phase 2: Persistence Layer

### 2.1 Prisma Integration for Listings & Nodes
- [ ] Verify Prisma schema matches current DTO types
- [ ] Run `prisma migrate dev` to create tables
- [ ] Replace `listings` Map with Prisma queries in `createListing()`
- [ ] Replace `nodes` Map with Prisma queries in `registerNode()`
- [ ] Update `listListings()` to query database
- [ ] Update `listNodes()` to query database
- [ ] Update `getListing()` and `getNode()` to query database
- [ ] Update `updateListing()` and `updateNode()` to use Prisma
- [ ] Remove stub data arrays
- [ ] Add database seeding script for demo data

### 2.2 Receipt & Merkle Tree Persistence
- [ ] Add `ProvidenceReceipt` model to Prisma if not present
- [ ] Update `ReceiptRepository.addReceipt()` to persist to database
- [ ] Update `getReceiptWithProof()` to query database
- [ ] Add `rebuildMerkleTree()` function for server startup
- [ ] Update `getMerkleRoot()` to use persisted state

### 2.3 Artifact Metadata Persistence
- [ ] Add `ProvidenceArtifact` model to Prisma if not present
- [ ] Replace `artifactMetadataCache` Map with Prisma queries
- [ ] Update all artifact service methods to use database

## Phase 3: Operations

### 3.1 Artifact Cleanup Job
- [ ] Create `providence.cleanup.ts` module
- [ ] Implement `cleanupExpiredArtifacts()` function
- [ ] Add cleanup endpoint or integrate with scheduler
- [ ] Delete orphaned files from disk

### 3.2 Rate Limiting
- [ ] Add `elysia-rate-limit` dependency
- [ ] Configure rate limits for Providence routes
- [ ] Add stricter limits for write operations

### 3.3 Test Coverage
- [ ] Create `providence.service.test.ts`
  - [ ] Test receipt signature verification
  - [ ] Test listing CRUD with auth
  - [ ] Test node registration with auth
- [ ] Create `providence.routes.test.ts`
  - [ ] Test auth enforcement (401 for missing identity)
  - [ ] Test Merkle proof endpoints
  - [ ] Test artifact upload/download flow
- [ ] Create `providence.security.test.ts`
  - [ ] Test path traversal prevention
  - [ ] Test invalid signature rejection

## Verification

After each phase:
1. Run existing tests: `bun test`
2. Run type check: `bun run typecheck`
3. Manual E2E test: `aegis init && aegis register && aegis publish`

## Files to Modify

### Phase 1
- `apps/backbay/services/bff/src/modules/providence/providence.routes.ts`
- `apps/backbay/services/bff/src/modules/providence/providence.service.ts`
- `apps/backbay/services/bff/src/modules/providence/providence.artifacts.ts`
- NEW: `apps/backbay/services/bff/src/modules/providence/providence.crypto.ts`

### Phase 2
- `apps/backbay/services/bff/prisma/schema.prisma`
- `apps/backbay/services/bff/src/modules/providence/providence.service.ts`
- `apps/backbay/services/bff/src/modules/providence/providence.receipts.ts`
- `apps/backbay/services/bff/src/modules/providence/providence.artifacts.ts`

### Phase 3
- NEW: `apps/backbay/services/bff/src/modules/providence/providence.cleanup.ts`
- `apps/backbay/services/bff/src/modules/providence/providence.routes.ts`
- NEW: `apps/backbay/services/bff/src/modules/providence/__tests__/`
