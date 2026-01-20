'use client';

import { useState, useMemo, useCallback, memo } from 'react';
import styled from 'styled-components';
import type { WatchlistItem } from '../types';
import { getDefaultWatchlist } from '../terminalData';
import { useTickerSubscription } from '@/hooks/useMarketSubscription';
import { useAtlasConnectionStatus } from '@/providers/AtlasDataProvider';
import type { MarketTick } from '@/state/marketStore';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const Table = styled.div`
  flex: 1;
  overflow: auto;
`;

const HeaderRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 80px 70px 60px;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: sticky;
  top: 0;
`;

const HeaderCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const DataRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: 1fr 80px 70px 60px;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.bgRaised : 'transparent'};
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const Symbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.02em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  text-align: right;
`;

const Delta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
  text-align: right;
`;

const Volume = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
`;

const AddRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const AddInput = styled.input`
  flex: 1;
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textBase};
  text-transform: uppercase;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
    text-transform: none;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const AddButton = styled.button`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LiveIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-size: 8px;
  font-weight: 600;
  background: rgba(46, 204, 113, 0.15);
  border: 1px solid rgba(46, 204, 113, 0.3);
  border-radius: 3px;
  color: #2ecc71;

  &::before {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #2ecc71;
    animation: pulse 1.5s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 1; }
  }
`;

const LoadingCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
`;

// =============================================================================
// Helpers
// =============================================================================

function formatPrice(price: number): string {
  if (price >= 1000) {
    return price.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  if (price >= 1) {
    return price.toFixed(2);
  }
  return price.toFixed(4);
}

function formatVolume(vol: number): string {
  if (vol >= 1000000000) return `${(vol / 1000000000).toFixed(1)}B`;
  if (vol >= 1000000) return `${(vol / 1000000).toFixed(1)}M`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(0)}K`;
  return vol.toString();
}

// =============================================================================
// Default Watchlist Symbols (for live data)
// =============================================================================

const DEFAULT_LIVE_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT'];

// =============================================================================
// WatchRow Component (subscribes to individual symbol)
// =============================================================================

interface WatchRowProps {
  symbol: string;
  fallbackData?: WatchlistItem;
  selected: boolean;
  onClick: () => void;
}

const WatchRow = memo(function WatchRow({ symbol, fallbackData, selected, onClick }: WatchRowProps) {
  // Subscribe to live data for this symbol
  const { ticker, isSubscribed } = useTickerSubscription(symbol, true);

  // Use live data if available, otherwise fall back to mock data
  const hasLiveData = !!ticker;
  const price = ticker?.last ?? fallbackData?.price ?? 0;
  const delta = ticker?.changePercent24h ?? fallbackData?.delta ?? 0;
  const volume = ticker?.volume24h ?? fallbackData?.volume ?? 0;

  return (
    <DataRow $selected={selected} onClick={onClick}>
      <Symbol>{symbol}</Symbol>
      {isSubscribed && !ticker ? (
        <LoadingCell>...</LoadingCell>
      ) : (
        <Price>◈ {formatPrice(price)}</Price>
      )}
      <Delta $positive={delta >= 0}>
        {delta >= 0 ? '▲' : '▼'}{delta >= 0 ? '+' : ''}{delta.toFixed(2)}
      </Delta>
      <Volume>{formatVolume(volume)}</Volume>
    </DataRow>
  );
});

// =============================================================================
// WatchPanel Component
// =============================================================================

interface WatchPanelProps {
  onSelectSymbol?: (symbol: string) => void;
  onAddSymbol?: (symbol: string) => void;
}

export const WatchPanel = memo(function WatchPanel({ onSelectSymbol, onAddSymbol }: WatchPanelProps) {
  // Get connection status
  const connectionStatus = useAtlasConnectionStatus();
  const isLive = connectionStatus === 'connected';

  // Get mock data for fallback
  const mockItems = useMemo(() => getDefaultWatchlist(), []);

  // Combine live symbols with any mock-only symbols
  const [customSymbols, setCustomSymbols] = useState<string[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [addInput, setAddInput] = useState('');
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  // Build the list of symbols to display
  const displaySymbols = useMemo(() => {
    const allSymbols = new Set<string>([
      ...DEFAULT_LIVE_SYMBOLS,
      ...customSymbols,
    ]);
    return Array.from(allSymbols);
  }, [customSymbols]);

  // Create fallback data map
  const fallbackMap = useMemo(() => {
    const map = new Map<string, WatchlistItem>();
    for (const item of mockItems) {
      map.set(item.symbol, item);
    }
    return map;
  }, [mockItems]);

  const handleSelect = useCallback((symbol: string) => {
    setSelectedSymbol(symbol);
    onSelectSymbol?.(symbol);
  }, [onSelectSymbol]);

  const handleAdd = useCallback(() => {
    if (!addInput.trim()) return;
    const symbol = addInput.trim().toUpperCase();
    if (displaySymbols.includes(symbol)) {
      setAddInput('');
      return;
    }
    setCustomSymbols((prev) => [...prev, symbol]);
    onAddSymbol?.(symbol);
    setAddInput('');
  }, [addInput, displaySymbols, onAddSymbol]);

  // Update timestamp periodically when live
  useMemo(() => {
    if (isLive) {
      const interval = setInterval(() => {
        setLastUpdate(new Date());
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isLive]);

  return (
    <Container>
      <Table>
        <HeaderRow>
          <HeaderCell>SYM</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>PRICE</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>Δ%</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>VOL</HeaderCell>
        </HeaderRow>
        {displaySymbols.map((symbol) => (
          <WatchRow
            key={symbol}
            symbol={symbol}
            fallbackData={fallbackMap.get(symbol)}
            selected={selectedSymbol === symbol}
            onClick={() => handleSelect(symbol)}
          />
        ))}
      </Table>
      <AddRow>
        <AddInput
          type="text"
          value={addInput}
          onChange={(e) => setAddInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          placeholder="Add symbol..."
        />
        <AddButton onClick={handleAdd}>+</AddButton>
      </AddRow>
      <Footer>
        <FooterText>
          {displaySymbols.length} ITEMS
          {isLive && <LiveIndicator style={{ marginLeft: '8px' }}>LIVE</LiveIndicator>}
        </FooterText>
        <FooterText>
          {isLive ? lastUpdate.toLocaleTimeString() : 'OFFLINE'}
        </FooterText>
      </Footer>
    </Container>
  );
});
