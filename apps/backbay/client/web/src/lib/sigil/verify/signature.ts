/**
 * Layer 0: Signature Verification
 * Verifies Ed25519 signatures on sigil content hashes
 */

import { verifySigilSignature } from '../signing';
import { hashSigil } from '../canonical';
import type { Sigil } from '../types';
import type { Layer0SignatureResult } from './types';

/**
 * Verify Layer 0 (cryptographic signature) of a sigil
 *
 * Checks:
 * 1. Sigil has provenance data
 * 2. Content hash matches computed hash
 * 3. Signature is valid for the content hash
 *
 * @param sigil - Sigil to verify
 * @returns Layer 0 verification result
 */
export async function verifyLayer0(
  sigil: Sigil
): Promise<Layer0SignatureResult> {
  // Check if sigil has provenance
  if (!sigil.provenance) {
    return {
      verified: false,
      creator: '',
      contentHash: '',
      error: 'Sigil has no provenance data',
    };
  }

  const { provenance } = sigil;

  // Check required provenance fields
  if (!provenance.creator_pubkey || !provenance.signature || !provenance.content_hash) {
    return {
      verified: false,
      creator: provenance.creator_pubkey || '',
      contentHash: provenance.content_hash || '',
      error: 'Incomplete provenance data',
    };
  }

  try {
    // Compute content hash from sigil data
    const computedHash = hashSigil(sigil);

    // Verify content hash matches
    if (computedHash !== provenance.content_hash) {
      return {
        verified: false,
        creator: provenance.creator_pubkey,
        contentHash: provenance.content_hash,
        error: `Content hash mismatch: expected ${computedHash}, got ${provenance.content_hash}`,
      };
    }

    // Verify Ed25519 signature
    const signatureValid = await verifySigilSignature(
      sigil,
      provenance.signature,
      provenance.creator_pubkey
    );

    if (!signatureValid) {
      return {
        verified: false,
        creator: provenance.creator_pubkey,
        contentHash: provenance.content_hash,
        error: 'Invalid signature',
      };
    }

    return {
      verified: true,
      creator: provenance.creator_pubkey,
      contentHash: provenance.content_hash,
    };
  } catch (error) {
    return {
      verified: false,
      creator: provenance.creator_pubkey || '',
      contentHash: provenance.content_hash || '',
      error: error instanceof Error ? error.message : 'Signature verification failed',
    };
  }
}

/**
 * Quick check if a sigil has valid provenance structure
 *
 * @param sigil - Sigil to check
 * @returns true if sigil has complete provenance fields
 */
export function hasProvenance(sigil: Sigil): boolean {
  return !!(
    sigil.provenance &&
    sigil.provenance.creator_pubkey &&
    sigil.provenance.signature &&
    sigil.provenance.content_hash
  );
}

/**
 * Quick check if a sigil's content hash is consistent
 *
 * @param sigil - Sigil to check
 * @returns true if computed hash matches stored hash
 */
export function isContentHashConsistent(sigil: Sigil): boolean {
  if (!sigil.provenance?.content_hash) {
    return false;
  }

  const computedHash = hashSigil(sigil);
  return computedHash === sigil.provenance.content_hash;
}
