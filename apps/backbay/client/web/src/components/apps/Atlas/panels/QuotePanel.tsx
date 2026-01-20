'use client';

import { useMemo, useRef, useEffect, memo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useUnifiedQuote, isCryptoSymbol } from '@/hooks/useUnifiedQuote';
import { getQuoteData } from '../terminalData';

// =============================================================================
// Animations
// =============================================================================

const flashGreen = keyframes`
  0% { background-color: rgba(46, 204, 113, 0.3); }
  100% { background-color: transparent; }
`;

const flashRed = keyframes`
  0% { background-color: rgba(255, 107, 107, 0.3); }
  100% { background-color: transparent; }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 12px;
  gap: 12px;
`;

const PriceRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 12px;
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 28px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.gold};
`;

const PriceSymbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 18px;
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.7;
`;

const Delta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const DataGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
`;

const DataCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const DataLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const DataValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
`;

const Divider = styled.div`
  height: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const MetaRow = styled.div`
  display: flex;
  gap: 16px;
`;

const MetaItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};

  strong {
    color: ${({ theme }) => theme.colors.textDim};
  }
`;

const Verified = styled.span<{ $verified: boolean }>`
  color: ${({ $verified }) => ($verified ? '#2ecc71' : '#ff6b6b')};
`;

const SparklineContainer = styled.div`
  margin-top: auto;
`;

const SparklineLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 4px;
`;

const Sparkline = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 40px;
`;

const SparkBar = styled.div<{ $height: number; $isLast: boolean }>`
  flex: 1;
  height: ${({ $height }) => $height}%;
  min-height: 2px;
  background: ${({ $isLast, theme }) => ($isLast ? theme.colors.gold : theme.colors.borderMid)};
  border-radius: 1px;
`;

const NoData = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LoadingDot = styled.span`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.gold};
  animation: pulse 1s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 1; }
  }
`;

const LiveBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: 600;
  text-transform: uppercase;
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
`;

const ApiBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: 600;
  text-transform: uppercase;
  background: rgba(74, 144, 226, 0.15);
  border: 1px solid rgba(74, 144, 226, 0.3);
  border-radius: 3px;
  color: #4a90e2;
`;

const MockBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: 600;
  text-transform: uppercase;
  background: rgba(180, 180, 180, 0.15);
  border: 1px solid rgba(180, 180, 180, 0.3);
  border-radius: 3px;
  color: #a0a0a0;
`;

const PriceFlash = styled.div<{ $direction: 'up' | 'down' | null }>`
  display: inline;
  padding: 2px 4px;
  border-radius: 2px;
  ${({ $direction }) =>
    $direction === 'up' &&
    css`
      animation: ${flashGreen} 0.5s ease-out;
    `}
  ${({ $direction }) =>
    $direction === 'down' &&
    css`
      animation: ${flashRed} 0.5s ease-out;
    `}
`;

const UpdateTime = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
  margin-top: auto;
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
  return price.toFixed(6);
}

function formatVolume(vol: number): string {
  if (vol >= 1000000000) return `${(vol / 1000000000).toFixed(2)}B`;
  if (vol >= 1000000) return `${(vol / 1000000).toFixed(2)}M`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}K`;
  return vol.toLocaleString();
}

// =============================================================================
// Component
// =============================================================================

interface QuotePanelProps {
  symbol?: string;
}

export const QuotePanel = memo(function QuotePanel({ symbol }: QuotePanelProps) {
  // Use unified quote hook that handles both crypto (WebSocket) and equity (REST/mock)
  const { data: quoteData, isLoading, error, isLive, source } = useUnifiedQuote(symbol);

  // Track price direction for flash animation
  const prevPriceRef = useRef<number | null>(null);
  const priceDirection = useMemo(() => {
    if (!quoteData || prevPriceRef.current === null) return null;
    if (quoteData.price > prevPriceRef.current) return 'up' as const;
    if (quoteData.price < prevPriceRef.current) return 'down' as const;
    return null;
  }, [quoteData?.price]);

  // Update previous price ref
  useEffect(() => {
    if (quoteData) {
      // Small delay to allow flash animation to complete
      const timeout = setTimeout(() => {
        prevPriceRef.current = quoteData.price;
      }, 500);
      return () => clearTimeout(timeout);
    }
  }, [quoteData?.price]);

  // Get mock data for sparkline and additional fields not in API response
  const mockData = useMemo(() => symbol ? getQuoteData(symbol) : null, [symbol]);

  if (!symbol) {
    return (
      <Container>
        <NoData>Enter QUOTE &lt;SYMBOL&gt; to view</NoData>
      </Container>
    );
  }

  // Show loading state
  if (isLoading && !quoteData) {
    const isCrypto = isCryptoSymbol(symbol);
    return (
      <Container>
        <NoData>
          <LoadingDot />
          <span>{isCrypto ? 'Connecting' : 'Fetching'} {symbol}...</span>
          <span style={{ fontSize: '9px', opacity: 0.6 }}>
            {isCrypto ? 'Waiting for WebSocket' : 'Loading market data'}
          </span>
        </NoData>
      </Container>
    );
  }

  // Show error state
  if (error && !quoteData) {
    return (
      <Container>
        <NoData>
          <span style={{ color: '#ff6b6b' }}>Error</span>
          <span>{error}</span>
        </NoData>
      </Container>
    );
  }

  // Extract values from quote data
  const hasLiveData = isLive;
  const price = quoteData?.price ?? mockData?.price ?? 0;
  const bid = quoteData?.bid ?? mockData?.bid ?? 0;
  const ask = quoteData?.ask ?? mockData?.ask ?? 0;
  const deltaPct = quoteData?.changePercent24h ?? mockData?.deltaPct ?? 0;
  const volume24h = quoteData?.volume24h ?? mockData?.volume24h ?? 0;
  const high24h = quoteData?.high24h ?? mockData?.high24h ?? 0;
  const low24h = quoteData?.low24h ?? mockData?.low24h ?? 0;
  const open24h = quoteData?.open24h ?? mockData?.open24h;
  const prevClose = quoteData?.prevClose ?? mockData?.prevClose;

  // Calculate spread
  const spread = ask > 0 ? ((ask - bid) / ask) * 100 : mockData?.spread ?? 0;

  // Sparkline from mock data (live data doesn't have historical)
  const sparkline = mockData?.sparkline ?? [];
  const maxSparkline = sparkline.length > 0 ? Math.max(...sparkline) : 1;
  const minSparkline = sparkline.length > 0 ? Math.min(...sparkline) : 0;
  const range = maxSparkline - minSparkline || 1;

  // Determine venue based on source
  const venue = hasLiveData
    ? 'BINANCE'
    : source === 'api'
      ? mockData?.venue ?? 'YAHOO'
      : mockData?.venue ?? 'UNKNOWN';

  if (!quoteData && !mockData) {
    return (
      <Container>
        <NoData>Symbol not found: {symbol}</NoData>
      </Container>
    );
  }

  return (
    <Container>
      <PriceRow>
        <PriceSymbol>◈</PriceSymbol>
        <PriceFlash $direction={priceDirection}>
          <Price>{formatPrice(price)}</Price>
        </PriceFlash>
        <Delta $positive={deltaPct >= 0}>
          {deltaPct >= 0 ? '▲' : '▼'} {deltaPct >= 0 ? '+' : ''}{deltaPct.toFixed(2)}%
        </Delta>
        <DataLabel style={{ marginLeft: 'auto' }}>
          {source === 'websocket' && <LiveBadge>LIVE</LiveBadge>}
          {source === 'api' && <ApiBadge>API</ApiBadge>}
          {source === 'mock' && <MockBadge>CACHED</MockBadge>}
          {!source && '(24h)'}
        </DataLabel>
      </PriceRow>

      <Divider />

      <DataGrid>
        <DataCell>
          <DataLabel>Bid</DataLabel>
          <DataValue>{formatPrice(bid)}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Ask</DataLabel>
          <DataValue>{formatPrice(ask)}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Spread</DataLabel>
          <DataValue>{spread.toFixed(3)}%</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Vol 24h</DataLabel>
          <DataValue>{formatVolume(volume24h)}</DataValue>
        </DataCell>
      </DataGrid>

      <DataGrid>
        <DataCell>
          <DataLabel>High</DataLabel>
          <DataValue>{formatPrice(high24h)}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Low</DataLabel>
          <DataValue>{formatPrice(low24h)}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Open</DataLabel>
          <DataValue>{open24h ? formatPrice(open24h) : '-'}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Prev</DataLabel>
          <DataValue>{prevClose ? formatPrice(prevClose) : '-'}</DataValue>
        </DataCell>
      </DataGrid>

      <Divider />

      <MetaRow>
        <MetaItem><strong>TIER:</strong> {mockData?.tier?.toUpperCase() ?? 'GOLD'}</MetaItem>
        <MetaItem>
          <strong>VERIFIED:</strong>{' '}
          <Verified $verified={mockData?.verified ?? true}>{mockData?.verified !== false ? '✓' : '✗'}</Verified>
        </MetaItem>
        <MetaItem><strong>VENUE:</strong> {venue}</MetaItem>
      </MetaRow>

      {sparkline.length > 0 && (
        <SparklineContainer>
          <SparklineLabel>MINI SPARK (7d)</SparklineLabel>
          <Sparkline>
            {sparkline.map((val, i) => (
              <SparkBar
                key={i}
                $height={((val - minSparkline) / range) * 100}
                $isLast={i === sparkline.length - 1}
              />
            ))}
          </Sparkline>
        </SparklineContainer>
      )}

      {quoteData && quoteData.timestamp > 0 && (
        <UpdateTime>
          {hasLiveData ? 'Live' : 'Last update'}: {new Date(quoteData.timestamp).toLocaleTimeString()}
          {source === 'mock' && <span style={{ marginLeft: 8, opacity: 0.6 }}>(cached)</span>}
        </UpdateTime>
      )}
    </Container>
  );
});
