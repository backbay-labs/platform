# BAIA Phase 0: Foundation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add cryptographic provenance to sigils using existing BayChat identity and Membrane canonical hashing infrastructure.

**Architecture:** Extend the existing `Sigil` interface with a `provenance` field. Hook into `useSigilGenerator` to sign sigils on creation. Use BayChat's Ed25519 identity for signing and Membrane's RFC 8785 canonicalization for deterministic hashing.

**Tech Stack:** TypeScript, React hooks, @noble/ed25519 (via baychat-core), viem (via membrane), vitest for testing.

---

## Overview

Phase 0 establishes the cryptographic foundation for all future Baia features:
1. Extend Sigil types with provenance schema
2. Create sigil canonicalization function
3. Integrate BayChat identity for signing
4. Add provenance to sigil generation flow
5. Create verification utilities

## Dependencies

Ensure these packages are available:
- `@backbay/baychat-core` → identity, signing
- `packages/membrane` → canonical hashing

---

## Task 1: Extend Sigil Types with Provenance Schema

**Files:**
- Modify: `apps/backbay/client/web/src/lib/sigil/types.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/__tests__/types.test.ts`

**Step 1: Write the failing test**

Create test file at `apps/backbay/client/web/src/lib/sigil/__tests__/types.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import type { Sigil, SigilProvenance, SigilAttestation } from '../types';

describe('Sigil Provenance Types', () => {
  it('should allow sigil without provenance (backwards compatible)', () => {
    const sigil: Sigil = {
      id: 'test-123',
      seed: 'abcd1234abcd1234',
      intention: 'test intention',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
      geometry: {
        paths: [],
        nodes: [],
        bounds: { width: 512, height: 512, center: { x: 256, y: 256 } },
        baseRadius: 200,
      },
      traits: {
        symmetry: 'bilateral',
        glyphCount: 4,
        nodeCount: 8,
        hasInnerCircle: true,
        hasOuterRing: false,
        hasRunicMarks: false,
        hasConcentric: false,
      },
      rarity: 'common',
      createdAt: new Date(),
    };

    expect(sigil.provenance).toBeUndefined();
  });

  it('should accept sigil with provenance', () => {
    const provenance: SigilProvenance = {
      creator_pubkey: 'abc123def456',
      signature: 'sig123',
      content_hash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      epoch_id: 'void-bloom-2026-q1',
      epoch_state_hash: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      created_at: Date.now(),
    };

    const sigil: Sigil = {
      id: 'test-123',
      seed: 'abcd1234abcd1234',
      intention: 'test intention',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
      geometry: {
        paths: [],
        nodes: [],
        bounds: { width: 512, height: 512, center: { x: 256, y: 256 } },
        baseRadius: 200,
      },
      traits: {
        symmetry: 'bilateral',
        glyphCount: 4,
        nodeCount: 8,
        hasInnerCircle: true,
        hasOuterRing: false,
        hasRunicMarks: false,
        hasConcentric: false,
      },
      rarity: 'common',
      createdAt: new Date(),
      provenance,
    };

    expect(sigil.provenance?.creator_pubkey).toBe('abc123def456');
  });

  it('should accept sigil with attestation', () => {
    const attestation: SigilAttestation = {
      uid: 'eas-uid-123',
      chain_id: 8453, // Base
      ipfs_cid: 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
    };

    const sigil: Sigil = {
      id: 'test-123',
      seed: 'abcd1234abcd1234',
      intention: 'test intention',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
      geometry: {
        paths: [],
        nodes: [],
        bounds: { width: 512, height: 512, center: { x: 256, y: 256 } },
        baseRadius: 200,
      },
      traits: {
        symmetry: 'bilateral',
        glyphCount: 4,
        nodeCount: 8,
        hasInnerCircle: true,
        hasOuterRing: false,
        hasRunicMarks: false,
        hasConcentric: false,
      },
      rarity: 'common',
      createdAt: new Date(),
      attestation,
    };

    expect(sigil.attestation?.chain_id).toBe(8453);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/__tests__/types.test.ts`
Expected: FAIL - `SigilProvenance` and `SigilAttestation` types not found

**Step 3: Add provenance types to types.ts**

Add to `apps/backbay/client/web/src/lib/sigil/types.ts` after line 88:

```typescript
/**
 * Cryptographic provenance for signed sigils
 */
export interface SigilProvenance {
  /** Ed25519 public key of creator (hex) */
  creator_pubkey: string;
  /** Ed25519 signature over content hash (hex) */
  signature: string;
  /** Keccak256 hash of canonical sigil data (0x-prefixed) */
  content_hash: `0x${string}`;
  /** Epoch ID at creation time */
  epoch_id: string;
  /** Hash of epoch state at creation */
  epoch_state_hash: `0x${string}`;
  /** Creation timestamp (ms) */
  created_at: number;
  /** Parent sigil ID if forked */
  parent_id?: string;
}

/**
 * On-chain attestation metadata (after crystallization)
 */
export interface SigilAttestation {
  /** EAS attestation UID */
  uid: string;
  /** Chain ID where attested (8453 = Base) */
  chain_id: number;
  /** IPFS CID of stored sigil data */
  ipfs_cid?: string;
  /** Attestation timestamp */
  attested_at?: number;
}
```

**Step 4: Add optional fields to Sigil interface**

Modify the `Sigil` interface in `types.ts` to add after line 87 (`createdAt: Date;`):

```typescript
  /** Cryptographic provenance (if signed) */
  provenance?: SigilProvenance;
  /** On-chain attestation (if crystallized) */
  attestation?: SigilAttestation;
```

**Step 5: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/__tests__/types.test.ts`
Expected: PASS (3 tests)

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/types.ts apps/backbay/client/web/src/lib/sigil/__tests__/types.test.ts
git commit -m "feat(baia): add provenance and attestation types to Sigil interface"
```

---

## Task 2: Create Sigil Canonicalization Function

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/canonical.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/__tests__/canonical.test.ts`

**Step 1: Write the failing test**

Create `apps/backbay/client/web/src/lib/sigil/__tests__/canonical.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { canonicalizeSigil, hashSigil } from '../canonical';
import type { Sigil } from '../types';

describe('Sigil Canonicalization', () => {
  const baseSigil: Sigil = {
    id: 'test-123',
    seed: 'abcd1234abcd1234',
    intention: 'manifest abundance',
    style: 'gothic',
    complexity: 5,
    palette: 'gold',
    geometry: {
      paths: [{ id: 'p1', d: 'M0,0 L100,100', type: 'line' }],
      nodes: [{ id: 'n1', position: { x: 0, y: 0 }, radius: 5, type: 'junction' }],
      bounds: { width: 512, height: 512, center: { x: 256, y: 256 } },
      baseRadius: 200,
    },
    traits: {
      symmetry: 'bilateral',
      glyphCount: 4,
      nodeCount: 8,
      hasInnerCircle: true,
      hasOuterRing: false,
      hasRunicMarks: false,
      hasConcentric: false,
    },
    rarity: 'common',
    createdAt: new Date('2026-01-24T12:00:00Z'),
  };

  describe('canonicalizeSigil', () => {
    it('should produce deterministic JSON for same sigil', () => {
      const result1 = canonicalizeSigil(baseSigil);
      const result2 = canonicalizeSigil(baseSigil);
      expect(result1).toBe(result2);
    });

    it('should exclude provenance and attestation fields', () => {
      const sigilWithProvenance: Sigil = {
        ...baseSigil,
        provenance: {
          creator_pubkey: 'abc123',
          signature: 'sig123',
          content_hash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
          epoch_id: 'test',
          epoch_state_hash: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
          created_at: Date.now(),
        },
      };

      const resultWithout = canonicalizeSigil(baseSigil);
      const resultWith = canonicalizeSigil(sigilWithProvenance);
      expect(resultWith).toBe(resultWithout);
    });

    it('should produce sorted keys (RFC 8785)', () => {
      const result = canonicalizeSigil(baseSigil);
      const parsed = JSON.parse(result);
      const keys = Object.keys(parsed);
      const sortedKeys = [...keys].sort();
      expect(keys).toEqual(sortedKeys);
    });

    it('should convert Date to ISO string', () => {
      const result = canonicalizeSigil(baseSigil);
      expect(result).toContain('2026-01-24T12:00:00.000Z');
    });
  });

  describe('hashSigil', () => {
    it('should return 0x-prefixed 64-char hex string', () => {
      const hash = hashSigil(baseSigil);
      expect(hash).toMatch(/^0x[a-f0-9]{64}$/);
    });

    it('should produce same hash for same sigil', () => {
      const hash1 = hashSigil(baseSigil);
      const hash2 = hashSigil(baseSigil);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hash for different intention', () => {
      const modified: Sigil = { ...baseSigil, intention: 'different intention' };
      const hash1 = hashSigil(baseSigil);
      const hash2 = hashSigil(modified);
      expect(hash1).not.toBe(hash2);
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/__tests__/canonical.test.ts`
Expected: FAIL - module `../canonical` not found

**Step 3: Create canonical.ts**

Create `apps/backbay/client/web/src/lib/sigil/canonical.ts`:

```typescript
/**
 * Sigil Canonicalization
 *
 * Produces deterministic JSON for signing/hashing using RFC 8785 (JCS).
 * Uses the same canonicalization as Membrane for consistency.
 */

import { keccak256, toHex } from 'viem';
import type { Sigil } from './types';

/**
 * Fields to include in canonical representation (order matters for readability, not hashing)
 */
const CANONICAL_FIELDS = [
  'seed',
  'intention',
  'style',
  'complexity',
  'palette',
  'geometry',
  'traits',
  'rarity',
  'createdAt',
] as const;

/**
 * Canonicalize a value for deterministic JSON (RFC 8785 JCS)
 */
function canonicalizeValue(value: unknown, path = '$'): string {
  if (value === null) return 'null';
  if (value === undefined) throw new Error(`CCJ: undefined at ${path}`);

  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }

  if (Array.isArray(value)) {
    const items = value.map((v, i) => canonicalizeValue(v, `${path}[${i}]`));
    return `[${items.join(',')}]`;
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const pairs: string[] = [];
    for (const key of keys) {
      const v = record[key];
      if (v === undefined) continue;
      pairs.push(`${JSON.stringify(key)}:${canonicalizeValue(v, `${path}.${key}`)}`);
    }
    return `{${pairs.join(',')}}`;
  }

  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`CCJ: non-finite number at ${path}`);
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';

  throw new Error(`CCJ: unsupported type at ${path}: ${typeof value}`);
}

/**
 * Extract canonical sigil data (excludes provenance, attestation, id)
 */
function extractCanonicalData(sigil: Sigil): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  for (const field of CANONICAL_FIELDS) {
    if (field in sigil) {
      data[field] = sigil[field as keyof Sigil];
    }
  }

  return data;
}

/**
 * Canonicalize a sigil for signing/hashing
 *
 * Produces deterministic JSON using RFC 8785 (JCS).
 * Excludes: id, provenance, attestation (these depend on the content hash)
 *
 * @param sigil - Sigil to canonicalize
 * @returns Canonical JSON string
 */
export function canonicalizeSigil(sigil: Sigil): string {
  const data = extractCanonicalData(sigil);
  return canonicalizeValue(data);
}

/**
 * Compute content hash of a sigil
 *
 * @param sigil - Sigil to hash
 * @returns Keccak256 hash as 0x-prefixed hex string
 */
export function hashSigil(sigil: Sigil): `0x${string}` {
  const canonical = canonicalizeSigil(sigil);
  const bytes = new TextEncoder().encode(canonical);
  return keccak256(toHex(bytes));
}

/**
 * Verify that a hash matches the sigil content
 */
export function verifyHash(sigil: Sigil, expectedHash: string): boolean {
  const actualHash = hashSigil(sigil);
  return actualHash.toLowerCase() === expectedHash.toLowerCase();
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/__tests__/canonical.test.ts`
Expected: PASS (7 tests)

**Step 5: Export from index**

Add to `apps/backbay/client/web/src/lib/sigil/index.ts`:

```typescript
export { canonicalizeSigil, hashSigil, verifyHash } from './canonical';
```

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/canonical.ts apps/backbay/client/web/src/lib/sigil/__tests__/canonical.test.ts apps/backbay/client/web/src/lib/sigil/index.ts
git commit -m "feat(baia): add sigil canonicalization and hashing (RFC 8785)"
```

---

## Task 3: Create Sigil Signing Utilities

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/signing.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/__tests__/signing.test.ts`

**Step 1: Write the failing test**

Create `apps/backbay/client/web/src/lib/sigil/__tests__/signing.test.ts`:

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { signSigil, verifySigilSignature, createSignedSigil } from '../signing';
import { hashSigil } from '../canonical';
import type { Sigil, SigilProvenance } from '../types';

// Mock identity for testing
const mockIdentity = {
  publicKey: '7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  secretKey: 'b83b8e5fe3c3d1b5da3c3e3a3b3a3e3d3c3b3a3e3d3c3b3a3e3d3c3b3a3e3d3c' +
             '7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  fingerprint: '7c852118',
  sigil: { seed: 'test', geometry: { radii: [1] } },
  createdAt: Date.now(),
};

const baseSigil: Sigil = {
  id: 'test-123',
  seed: 'abcd1234abcd1234',
  intention: 'manifest abundance',
  style: 'gothic',
  complexity: 5,
  palette: 'gold',
  geometry: {
    paths: [],
    nodes: [],
    bounds: { width: 512, height: 512, center: { x: 256, y: 256 } },
    baseRadius: 200,
  },
  traits: {
    symmetry: 'bilateral',
    glyphCount: 4,
    nodeCount: 8,
    hasInnerCircle: true,
    hasOuterRing: false,
    hasRunicMarks: false,
    hasConcentric: false,
  },
  rarity: 'common',
  createdAt: new Date('2026-01-24T12:00:00Z'),
};

describe('Sigil Signing', () => {
  describe('signSigil', () => {
    it('should return a hex signature string', async () => {
      const signature = await signSigil(baseSigil, mockIdentity);
      expect(signature).toMatch(/^[a-f0-9]{128}$/); // Ed25519 sig is 64 bytes = 128 hex
    });

    it('should produce same signature for same sigil', async () => {
      const sig1 = await signSigil(baseSigil, mockIdentity);
      const sig2 = await signSigil(baseSigil, mockIdentity);
      expect(sig1).toBe(sig2);
    });
  });

  describe('verifySigilSignature', () => {
    it('should verify valid signature', async () => {
      const signature = await signSigil(baseSigil, mockIdentity);
      const contentHash = hashSigil(baseSigil);

      const provenance: SigilProvenance = {
        creator_pubkey: mockIdentity.publicKey,
        signature,
        content_hash: contentHash,
        epoch_id: 'test-epoch',
        epoch_state_hash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        created_at: Date.now(),
      };

      const sigilWithProvenance: Sigil = { ...baseSigil, provenance };
      const result = await verifySigilSignature(sigilWithProvenance);

      expect(result.valid).toBe(true);
    });

    it('should reject sigil without provenance', async () => {
      const result = await verifySigilSignature(baseSigil);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('no_provenance');
    });

    it('should reject tampered content', async () => {
      const signature = await signSigil(baseSigil, mockIdentity);
      const contentHash = hashSigil(baseSigil);

      const provenance: SigilProvenance = {
        creator_pubkey: mockIdentity.publicKey,
        signature,
        content_hash: contentHash,
        epoch_id: 'test-epoch',
        epoch_state_hash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        created_at: Date.now(),
      };

      // Tamper with intention
      const tamperedSigil: Sigil = {
        ...baseSigil,
        intention: 'tampered intention',
        provenance,
      };

      const result = await verifySigilSignature(tamperedSigil);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('hash_mismatch');
    });
  });

  describe('createSignedSigil', () => {
    it('should return sigil with provenance attached', async () => {
      const epochId = 'void-bloom-2026-q1';
      const epochStateHash = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890' as `0x${string}`;

      const signedSigil = await createSignedSigil(baseSigil, mockIdentity, epochId, epochStateHash);

      expect(signedSigil.provenance).toBeDefined();
      expect(signedSigil.provenance?.creator_pubkey).toBe(mockIdentity.publicKey);
      expect(signedSigil.provenance?.epoch_id).toBe(epochId);
      expect(signedSigil.provenance?.signature).toMatch(/^[a-f0-9]{128}$/);
    });

    it('should be verifiable after creation', async () => {
      const epochId = 'void-bloom-2026-q1';
      const epochStateHash = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890' as `0x${string}`;

      const signedSigil = await createSignedSigil(baseSigil, mockIdentity, epochId, epochStateHash);
      const result = await verifySigilSignature(signedSigil);

      expect(result.valid).toBe(true);
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/__tests__/signing.test.ts`
Expected: FAIL - module `../signing` not found

**Step 3: Create signing.ts**

Create `apps/backbay/client/web/src/lib/sigil/signing.ts`:

```typescript
/**
 * Sigil Signing and Verification
 *
 * Uses Ed25519 signatures via @noble/ed25519 for cryptographic provenance.
 * Compatible with BayChat identity system.
 */

import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';

import { hashSigil } from './canonical';
import type { Sigil, SigilProvenance } from './types';

/**
 * Identity interface (compatible with BayChatIdentity)
 */
export interface SigningIdentity {
  publicKey: string;    // Ed25519 public key (hex)
  secretKey?: string;   // Ed25519 secret key (hex, 64 bytes = private + public)
}

/**
 * Verification result
 */
export interface SigilVerificationResult {
  valid: boolean;
  reason?: 'no_provenance' | 'hash_mismatch' | 'invalid_signature' | 'verification_error';
  error?: string;
}

/**
 * Get private key bytes from identity secret key
 */
function getPrivateKeyBytes(identity: SigningIdentity): Uint8Array {
  if (!identity.secretKey) {
    throw new Error('Identity does not have signing capability');
  }
  // Ed25519 secret key is 64 bytes: first 32 = private, last 32 = public
  return hexToBytes(identity.secretKey).slice(0, 32);
}

/**
 * Sign a sigil with an identity's secret key
 *
 * @param sigil - Sigil to sign (provenance/attestation fields are ignored)
 * @param identity - Identity with secret key
 * @returns Signature as hex string (128 chars)
 */
export async function signSigil(sigil: Sigil, identity: SigningIdentity): Promise<string> {
  const privateKey = getPrivateKeyBytes(identity);
  const contentHash = hashSigil(sigil);

  // Hash the content hash again for signing (Ed25519 signs message hashes)
  const hashBytes = hexToBytes(contentHash.slice(2)); // Remove 0x prefix
  const messageHash = sha256(hashBytes);

  const signature = await ed.signAsync(messageHash, privateKey);
  return bytesToHex(signature);
}

/**
 * Verify a sigil's signature
 *
 * @param sigil - Sigil with provenance attached
 * @returns Verification result
 */
export async function verifySigilSignature(sigil: Sigil): Promise<SigilVerificationResult> {
  try {
    if (!sigil.provenance) {
      return { valid: false, reason: 'no_provenance' };
    }

    const { creator_pubkey, signature, content_hash } = sigil.provenance;

    // Recompute content hash
    const actualHash = hashSigil(sigil);

    if (actualHash.toLowerCase() !== content_hash.toLowerCase()) {
      return { valid: false, reason: 'hash_mismatch' };
    }

    // Verify signature
    const hashBytes = hexToBytes(content_hash.slice(2));
    const messageHash = sha256(hashBytes);
    const signatureBytes = hexToBytes(signature);
    const publicKeyBytes = hexToBytes(creator_pubkey);

    const valid = await ed.verifyAsync(signatureBytes, messageHash, publicKeyBytes);

    if (!valid) {
      return { valid: false, reason: 'invalid_signature' };
    }

    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      reason: 'verification_error',
      error: error instanceof Error ? error.message : 'unknown',
    };
  }
}

/**
 * Create a signed sigil with provenance attached
 *
 * @param sigil - Unsigned sigil
 * @param identity - Identity with secret key
 * @param epochId - Current epoch ID
 * @param epochStateHash - Current epoch state hash
 * @param parentId - Optional parent sigil ID (for forks)
 * @returns Sigil with provenance attached
 */
export async function createSignedSigil(
  sigil: Sigil,
  identity: SigningIdentity,
  epochId: string,
  epochStateHash: `0x${string}`,
  parentId?: string
): Promise<Sigil> {
  const contentHash = hashSigil(sigil);
  const signature = await signSigil(sigil, identity);

  const provenance: SigilProvenance = {
    creator_pubkey: identity.publicKey,
    signature,
    content_hash: contentHash,
    epoch_id: epochId,
    epoch_state_hash: epochStateHash,
    created_at: Date.now(),
    ...(parentId && { parent_id: parentId }),
  };

  return {
    ...sigil,
    provenance,
  };
}

/**
 * Check if a sigil has valid provenance
 */
export function hasProvenance(sigil: Sigil): sigil is Sigil & { provenance: SigilProvenance } {
  return sigil.provenance !== undefined;
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/__tests__/signing.test.ts`
Expected: PASS (7 tests)

**Step 5: Export from index**

Add to `apps/backbay/client/web/src/lib/sigil/index.ts`:

```typescript
export { signSigil, verifySigilSignature, createSignedSigil, hasProvenance } from './signing';
export type { SigningIdentity, SigilVerificationResult } from './signing';
```

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/signing.ts apps/backbay/client/web/src/lib/sigil/__tests__/signing.test.ts apps/backbay/client/web/src/lib/sigil/index.ts
git commit -m "feat(baia): add sigil signing and verification with Ed25519"
```

---

## Task 4: Create useProvenanceIdentity Hook

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Baia/hooks/useProvenanceIdentity.ts`
- Create: `apps/backbay/client/web/src/components/apps/Baia/hooks/__tests__/useProvenanceIdentity.test.ts`

**Step 1: Write the failing test**

Create `apps/backbay/client/web/src/components/apps/Baia/hooks/__tests__/useProvenanceIdentity.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useProvenanceIdentity } from '../useProvenanceIdentity';

// Mock IndexedDB for identity storage
const mockIdentity = {
  publicKey: '7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  secretKey: 'b83b8e5fe3c3d1b5da3c3e3a3b3a3e3d3c3b3a3e3d3c3b3a3e3d3c3b3a3e3d3c' +
             '7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  fingerprint: '7c852118',
  sigil: { seed: 'test', geometry: { radii: [1] } },
  createdAt: Date.now(),
};

// Mock the identity loading function
vi.mock('@backbay/baychat-core', () => ({
  loadIdentity: vi.fn().mockResolvedValue(null),
  generateIdentity: vi.fn().mockResolvedValue(mockIdentity),
  saveIdentity: vi.fn().mockResolvedValue(undefined),
  hasIdentity: vi.fn().mockResolvedValue(false),
}));

describe('useProvenanceIdentity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should start in loading state', () => {
    const { result } = renderHook(() => useProvenanceIdentity());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.identity).toBeNull();
  });

  it('should provide canSign based on identity presence', async () => {
    const { result } = renderHook(() => useProvenanceIdentity());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // No identity initially
    expect(result.current.canSign).toBe(false);
  });

  it('should provide generateIdentity action', async () => {
    const { result } = renderHook(() => useProvenanceIdentity());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(typeof result.current.generateIdentity).toBe('function');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test src/components/apps/Baia/hooks/__tests__/useProvenanceIdentity.test.ts`
Expected: FAIL - module `../useProvenanceIdentity` not found

**Step 3: Create useProvenanceIdentity.ts**

Create `apps/backbay/client/web/src/components/apps/Baia/hooks/useProvenanceIdentity.ts`:

```typescript
'use client';

import { useState, useCallback, useEffect } from 'react';
import type { SigningIdentity } from '@/lib/sigil/signing';

/**
 * Extended identity with BayChat fields
 */
export interface BaiaIdentity extends SigningIdentity {
  fingerprint: string;
  nickname?: string;
  createdAt: number;
  seedPhrase?: string[]; // Only present on initial generation
}

export interface ProvenanceIdentityState {
  identity: BaiaIdentity | null;
  isLoading: boolean;
  canSign: boolean;
  error: string | null;
}

export interface ProvenanceIdentityActions {
  generateIdentity: () => Promise<BaiaIdentity>;
  recoverIdentity: (seedPhrase: string[]) => Promise<BaiaIdentity>;
  clearIdentity: () => Promise<void>;
}

const IDENTITY_DB_NAME = 'baia-identity';
const IDENTITY_STORE_NAME = 'identity';
const IDENTITY_KEY = 'primary';

/**
 * Open IndexedDB for identity storage
 */
async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDENTITY_DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(IDENTITY_STORE_NAME)) {
        db.createObjectStore(IDENTITY_STORE_NAME);
      }
    };
  });
}

/**
 * Load identity from IndexedDB
 */
async function loadStoredIdentity(): Promise<BaiaIdentity | null> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDENTITY_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDENTITY_STORE_NAME);
      const request = store.get(IDENTITY_KEY);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result ?? null);
    });
  } catch {
    return null;
  }
}

/**
 * Save identity to IndexedDB
 */
async function saveStoredIdentity(identity: BaiaIdentity): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDENTITY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(IDENTITY_STORE_NAME);
    // Don't store seed phrase
    const toStore: Omit<BaiaIdentity, 'seedPhrase'> = {
      publicKey: identity.publicKey,
      secretKey: identity.secretKey,
      fingerprint: identity.fingerprint,
      nickname: identity.nickname,
      createdAt: identity.createdAt,
    };
    const request = store.put(toStore, IDENTITY_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

/**
 * Delete identity from IndexedDB
 */
async function deleteStoredIdentity(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDENTITY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(IDENTITY_STORE_NAME);
    const request = store.delete(IDENTITY_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

/**
 * Hook for managing Baia provenance identity
 *
 * Provides Ed25519 keypair management for sigil signing.
 * Identity is stored in IndexedDB for persistence.
 */
export function useProvenanceIdentity(): ProvenanceIdentityState & ProvenanceIdentityActions {
  const [identity, setIdentity] = useState<BaiaIdentity | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load existing identity on mount
  useEffect(() => {
    loadStoredIdentity()
      .then((stored) => {
        setIdentity(stored);
        setIsLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setIsLoading(false);
      });
  }, []);

  // Generate new identity
  const generateIdentity = useCallback(async (): Promise<BaiaIdentity> => {
    // Dynamically import to avoid SSR issues
    const { generateIdentity: generate } = await import('@backbay/baychat-core');
    const newIdentity = await generate();

    const baiaIdentity: BaiaIdentity = {
      publicKey: newIdentity.publicKey,
      secretKey: newIdentity.secretKey,
      fingerprint: newIdentity.fingerprint,
      createdAt: newIdentity.createdAt,
      seedPhrase: newIdentity.seedPhrase, // Return once for backup
    };

    await saveStoredIdentity(baiaIdentity);
    setIdentity(baiaIdentity);

    return baiaIdentity;
  }, []);

  // Recover identity from seed phrase
  const recoverIdentity = useCallback(async (seedPhrase: string[]): Promise<BaiaIdentity> => {
    const { recoverIdentity: recover } = await import('@backbay/baychat-core');
    const recovered = await recover(seedPhrase);

    const baiaIdentity: BaiaIdentity = {
      publicKey: recovered.publicKey,
      secretKey: recovered.secretKey,
      fingerprint: recovered.fingerprint,
      createdAt: recovered.createdAt,
    };

    await saveStoredIdentity(baiaIdentity);
    setIdentity(baiaIdentity);

    return baiaIdentity;
  }, []);

  // Clear identity
  const clearIdentity = useCallback(async (): Promise<void> => {
    await deleteStoredIdentity();
    setIdentity(null);
  }, []);

  return {
    identity,
    isLoading,
    canSign: identity !== null && identity.secretKey !== undefined,
    error,
    generateIdentity,
    recoverIdentity,
    clearIdentity,
  };
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test src/components/apps/Baia/hooks/__tests__/useProvenanceIdentity.test.ts`
Expected: PASS (3 tests)

**Step 5: Create hooks index**

Create `apps/backbay/client/web/src/components/apps/Baia/hooks/index.ts`:

```typescript
export { useProvenanceIdentity } from './useProvenanceIdentity';
export type { BaiaIdentity, ProvenanceIdentityState, ProvenanceIdentityActions } from './useProvenanceIdentity';
```

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Baia/hooks/
git commit -m "feat(baia): add useProvenanceIdentity hook for Ed25519 identity management"
```

---

## Task 5: Integrate Provenance into useSigilGenerator

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Baia/useSigilGenerator.ts`
- Create: `apps/backbay/client/web/src/components/apps/Baia/__tests__/useSigilGenerator.test.ts`

**Step 1: Write the failing test**

Create `apps/backbay/client/web/src/components/apps/Baia/__tests__/useSigilGenerator.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSigilGenerator } from '../useSigilGenerator';

describe('useSigilGenerator with provenance', () => {
  it('should expose signSigil action', () => {
    const { result } = renderHook(() => useSigilGenerator());
    expect(typeof result.current[1].signSigil).toBe('function');
  });

  it('should have provenanceEnabled state', () => {
    const { result } = renderHook(() => useSigilGenerator());
    expect(typeof result.current[0].provenanceEnabled).toBe('boolean');
  });

  it('should have setProvenanceEnabled action', () => {
    const { result } = renderHook(() => useSigilGenerator());
    expect(typeof result.current[1].setProvenanceEnabled).toBe('function');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test src/components/apps/Baia/__tests__/useSigilGenerator.test.ts`
Expected: FAIL - `signSigil`, `provenanceEnabled`, `setProvenanceEnabled` not found

**Step 3: Add provenance integration to useSigilGenerator**

Modify `apps/backbay/client/web/src/components/apps/Baia/useSigilGenerator.ts`:

Add imports at top:
```typescript
import { createSignedSigil, verifySigilSignature } from '@/lib/sigil/signing';
import type { SigningIdentity, SigilVerificationResult } from '@/lib/sigil/signing';
```

Add to `SigilGeneratorState` interface (after line 24):
```typescript
  provenanceEnabled: boolean;
```

Add to `SigilGeneratorActions` interface (after line 40):
```typescript
  setProvenanceEnabled: (enabled: boolean) => void;
  signSigil: (identity: SigningIdentity, epochId: string, epochStateHash: `0x${string}`) => Promise<void>;
  verifySigil: () => Promise<SigilVerificationResult | null>;
```

Add state in `useSigilGenerator` function (after line 54):
```typescript
  const [provenanceEnabled, setProvenanceEnabled] = useState(false);
```

Add actions before the return statement (after line 251):
```typescript
  // Sign current sigil with identity
  const signSigilAction = useCallback(async (
    identity: SigningIdentity,
    epochId: string,
    epochStateHash: `0x${string}`
  ): Promise<void> => {
    if (!sigil) return;

    const signedSigil = await createSignedSigil(
      sigil,
      identity,
      epochId,
      epochStateHash
    );

    setSigil(signedSigil);
  }, [sigil]);

  // Verify current sigil's signature
  const verifySigilAction = useCallback(async (): Promise<SigilVerificationResult | null> => {
    if (!sigil) return null;
    return verifySigilSignature(sigil);
  }, [sigil]);
```

Update the state object (line 254+):
```typescript
  const state: SigilGeneratorState = {
    sigil,
    isGenerating,
    showAnimation,
    intention,
    style,
    complexity,
    palette,
    mode,
    hybridMode,
    userSketch,
    activeFile,
    provenanceEnabled,
  };
```

Update the actions object (line 268+):
```typescript
  const actions: SigilGeneratorActions = {
    setIntention,
    setStyle,
    setComplexity,
    setPalette,
    setMode,
    setHybridMode,
    setUserSketch,
    setActiveFile,
    generate,
    generateFromSketch,
    generateFromFile,
    regenerate,
    clear,
    onAnimationComplete,
    setProvenanceEnabled,
    signSigil: signSigilAction,
    verifySigil: verifySigilAction,
  };
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test src/components/apps/Baia/__tests__/useSigilGenerator.test.ts`
Expected: PASS (3 tests)

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Baia/useSigilGenerator.ts apps/backbay/client/web/src/components/apps/Baia/__tests__/useSigilGenerator.test.ts
git commit -m "feat(baia): integrate provenance signing into useSigilGenerator"
```

---

## Task 6: Add Package Dependencies

**Files:**
- Modify: `apps/backbay/client/web/package.json`

**Step 1: Check existing dependencies**

Run: `cat apps/backbay/client/web/package.json | grep -E "@noble|viem"`

**Step 2: Add required dependencies**

If not present, add to `apps/backbay/client/web/package.json` dependencies:

```json
{
  "dependencies": {
    "@noble/ed25519": "^2.2.3",
    "@noble/hashes": "^1.7.2",
    "viem": "^2.30.0"
  }
}
```

**Step 3: Install dependencies**

Run: `cd apps/backbay/client/web && bun install`

**Step 4: Commit**

```bash
git add apps/backbay/client/web/package.json bun.lockb
git commit -m "chore(baia): add cryptographic dependencies for provenance"
```

---

## Task 7: Run Full Test Suite

**Step 1: Run all sigil tests**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/`
Expected: All tests pass

**Step 2: Run Baia hook tests**

Run: `cd apps/backbay/client/web && bun test src/components/apps/Baia/`
Expected: All tests pass

**Step 3: Run type check**

Run: `cd apps/backbay/client/web && bun run typecheck`
Expected: No type errors

**Step 4: Commit verification**

```bash
git add .
git commit -m "test(baia): verify all Phase 0 tests pass"
```

---

## Summary

After completing Phase 0, you will have:

1. **Extended Sigil types** with `SigilProvenance` and `SigilAttestation` interfaces
2. **Canonical JSON** function for deterministic sigil hashing (RFC 8785)
3. **Ed25519 signing** utilities for creating and verifying sigil signatures
4. **useProvenanceIdentity hook** for managing user identity with IndexedDB storage
5. **Integrated provenance** into the existing `useSigilGenerator` hook

The sigil generation flow now supports:
- Optional provenance signing
- Epoch context capture
- Fork lineage tracking
- Signature verification

**Next Phase (Phase 1):** Epoch Engine - the living global aesthetic system.
