'use client';

import styled from 'styled-components';
import { getDepthData } from '../terminalData';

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
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

interface DepthPanelProps {
  symbol?: string;
}

export function DepthPanel({ symbol }: DepthPanelProps) {
  if (!symbol) {
    return (
      <Container>
        <NoData>Enter DEPTH &lt;VENUE&gt; to view</NoData>
      </Container>
    );
  }

  const data = getDepthData(symbol);
  if (!data) {
    return (
      <Container>
        <NoData>No depth data for: {symbol}</NoData>
      </Container>
    );
  }

  const maxTotal = Math.max(
    ...data.bids.map((b) => b.total),
    ...data.asks.map((a) => a.total)
  );

  return (
    <Container>
      <Header>
        <SpreadInfo>
          <SpreadItem>
            <strong>SPREAD:</strong> {data.spread.toLocaleString()}
          </SpreadItem>
          <SpreadItem>
            <strong>%:</strong> {data.spreadPct.toFixed(2)}%
          </SpreadItem>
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
            {data.bids.map((level, i) => (
              <DepthRow key={i} $side="bid" $depth={(level.total / maxTotal) * 100}>
                <PriceCell $side="bid">{level.price.toLocaleString()}</PriceCell>
                <DepthCell $align="right">{level.quantity}</DepthCell>
                <DepthCell $align="right">{level.total}</DepthCell>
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
            {data.asks.map((level, i) => (
              <DepthRow key={i} $side="ask" $depth={(level.total / maxTotal) * 100}>
                <PriceCell $side="ask">{level.price.toLocaleString()}</PriceCell>
                <DepthCell $align="right">{level.quantity}</DepthCell>
                <DepthCell $align="right">{level.total}</DepthCell>
              </DepthRow>
            ))}
          </DepthList>
        </DepthColumn>
      </DepthGrid>

      <Footer>
        <FooterText>VENUE: {data.venue}</FooterText>
        <FooterText>{data.bids.length + data.asks.length} LEVELS</FooterText>
      </Footer>
    </Container>
  );
}
