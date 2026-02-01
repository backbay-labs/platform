/**
 * Sigil Verification Types
 * Three-layer verification system for the Living Sigil Network
 */

/**
 * Layer 0: Cryptographic signature verification result
 */
export interface Layer0SignatureResult {
  /** Whether the Ed25519 signature is valid */
  verified: boolean;
  /** Creator public key (hex) */
  creator: string;
  /** Content hash that was signed (0x-prefixed) */
  contentHash: string;
  /** Error message if verification failed */
  error?: string;
}

/**
 * Layer 1: Registry verification result
 */
export interface Layer1RegistryResult {
  /** Whether sigil exists in registry */
  verified: boolean;
  /** Epoch registration timestamp (ms) */
  registeredAt?: number;
  /** Epoch ID when registered */
  epochId?: string;
  /** Error message if verification failed */
  error?: string;
}

/**
 * Layer 2: On-chain attestation verification result
 */
export interface Layer2OnchainResult {
  /** Whether on-chain attestation exists and is valid */
  verified: boolean;
  /** EAS attestation UID */
  attestationUid?: string;
  /** Chain ID (8453 = Base mainnet) */
  chainId?: number;
  /** IPFS CID of stored data */
  ipfsCid?: string;
  /** Transaction hash of attestation */
  txHash?: string;
  /** Error message if verification failed */
  error?: string;
}

/**
 * Overall verification status
 */
export type VerificationStatus = 'verified' | 'partial' | 'unverified';

/**
 * Complete verification result across all layers
 */
export interface VerificationResult {
  /** Layer 0: Ed25519 signature verification */
  layer0_signature: Layer0SignatureResult;
  /** Layer 1: Registry verification */
  layer1_registry: Layer1RegistryResult;
  /** Layer 2: On-chain attestation verification */
  layer2_onchain: Layer2OnchainResult;
  /** Overall verification status */
  overall: VerificationStatus;
  /** Timestamp when verification was performed (ms) */
  verifiedAt: number;
}

/**
 * Verification level for partial verification
 */
export type VerificationLevel = 'signature' | 'registry' | 'onchain';

/**
 * Verification options
 */
export interface VerificationOptions {
  /** Skip Layer 1 registry check */
  skipRegistry?: boolean;
  /** Skip Layer 2 on-chain check */
  skipOnchain?: boolean;
  /** Timeout for verification operations (ms) */
  timeout?: number;
}

/**
 * Chain configuration for on-chain verification
 */
export interface ChainConfig {
  /** Chain ID */
  chainId: number;
  /** Chain name */
  name: string;
  /** RPC URL */
  rpcUrl: string;
  /** EAS contract address */
  easAddress: `0x${string}`;
  /** Block explorer URL */
  explorerUrl: string;
}

/**
 * IPFS gateway configuration
 */
export interface IpfsConfig {
  /** Gateway URL template (use {cid} placeholder) */
  gatewayUrl: string;
}

/**
 * Default chain config for Base mainnet
 */
export const BASE_MAINNET_CONFIG: ChainConfig = {
  chainId: 8453,
  name: 'Base',
  rpcUrl: 'https://mainnet.base.org',
  easAddress: '0x4200000000000000000000000000000000000021',
  explorerUrl: 'https://basescan.org',
};

/**
 * Default IPFS config
 */
export const DEFAULT_IPFS_CONFIG: IpfsConfig = {
  gatewayUrl: 'https://ipfs.io/ipfs/{cid}',
};
