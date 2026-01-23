'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import * as QRCode from 'qrcode';
import { PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import {
  createTransferInstruction,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import { useAuthStore } from '@/state/authStore';
import { usePurseStore, type PurseChain } from '@/state/purseStore';
import { setWalletSessionToken } from '@/lib/api/client';
import {
  connectEvmWallet,
  disconnectEvmWallet,
  getEvmAccounts,
  getEvmBalance,
  getEvmChainId,
  getEvmProviderLabel,
  subscribeEvmEvents,
  estimateEvmFee,
  sendEvmTransaction,
  readErc20Balance,
  getEvmBlockNumber,
  getEvmBlockTimestamp,
  getEvmTokenTransferLogs,
} from '@/lib/wallet/evmWallet';
import {
  connectStarknetController,
  disconnectController,
  executeControllerCalls,
  getControllerSession,
  getControllerTransactions,
  getStarknetBalance,
  getStarknetTokenBalance,
  getStarknetTransferEvents,
} from '@/lib/wallet/starknetController';
import { formatUnits, parseUnits, toNumberSafe } from '@/lib/wallet/format';
import {
  getChainTokens,
  getEvmChainMeta,
  type TokenDescriptor,
} from '@/lib/wallet/tokenRegistry';
import { useSolanaWallet } from '@/hooks/useSolanaWallet';

const BALANCE_TTL_MS = 60_000;
const BALANCE_RETRY_COOLDOWN_MS = 20_000;
const HISTORY_BLOCK_RANGE = 5_000;
const STARKNET_EVENT_RANGE = 1_000;

const reveal = keyframes`
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const PurseRoot = styled.section`
  position: relative;
  min-height: 100%;
  padding: 24px 28px;
  border-radius: 18px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background:
    radial-gradient(circle at top left, rgba(212, 168, 75, 0.12), transparent 45%),
    radial-gradient(circle at 15% 80%, rgba(95, 125, 255, 0.08), transparent 50%),
    linear-gradient(135deg, rgba(10, 10, 12, 0.85), rgba(8, 9, 14, 0.65));
  box-shadow:
    0 18px 40px rgba(0, 0, 0, 0.35),
    inset 0 0 0 1px rgba(255, 255, 255, 0.02);
  overflow: hidden;
  animation: ${reveal} 420ms ease-out;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(90deg, rgba(212, 168, 75, 0.06) 1px, transparent 1px),
      linear-gradient(180deg, rgba(212, 168, 75, 0.06) 1px, transparent 1px);
    background-size: 32px 32px;
    opacity: 0.25;
    pointer-events: none;
  }
`;

const PurseHeader = styled.div`
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  z-index: 1;
`;

const HeaderTitle = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const Subtitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  letter-spacing: 0.04em;
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const HeaderButton = styled.button`
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(12, 14, 18, 0.8);
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const StatusChip = styled.div<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  background: ${({ $active }) =>
    $active ? 'rgba(72, 187, 120, 0.14)' : 'rgba(212, 168, 75, 0.12)'};
  color: ${({ $active, theme }) =>
    $active ? '#8fe2b2' : theme.colors.gold};
  border: 1px solid
    ${({ $active }) =>
      $active ? 'rgba(72, 187, 120, 0.4)' : 'rgba(212, 168, 75, 0.35)'};
`;

const StatusDot = styled.span<{ $active: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $active }) => ($active ? '#7ee0a0' : '#d4a84b')};
  box-shadow: 0 0 6px ${({ $active }) => ($active ? '#7ee0a0' : '#d4a84b')};
`;

const ErrorBanner = styled.div`
  margin: 0 0 14px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(196, 92, 92, 0.4);
  background: rgba(196, 92, 92, 0.12);
  color: #f2b4b4;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  z-index: 1;
  position: relative;
`;

const PurseGrid = styled.div`
  position: relative;
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.9fr);
  grid-template-areas:
    'balance transfer'
    'connections transfer'
    'history swaps'
    'assets assets';
  z-index: 1;
`;

const Panel = styled.div`
  background: rgba(12, 14, 18, 0.8);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 14px;
  padding: 16px 18px;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.02);
`;

const PanelTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 12px;
`;

const BalancePanel = styled(Panel)`
  grid-area: balance;
`;

const BalanceValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 28px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

const BalanceHint = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textDim};
  margin-top: 6px;
`;

const BalanceMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  gap: 12px;
`;

const BalanceTimestamp = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const BalanceRefresh = styled.button`
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: transparent;
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

const BalanceBreakdown = styled.div`
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const BalanceRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const BalanceChain = styled.span`
  text-transform: uppercase;
  letter-spacing: 0.12em;
`;

const BalanceAmount = styled.span`
  color: ${({ theme }) => theme.colors.textBright};
  display: inline-flex;
  align-items: center;
  gap: 8px;
`;

const StalePill = styled.span`
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(212, 168, 75, 0.15);
  color: ${({ theme }) => theme.colors.gold};
  font-size: 9px;
  letter-spacing: 0.1em;
`;

const ConnectionsPanel = styled(Panel)`
  grid-area: connections;
`;

const ChainGrid = styled.div`
  display: grid;
  gap: 12px;
`;

const ChainCard = styled.div<{ $connected: boolean }>`
  padding: 12px 14px;
  border-radius: 12px;
  background: ${({ $connected }) =>
    $connected ? 'rgba(17, 21, 26, 0.9)' : 'rgba(12, 14, 18, 0.6)'};
  border: 1px solid
    ${({ $connected }) =>
      $connected ? 'rgba(212, 168, 75, 0.45)' : 'rgba(255, 255, 255, 0.06)'};
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ChainHeader = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
`;

const ChainName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const ChainProvider = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ChainAddress = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  word-break: break-all;
`;

const ChainSelect = styled.select`
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 9, 12, 0.85);
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
`;

const ChainHint = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ChainAction = styled.button<{ $connected: boolean }>`
  align-self: flex-start;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid
    ${({ $connected, theme }) =>
      $connected ? theme.colors.borderMid : theme.colors.gold};
  background: ${({ $connected }) =>
    $connected ? 'rgba(255, 255, 255, 0.04)' : 'rgba(212, 168, 75, 0.18)'};
  color: ${({ $connected, theme }) =>
    $connected ? theme.colors.textDim : theme.colors.gold};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    filter: brightness(1.08);
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.4;
  }
`;

const TransferPanel = styled(Panel)`
  grid-area: transfer;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const TransferSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const TransferTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const TransferRow = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TransferInput = styled.input`
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 9, 12, 0.85);
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;

  &:disabled {
    opacity: 0.5;
  }
`;

const TransferSelect = styled.select`
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 9, 12, 0.85);
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;

  &:disabled {
    opacity: 0.5;
  }
`;

const TransferButton = styled.button`
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  background: rgba(212, 168, 75, 0.16);
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    box-shadow: 0 0 12px rgba(212, 168, 75, 0.3);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
`;

const TransferMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TransferActionRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const CopyButton = styled.button`
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 9, 12, 0.65);
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const QRPreview = styled.img`
  width: 140px;
  height: 140px;
  border-radius: 12px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 9, 12, 0.8);
`;

const HistoryPanel = styled(Panel)`
  grid-area: history;
`;

const SwapsPanel = styled(Panel)`
  grid-area: swaps;
`;

const AssetsPanel = styled(Panel)`
  grid-area: assets;
`;

const PanelList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const PanelRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const PanelMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyState = styled.div`
  padding: 12px 0 4px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const ChainPill = styled.span`
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SwapAction = styled.button`
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 9, 12, 0.65);
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const CHAIN_CONFIG: Array<{
  chain: PurseChain;
  label: string;
  provider: string;
}> = [
  { chain: 'evm', label: 'EVM', provider: 'WalletConnect' },
  { chain: 'starknet', label: 'Starknet', provider: 'Cartridge' },
  { chain: 'solana', label: 'Solana', provider: 'Solana Wallet' },
];

interface AssetItem {
  id: string;
  chain: PurseChain;
  symbol: string;
  label: string;
  amount: string;
  meta?: string;
}

interface HistoryItem {
  id: string;
  chain: PurseChain;
  title: string;
  meta: string;
  timestamp: number;
}

interface SwapQuote {
  provider: string;
  amountOut?: string;
  link: string;
}

function formatAddress(address: string) {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

function normalizeChainId(chainId?: string | null) {
  if (!chainId) return null;
  if (chainId.startsWith('0x')) {
    return String(parseInt(chainId, 16));
  }
  return chainId;
}

function isValidEvmAddress(address: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

function isValidStarknetAddress(address: string) {
  return /^0x[0-9a-fA-F]{1,64}$/.test(address);
}

function isValidSolanaAddress(address: string) {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

function buildErc20TransferData(recipient: string, amount: bigint) {
  const method = 'a9059cbb';
  const recipientPadded = recipient.replace(/^0x/, '').padStart(64, '0');
  const amountHex = amount.toString(16).padStart(64, '0');
  return `0x${method}${recipientPadded}${amountHex}`;
}

function buildSwapLink(chain: PurseChain, fromToken: TokenDescriptor, toToken: TokenDescriptor, chainId?: string | null) {
  if (chain === 'solana') {
    return {
      provider: 'Jupiter',
      link: `https://jup.ag/swap/${fromToken.symbol}-${toToken.symbol}`,
    };
  }
  if (chain === 'starknet') {
    const from = fromToken.address ?? '';
    const to = toToken.address ?? '';
    return {
      provider: 'AVNU',
      link: `https://app.avnu.fi/#/swap?tokenFrom=${from}&tokenTo=${to}`,
    };
  }
  const chainSlugMap: Record<string, string> = {
    '1': 'mainnet',
    '8453': 'base',
    '137': 'polygon',
  };
  const chainMeta = getEvmChainMeta(chainId);
  const input = fromToken.isNative ? chainMeta.symbol : fromToken.address ?? chainMeta.symbol;
  const output = toToken.isNative ? chainMeta.symbol : toToken.address ?? chainMeta.symbol;
  const chainParam = chainId ? chainSlugMap[chainId] ?? 'mainnet' : 'mainnet';
  return {
    provider: 'Uniswap',
    link: `https://app.uniswap.org/#/swap?inputCurrency=${input}&outputCurrency=${output}&chain=${chainParam}`,
  };
}

export function PurseSurface() {
  const { connectWallet, disconnectWallet } = useAuthStore();
  const connections = usePurseStore((state) => state.connections);
  const balances = usePurseStore((state) => state.balances);
  const connectChain = usePurseStore((state) => state.connect);
  const setConnection = usePurseStore((state) => state.setConnection);
  const disconnectChain = usePurseStore((state) => state.disconnect);
  const setBalance = usePurseStore((state) => state.setBalance);
  const closePurse = usePurseStore((state) => state.close);

  const {
    address: solanaAddress,
    publicKey: solanaPublicKey,
    connection: solanaConnection,
    connectWallet: connectSolanaWallet,
    disconnectWallet: disconnectSolanaWallet,
    sendTransaction: solanaSendTransaction,
    connected: solanaConnected,
    wallets: solanaWallets,
    selectedWalletName: selectedSolanaWallet,
    selectWallet: selectSolanaWallet,
  } = useSolanaWallet();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [starknetPending, setStarknetPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [balanceErrors, setBalanceErrors] = useState<Partial<Record<PurseChain, string>>>({});
  const [balanceErrorAt, setBalanceErrorAt] = useState<Partial<Record<PurseChain, number>>>({});
  const [balanceSyncing, setBalanceSyncing] = useState<Partial<Record<PurseChain, boolean>>>({});

  // Refs to read current values without creating dependencies (prevents infinite loops)
  const balanceErrorAtRef = useRef(balanceErrorAt);
  balanceErrorAtRef.current = balanceErrorAt;
  const balanceSyncingRef = useRef(balanceSyncing);
  balanceSyncingRef.current = balanceSyncing;
  const [assetItems, setAssetItems] = useState<AssetItem[]>([]);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [swapQuote, setSwapQuote] = useState<SwapQuote | null>(null);

  const [sendChain, setSendChain] = useState<PurseChain>('evm');
  const [sendAssetId, setSendAssetId] = useState<string>('');
  const [sendAmount, setSendAmount] = useState('');
  const [sendRecipient, setSendRecipient] = useState('');
  const [sendFee, setSendFee] = useState<string | null>(null);
  const [sendStatus, setSendStatus] = useState<string | null>(null);

  const [receiveChain, setReceiveChain] = useState<PurseChain>('evm');
  const [receiveQr, setReceiveQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const [swapChain, setSwapChain] = useState<PurseChain>('evm');
  const [swapFromId, setSwapFromId] = useState<string>('');
  const [swapToId, setSwapToId] = useState<string>('');
  const [swapAmount, setSwapAmount] = useState('');

  const starknetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!selectedSolanaWallet && solanaWallets.length === 1) {
      selectSolanaWallet(solanaWallets[0]!.adapter.name);
    }
  }, [selectedSolanaWallet, selectSolanaWallet, solanaWallets]);

  const isSending = sendStatus === 'Sending...';

  const connectedChains = useMemo(
    () =>
      CHAIN_CONFIG.filter((item) => Boolean(connections[item.chain]))
        .map((item) => item.chain),
    [connections]
  );

  const hasConnections = connectedChains.length > 0;
  const evmChainId = normalizeChainId(connections.evm?.chainId ?? null);
  const evmMeta = getEvmChainMeta(evmChainId);

  const totalBalance = useMemo(() => {
    return connectedChains.reduce((sum, chain) => {
      const balance = balances[chain];
      if (!balance) return sum;
      return sum + toNumberSafe(balance.amount);
    }, 0);
  }, [balances, connectedChains]);

  const latestUpdated = useMemo(() => {
    const stamps = Object.values(balances)
      .map((balance) => balance?.updatedAt ?? 0)
      .filter((stamp) => stamp > 0);
    if (!stamps.length) return null;
    return new Date(Math.max(...stamps));
  }, [balances]);

  const sendTokens = useMemo(
    () => getChainTokens(sendChain, evmChainId),
    [sendChain, evmChainId]
  );
  const selectedSendToken = useMemo(() => {
    if (!sendTokens.length) return null;
    return sendTokens.find((token) => token.id === sendAssetId) ?? sendTokens[0];
  }, [sendAssetId, sendTokens]);

  const receiveAddress = useMemo(() => {
    if (receiveChain === 'evm') return connections.evm?.address ?? null;
    if (receiveChain === 'starknet') return connections.starknet?.address ?? null;
    if (receiveChain === 'solana') return connections.solana?.address ?? null;
    return null;
  }, [connections, receiveChain]);

  const swapTokens = useMemo(
    () => getChainTokens(swapChain, evmChainId),
    [swapChain, evmChainId]
  );
  const swapFromToken = useMemo(
    () => swapTokens.find((token) => token.id === swapFromId) ?? swapTokens[0] ?? null,
    [swapFromId, swapTokens]
  );
  const swapToToken = useMemo(
    () => swapTokens.find((token) => token.id === swapToId) ?? swapTokens[1] ?? swapTokens[0] ?? null,
    [swapToId, swapTokens]
  );

  const syncAuthFromConnections = useCallback(() => {
    const active = Object.values(usePurseStore.getState().connections).filter(Boolean);
    if (active.length > 0) {
      connectWallet(active[0]!.address);
    } else {
      disconnectWallet();
    }
  }, [connectWallet, disconnectWallet]);

  const refreshEvmBalance = useCallback(
    async (address: string, chainIdOverride?: string | null) => {
      setBalanceSyncing((prev) => ({ ...prev, evm: true }));
      try {
        const balance = await getEvmBalance(address);
        const meta = getEvmChainMeta(chainIdOverride ?? evmChainId);
        const amount = formatUnits(balance, meta.decimals);
        setBalance('evm', {
          chain: 'evm',
          amount,
          symbol: meta.symbol,
          updatedAt: Date.now(),
        });
        setBalanceErrors((prev) => ({ ...prev, evm: undefined }));
        setBalanceErrorAt((prev) => ({ ...prev, evm: undefined }));
      } catch (error) {
        setBalanceErrors((prev) => ({ ...prev, evm: 'Balance fetch failed' }));
        setBalanceErrorAt((prev) => ({ ...prev, evm: Date.now() }));
      } finally {
        setBalanceSyncing((prev) => ({ ...prev, evm: false }));
      }
    },
    [evmChainId, setBalance]
  );

  const refreshStarknetBalance = useCallback(
    async (address: string) => {
      setBalanceSyncing((prev) => ({ ...prev, starknet: true }));
      try {
        const balance = await getStarknetBalance(address);
        const amount = formatUnits(balance, 18);
        setBalance('starknet', {
          chain: 'starknet',
          amount,
          symbol: 'ETH',
          updatedAt: Date.now(),
        });
        setBalanceErrors((prev) => ({ ...prev, starknet: undefined }));
        setBalanceErrorAt((prev) => ({ ...prev, starknet: undefined }));
      } catch (error) {
        setBalanceErrors((prev) => ({ ...prev, starknet: 'Balance fetch failed' }));
        setBalanceErrorAt((prev) => ({ ...prev, starknet: Date.now() }));
      } finally {
        setBalanceSyncing((prev) => ({ ...prev, starknet: false }));
      }
    },
    [setBalance]
  );

  const refreshSolanaBalance = useCallback(
    async (address: string) => {
      setBalanceSyncing((prev) => ({ ...prev, solana: true }));
      try {
        const lamports = await solanaConnection.getBalance(new PublicKey(address));
        const amount = formatUnits(BigInt(lamports), 9);
        setBalance('solana', {
          chain: 'solana',
          amount,
          symbol: 'SOL',
          updatedAt: Date.now(),
        });
        setBalanceErrors((prev) => ({ ...prev, solana: undefined }));
        setBalanceErrorAt((prev) => ({ ...prev, solana: undefined }));
      } catch (error) {
        setBalanceErrors((prev) => ({ ...prev, solana: 'Balance fetch failed' }));
        setBalanceErrorAt((prev) => ({ ...prev, solana: Date.now() }));
      } finally {
        setBalanceSyncing((prev) => ({ ...prev, solana: false }));
      }
    },
    [setBalance, solanaConnection]
  );

  const refreshAllBalances = useCallback(async (force = false) => {
    if (!hasConnections) return;
    setIsRefreshing(true);
    try {
      const tasks: Promise<void>[] = [];
      const evm = connections.evm;
      const starknet = connections.starknet;
      const solana = connections.solana;
      const now = Date.now();
      // Read from refs to avoid dependency on frequently-changing state
      const errorAt = balanceErrorAtRef.current;
      const syncing = balanceSyncingRef.current;
      const shouldRetry = (chain: PurseChain) =>
        force ||
        !errorAt[chain] ||
        now - (errorAt[chain] ?? 0) > BALANCE_RETRY_COOLDOWN_MS;

      if (evm?.address && !syncing.evm && shouldRetry('evm')) {
        tasks.push(refreshEvmBalance(evm.address, normalizeChainId(evm.chainId)));
      }
      if (starknet?.address && !syncing.starknet && shouldRetry('starknet')) {
        tasks.push(refreshStarknetBalance(starknet.address));
      }
      if (solana?.address && !syncing.solana && shouldRetry('solana')) {
        tasks.push(refreshSolanaBalance(solana.address));
      }

      await Promise.all(tasks);
    } finally {
      setIsRefreshing(false);
    }
  }, [
    connections,
    hasConnections,
    refreshEvmBalance,
    refreshSolanaBalance,
    refreshStarknetBalance,
  ]);

  const refreshAssets = useCallback(async () => {
    const nextAssets: AssetItem[] = [];
    if (connections.evm?.address) {
      try {
        const tokens = getChainTokens('evm', evmChainId);
        for (const token of tokens) {
          if (token.isNative) {
            const balance = await getEvmBalance(connections.evm.address);
            nextAssets.push({
              id: `${token.id}-${connections.evm.address}`,
              chain: 'evm',
              symbol: token.symbol,
              label: token.name,
              amount: formatUnits(balance, token.decimals),
              meta: evmMeta.name,
            });
          } else if (token.address) {
            const balance = await readErc20Balance(connections.evm.address, token.address);
            nextAssets.push({
              id: `${token.id}-${connections.evm.address}`,
              chain: 'evm',
              symbol: token.symbol,
              label: token.name,
              amount: formatUnits(balance, token.decimals),
              meta: evmMeta.name,
            });
          }
        }
      } catch {
        // ignore EVM asset failures
      }
    }

    if (connections.starknet?.address) {
      try {
        const tokens = getChainTokens('starknet');
        for (const token of tokens) {
          if (token.address) {
            const balance = await getStarknetTokenBalance(
              connections.starknet.address,
              token.address
            );
            nextAssets.push({
              id: `${token.id}-${connections.starknet.address}`,
              chain: 'starknet',
              symbol: token.symbol,
              label: token.name,
              amount: formatUnits(balance, token.decimals),
              meta: 'Starknet',
            });
          }
        }
      } catch {
        // ignore Starknet asset failures
      }
    }

    if (connections.solana?.address && solanaPublicKey) {
      try {
        const solTokens = getChainTokens('solana');
        const solBalance = await solanaConnection.getBalance(solanaPublicKey);
        nextAssets.push({
          id: `solana-native-${connections.solana.address}`,
          chain: 'solana',
          symbol: 'SOL',
          label: 'Solana',
          amount: formatUnits(BigInt(solBalance), 9),
          meta: 'Solana',
        });

        const tokenAccounts = await solanaConnection.getParsedTokenAccountsByOwner(
          solanaPublicKey,
          { programId: TOKEN_PROGRAM_ID }
        );
        tokenAccounts.value.forEach((account) => {
          const info = account.account.data.parsed.info;
          const mint = info.mint as string;
          const amount = info.tokenAmount?.uiAmountString ?? '0';
          const known = solTokens.find((token) => token.mint === mint);
          nextAssets.push({
            id: `${mint}-${connections.solana?.address}`,
            chain: 'solana',
            symbol: known?.symbol ?? 'SPL',
            label: known?.name ?? `Token ${mint.slice(0, 6)}`,
            amount,
            meta: 'SPL Token',
          });
        });
      } catch {
        // ignore Solana asset failures
      }
    }

    setAssetItems(nextAssets);
  }, [connections, evmChainId, evmMeta.name, solanaConnection, solanaPublicKey]);

  const refreshHistory = useCallback(async () => {
    const nextHistory: HistoryItem[] = [];

    if (connections.evm?.address) {
      try {
        const tokens = getChainTokens('evm', evmChainId).filter((token) => token.address);
        const latestBlock = await getEvmBlockNumber();
        const fromBlock = Math.max(latestBlock - HISTORY_BLOCK_RANGE, 0);
        const timestampCache = new Map<number, number>();

        for (const token of tokens) {
          if (!token.address) continue;
          const logs = await getEvmTokenTransferLogs({
            tokenAddress: token.address,
            address: connections.evm.address,
            fromBlock,
            toBlock: latestBlock,
          });

          for (const log of logs) {
            if (!timestampCache.has(log.blockNumber)) {
              const ts = await getEvmBlockTimestamp(log.blockNumber);
              timestampCache.set(log.blockNumber, ts || Date.now());
            }
            const timestamp = timestampCache.get(log.blockNumber) ?? Date.now();
            const direction =
              log.to.replace(/^0x/, '') ===
              connections.evm.address.replace(/^0x/, '').toLowerCase()
                ? 'Received'
                : 'Sent';
            nextHistory.push({
              id: `${log.transactionHash}-${token.symbol}`,
              chain: 'evm',
              title: `${direction} ${token.symbol}`,
              meta: `${formatUnits(log.value, token.decimals)} ${token.symbol}`,
              timestamp,
            });
          }
        }
      } catch {
        // ignore EVM history failures
      }
    }

    if (connections.starknet?.address) {
      try {
        const sessionId = connections.starknet.sessionId;
        if (sessionId) {
          const controllerTxs = await getControllerTransactions(sessionId, 8);
          controllerTxs.forEach((tx) => {
            nextHistory.push({
              id: `starknet-${tx.id}`,
              chain: 'starknet',
              title: `Controller Tx ${tx.status}`,
              meta: tx.transactionHash ? tx.transactionHash.slice(0, 12) : 'Pending',
              timestamp: new Date(tx.createdAt).getTime(),
            });
          });
        }

        const tokens = getChainTokens('starknet');
        for (const token of tokens) {
          if (!token.address) continue;
          const events = await getStarknetTransferEvents({
            address: connections.starknet.address,
            tokenAddress: token.address,
            maxBlockRange: STARKNET_EVENT_RANGE,
          });
          events.forEach((event) => {
            const incoming = event.to === connections.starknet.address.toLowerCase();
            nextHistory.push({
              id: `starknet-${event.transactionHash}-${token.symbol}`,
              chain: 'starknet',
              title: `${incoming ? 'Received' : 'Sent'} ${token.symbol}`,
              meta: `${formatUnits(event.value, token.decimals)} ${token.symbol}`,
              timestamp: Date.now(),
            });
          });
        }
      } catch {
        // ignore Starknet history failures
      }
    }

    if (connections.solana?.address && solanaPublicKey) {
      try {
        const signatures = await solanaConnection.getSignaturesForAddress(solanaPublicKey, { limit: 8 });
        signatures.forEach((sig) => {
          nextHistory.push({
            id: sig.signature,
            chain: 'solana',
            title: sig.err ? 'Failed Tx' : 'Confirmed Tx',
            meta: sig.signature.slice(0, 12),
            timestamp: (sig.blockTime ?? Math.floor(Date.now() / 1000)) * 1000,
          });
        });
      } catch {
        // ignore Solana history failures
      }
    }

    nextHistory.sort((a, b) => b.timestamp - a.timestamp);
    setHistoryItems(nextHistory.slice(0, 12));
  }, [connections, evmChainId, solanaConnection, solanaPublicKey]);

  const handleConnect = useCallback(
    async (chain: PurseChain) => {
      setErrorMessage(null);
      if (chain === 'evm') {
        try {
          const { address, chainId } = await connectEvmWallet();
          connectChain(chain, address, { chainId, provider: getEvmProviderLabel() });
          connectWallet(address);
          await refreshEvmBalance(address, normalizeChainId(chainId));
        } catch (error) {
          setErrorMessage(error instanceof Error ? error.message : 'EVM connection failed');
        }
        return;
      }
      if (chain === 'solana') {
        try {
          if (!selectedSolanaWallet) {
            setErrorMessage('Select a Solana wallet');
            return;
          }
          await connectSolanaWallet(selectedSolanaWallet);
        } catch (error) {
          setErrorMessage('Solana connection failed');
        }
        return;
      }
      if (chain === 'starknet') {
        if (starknetTimeoutRef.current) {
          clearTimeout(starknetTimeoutRef.current);
        }
        setStarknetPending(true);
        starknetTimeoutRef.current = setTimeout(() => setStarknetPending(false), 120000);
        try {
          const redirectUrl = `${window.location.origin}/purse/callback`;
          const response = await connectStarknetController({
            redirectUrl,
            preset: 'dark',
          });
          window.open(response.keychainUrl, '_blank', 'noopener,noreferrer');
        } catch (error) {
          setStarknetPending(false);
          setErrorMessage('Cartridge connection failed');
        }
      }
    },
    [connectChain, connectWallet, refreshEvmBalance, connectSolanaWallet, selectedSolanaWallet]
  );

  const handleDisconnect = useCallback(
    async (chain: PurseChain) => {
      if (chain === 'evm') {
        await disconnectEvmWallet();
        disconnectChain('evm');
      }
      if (chain === 'solana') {
        await disconnectSolanaWallet();
        disconnectChain('solana');
      }
      if (chain === 'starknet') {
        const sessionId = connections.starknet?.sessionId;
        if (sessionId) {
          await disconnectController(sessionId);
        }
        disconnectChain('starknet');
        setWalletSessionToken(null, null);
      }

      setBalanceErrors((prev) => ({ ...prev, [chain]: undefined }));
      setBalanceErrorAt((prev) => ({ ...prev, [chain]: undefined }));
      setBalanceSyncing((prev) => ({ ...prev, [chain]: false }));
      syncAuthFromConnections();
    },
    [
      connections,
      disconnectChain,
      disconnectSolanaWallet,
      syncAuthFromConnections,
    ]
  );

  const handleSend = useCallback(async () => {
    if (!selectedSendToken) {
      setSendStatus('Select an asset');
      return;
    }

    if (!sendAmount || Number(sendAmount) <= 0) {
      setSendStatus('Enter a valid amount');
      return;
    }

    if (!sendRecipient) {
      setSendStatus('Enter a recipient address');
      return;
    }

    if (sendChain === 'evm' && !isValidEvmAddress(sendRecipient)) {
      setSendStatus('Invalid EVM address');
      return;
    }
    if (sendChain === 'starknet' && !isValidStarknetAddress(sendRecipient)) {
      setSendStatus('Invalid Starknet address');
      return;
    }
    if (sendChain === 'solana' && !isValidSolanaAddress(sendRecipient)) {
      setSendStatus('Invalid Solana address');
      return;
    }

    setSendStatus('Sending...');
    try {
      if (sendChain === 'evm') {
        if (!connections.evm?.address) {
          throw new Error('EVM wallet not connected');
        }
        const amount = parseUnits(sendAmount, selectedSendToken.decimals);
        if (selectedSendToken.isNative) {
          await sendEvmTransaction({
            from: connections.evm.address,
            to: sendRecipient,
            value: amount,
          });
        } else if (selectedSendToken.address) {
          await sendEvmTransaction({
            from: connections.evm.address,
            to: selectedSendToken.address,
            value: 0n,
            data: buildErc20TransferData(sendRecipient, amount),
          });
        }
      }

      if (sendChain === 'starknet') {
        if (!connections.starknet?.sessionId) {
          throw new Error('Starknet session missing');
        }
        const amount = parseUnits(sendAmount, selectedSendToken.decimals);
        const low = (amount & ((1n << 128n) - 1n)).toString();
        const high = (amount >> 128n).toString();
        if (!selectedSendToken.address) {
          throw new Error('Missing token address');
        }
        await executeControllerCalls({
          sessionId: connections.starknet.sessionId,
          calls: [
            {
              contractAddress: selectedSendToken.address,
              entrypoint: 'transfer',
              calldata: [sendRecipient, low, high],
            },
          ],
        });
      }

      if (sendChain === 'solana') {
        if (!solanaPublicKey || !solanaSendTransaction) {
          throw new Error('Solana wallet not connected');
        }
        const amount = parseUnits(sendAmount, selectedSendToken.decimals);
        const transaction = new Transaction();
        if (selectedSendToken.isNative) {
          if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw new Error('Amount too large');
          }
          transaction.add(
            SystemProgram.transfer({
              fromPubkey: solanaPublicKey,
              toPubkey: new PublicKey(sendRecipient),
              lamports: Number(amount),
            })
          );
        } else if (selectedSendToken.mint) {
          const mint = new PublicKey(selectedSendToken.mint);
          const sourceAta = await getAssociatedTokenAddress(mint, solanaPublicKey);
          const destinationAta = await getAssociatedTokenAddress(
            mint,
            new PublicKey(sendRecipient)
          );
          transaction.add(
            createTransferInstruction(
              sourceAta,
              destinationAta,
              solanaPublicKey,
              amount,
              [],
              TOKEN_PROGRAM_ID
            )
          );
        }
        await solanaSendTransaction(transaction, solanaConnection);
      }

      setSendStatus('Transfer submitted');
      setSendAmount('');
      setSendRecipient('');
      refreshAllBalances().catch(() => undefined);
      refreshAssets().catch(() => undefined);
      refreshHistory().catch(() => undefined);
    } catch (error) {
      setSendStatus(error instanceof Error ? error.message : 'Transfer failed');
    }
  }, [
    connections,
    refreshAllBalances,
    refreshAssets,
    refreshHistory,
    selectedSendToken,
    sendAmount,
    sendChain,
    sendRecipient,
    solanaConnection,
    solanaPublicKey,
    solanaSendTransaction,
  ]);

  const handleCopyAddress = useCallback(async () => {
    if (!receiveAddress) return;
    try {
      await navigator.clipboard.writeText(receiveAddress);
      setCopyStatus('Copied');
      setTimeout(() => setCopyStatus(null), 1200);
    } catch {
      setCopyStatus('Copy failed');
      setTimeout(() => setCopyStatus(null), 1200);
    }
  }, [receiveAddress]);

  useEffect(() => {
    if (!solanaConnected || !solanaAddress) return;
    if (!connections.solana) {
      connectChain('solana', solanaAddress, { provider: 'Solana Wallet' });
      connectWallet(solanaAddress);
    }
    refreshSolanaBalance(solanaAddress).catch(() => undefined);
  }, [
    solanaAddress,
    solanaConnected,
    connections.solana,
    connectChain,
    connectWallet,
    refreshSolanaBalance,
  ]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    subscribeEvmEvents({
      onAccountsChanged: async (accounts) => {
        if (!accounts.length) {
          disconnectChain('evm');
          setBalanceErrors((prev) => ({ ...prev, evm: undefined }));
          setBalanceErrorAt((prev) => ({ ...prev, evm: undefined }));
          setBalanceSyncing((prev) => ({ ...prev, evm: false }));
          syncAuthFromConnections();
          return;
        }
        const address = accounts[0];
        const chainId = await getEvmChainId();
        connectChain('evm', address, { chainId, provider: getEvmProviderLabel() });
        connectWallet(address);
        await refreshEvmBalance(address, normalizeChainId(chainId));
        refreshAssets().catch(() => undefined);
        refreshHistory().catch(() => undefined);
      },
      onDisconnect: () => {
        disconnectChain('evm');
        setBalanceErrors((prev) => ({ ...prev, evm: undefined }));
        setBalanceErrorAt((prev) => ({ ...prev, evm: undefined }));
        setBalanceSyncing((prev) => ({ ...prev, evm: false }));
        syncAuthFromConnections();
      },
      onChainChanged: async (chainId) => {
        const address = connections.evm?.address;
        if (!address) return;
        const normalized = normalizeChainId(chainId) ?? chainId;
        connectChain('evm', address, { chainId: normalized, provider: getEvmProviderLabel() });
        await refreshEvmBalance(address, normalized);
        refreshAssets().catch(() => undefined);
        refreshHistory().catch(() => undefined);
      },
    })
      .then((unsubscribeFn) => {
        unsubscribe = unsubscribeFn;
      })
      .catch(() => undefined);

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [
    connectChain,
    connectWallet,
    connections.evm?.address,
    disconnectChain,
    refreshAssets,
    refreshEvmBalance,
    refreshHistory,
    syncAuthFromConnections,
  ]);

  useEffect(() => {
    getEvmAccounts()
      .then(async (accounts) => {
        if (!accounts.length) return;
        const address = accounts[0];
        const chainId = await getEvmChainId();
        connectChain('evm', address, { chainId, provider: getEvmProviderLabel() });
        connectWallet(address);
        await refreshEvmBalance(address, normalizeChainId(chainId));
        refreshAssets().catch(() => undefined);
        refreshHistory().catch(() => undefined);
      })
      .catch(() => undefined);
  }, [connectChain, connectWallet, refreshAssets, refreshEvmBalance, refreshHistory]);

  useEffect(() => {
    const sessionId = connections.starknet?.sessionId;
    const address = connections.starknet?.address;
    if (!sessionId) return;

    if (address) {
      setWalletSessionToken(address, sessionId);
    }

    getControllerSession(sessionId)
      .then((session) => {
        if (!session.valid) {
          disconnectChain('starknet');
          setWalletSessionToken(null, null);
          return;
        }
        const resolvedAddress = address ?? session.address;
        if (!resolvedAddress) return;
        if (!connections.starknet?.address && session.address) {
          setConnection('starknet', {
            chain: 'starknet',
            address: session.address,
            connectedAt: Date.now(),
            sessionId,
            chainId: session.chainId,
            provider: 'Cartridge',
          });
        }
        refreshStarknetBalance(resolvedAddress).catch(() => undefined);
      })
      .catch(() => {
        disconnectChain('starknet');
        setWalletSessionToken(null, null);
      })
      .finally(() => {
        if (starknetTimeoutRef.current) {
          clearTimeout(starknetTimeoutRef.current);
          starknetTimeoutRef.current = null;
        }
        setStarknetPending(false);
      });
  }, [connections.starknet, disconnectChain, refreshStarknetBalance, setConnection]);

  useEffect(() => {
    if (!hasConnections) return;
    refreshAllBalances().catch(() => undefined);
    refreshAssets().catch(() => undefined);
    refreshHistory().catch(() => undefined);
  }, [hasConnections, refreshAllBalances, refreshAssets, refreshHistory]);

  useEffect(() => {
    if (connections.evm?.address) {
      refreshAssets().catch(() => undefined);
    }
  }, [connections.evm?.address, connections.evm?.chainId, refreshAssets]);

  useEffect(() => {
    syncAuthFromConnections();
  }, [connections, syncAuthFromConnections]);

  useEffect(() => {
    if (!hasConnections) return;
    const interval = setInterval(() => {
      const now = Date.now();
      const isStale = connectedChains.some((chain) => {
        const balance = balances[chain];
        return !balance || now - balance.updatedAt > BALANCE_TTL_MS;
      });
      if (isStale) {
        refreshAllBalances().catch(() => undefined);
        refreshAssets().catch(() => undefined);
      }
    }, BALANCE_TTL_MS);
    return () => clearInterval(interval);
  }, [balances, connectedChains, hasConnections, refreshAllBalances, refreshAssets]);

  useEffect(() => {
    if (!hasConnections) return;
    if (!connectedChains.includes(sendChain)) {
      setSendChain(connectedChains[0]);
    }
    if (!connectedChains.includes(receiveChain)) {
      setReceiveChain(connectedChains[0]);
    }
    if (!connectedChains.includes(swapChain)) {
      setSwapChain(connectedChains[0]);
    }
  }, [connectedChains, hasConnections, receiveChain, sendChain, swapChain]);

  useEffect(() => {
    if (sendTokens.length && !sendTokens.find((token) => token.id === sendAssetId)) {
      setSendAssetId(sendTokens[0]?.id ?? '');
    }
  }, [sendAssetId, sendTokens]);


  useEffect(() => {
    if (swapTokens.length && !swapTokens.find((token) => token.id === swapFromId)) {
      setSwapFromId(swapTokens[0]?.id ?? '');
    }
    if (swapTokens.length && !swapTokens.find((token) => token.id === swapToId)) {
      setSwapToId(swapTokens[1]?.id ?? swapTokens[0]?.id ?? '');
    }
  }, [swapFromId, swapToId, swapTokens]);

  useEffect(() => {
    if (!receiveAddress || !showQr) {
      setReceiveQr(null);
      return;
    }
    QRCode.toDataURL(receiveAddress, { width: 140, margin: 1 })
      .then((url) => setReceiveQr(url))
      .catch(() => setReceiveQr(null));
  }, [receiveAddress, showQr]);

  useEffect(() => {
    if (!selectedSendToken || !sendRecipient || !sendAmount) {
      setSendFee(null);
      return;
    }
    let active = true;
    const estimate = async () => {
      try {
        if (sendChain === 'evm' && connections.evm?.address) {
          const amount = parseUnits(sendAmount, selectedSendToken.decimals);
          const baseParams = selectedSendToken.isNative
            ? {
                from: connections.evm.address,
                to: sendRecipient,
                value: amount,
              }
            : {
                from: connections.evm.address,
                to: selectedSendToken.address ?? sendRecipient,
                value: 0n,
                data: selectedSendToken.address
                  ? buildErc20TransferData(sendRecipient, amount)
                  : undefined,
              };
          const { fee } = await estimateEvmFee(baseParams);
          if (active) {
            setSendFee(`${formatUnits(fee, 18)} ${evmMeta.symbol}`);
          }
        } else if (sendChain === 'solana' && solanaPublicKey) {
          const amount = parseUnits(sendAmount, selectedSendToken.decimals);
          const transaction = new Transaction();
          if (selectedSendToken.isNative) {
            if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
              throw new Error('Amount too large');
            }
            transaction.add(
              SystemProgram.transfer({
                fromPubkey: solanaPublicKey,
                toPubkey: new PublicKey(sendRecipient),
                lamports: Number(amount),
              })
            );
          } else if (selectedSendToken.mint) {
            const mint = new PublicKey(selectedSendToken.mint);
            const sourceAta = await getAssociatedTokenAddress(mint, solanaPublicKey);
            const destinationAta = await getAssociatedTokenAddress(
              mint,
              new PublicKey(sendRecipient)
            );
            transaction.add(
              createTransferInstruction(
                sourceAta,
                destinationAta,
                solanaPublicKey,
                amount,
                [],
                TOKEN_PROGRAM_ID
              )
            );
          }
          const message = transaction.compileMessage();
          const fee = await solanaConnection.getFeeForMessage(message);
          if (active && fee?.value != null) {
            setSendFee(`${formatUnits(BigInt(fee.value), 9)} SOL`);
          }
        } else {
          setSendFee(null);
        }
      } catch {
        if (active) setSendFee(null);
      }
    };

    estimate();
    return () => {
      active = false;
    };
  }, [
    connections.evm?.address,
    evmMeta.symbol,
    estimateEvmFee,
    selectedSendToken,
    sendAmount,
    sendChain,
    sendRecipient,
    solanaConnection,
    solanaPublicKey,
  ]);

  useEffect(() => {
    if (!hasConnections) {
      setSwapQuote(null);
      return;
    }
    if (!swapFromToken || !swapToToken) {
      setSwapQuote(null);
      return;
    }
    const link = buildSwapLink(swapChain, swapFromToken, swapToToken, evmChainId);
    setSwapQuote({ provider: link.provider, link: link.link });

    if (swapChain !== 'solana' || !swapFromToken.mint || !swapToToken.mint || !swapAmount) {
      return;
    }

    let active = true;
    const fetchQuote = async () => {
      try {
        const amount = parseUnits(swapAmount, swapFromToken.decimals).toString();
        const response = await fetch(
          `https://quote-api.jup.ag/v6/quote?inputMint=${swapFromToken.mint}&outputMint=${swapToToken.mint}&amount=${amount}`
        );
        if (!response.ok) return;
        const data = await response.json();
        const outAmount = data?.data?.[0]?.outAmount;
        if (active && outAmount) {
          const formatted = formatUnits(BigInt(outAmount), swapToToken.decimals);
          setSwapQuote({
            provider: 'Jupiter',
            link: link.link,
            amountOut: `${formatted} ${swapToToken.symbol}`,
          });
        }
      } catch {
        // ignore quote failures
      }
    };

    fetchQuote();
    return () => {
      active = false;
    };
  }, [hasConnections, swapAmount, swapChain, swapFromToken, swapToToken, evmChainId]);

  useEffect(() => {
    return () => {
      if (starknetTimeoutRef.current) {
        clearTimeout(starknetTimeoutRef.current);
      }
    };
  }, []);

  return (
    <PurseRoot data-shell-target="purse">
      <PurseHeader>
        <HeaderTitle>
          <Title>Backbay Purse</Title>
          <Subtitle>Operator custody rail - multi-chain access</Subtitle>
        </HeaderTitle>
        <HeaderActions>
          <StatusChip $active={hasConnections}>
            <StatusDot $active={hasConnections} />
            {hasConnections ? 'Purse Active' : 'No Wallet Linked'}
          </StatusChip>
          <HeaderButton onClick={closePurse}>Close</HeaderButton>
        </HeaderActions>
      </PurseHeader>

      {errorMessage && <ErrorBanner>{errorMessage}</ErrorBanner>}

      <PurseGrid>
        <BalancePanel>
          <PanelTitle>Aggregate Balance</PanelTitle>
          <BalanceValue>{hasConnections ? `${totalBalance.toFixed(4)}` : '-'}</BalanceValue>
          <BalanceHint>
            {hasConnections
              ? 'Native balances per chain (not normalized across assets).'
              : 'Connect a wallet to reveal balances.'}
          </BalanceHint>
          <BalanceMeta>
            <BalanceTimestamp>
              {latestUpdated ? `Updated ${latestUpdated.toLocaleTimeString()}` : 'No sync yet'}
            </BalanceTimestamp>
            <BalanceRefresh
              disabled={!hasConnections || isRefreshing}
              onClick={() => {
                refreshAllBalances(true);
                refreshAssets();
                refreshHistory();
              }}
            >
              {isRefreshing ? 'Syncing' : 'Refresh'}
            </BalanceRefresh>
          </BalanceMeta>
          <BalanceBreakdown>
            {CHAIN_CONFIG.map(({ chain, label }) => {
              const connection = connections[chain];
              const balance = balances[chain];
              const error = balanceErrors[chain];
              const syncing = balanceSyncing[chain];
              const symbol =
                chain === 'evm'
                  ? evmMeta.symbol
                  : chain === 'solana'
                  ? 'SOL'
                  : 'ETH';
              const chainLabel =
                chain === 'evm' && evmMeta.name !== 'EVM'
                  ? `${label} · ${evmMeta.name}`
                  : label;
              const isStale = balance ? Date.now() - balance.updatedAt > BALANCE_TTL_MS : false;
              return (
                <BalanceRow key={chain}>
                  <BalanceChain>{chainLabel}</BalanceChain>
                  <BalanceAmount>
                    {syncing
                      ? 'Syncing...'
                      : error
                      ? error
                      : connection && balance
                      ? `${balance.amount} ${symbol}`
                      : connection
                      ? 'Balance pending'
                      : 'Connect to view'}
                    {isStale && <StalePill>Stale</StalePill>}
                  </BalanceAmount>
                </BalanceRow>
              );
            })}
          </BalanceBreakdown>
        </BalancePanel>

        <TransferPanel>
          <PanelTitle>Send / Receive</PanelTitle>

          <TransferSection>
            <TransferTitle>Send</TransferTitle>
            <TransferRow>
              Network
              <TransferSelect
                disabled={!hasConnections}
                value={hasConnections ? sendChain : ''}
                onChange={(event) => {
                  setSendChain(event.target.value as PurseChain);
                  setSendStatus(null);
                }}
              >
                {connectedChains.map((chain) => (
                  <option key={chain} value={chain}>
                    {chain.toUpperCase()}
                  </option>
                ))}
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              Asset
              <TransferSelect
                disabled={!hasConnections || !sendTokens.length}
                value={selectedSendToken?.id ?? ''}
                onChange={(event) => {
                  setSendAssetId(event.target.value);
                  setSendStatus(null);
                }}
              >
                {sendTokens.map((token) => (
                  <option key={token.id} value={token.id}>
                    {token.symbol}
                  </option>
                ))}
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              Amount
              <TransferInput
                disabled={!hasConnections}
                placeholder="0.00"
                value={sendAmount}
                onChange={(event) => {
                  setSendAmount(event.target.value);
                  setSendStatus(null);
                }}
              />
            </TransferRow>
            <TransferRow>
              Recipient
              <TransferInput
                disabled={!hasConnections}
                placeholder="0x / stark / sol"
                value={sendRecipient}
                onChange={(event) => {
                  setSendRecipient(event.target.value);
                  setSendStatus(null);
                }}
              />
            </TransferRow>
            {sendFee && <TransferMeta>Estimated fee: {sendFee}</TransferMeta>}
            {sendStatus && <TransferMeta>{sendStatus}</TransferMeta>}
            <TransferButton disabled={!hasConnections || isSending} onClick={handleSend}>
              {isSending ? 'Sending...' : 'Initiate Transfer'}
            </TransferButton>
          </TransferSection>

          <TransferSection>
            <TransferTitle>Receive</TransferTitle>
            <TransferRow>
              Network
              <TransferSelect
                disabled={!hasConnections}
                value={hasConnections ? receiveChain : ''}
                onChange={(event) => setReceiveChain(event.target.value as PurseChain)}
              >
                {connectedChains.map((chain) => (
                  <option key={chain} value={chain}>
                    {chain.toUpperCase()}
                  </option>
                ))}
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              Deposit Address
              <TransferInput
                disabled={!hasConnections}
                value={receiveAddress ?? ''}
                readOnly
                placeholder="Connect wallet"
              />
            </TransferRow>
            <TransferActionRow>
              <CopyButton disabled={!receiveAddress} onClick={handleCopyAddress}>
                {copyStatus ?? 'Copy'}
              </CopyButton>
              <CopyButton
                disabled={!receiveAddress}
                onClick={() => setShowQr((prev) => !prev)}
              >
                {showQr ? 'Hide QR' : 'Show QR'}
              </CopyButton>
            </TransferActionRow>
            {receiveQr && <QRPreview src={receiveQr} alt="QR code" />}
          </TransferSection>
        </TransferPanel>

        <ConnectionsPanel>
          <PanelTitle>Wallet Links</PanelTitle>
          <ChainGrid>
            {CHAIN_CONFIG.map(({ chain, label, provider }) => {
              const connection = connections[chain];
              const connected = Boolean(connection);
              const baseProviderLabel = connection?.provider ?? provider;
              const providerLabel =
                chain === 'evm' && connection?.chainId
                  ? `${baseProviderLabel} · ${evmMeta.name}`
                  : baseProviderLabel;
              const solanaNeedsSelection =
                chain === 'solana' &&
                !connected &&
                solanaWallets.length > 1 &&
                !selectedSolanaWallet;
              const solanaUnavailable =
                chain === 'solana' && !connected && solanaWallets.length === 0;
              const disableAction =
                (chain === 'starknet' && starknetPending) ||
                (chain === 'solana' && (solanaNeedsSelection || solanaUnavailable));
              return (
                <ChainCard key={chain} $connected={connected}>
                  <ChainHeader>
                    <ChainName>{label}</ChainName>
                    <ChainProvider>{providerLabel}</ChainProvider>
                  </ChainHeader>
                  <ChainAddress>
                    {connection ? formatAddress(connection.address) : 'Not linked'}
                  </ChainAddress>
                  {chain === 'solana' && !connected ? (
                    solanaWallets.length ? (
                      <ChainSelect
                        value={selectedSolanaWallet ?? ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          if (value) {
                            selectSolanaWallet(value);
                          }
                        }}
                      >
                        <option value="">Select wallet</option>
                        {solanaWallets.map((wallet) => (
                          <option key={wallet.adapter.name} value={wallet.adapter.name}>
                            {wallet.adapter.name}
                          </option>
                        ))}
                      </ChainSelect>
                    ) : (
                      <ChainHint>No Solana wallets detected</ChainHint>
                    )
                  ) : null}
                  <ChainAction
                    $connected={connected}
                    disabled={disableAction}
                    onClick={() =>
                      connected ? handleDisconnect(chain) : handleConnect(chain)
                    }
                  >
                    {connected
                      ? 'Disconnect'
                      : starknetPending && chain === 'starknet'
                      ? 'Pending...'
                      : 'Connect'}
                  </ChainAction>
                </ChainCard>
              );
            })}
          </ChainGrid>
        </ConnectionsPanel>

        <HistoryPanel>
          <PanelTitle>History</PanelTitle>
          {historyItems.length ? (
            <PanelList>
              {historyItems.map((item) => (
                <PanelRow key={item.id}>
                  <span>{item.title}</span>
                  <PanelMeta>
                    {item.chain.toUpperCase()} · {item.meta} · {new Date(item.timestamp).toLocaleTimeString()}
                  </PanelMeta>
                </PanelRow>
              ))}
            </PanelList>
          ) : (
            <EmptyState>Connect wallets to load activity history.</EmptyState>
          )}
        </HistoryPanel>

        <SwapsPanel>
          <PanelTitle>Swaps</PanelTitle>
          <PanelList>
            <TransferRow>
              Network
              <TransferSelect
                disabled={!hasConnections}
                value={hasConnections ? swapChain : ''}
                onChange={(event) => setSwapChain(event.target.value as PurseChain)}
              >
                {connectedChains.map((chain) => (
                  <option key={chain} value={chain}>
                    {chain.toUpperCase()}
                  </option>
                ))}
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              From
              <TransferSelect
                disabled={!swapTokens.length}
                value={swapFromToken?.id ?? ''}
                onChange={(event) => setSwapFromId(event.target.value)}
              >
                {swapTokens.map((token) => (
                  <option key={token.id} value={token.id}>
                    {token.symbol}
                  </option>
                ))}
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              To
              <TransferSelect
                disabled={!swapTokens.length}
                value={swapToToken?.id ?? ''}
                onChange={(event) => setSwapToId(event.target.value)}
              >
                {swapTokens.map((token) => (
                  <option key={token.id} value={token.id}>
                    {token.symbol}
                  </option>
                ))}
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              Amount
              <TransferInput
                placeholder="0.00"
                value={swapAmount}
                onChange={(event) => setSwapAmount(event.target.value)}
              />
            </TransferRow>
            {swapQuote && (
              <PanelRow>
                <ChainPill>{swapQuote.provider}</ChainPill>
                <PanelMeta>
                  {swapQuote.amountOut ? `Quote: ${swapQuote.amountOut}` : 'External swap'}
                </PanelMeta>
                <SwapAction onClick={() => window.open(swapQuote.link, '_blank', 'noopener,noreferrer')}>
                  Open Swap
                </SwapAction>
              </PanelRow>
            )}
          </PanelList>
        </SwapsPanel>

        <AssetsPanel>
          <PanelTitle>Assets</PanelTitle>
          {assetItems.length ? (
            <PanelList>
              {assetItems.map((item) => (
                <PanelRow key={item.id}>
                  <span>
                    {item.symbol} · {item.label}
                  </span>
                  <PanelMeta>
                    {item.amount} {item.symbol} {item.meta ? `· ${item.meta}` : ''}
                  </PanelMeta>
                </PanelRow>
              ))}
            </PanelList>
          ) : (
            <EmptyState>Asset lists will appear after linking a wallet.</EmptyState>
          )}
        </AssetsPanel>
      </PurseGrid>
    </PurseRoot>
  );
}
