import { Contract, RpcProvider, selector } from 'starknet';
import { STARKNET_TOKENS } from './tokenRegistry';

const MEMBRANE_URL =
  process.env.NEXT_PUBLIC_MEMBRANE_URL || 'http://localhost:7331';
const DEFAULT_STARKNET_RPC =
  process.env.NEXT_PUBLIC_STARKNET_RPC_URL ||
  'https://starknet-mainnet.public.blastapi.io';
const DEFAULT_STARKNET_CHAIN_ID =
  process.env.NEXT_PUBLIC_STARKNET_CHAIN_ID || 'SN_MAIN';
const ETH_TOKEN_ADDRESS =
  process.env.NEXT_PUBLIC_STARKNET_ETH_TOKEN ||
  '0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7';

export interface ControllerConnectResponse {
  connectionId: string;
  keychainUrl: string;
  expiresAt: string;
}

export interface ControllerSession {
  valid: boolean;
  address?: string;
  chainId?: string;
  expiresAt?: string;
  policies?: unknown;
}

export interface ControllerExecuteResponse {
  transactionId: string;
  transactionHash: string;
  status: string;
}

export interface ControllerTransactionSummary {
  id: string;
  transactionHash: string;
  status: string;
  createdAt: string;
  error?: string;
}

const ERC20_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    inputs: [{ name: 'account', type: 'felt' }],
    outputs: [{ name: 'balance', type: 'Uint256' }],
    stateMutability: 'view',
  },
];

export async function connectStarknetController(params: {
  redirectUrl: string;
  chainId?: string;
  preset?: string;
}): Promise<ControllerConnectResponse> {
  const contracts: Record<string, { name?: string; description?: string; methods: Array<{ name: string; entrypoint: string }> }> = {};
  STARKNET_TOKENS.forEach((token) => {
    if (!token.address) return;
    contracts[token.address] = {
      name: token.name,
      description: `${token.symbol} transfers`,
      methods: [
        {
          name: 'Transfer',
          entrypoint: 'transfer',
        },
      ],
    };
  });
  const response = await fetch(`${MEMBRANE_URL}/controller/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      policies: { contracts },
      chainId: params.chainId ?? DEFAULT_STARKNET_CHAIN_ID,
      redirectUrl: params.redirectUrl,
      preset: params.preset,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to connect to Cartridge');
  }

  return response.json();
}

export async function getControllerSession(sessionId: string): Promise<ControllerSession> {
  const response = await fetch(`${MEMBRANE_URL}/controller/session/${sessionId}`);
  if (!response.ok) {
    return { valid: false };
  }
  return response.json();
}

export async function disconnectController(sessionId: string): Promise<void> {
  await fetch(`${MEMBRANE_URL}/controller/disconnect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  });
}

export async function getStarknetTokenBalance(
  address: string,
  tokenAddress: string
): Promise<bigint> {
  const provider = new RpcProvider({ nodeUrl: DEFAULT_STARKNET_RPC });
  const contract = new Contract(ERC20_ABI, tokenAddress, provider);
  const result = await contract.balanceOf(address);
  const low = BigInt(result.balance?.low ?? 0);
  const high = BigInt(result.balance?.high ?? 0);
  return (high << 128n) + low;
}

export async function getStarknetBalance(address: string): Promise<bigint> {
  return getStarknetTokenBalance(address, ETH_TOKEN_ADDRESS);
}

export async function executeControllerCalls(params: {
  sessionId: string;
  calls: Array<{ contractAddress: string; entrypoint: string; calldata: string[] }>;
}): Promise<ControllerExecuteResponse> {
  const response = await fetch(`${MEMBRANE_URL}/controller/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to execute controller call');
  }
  return response.json();
}

export async function getControllerTransactions(
  sessionId: string,
  limit = 20
): Promise<ControllerTransactionSummary[]> {
  const response = await fetch(
    `${MEMBRANE_URL}/controller/session/${sessionId}/transactions?limit=${limit}`
  );
  if (!response.ok) {
    return [];
  }
  const data = (await response.json()) as {
    transactions?: ControllerTransactionSummary[];
  };
  return data.transactions ?? [];
}

export async function getStarknetTransferEvents(params: {
  address: string;
  tokenAddress: string;
  maxBlockRange: number;
}): Promise<
  Array<{
    transactionHash: string;
    blockNumber: number;
    from: string;
    to: string;
    value: bigint;
  }>
> {
  const provider = new RpcProvider({ nodeUrl: DEFAULT_STARKNET_RPC });
  const latest = await provider.getBlock('latest');
  const latestBlock = typeof latest.block_number === 'number' ? latest.block_number : 0;
  const fromBlock = Math.max(latestBlock - params.maxBlockRange, 0);
  const transferSelector = selector.getSelectorFromName('Transfer');
  const events = await provider.getEvents({
    address: params.tokenAddress,
    from_block: { block_number: fromBlock },
    to_block: { block_number: latestBlock },
    keys: [[transferSelector]],
    chunk_size: 50,
  });

  const target = params.address.toLowerCase();
  return (events.events ?? [])
    .map((event) => {
      const [from, to, low, high] = event.data;
      const value = (BigInt(high ?? 0) << 128n) + BigInt(low ?? 0);
      return {
        transactionHash: event.transaction_hash ?? '',
        blockNumber: event.block_number ?? 0,
        from: (from ?? '').toLowerCase(),
        to: (to ?? '').toLowerCase(),
        value,
      };
    })
    .filter((event) => event.from === target || event.to === target);
}
