import type { PurseChain } from '@/state/purseStore';

export interface TokenDescriptor {
  id: string;
  chain: PurseChain;
  symbol: string;
  name: string;
  decimals: number;
  address?: string;
  mint?: string;
  isNative?: boolean;
}

const DEFAULT_EVM_META = { name: 'EVM', symbol: 'ETH', decimals: 18 };

const EVM_CHAIN_META: Record<string, { name: string; symbol: string; decimals: number }> = {
  '1': { name: 'Ethereum', symbol: 'ETH', decimals: 18 },
  '8453': { name: 'Base', symbol: 'ETH', decimals: 18 },
  '137': { name: 'Polygon', symbol: 'MATIC', decimals: 18 },
};

const EVM_USDC_ADDRESSES: Record<string, string> = {
  '1':
    process.env.NEXT_PUBLIC_EVM_USDC_MAINNET ??
    '0xA0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  '8453':
    process.env.NEXT_PUBLIC_EVM_USDC_BASE ??
    '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  '137':
    process.env.NEXT_PUBLIC_EVM_USDC_POLYGON ??
    '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
};

const STARKNET_ETH_ADDRESS =
  process.env.NEXT_PUBLIC_STARKNET_ETH_TOKEN ??
  '0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7';
const STARKNET_USDC_ADDRESS =
  process.env.NEXT_PUBLIC_STARKNET_USDC_TOKEN ??
  '0x053c91253bc9682c04929ca02ed00b3e423f6710d2ee7e0d5ebb16a5b65d4a5';

const SOLANA_USDC_MINT =
  process.env.NEXT_PUBLIC_SOLANA_USDC_MINT ??
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

export function getEvmChainMeta(chainId?: string | null) {
  if (!chainId) return DEFAULT_EVM_META;
  return EVM_CHAIN_META[chainId] ?? DEFAULT_EVM_META;
}

export function getEvmTokens(chainId?: string | null): TokenDescriptor[] {
  const meta = getEvmChainMeta(chainId);
  const nativeToken: TokenDescriptor = {
    id: `evm-native-${chainId ?? 'unknown'}`,
    chain: 'evm',
    symbol: meta.symbol,
    name: meta.name,
    decimals: meta.decimals,
    isNative: true,
  };

  if (!chainId || !EVM_USDC_ADDRESSES[chainId]) {
    return [nativeToken];
  }

  return [
    nativeToken,
    {
      id: `evm-usdc-${chainId}`,
      chain: 'evm',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      address: EVM_USDC_ADDRESSES[chainId],
    },
  ];
}

export const STARKNET_TOKENS: TokenDescriptor[] = [
  {
    id: 'starknet-eth',
    chain: 'starknet',
    symbol: 'ETH',
    name: 'Ether',
    decimals: 18,
    address: STARKNET_ETH_ADDRESS,
    isNative: true,
  },
  {
    id: 'starknet-usdc',
    chain: 'starknet',
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    address: STARKNET_USDC_ADDRESS,
  },
];

export const SOLANA_TOKENS: TokenDescriptor[] = [
  {
    id: 'solana-sol',
    chain: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    decimals: 9,
    isNative: true,
  },
  {
    id: 'solana-usdc',
    chain: 'solana',
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    mint: SOLANA_USDC_MINT,
  },
];

export function getChainTokens(chain: PurseChain, chainId?: string | null): TokenDescriptor[] {
  if (chain === 'evm') return getEvmTokens(chainId);
  if (chain === 'starknet') return STARKNET_TOKENS;
  if (chain === 'solana') return SOLANA_TOKENS;
  return [];
}
