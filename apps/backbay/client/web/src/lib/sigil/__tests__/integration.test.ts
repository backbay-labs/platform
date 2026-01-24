/**
 * Sigil Provenance Integration Tests
 * End-to-end tests for the complete provenance workflow
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as ed from '@noble/ed25519';
import { bytesToHex } from '@noble/hashes/utils';
import { generateSigil, canonicalizeSigil, hashSigil, verifySigilSignature } from '../index';
import { signSigilWithIdentity, verifySigilProvenance } from '@/hooks/useProvenanceIdentity';
import { getCurrentEpoch } from '@/lib/epoch';
import type { BayChatIdentity } from '@/components/apps/BayChat/hooks/useIdentity';

describe('Sigil Provenance Integration', () => {
  let testIdentity: BayChatIdentity;

  beforeAll(async () => {
    // Create a test identity matching BayChat format
    const privateKey = ed.utils.randomPrivateKey();
    const publicKey = await ed.getPublicKeyAsync(privateKey);

    // Combine into 64-byte secret key (private + public)
    const secretKeyArr = new Uint8Array(64);
    secretKeyArr.set(privateKey);
    secretKeyArr.set(publicKey, 32);

    testIdentity = {
      publicKey: bytesToHex(publicKey),
      secretKey: bytesToHex(secretKeyArr),
      fingerprint: bytesToHex(publicKey).slice(0, 16),
      sigil: 'diamond',
      createdAt: Date.now(),
    };
  });

  describe('Full workflow: generate -> sign -> verify', () => {
    it('should create verifiable provenance for a generated sigil', async () => {
      // Step 1: Generate a sigil
      const sigil = generateSigil({
        intention: 'test integration workflow',
        style: 'gothic',
        complexity: 5,
        palette: 'gold',
      });

      expect(sigil.id).toBeDefined();
      expect(sigil.seed).toBeDefined();
      expect(sigil.geometry.paths.length).toBeGreaterThan(0);
      expect(sigil.provenance).toBeUndefined(); // No provenance yet

      // Step 2: Sign the sigil
      const epoch = getCurrentEpoch();
      const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);

      expect(provenance.creator_pubkey).toBe(testIdentity.publicKey);
      expect(provenance.signature).toMatch(/^[a-f0-9]{128}$/);
      expect(provenance.content_hash).toMatch(/^0x[a-f0-9]{64}$/);
      expect(provenance.epoch_id).toBe(epoch.epoch_id);

      // Step 3: Attach provenance to sigil
      const signedSigil = { ...sigil, provenance };
      expect(signedSigil.provenance).toBeDefined();

      // Step 4: Verify the signature
      const isValid = await verifySigilProvenance(signedSigil);
      expect(isValid).toBe(true);
    });

    it('should reject tampered sigils', async () => {
      // Generate and sign
      const sigil = generateSigil({
        intention: 'original intention',
        style: 'circuit',
        complexity: 7,
        palette: 'steel',
      });

      const epoch = getCurrentEpoch();
      const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
      const signedSigil = { ...sigil, provenance };

      // Tamper with the sigil
      const tamperedSigil = {
        ...signedSigil,
        intention: 'malicious change',
      };

      // Verification should fail
      const isValid = await verifySigilProvenance(tamperedSigil);
      expect(isValid).toBe(false);
    });

    it('should preserve canonical fields across regeneration', async () => {
      const params = {
        intention: 'consistent seed test',
        style: 'runic' as const,
        complexity: 6,
        palette: 'ember' as const,
      };

      // Generate twice with same params
      const sigil1 = generateSigil(params);
      const sigil2 = generateSigil(params);

      // Canonical representations should match
      const canonical1 = canonicalizeSigil(sigil1);
      const canonical2 = canonicalizeSigil(sigil2);
      expect(canonical1).toBe(canonical2);

      // Hashes should match
      const hash1 = hashSigil(sigil1);
      const hash2 = hashSigil(sigil2);
      expect(hash1).toBe(hash2);
    });

    it('should support sigil lineage (parent_id)', async () => {
      // Create parent sigil
      const parentSigil = generateSigil({
        intention: 'ancestor sigil',
        style: 'organic',
        complexity: 4,
        palette: 'void',
      });

      const epoch = getCurrentEpoch();
      const parentProvenance = await signSigilWithIdentity(parentSigil, testIdentity, epoch);
      const signedParent = { ...parentSigil, provenance: parentProvenance };

      // Create child sigil (fork)
      const childSigil = generateSigil({
        intention: 'descendant sigil',
        style: 'organic',
        complexity: 6,
        palette: 'void',
      });

      // Sign with parent reference
      const childProvenance = await signSigilWithIdentity(
        childSigil,
        testIdentity,
        epoch,
        signedParent.id // Pass parent ID
      );

      expect(childProvenance.parent_id).toBe(signedParent.id);

      // Both should be independently verifiable
      const childWithProvenance = { ...childSigil, provenance: childProvenance };
      expect(await verifySigilProvenance(signedParent)).toBe(true);
      expect(await verifySigilProvenance(childWithProvenance)).toBe(true);
    });

    it('should include epoch state in provenance', async () => {
      const sigil = generateSigil({
        intention: 'epoch awareness test',
        style: 'gothic',
        complexity: 5,
        palette: 'gold',
      });

      const epoch = getCurrentEpoch();
      const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);

      // Epoch info should be captured
      expect(provenance.epoch_id).toMatch(/^genesis-void-\d{4}-q\d$/);
      expect(provenance.epoch_state_hash).toMatch(/^0x[a-f0-9]+$/);
      expect(provenance.created_at).toBeGreaterThan(0);
    });
  });

  describe('Cross-verification scenarios', () => {
    it('should verify signature from different identity fails', async () => {
      // Create sigil signed by testIdentity
      const sigil = generateSigil({
        intention: 'identity test',
        style: 'circuit',
        complexity: 5,
        palette: 'mono',
      });

      const epoch = getCurrentEpoch();
      const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
      const signedSigil = { ...sigil, provenance };

      // Create a different identity
      const otherPrivateKey = ed.utils.randomPrivateKey();
      const otherPublicKey = await ed.getPublicKeyAsync(otherPrivateKey);

      // Try to verify with wrong public key (forge provenance)
      const forgedProvenance = {
        ...provenance,
        creator_pubkey: bytesToHex(otherPublicKey),
      };
      const forgedSigil = { ...sigil, provenance: forgedProvenance };

      // Should fail verification
      const isValid = await verifySigilProvenance(forgedSigil);
      expect(isValid).toBe(false);
    });

    it('should handle sigil without any provenance', async () => {
      const unsignedSigil = generateSigil({
        intention: 'no signature',
        style: 'runic',
        complexity: 3,
        palette: 'steel',
      });

      // No provenance attached
      const isValid = await verifySigilProvenance(unsignedSigil);
      expect(isValid).toBe(false);
    });

    it('should directly verify signature using low-level function', async () => {
      const sigil = generateSigil({
        intention: 'low level test',
        style: 'gothic',
        complexity: 5,
        palette: 'gold',
      });

      const epoch = getCurrentEpoch();
      const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);

      // Use low-level verification
      const isValid = await verifySigilSignature(
        sigil,
        provenance.signature,
        provenance.creator_pubkey
      );

      expect(isValid).toBe(true);
    });
  });
});
