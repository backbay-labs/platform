/**
 * Tests for Sigil Signing
 * Verifies Ed25519 signing and verification
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as ed from '@noble/ed25519';
import { bytesToHex } from '@noble/hashes/utils';
import { signSigil, verifySigilSignature, createProvenance } from '../signing';
import type { SigilProvenance } from '../types';

describe('Sigil Signing', () => {
  let privateKey: Uint8Array;
  let publicKeyHex: string;

  beforeAll(async () => {
    // Generate a test keypair
    privateKey = ed.utils.randomPrivateKey();
    const publicKey = await ed.getPublicKeyAsync(privateKey);
    publicKeyHex = bytesToHex(publicKey);
  });

  describe('signSigil', () => {
    it('should sign a sigil and return hex signature', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
      const signature = await signSigil(sigil, bytesToHex(privateKey));

      expect(signature).toMatch(/^[a-f0-9]{128}$/);
    });

    it('should produce consistent signatures', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
      const sig1 = await signSigil(sigil, bytesToHex(privateKey));
      const sig2 = await signSigil(sigil, bytesToHex(privateKey));

      // Ed25519 is deterministic
      expect(sig1).toBe(sig2);
    });

    it('should produce different signatures for different sigils', async () => {
      const sigil1 = { seed: 'abc', intention: 'test', style: 'gothic' };
      const sigil2 = { seed: 'xyz', intention: 'test', style: 'gothic' };

      const sig1 = await signSigil(sigil1, bytesToHex(privateKey));
      const sig2 = await signSigil(sigil2, bytesToHex(privateKey));

      expect(sig1).not.toBe(sig2);
    });
  });

  describe('verifySigilSignature', () => {
    it('should verify a valid signature', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
      const signature = await signSigil(sigil, bytesToHex(privateKey));

      const isValid = await verifySigilSignature(sigil, signature, publicKeyHex);
      expect(isValid).toBe(true);
    });

    it('should reject invalid signature', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
      const fakeSignature = 'a'.repeat(128); // Invalid signature

      const isValid = await verifySigilSignature(sigil, fakeSignature, publicKeyHex);
      expect(isValid).toBe(false);
    });

    it('should reject signature from wrong key', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
      const signature = await signSigil(sigil, bytesToHex(privateKey));

      // Generate different public key
      const otherPrivateKey = ed.utils.randomPrivateKey();
      const otherPublicKey = await ed.getPublicKeyAsync(otherPrivateKey);
      const otherPublicKeyHex = bytesToHex(otherPublicKey);

      const isValid = await verifySigilSignature(sigil, signature, otherPublicKeyHex);
      expect(isValid).toBe(false);
    });

    it('should reject if sigil was modified', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
      const signature = await signSigil(sigil, bytesToHex(privateKey));

      const modifiedSigil = { ...sigil, intention: 'modified' };
      const isValid = await verifySigilSignature(modifiedSigil, signature, publicKeyHex);
      expect(isValid).toBe(false);
    });
  });

  describe('createProvenance', () => {
    it('should create valid provenance object', async () => {
      const sigil = {
        seed: 'abc',
        intention: 'test',
        style: 'gothic' as const,
        complexity: 5,
        palette: 'gold' as const,
      };
      const epochId = 'void-bloom-2026-q1';
      const epochStateHash = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890' as `0x${string}`;

      const provenance = await createProvenance(
        sigil,
        bytesToHex(privateKey),
        publicKeyHex,
        epochId,
        epochStateHash
      );

      expect(provenance.creator_pubkey).toBe(publicKeyHex);
      expect(provenance.signature).toMatch(/^[a-f0-9]{128}$/);
      expect(provenance.content_hash).toMatch(/^0x[a-f0-9]{64}$/);
      expect(provenance.epoch_id).toBe(epochId);
      expect(provenance.epoch_state_hash).toBe(epochStateHash);
      expect(provenance.created_at).toBeGreaterThan(0);
      expect(provenance.parent_id).toBeUndefined();
    });

    it('should include parent_id when provided', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' as const };
      const epochId = 'void-bloom-2026-q1';
      const epochStateHash = '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef' as `0x${string}`;
      const parentId = 'parent-sigil-123';

      const provenance = await createProvenance(
        sigil,
        bytesToHex(privateKey),
        publicKeyHex,
        epochId,
        epochStateHash,
        parentId
      );

      expect(provenance.parent_id).toBe(parentId);
    });

    it('should create provenance that can be verified', async () => {
      const sigil = { seed: 'abc', intention: 'test', style: 'gothic' as const };
      const epochId = 'void-bloom-2026-q1';
      const epochStateHash = '0xdeadbeef1234567890abcdef1234567890abcdef1234567890abcdef12345678' as `0x${string}`;

      const provenance = await createProvenance(
        sigil,
        bytesToHex(privateKey),
        publicKeyHex,
        epochId,
        epochStateHash
      );

      // Verify the signature in provenance
      const isValid = await verifySigilSignature(
        sigil,
        provenance.signature,
        provenance.creator_pubkey
      );

      expect(isValid).toBe(true);
    });
  });
});
