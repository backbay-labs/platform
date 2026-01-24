/**
 * Crystallization Configuration
 * Chain-specific settings for EAS attestations
 */

import type { CrystallizationConfig } from './types';

/**
 * EAS Schema for Sigil attestations
 * Fields: sigil_id (string), content_hash (bytes32), ipfs_cid (string), creator_pubkey (bytes32)
 */
export const SIGIL_EAS_SCHEMA = 'string sigil_id,bytes32 content_hash,string ipfs_cid,bytes32 creator_pubkey';

/**
 * Base mainnet configuration
 */
export const BASE_MAINNET_CONFIG: CrystallizationConfig = {
  chainId: 8453,
  chainName: 'Base',
  easContractAddress: '0x4200000000000000000000000000000000000021',
  // Schema UID for sigil attestations on Base mainnet
  // This should be registered via EAS schema registry before production use
  schemaUid: '0xb16fa048b0d597f5a821747eba64efa4762ee5143e9a80600d0005386edfc995',
  rpcUrl: 'https://mainnet.base.org',
  explorerUrl: 'https://basescan.org',
  easExplorerUrl: 'https://base.easscan.org',
};

/**
 * Base Sepolia testnet configuration (for development)
 */
export const BASE_SEPOLIA_CONFIG: CrystallizationConfig = {
  chainId: 84532,
  chainName: 'Base Sepolia',
  easContractAddress: '0x4200000000000000000000000000000000000021',
  // Schema UID for sigil attestations on Base Sepolia
  schemaUid: '0xb16fa048b0d597f5a821747eba64efa4762ee5143e9a80600d0005386edfc995',
  rpcUrl: 'https://sepolia.base.org',
  explorerUrl: 'https://sepolia.basescan.org',
  easExplorerUrl: 'https://base-sepolia.easscan.org',
};

/**
 * Supported chain configurations
 */
export const CHAIN_CONFIGS: Record<number, CrystallizationConfig> = {
  8453: BASE_MAINNET_CONFIG,
  84532: BASE_SEPOLIA_CONFIG,
};

/**
 * Default chain for crystallization
 */
export const DEFAULT_CHAIN_ID = 8453; // Base mainnet

/**
 * Get configuration for a chain
 */
export function getChainConfig(chainId: number): CrystallizationConfig | undefined {
  return CHAIN_CONFIGS[chainId];
}

/**
 * Get the default configuration
 */
export function getDefaultConfig(): CrystallizationConfig {
  return BASE_MAINNET_CONFIG;
}

/**
 * Check if a chain is supported for crystallization
 */
export function isChainSupported(chainId: number): boolean {
  return chainId in CHAIN_CONFIGS;
}

/**
 * Get BaseScan URL for a transaction
 */
export function getTransactionUrl(txHash: string, chainId: number = DEFAULT_CHAIN_ID): string {
  const config = getChainConfig(chainId) ?? getDefaultConfig();
  return `${config.explorerUrl}/tx/${txHash}`;
}

/**
 * Get EAS attestation URL
 */
export function getAttestationUrl(uid: string, chainId: number = DEFAULT_CHAIN_ID): string {
  const config = getChainConfig(chainId) ?? getDefaultConfig();
  return `${config.easExplorerUrl}/attestation/view/${uid}`;
}

/**
 * Get IPFS gateway URL for a CID
 */
export function getIpfsUrl(cid: string): string {
  return `https://w3s.link/ipfs/${cid}`;
}
