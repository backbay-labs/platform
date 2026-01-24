/**
 * Sigil Canonicalization
 * RFC 8785 JSON Canonicalization for deterministic sigil hashing
 */

import { keccak256, toHex, toBytes } from 'viem';
import type { Sigil, SigilStyle, SigilPalette } from './types';

/**
 * Canonical fields for sigil identity
 * Only these fields contribute to the sigil's content hash
 */
interface CanonicalSigilFields {
  seed?: string;
  intention?: string;
  style?: SigilStyle;
  complexity?: number;
  palette?: SigilPalette;
}

/**
 * Canonicalize a sigil to deterministic JSON string
 * Uses RFC 8785 JSON Canonicalization (sorted keys)
 *
 * @param sigil - Partial sigil or full sigil object
 * @returns Canonical JSON string
 */
export function canonicalizeSigil(sigil: Partial<Sigil> | CanonicalSigilFields): string {
  // Extract only the canonical fields
  const fields: CanonicalSigilFields = {
    complexity: sigil.complexity,
    intention: sigil.intention,
    palette: sigil.palette,
    seed: sigil.seed,
    style: sigil.style,
  };

  // Filter out undefined fields and sort keys
  const sortedKeys = Object.keys(fields).sort() as (keyof CanonicalSigilFields)[];
  const filtered: Record<string, unknown> = {};

  for (const key of sortedKeys) {
    if (fields[key] !== undefined) {
      filtered[key] = fields[key];
    }
  }

  return JSON.stringify(filtered);
}

/**
 * Hash a sigil's canonical form using Keccak256
 *
 * @param sigil - Partial sigil or full sigil object
 * @returns 0x-prefixed 32-byte hex hash
 */
export function hashSigil(sigil: Partial<Sigil> | CanonicalSigilFields): `0x${string}` {
  const canonical = canonicalizeSigil(sigil);
  const bytes = toBytes(canonical);
  return keccak256(bytes);
}
