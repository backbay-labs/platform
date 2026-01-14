/**
 * Solana Aegis fetcher
 *
 * Fetches attestations from Cyntra's Aegis programs on Solana.
 */

import { Connection, PublicKey } from '@solana/web3.js';

// Aegis program IDs (placeholder - will be updated after deployment)
const AEGIS_REGISTRY_PROGRAM = 'AegisReg1111111111111111111111111111111111';
const AEGIS_FEE_MARKET_PROGRAM = 'AegisFee1111111111111111111111111111111111';

// Cluster endpoints
const CLUSTER_ENDPOINTS: Record<string, string> = {
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
  devnet: 'https://api.devnet.solana.com',
  testnet: 'https://api.testnet.solana.com',
};

export interface SolanaEntry {
  slot: number;
  receiptHash: string;
  verified: boolean;
  attestationCount: number;
  requiredQuorum: number;
  attesters: string[];
}

function normalizeReceiptHash(receiptHash: string): string {
  return receiptHash.startsWith('0x') ? receiptHash.slice(2) : receiptHash;
}

/**
 * Fetch attestation from Solana Aegis Registry.
 *
 * @param receiptHash - The receipt hash to look up
 * @param cluster - Solana cluster
 * @returns Solana entry or null if not found
 */
export async function fetchFromSolana(
  receiptHash: string,
  cluster: 'mainnet-beta' | 'devnet' | 'testnet',
): Promise<SolanaEntry | null> {
  const endpoint = CLUSTER_ENDPOINTS[cluster];
  const connection = new Connection(endpoint, 'confirmed');

  try {
    // Derive PDA for receipt account
    const normalizedHash = normalizeReceiptHash(receiptHash);
    const receiptSeed = Buffer.from(normalizedHash.slice(0, 32));
    const [receiptPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('receipt'), receiptSeed],
      new PublicKey(AEGIS_REGISTRY_PROGRAM),
    );

    // Fetch account data
    const accountInfo = await connection.getAccountInfo(receiptPDA);

    if (!accountInfo) {
      // Try looking up by task in fee market
      return await fetchFromFeeMarket(connection, receiptHash);
    }

    // Parse receipt account data
    // Account layout (placeholder):
    // 0-32: receipt_hash
    // 32-40: slot (u64)
    // 40-41: attestation_count (u8)
    // 41-42: required_quorum (u8)
    // 42+: attesters (32 bytes each)

    const data = accountInfo.data;
    const storedReceiptHash = Buffer.from(data.slice(0, 32)).toString('hex');
    const slot = Number(data.readBigUInt64LE(32));
    const attestationCount = data[40];
    const requiredQuorum = data[41];

    const attesters: string[] = [];
    for (let i = 0; i < attestationCount; i++) {
      const start = 42 + i * 32;
      const attester = new PublicKey(data.slice(start, start + 32));
      attesters.push(attester.toBase58());
    }

    return {
      slot,
      receiptHash: `0x${storedReceiptHash}`,
      verified: attestationCount >= requiredQuorum,
      attestationCount,
      requiredQuorum,
      attesters,
    };
  } catch (error) {
    console.error('Solana fetch error:', error);
    return null;
  }
}

/**
 * Fallback: fetch from fee market task account
 */
async function fetchFromFeeMarket(
  connection: Connection,
  receiptHash: string,
): Promise<SolanaEntry | null> {
  try {
    const normalizedHash = normalizeReceiptHash(receiptHash);
    const receiptSeed = Buffer.from(normalizedHash.slice(0, 32));
    const [taskPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('task'), receiptSeed],
      new PublicKey(AEGIS_FEE_MARKET_PROGRAM),
    );

    const accountInfo = await connection.getAccountInfo(taskPDA);

    if (!accountInfo) {
      return null;
    }

    // Parse task account (simplified)
    const data = accountInfo.data;
    const storedReceiptHash = Buffer.from(data.slice(0, 32)).toString('hex');
    const slot = Number(data.readBigUInt64LE(32));
    const status = data[40]; // 0=OPEN, 1=CLAIMED, 2=SUBMITTED, 3=FINALIZED

    return {
      slot,
      receiptHash: `0x${storedReceiptHash}`,
      verified: status === 3, // FINALIZED
      attestationCount: status >= 2 ? 1 : 0,
      requiredQuorum: 1,
      attesters: [],
    };
  } catch {
    return null;
  }
}

/**
 * Get latest slot from Solana
 */
export async function getLatestSlot(
  cluster: 'mainnet-beta' | 'devnet' | 'testnet',
): Promise<number | null> {
  const endpoint = CLUSTER_ENDPOINTS[cluster];
  const connection = new Connection(endpoint, 'confirmed');

  try {
    return await connection.getSlot();
  } catch {
    return null;
  }
}
