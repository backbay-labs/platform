'use client';

import { useMemo, memo } from 'react';
import styled from 'styled-components';
import { getDepthData } from '../terminalData';
import { useOrderBookSubscription } from '@/hooks/useMarketSubscription';
import type { OrderBook, OrderBookLevel } from '@/state/marketStore';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 12px;
  gap: 8px;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const SpreadInfo = styled.div`
  display: flex;
  gap: 16px;
`;

const SpreadItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};

  strong {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const DepthGrid = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  min-height: 0;
  overflow: hidden;
`;

const DepthColumn = styled.div`
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const ColumnHeader = styled.div<{ $side: 'bid' | 'ask' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ $side }) => ($side === 'bid' ? '#2ecc71' : '#ff6b6b')};
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin-bottom: 8px;
`;

const DepthList = styled.div`
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const DepthRow = styled.div<{ $side: 'bid' | 'ask'; $depth: number }>`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
  padding: 4px 8px;
  position: relative;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    ${({ $side }) => ($side === 'bid' ? 'left: 0' : 'right: 0')};
    width: ${({ $depth }) => $depth}%;
    background: ${({ $side }) =>
      $side === 'bid' ? 'rgba(46, 204, 113, 0.15)' : 'rgba(255, 107, 107, 0.15)'};
    z-index: 0;
  }
`;

const DepthCell = styled.span<{ $align?: 'left' | 'right' }>`
  position: relative;
  z-index: 1;
  color: ${({ theme }) => theme.colors.textBase};
  text-align: ${({ $align }) => $align || 'left'};
`;

const PriceCell = styled(DepthCell)<{ $side: 'bid' | 'ask' }>`
  font-weight: 600;
  color: ${({ $side }) => ($side === 'bid' ? '#2ecc71' : '#ff6b6b')};
`;

const HeaderLabels = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
  padding: 0 8px;
  margin-bottom: 4px;
`;

const HeaderLabel = styled.span<{ $align?: 'left' | 'right' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  text-align: ${({ $align }) => $align || 'left'};
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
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

const UpdateTime = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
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

function formatQty(qty: number): string {
  if (qty >= 1000) {
    return `${(qty / 1000).toFixed(2)}K`;
  }
  if (qty >= 1) {
    return qty.toFixed(3);
  }
  return qty.toFixed(6);
}

interface DepthLevel {
  price: number;
  quantity: number;
  total: number;
}

function processOrderBookLevels(levels: OrderBookLevel[]): DepthLevel[] {
  let cumulative = 0;
  return levels.map((level) => {
    cumulative += level.quantity;
    return {
      price: level.price,
      quantity: level.quantity,
      total: cumulative,
    };
  });
}

// =============================================================================
// Component
// =============================================================================

interface DepthPanelProps {
  symbol?: string;
}

export const DepthPanel = memo(function DepthPanel({ symbol }: DepthPanelProps) {
  // Try to get live order book data
  const { orderBook, isSubscribed } = useOrderBookSubscription(symbol || '', !!symbol);

  // Fall back to mock data
  const mockData = useMemo(() => symbol ? getDepthData(symbol) : null, [symbol]);

  // Process order book data
  const { bids, asks, spread, spreadPct, maxTotal, hasLiveData, venue, timestamp } = useMemo(() => {
    if (orderBook && orderBook.bids.length > 0 && orderBook.asks.length > 0) {
      const processedBids = processOrderBookLevels(orderBook.bids);
      const processedAsks = processOrderBookLevels(orderBook.asks);

      const bestBid = orderBook.bids[0]?.price ?? 0;
      const bestAsk = orderBook.asks[0]?.price ?? 0;
      const spreadValue = bestAsk - bestBid;
      const spreadPercent = bestAsk > 0 ? (spreadValue / bestAsk) * 100 : 0;

      const maxBidTotal = processedBids.length > 0 ? processedBids[processedBids.length - 1].total : 0;
      const maxAskTotal = processedAsks.length > 0 ? processedAsks[processedAsks.length - 1].total : 0;

      return {
        bids: processedBids,
        asks: processedAsks,
        spread: spreadValue,
        spreadPct: spreadPercent,
        maxTotal: Math.max(maxBidTotal, maxAskTotal) || 1,
        hasLiveData: true,
        venue: 'BINANCE',
        timestamp: orderBook.timestamp,
      };
    }

    if (mockData) {
      const maxBid = mockData.bids.length > 0 ? mockData.bids[mockData.bids.length - 1].total : 0;
      const maxAsk = mockData.asks.length > 0 ? mockData.asks[mockData.asks.length - 1].total : 0;

      return {
        bids: mockData.bids,
        asks: mockData.asks,
        spread: mockData.spread,
        spreadPct: mockData.spreadPct,
        maxTotal: Math.max(maxBid, maxAsk) || 1,
        hasLiveData: false,
        venue: mockData.venue,
        timestamp: Date.now(),
      };
    }

    return {
      bids: [],
      asks: [],
      spread: 0,
      spreadPct: 0,
      maxTotal: 1,
      hasLiveData: false,
      venue: 'UNKNOWN',
      timestamp: Date.now(),
    };
  }, [orderBook, mockData]);

  if (!symbol) {
    return (
      <Container>
        <NoData>Enter DEPTH &lt;SYMBOL&gt; to view</NoData>
      </Container>
    );
  }

  // Show loading state while waiting for data
  if (isSubscribed && !orderBook && !mockData) {
    return (
      <Container>
        <NoData>
          <LoadingDot />
          <span>Loading order book for {symbol}...</span>
        </NoData>
      </Container>
    );
  }

  if (bids.length === 0 && asks.length === 0) {
    return (
      <Container>
        <NoData>No depth data for: {symbol}</NoData>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <SpreadInfo>
          <SpreadItem>
            <strong>SPREAD:</strong> {formatPrice(spread)}
          </SpreadItem>
          <SpreadItem>
            <strong>%:</strong> {spreadPct.toFixed(3)}%
          </SpreadItem>
          {hasLiveData && <LiveBadge>LIVE</LiveBadge>}
        </SpreadInfo>
      </Header>

      <DepthGrid>
        <DepthColumn>
          <ColumnHeader $side="bid">BIDS</ColumnHeader>
          <HeaderLabels>
            <HeaderLabel>PRICE</HeaderLabel>
            <HeaderLabel $align="right">QTY</HeaderLabel>
            <HeaderLabel $align="right">TOTAL</HeaderLabel>
          </HeaderLabels>
          <DepthList>
            {bids.map((level, i) => (
              <DepthRow key={i} $side="bid" $depth={(level.total / maxTotal) * 100}>
                <PriceCell $side="bid">{formatPrice(level.price)}</PriceCell>
                <DepthCell $align="right">{formatQty(level.quantity)}</DepthCell>
                <DepthCell $align="right">{formatQty(level.total)}</DepthCell>
              </DepthRow>
            ))}
          </DepthList>
        </DepthColumn>

        <DepthColumn>
          <ColumnHeader $side="ask">ASKS</ColumnHeader>
          <HeaderLabels>
            <HeaderLabel>PRICE</HeaderLabel>
            <HeaderLabel $align="right">QTY</HeaderLabel>
            <HeaderLabel $align="right">TOTAL</HeaderLabel>
          </HeaderLabels>
          <DepthList>
            {asks.map((level, i) => (
              <DepthRow key={i} $side="ask" $depth={(level.total / maxTotal) * 100}>
                <PriceCell $side="ask">{formatPrice(level.price)}</PriceCell>
                <DepthCell $align="right">{formatQty(level.quantity)}</DepthCell>
                <DepthCell $align="right">{formatQty(level.total)}</DepthCell>
              </DepthRow>
            ))}
          </DepthList>
        </DepthColumn>
      </DepthGrid>

      <Footer>
        <FooterText>VENUE: {venue}</FooterText>
        <FooterText>{bids.length + asks.length} LEVELS</FooterText>
        {hasLiveData && (
          <UpdateTime>{new Date(timestamp).toLocaleTimeString()}</UpdateTime>
        )}
      </Footer>
    </Container>
  );
});
