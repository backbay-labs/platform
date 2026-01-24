/**
 * Tests for useProvenanceIdentity Hook
 * Validates sigil provenance identity management
 */
import { describe, it, expect } from 'vitest';
import * as ed from '@noble/ed25519';
import { bytesToHex } from '@noble/hashes/utils';

describe('useProvenanceIdentity module', () => {
  it('should export useProvenanceIdentity hook', async () => {
    const { useProvenanceIdentity } = await import('../useProvenanceIdentity');
    expect(useProvenanceIdentity).toBeDefined();
    expect(typeof useProvenanceIdentity).toBe('function');
  });

  it('should export default as useProvenanceIdentity', async () => {
    const module = await import('../useProvenanceIdentity');
    expect(module.default).toBeDefined();
    expect(module.default).toBe(module.useProvenanceIdentity);
  });
});

describe('signSigilWithIdentity function', () => {
  it('should export signSigilWithIdentity', async () => {
    const { signSigilWithIdentity } = await import('../useProvenanceIdentity');
    expect(signSigilWithIdentity).toBeDefined();
    expect(typeof signSigilWithIdentity).toBe('function');
  });

  it('should create provenance from sigil and identity', async () => {
    const { signSigilWithIdentity } = await import('../useProvenanceIdentity');
    const { getCurrentEpoch } = await import('../../lib/epoch');

    // Create test identity
    const privateKey = ed.utils.randomPrivateKey();
    const publicKey = await ed.getPublicKeyAsync(privateKey);
    const secretKeyArr = new Uint8Array(64);
    secretKeyArr.set(privateKey);
    secretKeyArr.set(publicKey, 32);

    const mockIdentity = {
      publicKey: bytesToHex(publicKey),
      secretKey: bytesToHex(secretKeyArr),
      fingerprint: 'abc123def456',
      sigil: 'diamond' as const,
      createdAt: Date.now(),
    };

    const sigil = {
      seed: 'test-seed-123',
      intention: 'test intention',
      style: 'gothic' as const,
      complexity: 5,
      palette: 'gold' as const,
    };

    const epoch = getCurrentEpoch();
    const provenance = await signSigilWithIdentity(sigil, mockIdentity, epoch);

    expect(provenance.creator_pubkey).toBe(mockIdentity.publicKey);
    expect(provenance.signature).toMatch(/^[a-f0-9]{128}$/);
    expect(provenance.content_hash).toMatch(/^0x[a-f0-9]{64}$/);
    expect(provenance.epoch_id).toBe(epoch.epoch_id);
    expect(provenance.epoch_state_hash).toMatch(/^0x/);
    expect(provenance.created_at).toBeGreaterThan(0);
  });

  it('should throw if identity has no secret key', async () => {
    const { signSigilWithIdentity } = await import('../useProvenanceIdentity');
    const { getCurrentEpoch } = await import('../../lib/epoch');

    const mockIdentity = {
      publicKey: 'abc123',
      // No secretKey
      fingerprint: 'abc123def456',
      sigil: 'diamond' as const,
      createdAt: Date.now(),
    };

    const sigil = { seed: 'test', intention: 'test', style: 'gothic' as const };
    const epoch = getCurrentEpoch();

    let error: Error | undefined;
    try {
      await signSigilWithIdentity(sigil, mockIdentity as any, epoch);
    } catch (e) {
      error = e as Error;
    }

    expect(error).toBeDefined();
    expect(error?.message).toBe('Cannot sign without secret key');
  });

  it('should include parent_id when provided', async () => {
    const { signSigilWithIdentity } = await import('../useProvenanceIdentity');
    const { getCurrentEpoch } = await import('../../lib/epoch');

    // Create test identity
    const privateKey = ed.utils.randomPrivateKey();
    const publicKey = await ed.getPublicKeyAsync(privateKey);
    const secretKeyArr = new Uint8Array(64);
    secretKeyArr.set(privateKey);
    secretKeyArr.set(publicKey, 32);

    const mockIdentity = {
      publicKey: bytesToHex(publicKey),
      secretKey: bytesToHex(secretKeyArr),
      fingerprint: 'abc123def456',
      sigil: 'diamond' as const,
      createdAt: Date.now(),
    };

    const sigil = { seed: 'test', intention: 'test', style: 'gothic' as const };
    const epoch = getCurrentEpoch();
    const parentId = 'parent-sigil-id-123';

    const provenance = await signSigilWithIdentity(sigil, mockIdentity, epoch, parentId);

    expect(provenance.parent_id).toBe(parentId);
  });
});

describe('verifySigilProvenance function', () => {
  it('should export verifySigilProvenance', async () => {
    const { verifySigilProvenance } = await import('../useProvenanceIdentity');
    expect(verifySigilProvenance).toBeDefined();
    expect(typeof verifySigilProvenance).toBe('function');
  });

  it('should verify valid sigil with provenance', async () => {
    const { signSigilWithIdentity, verifySigilProvenance } = await import('../useProvenanceIdentity');
    const { getCurrentEpoch } = await import('../../lib/epoch');

    // Create test identity
    const privateKey = ed.utils.randomPrivateKey();
    const publicKey = await ed.getPublicKeyAsync(privateKey);
    const secretKeyArr = new Uint8Array(64);
    secretKeyArr.set(privateKey);
    secretKeyArr.set(publicKey, 32);

    const mockIdentity = {
      publicKey: bytesToHex(publicKey),
      secretKey: bytesToHex(secretKeyArr),
      fingerprint: 'abc123def456',
      sigil: 'diamond' as const,
      createdAt: Date.now(),
    };

    const sigil = { seed: 'test', intention: 'test', style: 'gothic' as const };
    const epoch = getCurrentEpoch();

    const provenance = await signSigilWithIdentity(sigil, mockIdentity, epoch);
    const sigilWithProvenance = { ...sigil, provenance };

    const isValid = await verifySigilProvenance(sigilWithProvenance);
    expect(isValid).toBe(true);
  });

  it('should return false for modified sigil', async () => {
    const { signSigilWithIdentity, verifySigilProvenance } = await import('../useProvenanceIdentity');
    const { getCurrentEpoch } = await import('../../lib/epoch');

    // Create test identity
    const privateKey = ed.utils.randomPrivateKey();
    const publicKey = await ed.getPublicKeyAsync(privateKey);
    const secretKeyArr = new Uint8Array(64);
    secretKeyArr.set(privateKey);
    secretKeyArr.set(publicKey, 32);

    const mockIdentity = {
      publicKey: bytesToHex(publicKey),
      secretKey: bytesToHex(secretKeyArr),
      fingerprint: 'abc123def456',
      sigil: 'diamond' as const,
      createdAt: Date.now(),
    };

    const sigil = { seed: 'test', intention: 'test', style: 'gothic' as const };
    const epoch = getCurrentEpoch();

    const provenance = await signSigilWithIdentity(sigil, mockIdentity, epoch);
    const modifiedSigil = { ...sigil, intention: 'modified', provenance };

    const isValid = await verifySigilProvenance(modifiedSigil);
    expect(isValid).toBe(false);
  });

  it('should return false for sigil without provenance', async () => {
    const { verifySigilProvenance } = await import('../useProvenanceIdentity');

    const sigil = { seed: 'test', intention: 'test', style: 'gothic' as const };

    const isValid = await verifySigilProvenance(sigil);
    expect(isValid).toBe(false);
  });
});

describe('UseProvenanceIdentityReturn type', () => {
  it('should have all required fields (type check)', async () => {
    // Type check: UseProvenanceIdentityReturn should include these fields
    type ExpectedReturn = {
      identity: unknown | null;
      publicKey: string | null;
      signSigil: (sigil: unknown, parentId?: string) => Promise<unknown>;
      verifySigil: (sigil: unknown) => Promise<boolean>;
      isReady: boolean;
    };

    const _typeCheck: ExpectedReturn = {} as import('../useProvenanceIdentity').UseProvenanceIdentityReturn;
    expect(_typeCheck).toBeDefined();
  });
});
