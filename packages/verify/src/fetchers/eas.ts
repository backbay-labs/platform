/**
 * Ethereum Attestation Service (EAS) fetcher
 *
 * Fetches attestations from EAS on supported chains.
 */

import { createPublicClient, http, type Chain } from 'viem';
import { base, arbitrum, optimism, mainnet } from 'viem/chains';

// EAS GraphQL endpoints
const EAS_GRAPHQL: Record<number, string> = {
  1: 'https://easscan.org/graphql',
  10: 'https://optimism.easscan.org/graphql',
  42161: 'https://arbitrum.easscan.org/graphql',
  8453: 'https://base.easscan.org/graphql',
};

const CHAINS: Record<number, Chain> = {
  1: mainnet,
  10: optimism,
  42161: arbitrum,
  8453: base,
};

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
 * @param receiptHash - The receipt hash to look up
 * @param chainId - Chain ID (8453 for Base, etc.)
 * @returns EAS entry or null if not found
 */
export async function fetchFromEAS(
  receiptHash: string,
  chainId: number,
  runId?: string,
): Promise<EASEntry | null> {
  const graphqlUrl = EAS_GRAPHQL[chainId];
  if (!graphqlUrl) {
    console.error(`EAS not available on chain ${chainId}`);
    return null;
  }

  const normalizedHash = receiptHash.startsWith('0x')
    ? receiptHash
    : `0x${receiptHash}`;

  try {
    const att =
      (await fetchAttestationByValue(graphqlUrl, normalizedHash)) ??
      (runId && runId !== normalizedHash
        ? await fetchAttestationByValue(graphqlUrl, runId)
        : null);

    if (!att) {
      return null;
    }

    // Get block number from transaction
    const chain = CHAINS[chainId];
    const client = createPublicClient({
      chain,
      transport: http(),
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
 * Get EAS schema for Cyntra RunReceipt
 */
export async function getCyntraSchema(chainId: number): Promise<string | null> {
  const graphqlUrl = EAS_GRAPHQL[chainId];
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
