import { Contract, RpcProvider } from 'starknet';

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
  const response = await fetch(`${MEMBRANE_URL}/controller/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      policies: { contracts: {} },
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

export async function getStarknetBalance(address: string): Promise<bigint> {
  const provider = new RpcProvider({ nodeUrl: DEFAULT_STARKNET_RPC });
  const contract = new Contract(ERC20_ABI, ETH_TOKEN_ADDRESS, provider);
  const result = await contract.balanceOf(address);
  const low = BigInt(result.balance?.low ?? 0);
  const high = BigInt(result.balance?.high ?? 0);
  return (high << 128n) + low;
}
