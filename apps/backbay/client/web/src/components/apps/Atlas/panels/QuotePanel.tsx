'use client';

import styled from 'styled-components';
import { getQuoteData } from '../terminalData';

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
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

interface QuotePanelProps {
  symbol?: string;
}

export function QuotePanel({ symbol }: QuotePanelProps) {
  if (!symbol) {
    return (
      <Container>
        <NoData>Enter QUOTE &lt;SYMBOL&gt; to view</NoData>
      </Container>
    );
  }

  const data = getQuoteData(symbol);
  if (!data) {
    return (
      <Container>
        <NoData>Symbol not found: {symbol}</NoData>
      </Container>
    );
  }

  const maxSparkline = Math.max(...data.sparkline);
  const minSparkline = Math.min(...data.sparkline);
  const range = maxSparkline - minSparkline || 1;

  return (
    <Container>
      <PriceRow>
        <PriceSymbol>◈</PriceSymbol>
        <Price>{data.price.toLocaleString()}</Price>
        <Delta $positive={data.deltaPct >= 0}>
          {data.deltaPct >= 0 ? '▲' : '▼'} {data.deltaPct >= 0 ? '+' : ''}{data.deltaPct.toFixed(1)}%
        </Delta>
        <DataLabel style={{ marginLeft: 'auto' }}>(24h)</DataLabel>
      </PriceRow>

      <Divider />

      <DataGrid>
        <DataCell>
          <DataLabel>Bid</DataLabel>
          <DataValue>{data.bid.toLocaleString()}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Ask</DataLabel>
          <DataValue>{data.ask.toLocaleString()}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Spread</DataLabel>
          <DataValue>{data.spread.toFixed(2)}%</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Vol 24h</DataLabel>
          <DataValue>{data.volume24h.toLocaleString()}</DataValue>
        </DataCell>
      </DataGrid>

      <DataGrid>
        <DataCell>
          <DataLabel>High</DataLabel>
          <DataValue>{data.high24h.toLocaleString()}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Low</DataLabel>
          <DataValue>{data.low24h.toLocaleString()}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Open</DataLabel>
          <DataValue>{data.open24h.toLocaleString()}</DataValue>
        </DataCell>
        <DataCell>
          <DataLabel>Prev</DataLabel>
          <DataValue>{data.prevClose.toLocaleString()}</DataValue>
        </DataCell>
      </DataGrid>

      <Divider />

      <MetaRow>
        <MetaItem><strong>TIER:</strong> {data.tier.toUpperCase()}</MetaItem>
        <MetaItem>
          <strong>VERIFIED:</strong>{' '}
          <Verified $verified={data.verified}>{data.verified ? '✓' : '✗'}</Verified>
        </MetaItem>
        <MetaItem><strong>VENUE:</strong> {data.venue}</MetaItem>
      </MetaRow>

      <SparklineContainer>
        <SparklineLabel>MINI SPARK (7d)</SparklineLabel>
        <Sparkline>
          {data.sparkline.map((val, i) => (
            <SparkBar
              key={i}
              $height={((val - minSparkline) / range) * 100}
              $isLast={i === data.sparkline.length - 1}
            />
          ))}
        </Sparkline>
      </SparklineContainer>
    </Container>
  );
}
