/**
 * Sigil Signing
 * Ed25519 digital signatures for sigil provenance
 */

import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { hashSigil } from './canonical';
import type { Sigil, SigilProvenance } from './types';

// Configure ed25519 to use noble/hashes for sha512
ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));

/**
 * Sign a sigil's content hash with Ed25519
 *
 * @param sigil - Sigil or partial sigil to sign
 * @param privateKeyHex - 32-byte private key as hex string
 * @returns 64-byte signature as hex string
 */
export async function signSigil(
  sigil: Partial<Sigil>,
  privateKeyHex: string
): Promise<string> {
  const contentHash = hashSigil(sigil);
  const hashBytes = hexToBytes(contentHash.slice(2)); // Remove 0x prefix
  const privateKey = hexToBytes(privateKeyHex.slice(0, 64)); // Take first 32 bytes if full key

  const signature = await ed.signAsync(hashBytes, privateKey);
  return bytesToHex(signature);
}

/**
 * Verify a sigil signature
 *
 * @param sigil - Sigil or partial sigil that was signed
 * @param signatureHex - 64-byte signature as hex string
 * @param publicKeyHex - 32-byte public key as hex string
 * @returns true if signature is valid
 */
export async function verifySigilSignature(
  sigil: Partial<Sigil>,
  signatureHex: string,
  publicKeyHex: string
): Promise<boolean> {
  try {
    const contentHash = hashSigil(sigil);
    const hashBytes = hexToBytes(contentHash.slice(2)); // Remove 0x prefix
    const signature = hexToBytes(signatureHex);
    const publicKey = hexToBytes(publicKeyHex);

    return await ed.verifyAsync(signature, hashBytes, publicKey);
  } catch {
    // Invalid signature format or other errors
    return false;
  }
}

/**
 * Create a complete provenance record for a sigil
 *
 * @param sigil - Sigil or partial sigil to create provenance for
 * @param privateKeyHex - Private key for signing (hex)
 * @param publicKeyHex - Public key of creator (hex)
 * @param epochId - Current epoch identifier
 * @param epochStateHash - Hash of current epoch state
 * @param parentId - Optional parent sigil ID if this is a fork
 * @returns Complete provenance object
 */
export async function createProvenance(
  sigil: Partial<Sigil>,
  privateKeyHex: string,
  publicKeyHex: string,
  epochId: string,
  epochStateHash: `0x${string}`,
  parentId?: string
): Promise<SigilProvenance> {
  const contentHash = hashSigil(sigil);
  const signature = await signSigil(sigil, privateKeyHex);

  return {
    creator_pubkey: publicKeyHex,
    signature,
    content_hash: contentHash,
    epoch_id: epochId,
    epoch_state_hash: epochStateHash,
    created_at: Date.now(),
    parent_id: parentId,
  };
}
