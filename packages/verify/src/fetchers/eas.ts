/**
 * Ethereum Attestation Service (EAS) fetcher
 *
 * Fetches attestations from EAS on supported chains.
 *
 * ## Configuration
 *
 * Pass an `EASConfig` object to override defaults:
 *
 * ```ts
 * const config: EASConfig = {
 *   chainId: 8453,
 *   graphqlUrl: 'https://my-graphql.example.com/graphql',  // Custom GraphQL endpoint
 *   rpcUrl: 'https://my-rpc.example.com',                   // Custom RPC for tx lookups
 * };
 *
 * const result = await fetchFromEAS(receiptHash, config);
 * ```
 *
 * @module
 */

import { createPublicClient, http, type Chain } from 'viem';
import { base, arbitrum, optimism, mainnet } from 'viem/chains';

/** Supported EAS chain IDs */
export type EASChainId = 1 | 10 | 42161 | 8453;

/**
 * Configuration for EAS verification.
 */
export interface EASConfig {
  /** Chain ID (required) */
  chainId: number;
  /** Custom GraphQL endpoint URL (optional; defaults to public EASScan endpoint) */
  graphqlUrl?: string;
  /** Custom RPC URL for transaction lookups (optional; defaults to public RPC) */
  rpcUrl?: string;
}

/** Default EAS GraphQL endpoints per chain */
export const DEFAULT_EAS_GRAPHQL: Record<number, string> = {
  1: 'https://easscan.org/graphql',
  10: 'https://optimism.easscan.org/graphql',
  42161: 'https://arbitrum.easscan.org/graphql',
  8453: 'https://base.easscan.org/graphql',
};

// Legacy alias for backward compatibility
const EAS_GRAPHQL = DEFAULT_EAS_GRAPHQL;

/** Viem chain configs per chain ID */
export const EAS_CHAINS: Record<number, Chain> = {
  1: mainnet,
  10: optimism,
  42161: arbitrum,
  8453: base,
};

// Legacy alias
const CHAINS = EAS_CHAINS;

export interface EASEntry {
  uid: string;
  attester: string;
  attesterPubkey: string;
  data: string;
  signature: string;
  blockNumber: number;
  timestamp: string;
  schemaId: string;
}

/**
 * Fetch an EAS attestation by receipt hash.
 *
 * Supports two call signatures:
 *
 * 1. Config object (recommended):
 *    ```ts
 *    fetchFromEAS(receiptHash, {
 *      chainId: 8453,
 *      graphqlUrl: 'https://my-graphql.example.com',
 *      rpcUrl: 'https://my-rpc.example.com',
 *    }, runId);
 *    ```
 *
 * 2. Legacy:
 *    ```ts
 *    fetchFromEAS(receiptHash, 8453, runId);
 *    ```
 *
 * @param receiptHash - The receipt hash to look up (0x-prefixed or raw hex)
 * @param configOrChainId - EASConfig object or chain ID number (legacy)
 * @param runId - Optional run ID for fallback search
 * @returns EAS entry or null if not found
 */
export async function fetchFromEAS(
  receiptHash: string,
  configOrChainId: EASConfig | number,
  runId?: string,
): Promise<EASEntry | null> {
  // Normalize config: support both new config object and legacy signature
  const config: EASConfig =
    typeof configOrChainId === 'number'
      ? { chainId: configOrChainId }
      : configOrChainId;

  const { chainId, graphqlUrl, rpcUrl } = config;

  const effectiveGraphqlUrl = graphqlUrl ?? EAS_GRAPHQL[chainId];
  if (!effectiveGraphqlUrl) {
    console.error(`EAS not available on chain ${chainId}`);
    return null;
  }

  const normalizedHash = receiptHash.startsWith('0x')
    ? receiptHash
    : `0x${receiptHash}`;

  try {
    const att =
      (await fetchAttestationByValue(effectiveGraphqlUrl, normalizedHash)) ??
      (runId && runId !== normalizedHash
        ? await fetchAttestationByValue(effectiveGraphqlUrl, runId)
        : null);

    if (!att) {
      return null;
    }

    // Get block number from transaction
    const chain = CHAINS[chainId];
    const transport = rpcUrl ? http(rpcUrl) : http();
    const client = createPublicClient({
      chain,
      transport,
    });

    let blockNumber = 0;
    try {
      const tx = await client.getTransaction({ hash: att.txid as `0x${string}` });
      blockNumber = Number(tx.blockNumber);
    } catch {
      // Ignore transaction fetch errors
    }

    return {
      uid: att.id,
      attester: att.attester,
      attesterPubkey: att.attester, // In EAS, attester is the signer
      data: att.data,
      signature: att.data, // EAS data includes signature
      blockNumber,
      timestamp: new Date(att.time * 1000).toISOString(),
      schemaId: att.schemaId,
    };
  } catch (error) {
    console.error('EAS fetch error:', error);
    return null;
  }
}

async function fetchAttestationByValue(
  graphqlUrl: string,
  value: string,
): Promise<{
  id: string;
  attester: string;
  txid: string;
  data: string;
  time: number;
  schemaId: string;
} | null> {
  const query = `
    query GetAttestation($value: String!) {
      attestations(
        where: {
          decodedDataJson: { _contains: $value }
        }
        first: 1
        orderBy: time
        orderDirection: desc
      ) {
        id
        attester
        recipient
        refUID
        revocable
        revocationTime
        expirationTime
        time
        txid
        data
        decodedDataJson
        schemaId
      }
    }
  `;

  const response = await fetch(graphqlUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      variables: { value },
    }),
  });

  if (!response.ok) {
    return null;
  }

  const result = await response.json();
  const attestations = result.data?.attestations;

  if (!attestations || attestations.length === 0) {
    return null;
  }

  return attestations[0];
}

/**
 * Get EAS schema for Cyntra RunReceipt.
 *
 * @param configOrChainId - EASConfig object or chain ID number
 * @returns Schema ID or null if not found
 */
export async function getCyntraSchema(
  configOrChainId: EASConfig | number,
): Promise<string | null> {
  const config: EASConfig =
    typeof configOrChainId === 'number'
      ? { chainId: configOrChainId }
      : configOrChainId;

  const graphqlUrl = config.graphqlUrl ?? EAS_GRAPHQL[config.chainId];
  if (!graphqlUrl) {
    return null;
  }

  try {
    const query = `
      query GetSchemas {
        schemas(
          where: {
            creator: "cyntra.eth"
          }
        ) {
          id
          schema
          creator
          resolver
          revocable
        }
      }
    `;

    const response = await fetch(graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      return null;
    }

    const result = await response.json();
    const schemas = result.data?.schemas;

    if (!schemas || schemas.length === 0) {
      return null;
    }

    return schemas[0].id;
  } catch {
    return null;
  }
}
