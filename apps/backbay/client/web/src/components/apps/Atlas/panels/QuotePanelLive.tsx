'use client';

/**
 * Quote Panel (Live)
 *
 * Displays detailed quote information for a selected instrument.
 * Connects to atlasStore for live data updates.
 */

import { useCallback, useMemo } from 'react';
import styled from 'styled-components';
import { useInstrument, useChartData, type Instrument } from '@/state/atlasStore';
import { useFieldEmitters } from '@/providers/FieldBusProvider';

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

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ClassBadge = styled.span<{ $class: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  padding: 3px 6px;
  border-radius: 3px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: ${({ $class }) => {
    switch ($class) {
      case 'market': return 'rgba(255, 215, 0, 0.15)';
      case 'compute': return 'rgba(46, 204, 113, 0.15)';
      case 'artifact': return 'rgba(155, 89, 182, 0.15)';
      case 'signal': return 'rgba(52, 152, 219, 0.15)';
      default: return 'rgba(136, 136, 136, 0.15)';
    }
  }};
  color: ${({ $class, theme }) => {
    switch ($class) {
      case 'market': return theme.colors.gold;
      case 'compute': return '#2ecc71';
      case 'artifact': return '#9b59b6';
      case 'signal': return '#3498db';
      default: return theme.colors.textMuted;
    }
  }};
`;

const SymbolName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

const DeltaLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-left: auto;
`;

const Divider = styled.div`
  height: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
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

const MetaRow = styled.div`
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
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

const UpdateTime = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
  margin-top: 4px;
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

const NoDataIcon = styled.span`
  font-size: 24px;
  opacity: 0.5;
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

function formatVolume(vol: number | undefined): string {
  if (!vol) return '-';
  if (vol >= 1000000000) return `${(vol / 1000000000).toFixed(2)}B`;
  if (vol >= 1000000) return `${(vol / 1000000).toFixed(2)}M`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}K`;
  return vol.toLocaleString();
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString();
}

// =============================================================================
// Component
// =============================================================================

interface QuotePanelLiveProps {
  symbol?: string;
}

export function QuotePanelLive({ symbol }: QuotePanelLiveProps) {
  const instrument = useInstrument(symbol || '');
  const chartData = useChartData(symbol || '');
  const { emitBurst } = useFieldEmitters();

  // Generate sparkline from chart data or fallback
  const sparkline = useMemo(() => {
    if (chartData && chartData.length > 0) {
      // Get last 20 close prices
      return chartData.slice(-20).map((d) => d.close);
    }
    // Return empty array if no data
    return [];
  }, [chartData]);

  const handleClick = useCallback((event: React.MouseEvent) => {
    emitBurst(event.clientX, event.clientY, 0.3);
  }, [emitBurst]);

  if (!symbol) {
    return (
      <Container>
        <NoData>
          <NoDataIcon>◈</NoDataIcon>
          Enter QUOTE &lt;SYMBOL&gt; to view
        </NoData>
      </Container>
    );
  }

  if (!instrument) {
    return (
      <Container>
        <NoData>
          <NoDataIcon>?</NoDataIcon>
          Loading {symbol}...
          <span style={{ fontSize: '9px', opacity: 0.6 }}>
            Data will appear when market feed connects
          </span>
        </NoData>
      </Container>
    );
  }

  const delta = instrument.delta24h ?? 0;
  const spread = instrument.bid && instrument.ask
    ? ((instrument.ask - instrument.bid) / instrument.ask) * 100
    : 0;

  const sparkMax = sparkline.length > 0 ? Math.max(...sparkline) : 1;
  const sparkMin = sparkline.length > 0 ? Math.min(...sparkline) : 0;
  const sparkRange = sparkMax - sparkMin || 1;

  return (
    <Container onClick={handleClick}>
      <Header>
        <ClassBadge $class={instrument.class}>{instrument.class}</ClassBadge>
        <SymbolName>{instrument.name}</SymbolName>
      </Header>

      <PriceRow>
        <PriceSymbol>◈</PriceSymbol>
        <Price>{formatPrice(instrument.price)}</Price>
        <Delta $positive={delta >= 0}>
          {delta >= 0 ? '▲' : '▼'} {delta >= 0 ? '+' : ''}{delta.toFixed(2)}%
        </Delta>
        <DeltaLabel>(24h)</DeltaLabel>
      </PriceRow>

      <Divider />

      <DataGrid>
        <DataCell>
          <DataLabel>Bid</DataLabel>
          <DataValue>{instrument.bid ? formatPrice(instrument.bid) : '-'}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Ask</DataLabel>
          <DataValue>{instrument.ask ? formatPrice(instrument.ask) : '-'}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Spread</DataLabel>
          <DataValue>{spread > 0 ? `${spread.toFixed(3)}%` : '-'}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Vol 24h</DataLabel>
          <DataValue>{formatVolume(instrument.volume24h)}</DataValue>
        </DataCell>
      </DataGrid>

      <DataGrid>
        <DataCell>
          <DataLabel>High</DataLabel>
          <DataValue>{instrument.high24h ? formatPrice(instrument.high24h) : '-'}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Low</DataLabel>
          <DataValue>{instrument.low24h ? formatPrice(instrument.low24h) : '-'}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>1h%</DataLabel>
          <DataValue style={{ color: (instrument.delta1h ?? 0) >= 0 ? '#2ecc71' : '#ff6b6b' }}>
            {instrument.delta1h !== undefined
              ? `${instrument.delta1h >= 0 ? '+' : ''}${instrument.delta1h.toFixed(2)}%`
              : '-'}
          </DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>7d%</DataLabel>
          <DataValue style={{ color: (instrument.delta7d ?? 0) >= 0 ? '#2ecc71' : '#ff6b6b' }}>
            {instrument.delta7d !== undefined
              ? `${instrument.delta7d >= 0 ? '+' : ''}${instrument.delta7d.toFixed(2)}%`
              : '-'}
          </DataValue>
        </DataCell>
      </DataGrid>

      <Divider />

      <MetaRow>
        {instrument.trustTier && (
          <MetaItem><strong>TIER:</strong> {instrument.trustTier.toUpperCase()}</MetaItem>
        )}
        {instrument.verified !== undefined && (
          <MetaItem>
            <strong>VERIFIED:</strong>{' '}
            <Verified $verified={instrument.verified}>{instrument.verified ? '✓' : '✗'}</Verified>
          </MetaItem>
        )}
        <MetaItem><strong>SOURCE:</strong> {instrument.source.toUpperCase()}</MetaItem>
        {instrument.provider && (
          <MetaItem><strong>PROVIDER:</strong> {instrument.provider}</MetaItem>
        )}
      </MetaRow>

      {sparkline.length > 0 && (
        <SparklineContainer>
          <SparklineLabel>MINI SPARK (recent)</SparklineLabel>
          <Sparkline>
            {sparkline.map((val, i) => (
              <SparkBar
                key={i}
                $height={((val - sparkMin) / sparkRange) * 100}
                $isLast={i === sparkline.length - 1}
              />
            ))}
          </Sparkline>
        </SparklineContainer>
      )}

      <UpdateTime>
        Last update: {formatTime(instrument.lastUpdate)}
      </UpdateTime>
    </Container>
  );
}
