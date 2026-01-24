/**
 * Crystallization Types
 * Types for on-chain sigil attestation via EAS
 */

/**
 * Configuration for crystallization on a specific chain
 */
export interface CrystallizationConfig {
  /** Chain ID (8453 = Base mainnet) */
  chainId: number;
  /** Chain name for display */
  chainName: string;
  /** EAS contract address */
  easContractAddress: `0x${string}`;
  /** Schema UID for sigil attestations */
  schemaUid: `0x${string}`;
  /** RPC URL for the chain */
  rpcUrl: string;
  /** Block explorer URL */
  explorerUrl: string;
  /** EAS explorer URL */
  easExplorerUrl: string;
}

/**
 * Result of a successful crystallization
 */
export interface CrystallizationResult {
  /** EAS attestation UID */
  attestationUid: string;
  /** Chain ID where attested */
  chainId: number;
  /** IPFS CID of sigil metadata */
  ipfsCid: string;
  /** Transaction hash */
  txHash: `0x${string}`;
  /** Attestation timestamp (unix seconds) */
  attestedAt: number;
}

/**
 * Status of crystallization process
 */
export interface CrystallizationStatus {
  /** Current step in the process */
  step: 'idle' | 'uploading' | 'attesting' | 'confirming' | 'complete' | 'error';
  /** Progress percentage (0-100) */
  progress: number;
  /** Error message if step is 'error' */
  error?: string;
  /** Result if step is 'complete' */
  result?: CrystallizationResult;
}

/**
 * Metadata structure stored on IPFS
 */
export interface SigilMetadata {
  /** Sigil ID */
  id: string;
  /** Creator seed */
  seed: string;
  /** Original intention */
  intention: string;
  /** Visual style */
  style: string;
  /** Complexity level (1-10) */
  complexity: number;
  /** Color palette */
  palette: string;
  /** Rarity tier */
  rarity: string;
  /** Trait information */
  traits: {
    symmetry: string;
    glyphCount: number;
    nodeCount: number;
    hasInnerCircle: boolean;
    hasOuterRing: boolean;
    hasRunicMarks: boolean;
    hasConcentric: boolean;
    specialElement?: string;
  };
  /** SVG content for rendering */
  svg: string;
  /** Provenance data (if signed) */
  provenance?: {
    creator_pubkey: string;
    signature: string;
    content_hash: string;
    epoch_id: string;
    epoch_state_hash: string;
    created_at: number;
    parent_id?: string;
  };
  /** Creation timestamp */
  createdAt: string;
  /** Crystallization timestamp */
  crystallizedAt: string;
}

/**
 * EAS attestation data schema
 * Schema string: "string sigil_id,bytes32 content_hash,string ipfs_cid,bytes32 creator_pubkey"
 */
export interface SigilAttestationData {
  /** Sigil ID */
  sigil_id: string;
  /** Keccak256 hash of canonical sigil data */
  content_hash: `0x${string}`;
  /** IPFS CID of metadata */
  ipfs_cid: string;
  /** Creator's Ed25519 public key (as bytes32) */
  creator_pubkey: `0x${string}`;
}

/**
 * Wallet connection state
 */
export interface WalletState {
  /** Whether wallet is connected */
  connected: boolean;
  /** Connected address (if connected) */
  address?: `0x${string}`;
  /** Current chain ID */
  chainId?: number;
  /** Whether on correct chain for crystallization */
  onCorrectChain: boolean;
}

/**
 * Progress callback for crystallization steps
 */
export type CrystallizationProgressCallback = (status: CrystallizationStatus) => void;
