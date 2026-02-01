/**
 * Tests for Sigil Canonicalization
 * Verifies deterministic serialization and hashing
 */
import { describe, it, expect } from 'vitest';
import { canonicalizeSigil, hashSigil } from '../canonical';

describe('Sigil Canonicalization', () => {
  it('should produce deterministic output', () => {
    const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
    expect(canonicalizeSigil(sigil)).toBe(canonicalizeSigil(sigil));
  });

  it('should produce same output regardless of field order', () => {
    const sigil1 = { seed: 'abc', intention: 'test', style: 'gothic' };
    const sigil2 = { style: 'gothic', seed: 'abc', intention: 'test' };
    expect(canonicalizeSigil(sigil1)).toBe(canonicalizeSigil(sigil2));
  });

  it('should include all canonical fields in sorted order', () => {
    const sigil = {
      seed: 'abc',
      intention: 'test',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
    };
    const canonical = canonicalizeSigil(sigil);
    const parsed = JSON.parse(canonical);

    // Verify fields are present
    expect(parsed.seed).toBe('abc');
    expect(parsed.intention).toBe('test');
    expect(parsed.style).toBe('gothic');
    expect(parsed.complexity).toBe(5);
    expect(parsed.palette).toBe('gold');

    // Verify keys are sorted alphabetically
    const keys = Object.keys(parsed);
    expect(keys).toEqual(['complexity', 'intention', 'palette', 'seed', 'style']);
  });

  it('should handle undefined fields gracefully', () => {
    const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
    const canonical = canonicalizeSigil(sigil);
    expect(() => JSON.parse(canonical)).not.toThrow();
  });

  it('should hash to 0x-prefixed hex', () => {
    const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
    expect(hashSigil(sigil)).toMatch(/^0x[a-f0-9]{64}$/);
  });

  it('should produce consistent hash for same input', () => {
    const sigil = { seed: 'abc', intention: 'test', style: 'gothic' };
    expect(hashSigil(sigil)).toBe(hashSigil(sigil));
  });

  it('should produce different hash for different input', () => {
    const sigil1 = { seed: 'abc', intention: 'test', style: 'gothic' };
    const sigil2 = { seed: 'xyz', intention: 'test', style: 'gothic' };
    expect(hashSigil(sigil1)).not.toBe(hashSigil(sigil2));
  });

  it('should work with full Sigil type', () => {
    const fullSigil = {
      id: 'test-id',
      seed: 'abc123',
      intention: 'focus and clarity',
      style: 'gothic' as const,
      complexity: 7,
      palette: 'gold' as const,
      geometry: { paths: [], nodes: [], bounds: { width: 512, height: 512, center: { x: 256, y: 256 } }, baseRadius: 200 },
      traits: {
        symmetry: 'bilateral' as const,
        glyphCount: 4,
        nodeCount: 8,
        hasInnerCircle: true,
        hasOuterRing: false,
        hasRunicMarks: false,
        hasConcentric: false,
      },
      rarity: 'common' as const,
      createdAt: new Date(),
    };

    // Should only canonicalize the core fields
    const canonical = canonicalizeSigil(fullSigil);
    const parsed = JSON.parse(canonical);

    expect(Object.keys(parsed)).toEqual(['complexity', 'intention', 'palette', 'seed', 'style']);
    expect(hashSigil(fullSigil)).toMatch(/^0x[a-f0-9]{64}$/);
  });
});
