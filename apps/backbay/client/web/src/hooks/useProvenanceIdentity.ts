/**
 * useProvenanceIdentity Hook
 * React hook for sigil provenance signing using BayChat identity
 */

import { useCallback, useMemo } from 'react';
import { useIdentity, type BayChatIdentity } from '../components/apps/BayChat/hooks/useIdentity';
import { createProvenance, verifySigilSignature } from '../lib/sigil/signing';
import { getCurrentEpoch, hashEpochState, type EpochState } from '../lib/epoch';
import type { Sigil, SigilProvenance } from '../lib/sigil/types';

// =============================================================================
// Types
// =============================================================================

export interface UseProvenanceIdentityReturn {
  /** Current BayChat identity or null if not loaded */
  identity: BayChatIdentity | null;
  /** Public key for signature verification or null */
  publicKey: string | null;
  /** Sign a sigil with current identity */
  signSigil: (sigil: Partial<Sigil>, parentId?: string) => Promise<SigilProvenance>;
  /** Verify a sigil's provenance */
  verifySigil: (sigil: Partial<Sigil> & { provenance?: SigilProvenance }) => Promise<boolean>;
  /** Whether identity is loaded and ready for signing */
  isReady: boolean;
}

// =============================================================================
// Standalone Functions
// =============================================================================

/**
 * Sign a sigil with a BayChat identity
 * Standalone function for use outside React components
 */
export async function signSigilWithIdentity(
  sigil: Partial<Sigil>,
  identity: BayChatIdentity,
  epoch: EpochState,
  parentId?: string
): Promise<SigilProvenance> {
  if (!identity.secretKey) {
    throw new Error('Cannot sign without secret key');
  }

  const epochStateHash = hashEpochState(epoch);

  return createProvenance(
    sigil,
    identity.secretKey,
    identity.publicKey,
    epoch.epoch_id,
    epochStateHash,
    parentId
  );
}

/**
 * Verify a sigil's provenance signature
 * Standalone function for use outside React components
 */
export async function verifySigilProvenance(
  sigil: Partial<Sigil> & { provenance?: SigilProvenance }
): Promise<boolean> {
  if (!sigil.provenance) {
    return false;
  }

  const { provenance } = sigil;

  return verifySigilSignature(
    sigil,
    provenance.signature,
    provenance.creator_pubkey
  );
}

// =============================================================================
// Hook
// =============================================================================

/**
 * React hook for sigil provenance identity management
 *
 * Integrates BayChat identity with sigil signing:
 * - Gets/creates BayChat identity
 * - Provides signSigil method for creating provenance
 * - Provides verifySigil method for validating signatures
 *
 * @example
 * ```tsx
 * function SigilCreator() {
 *   const { signSigil, isReady, publicKey } = useProvenanceIdentity();
 *
 *   const handleCreate = async (sigil: Sigil) => {
 *     if (!isReady) return;
 *     const provenance = await signSigil(sigil);
 *     // Save sigil with provenance...
 *   };
 *
 *   return <div>Creator: {publicKey?.slice(0, 8)}...</div>;
 * }
 * ```
 */
export function useProvenanceIdentity(): UseProvenanceIdentityReturn {
  const { identity, loading } = useIdentity();

  const publicKey = useMemo(() => {
    return identity?.publicKey ?? null;
  }, [identity]);

  const isReady = useMemo(() => {
    return !loading && identity !== null && !!identity.secretKey;
  }, [loading, identity]);

  const signSigil = useCallback(
    async (sigil: Partial<Sigil>, parentId?: string): Promise<SigilProvenance> => {
      if (!identity) {
        throw new Error('No identity available');
      }

      if (!identity.secretKey) {
        throw new Error('Cannot sign without secret key');
      }

      const epoch = getCurrentEpoch();
      return signSigilWithIdentity(sigil, identity, epoch, parentId);
    },
    [identity]
  );

  const verifySigil = useCallback(
    async (sigil: Partial<Sigil> & { provenance?: SigilProvenance }): Promise<boolean> => {
      return verifySigilProvenance(sigil);
    },
    []
  );

  return {
    identity,
    publicKey,
    signSigil,
    verifySigil,
    isReady,
  };
}

export default useProvenanceIdentity;
