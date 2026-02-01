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
