/**
 * Hooks Barrel Export
 * Central export point for custom React hooks
 *
 * Note: Only exporting hooks that can be imported without
 * external workspace dependencies for now.
 */

// Epoch Engine
export { useEpoch } from './useEpoch';
export type { UseEpochOptions, UseEpochReturn } from './useEpoch';

// Sigil Provenance
export {
  useProvenanceIdentity,
  signSigilWithIdentity,
  verifySigilProvenance,
} from './useProvenanceIdentity';
export type { UseProvenanceIdentityReturn } from './useProvenanceIdentity';
