'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { useAuthStore } from '@/state/authStore';
import { usePurseStore, type PurseChain } from '@/state/purseStore';
import { setWalletSessionToken } from '@/lib/api/client';
import {
  connectEvmWallet,
  disconnectEvmWallet,
  getEvmAccounts,
  getEvmBalance,
  getEvmChainId,
  subscribeEvmEvents,
} from '@/lib/wallet/evmWallet';
import {
  connectStarknetController,
  disconnectController,
  getControllerSession,
  getStarknetBalance,
} from '@/lib/wallet/starknetController';
import { formatUnits, toNumberSafe } from '@/lib/wallet/format';
import { PublicKey } from '@solana/web3.js';
import { useSolanaWallet } from '@/hooks/useSolanaWallet';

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
  gap: 8px;
`;

const BalanceRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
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

const CHAIN_CONFIG: Array<{
  chain: PurseChain;
  label: string;
  provider: string;
  symbol: string;
}> = [
  { chain: 'evm', label: 'EVM', provider: 'WalletConnect', symbol: 'ETH' },
  { chain: 'starknet', label: 'Starknet', provider: 'Cartridge', symbol: 'ETH' },
  { chain: 'solana', label: 'Solana', provider: 'Solana Wallet', symbol: 'SOL' },
];

function formatAddress(address: string) {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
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
    connection: solanaConnection,
    connectWallet: connectSolanaWallet,
    disconnectWallet: disconnectSolanaWallet,
    connected: solanaConnected,
  } = useSolanaWallet();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [starknetPending, setStarknetPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const connectedChains = useMemo(
    () =>
      CHAIN_CONFIG.filter((item) => Boolean(connections[item.chain]))
        .map((item) => item.chain),
    [connections]
  );

  const hasConnections = connectedChains.length > 0;
  const primaryAddress =
    connections.evm?.address || connections.starknet?.address || connections.solana?.address || null;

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

  const refreshEvmBalance = useCallback(
    async (address: string) => {
      try {
        const balance = await getEvmBalance(address);
        const amount = formatUnits(balance, 18);
        setBalance('evm', {
          chain: 'evm',
          amount,
          symbol: 'ETH',
          updatedAt: Date.now(),
        });
      } catch (error) {
        setBalance('evm', null);
      }
    },
    [setBalance]
  );

  const refreshStarknetBalance = useCallback(
    async (address: string) => {
      try {
        const balance = await getStarknetBalance(address);
        const amount = formatUnits(balance, 18);
        setBalance('starknet', {
          chain: 'starknet',
          amount,
          symbol: 'ETH',
          updatedAt: Date.now(),
        });
      } catch (error) {
        setBalance('starknet', null);
      }
    },
    [setBalance]
  );

  const refreshSolanaBalance = useCallback(
    async (address: string) => {
      try {
        const lamports = await solanaConnection.getBalance(new PublicKey(address));
        const amount = formatUnits(BigInt(lamports), 9);
        setBalance('solana', {
          chain: 'solana',
          amount,
          symbol: 'SOL',
          updatedAt: Date.now(),
        });
      } catch (error) {
        setBalance('solana', null);
      }
    },
    [setBalance, solanaConnection]
  );

  const refreshAllBalances = useCallback(async () => {
    if (!hasConnections) return;
    setIsRefreshing(true);
    try {
      const tasks: Promise<void>[] = [];
      const evm = connections.evm;
      const starknet = connections.starknet;
      const solana = connections.solana;

      if (evm?.address) {
        tasks.push(refreshEvmBalance(evm.address));
      }
      if (starknet?.address) {
        tasks.push(refreshStarknetBalance(starknet.address));
      }
      if (solana?.address) {
        tasks.push(refreshSolanaBalance(solana.address));
      }

      await Promise.all(tasks);
    } finally {
      setIsRefreshing(false);
    }
  }, [connections, hasConnections, refreshEvmBalance, refreshSolanaBalance, refreshStarknetBalance]);

  const handleConnect = useCallback(
    async (chain: PurseChain) => {
      setErrorMessage(null);
      if (chain === 'evm') {
        try {
          const { address, chainId } = await connectEvmWallet();
          connectChain(chain, address, { chainId, provider: 'WalletConnect' });
          connectWallet(address);
          await refreshEvmBalance(address);
        } catch (error) {
          setErrorMessage('EVM connection failed');
        }
        return;
      }
      if (chain === 'solana') {
        try {
          await connectSolanaWallet();
        } catch (error) {
          setErrorMessage('Solana connection failed');
        }
        return;
      }
      if (chain === 'starknet') {
        setStarknetPending(true);
        setTimeout(() => setStarknetPending(false), 120000);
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
    [
      connectChain,
      connectWallet,
      refreshEvmBalance,
      connectSolanaWallet,
    ]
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

      const remaining = CHAIN_CONFIG
        .map((config) => (config.chain === chain ? undefined : connections[config.chain]))
        .filter(Boolean);
      const nextAddress = remaining[0]?.address;
      if (nextAddress) {
        connectWallet(nextAddress);
      } else {
        disconnectWallet();
      }
    },
    [
      connections,
      connectWallet,
      disconnectWallet,
      disconnectChain,
      disconnectSolanaWallet,
    ]
  );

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
          return;
        }
        const address = accounts[0];
        const chainId = await getEvmChainId();
        connectChain('evm', address, { chainId, provider: 'WalletConnect' });
        connectWallet(address);
        await refreshEvmBalance(address);
      },
      onDisconnect: () => {
        disconnectChain('evm');
      },
    })
      .then((unsubscribeFn) => {
        unsubscribe = unsubscribeFn;
      })
      .catch(() => undefined);

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [connectChain, connectWallet, disconnectChain, refreshEvmBalance]);

  useEffect(() => {
    getEvmAccounts()
      .then(async (accounts) => {
        if (!accounts.length) return;
        const address = accounts[0];
        const chainId = await getEvmChainId();
        connectChain('evm', address, { chainId, provider: 'WalletConnect' });
        connectWallet(address);
        await refreshEvmBalance(address);
      })
      .catch(() => undefined);
  }, [connectChain, connectWallet, refreshEvmBalance]);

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
      .finally(() => setStarknetPending(false));
  }, [connections.starknet, disconnectChain, refreshStarknetBalance, setConnection]);

  useEffect(() => {
    if (hasConnections) {
      refreshAllBalances().catch(() => undefined);
    }
  }, [hasConnections, refreshAllBalances]);

  const historyItems = useMemo(() => {
    if (!hasConnections) return [];
    return connectedChains.slice(0, 3).map((chain) => ({
      chain,
      label: `${chain.toUpperCase()} activity feed`,
      meta: 'No transactions yet',
    }));
  }, [connectedChains, hasConnections]);

  const swapItems = useMemo(() => {
    if (!hasConnections) return [];
    return connectedChains.map((chain) => ({
      chain,
      label: `${chain.toUpperCase()} swap rail`,
      meta: 'Routing offline',
    }));
  }, [connectedChains, hasConnections]);

  const assetItems = useMemo(() => {
    if (!hasConnections) return [];
    return connectedChains.map((chain) => ({
      chain,
      label: `${chain.toUpperCase()} holdings`,
      meta: 'Asset index pending',
    }));
  }, [connectedChains, hasConnections]);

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
            <BalanceRefresh disabled={!hasConnections || isRefreshing} onClick={refreshAllBalances}>
              {isRefreshing ? 'Syncing' : 'Refresh'}
            </BalanceRefresh>
          </BalanceMeta>
          <BalanceBreakdown>
            {CHAIN_CONFIG.map(({ chain, label, symbol }) => {
              const connection = connections[chain];
              const balance = balances[chain];
              return (
                <BalanceRow key={chain}>
                  <BalanceChain>{label}</BalanceChain>
                  <BalanceAmount>
                    {connection && balance
                      ? `${balance.amount} ${symbol}`
                      : connection
                      ? 'Syncing...'
                      : 'Connect to view'}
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
              Asset
              <TransferSelect disabled={!hasConnections} defaultValue="ETH">
                <option value="ETH">ETH</option>
                <option value="USDC">USDC</option>
                <option value="SOL">SOL</option>
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              Amount
              <TransferInput disabled={!hasConnections} placeholder="0.00" />
            </TransferRow>
            <TransferRow>
              Recipient
              <TransferInput disabled={!hasConnections} placeholder="0x / stark / sol" />
            </TransferRow>
            <TransferButton disabled={!hasConnections}>Initiate Transfer</TransferButton>
          </TransferSection>

          <TransferSection>
            <TransferTitle>Receive</TransferTitle>
            <TransferRow>
              Network
              <TransferSelect disabled={!hasConnections} defaultValue="evm">
                <option value="evm">EVM</option>
                <option value="starknet">Starknet</option>
                <option value="solana">Solana</option>
              </TransferSelect>
            </TransferRow>
            <TransferRow>
              Deposit Address
              <TransferInput
                disabled={!hasConnections}
                placeholder={primaryAddress ? formatAddress(primaryAddress) : 'Connect wallet'}
              />
            </TransferRow>
            <TransferButton disabled={!hasConnections}>Generate Deposit Code</TransferButton>
          </TransferSection>
        </TransferPanel>

        <ConnectionsPanel>
          <PanelTitle>Wallet Links</PanelTitle>
          <ChainGrid>
            {CHAIN_CONFIG.map(({ chain, label, provider }) => {
              const connection = connections[chain];
              const connected = Boolean(connection);
              return (
                <ChainCard key={chain} $connected={connected}>
                  <ChainHeader>
                    <ChainName>{label}</ChainName>
                    <ChainProvider>{provider}</ChainProvider>
                  </ChainHeader>
                  <ChainAddress>
                    {connection ? formatAddress(connection.address) : 'Not linked'}
                  </ChainAddress>
                  <ChainAction
                    $connected={connected}
                    disabled={chain === 'starknet' && starknetPending}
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
                <PanelRow key={item.chain}>
                  <span>{item.label}</span>
                  <PanelMeta>{item.meta}</PanelMeta>
                </PanelRow>
              ))}
            </PanelList>
          ) : (
            <EmptyState>Connect wallets to load activity history.</EmptyState>
          )}
        </HistoryPanel>

        <SwapsPanel>
          <PanelTitle>Swaps</PanelTitle>
          {swapItems.length ? (
            <PanelList>
              {swapItems.map((item) => (
                <PanelRow key={item.chain}>
                  <span>{item.label}</span>
                  <PanelMeta>{item.meta}</PanelMeta>
                </PanelRow>
              ))}
            </PanelList>
          ) : (
            <EmptyState>No swap routes available yet.</EmptyState>
          )}
        </SwapsPanel>

        <AssetsPanel>
          <PanelTitle>Assets</PanelTitle>
          {assetItems.length ? (
            <PanelList>
              {assetItems.map((item) => (
                <PanelRow key={item.chain}>
                  <span>{item.label}</span>
                  <PanelMeta>{item.meta}</PanelMeta>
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
