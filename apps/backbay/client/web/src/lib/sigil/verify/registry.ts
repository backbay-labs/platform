/**
 * Layer 1: Registry Verification
 * Verifies sigil exists in backend registry with epoch association
 */

import { get } from '@/lib/api/client';
import type { Sigil } from '../types';
import type { Layer1RegistryResult } from './types';

/**
 * Backend sigil registry response
 */
interface RegistrySigilResponse {
  id: string;
  seed: string;
  intention: string;
  style: string;
  complexity: number;
  rarity: string;
  contentHash: string;
  creatorPubkey: string;
  epochId: string;
  epochStateHash: string;
  createdAt: string;
  parentId?: string;
  attestationUid?: string;
  attestationChainId?: number;
  ipfsCid?: string;
}

/**
 * Verify Layer 1 (registry) of a sigil
 *
 * Checks:
 * 1. Sigil exists in backend registry
 * 2. Sigil is associated with an epoch
 * 3. Registry data matches local sigil data
 *
 * @param sigil - Sigil to verify
 * @returns Layer 1 verification result
 */
export async function verifyLayer1(
  sigil: Sigil
): Promise<Layer1RegistryResult> {
  try {
    // Query backend registry
    const registered = await get<RegistrySigilResponse>(`/sigils/${sigil.id}`);

    if (!registered) {
      return {
        verified: false,
        error: 'Sigil not found in registry',
      };
    }

    // Verify epoch association
    if (!registered.epochId) {
      return {
        verified: false,
        registeredAt: new Date(registered.createdAt).getTime(),
        error: 'Sigil has no epoch association',
      };
    }

    // Verify content hash matches (if provenance exists)
    if (sigil.provenance?.content_hash && registered.contentHash !== sigil.provenance.content_hash) {
      return {
        verified: false,
        registeredAt: new Date(registered.createdAt).getTime(),
        epochId: registered.epochId,
        error: 'Content hash mismatch between local and registry',
      };
    }

    // Verify creator pubkey matches (if provenance exists)
    if (sigil.provenance?.creator_pubkey && registered.creatorPubkey !== sigil.provenance.creator_pubkey) {
      return {
        verified: false,
        registeredAt: new Date(registered.createdAt).getTime(),
        epochId: registered.epochId,
        error: 'Creator pubkey mismatch between local and registry',
      };
    }

    return {
      verified: true,
      registeredAt: new Date(registered.createdAt).getTime(),
      epochId: registered.epochId,
    };
  } catch (error) {
    // Handle 404 specifically
    if (error instanceof Error && error.message.includes('not found')) {
      return {
        verified: false,
        error: 'Sigil not found in registry',
      };
    }

    return {
      verified: false,
      error: error instanceof Error ? error.message : 'Registry verification failed',
    };
  }
}

/**
 * Check if a sigil exists in the registry (quick check)
 *
 * @param sigilId - Sigil ID to check
 * @returns true if sigil exists
 */
export async function existsInRegistry(sigilId: string): Promise<boolean> {
  try {
    await get<RegistrySigilResponse>(`/sigils/${sigilId}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get epoch info for a registered sigil
 *
 * @param sigilId - Sigil ID
 * @returns Epoch info or null
 */
export async function getRegistryEpochInfo(
  sigilId: string
): Promise<{ epochId: string; registeredAt: number } | null> {
  try {
    const registered = await get<RegistrySigilResponse>(`/sigils/${sigilId}`);
    if (!registered || !registered.epochId) {
      return null;
    }
    return {
      epochId: registered.epochId,
      registeredAt: new Date(registered.createdAt).getTime(),
    };
  } catch {
    return null;
  }
}
