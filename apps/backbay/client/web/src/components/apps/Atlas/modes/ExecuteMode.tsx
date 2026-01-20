'use client';

import { memo, useState } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 280px 1fr 320px;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Column = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const ColumnHeader = styled.div`
  padding: 10px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ColumnTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
`;

const ColumnContent = styled.div`
  flex: 1;
  padding: 12px;
  overflow-y: auto;
`;

// Order Book Column
const BookRow = styled.div<{ $side: 'bid' | 'ask' }>`
  display: grid;
  grid-template-columns: 1fr 80px 60px;
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $side }) => ($side === 'bid' ? '#2ecc71' : '#ff6b6b')};
  background: ${({ $side }) => ($side === 'bid' ? 'rgba(46, 204, 113, 0.05)' : 'rgba(255, 107, 107, 0.05)')};
`;

// Order Entry Column
const OrderForm = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const Input = styled.input`
  padding: 10px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBase};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const ButtonRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

const OrderButton = styled.button<{ $side: 'buy' | 'sell' }>`
  padding: 14px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  background: ${({ $side }) => ($side === 'buy' ? '#2ecc71' : '#ff6b6b')};
  border: none;
  border-radius: 4px;
  color: white;
  cursor: pointer;

  &:hover {
    opacity: 0.9;
  }
`;

// Positions Column
const PositionCard = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  margin-bottom: 8px;
`;

const PositionHeader = styled.div`
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const PositionSymbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
`;

const PositionPnL = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const PositionMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TotalPnL = styled.div<{ $positive: boolean }>`
  padding: 16px;
  background: ${({ $positive }) => ($positive ? 'rgba(46, 204, 113, 0.1)' : 'rgba(255, 107, 107, 0.1)')};
  border: 1px solid ${({ $positive }) => ($positive ? '#2ecc7144' : '#ff6b6b44')};
  border-radius: 4px;
  text-align: center;
`;

const TotalLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 4px;
`;

const TotalValue = styled.div<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 24px;
  font-weight: 700;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const SpreadIndicator = styled.div`
  padding: 8px;
  text-align: center;
  border-top: 1px solid #333;
  border-bottom: 1px solid #333;
`;

const SpreadPrice = styled.span`
  font-family: monospace;
  font-size: 16px;
  font-weight: 700;
  color: #d4a84b;
`;

const PositionsContainer = styled.div`
  margin-top: 16px;
`;

// Mock data
const mockBook = {
  bids: [
    { price: 97415, size: 1.234, total: 1.234 },
    { price: 97410, size: 2.567, total: 3.801 },
    { price: 97405, size: 0.891, total: 4.692 },
  ],
  asks: [
    { price: 97420, size: 0.567, total: 0.567 },
    { price: 97425, size: 1.234, total: 1.801 },
    { price: 97430, size: 2.345, total: 4.146 },
  ],
};

const mockPositions = [
  { symbol: 'BTCUSDT', side: 'long', size: 0.5, entry: 96500, current: 97420, pnl: 460 },
  { symbol: 'ETHUSDT', side: 'long', size: 2.0, entry: 3150, current: 3180, pnl: 60 },
];

export const ExecuteMode = memo(function ExecuteMode() {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [quantity, setQuantity] = useState('0.01');
  const [price, setPrice] = useState('97420');

  const totalPnL = mockPositions.reduce((sum, p) => sum + p.pnl, 0);

  return (
    <Container>
      {/* Order Book */}
      <Column>
        <ColumnHeader>
          <ColumnTitle>Order Book · {symbol}</ColumnTitle>
        </ColumnHeader>
        <ColumnContent>
          {[...mockBook.asks].reverse().map((ask, i) => (
            <BookRow key={`ask-${i}`} $side="ask">
              <span>{ask.total.toFixed(3)}</span>
              <span>{ask.size.toFixed(3)}</span>
              <span>{ask.price.toLocaleString()}</span>
            </BookRow>
          ))}
          <SpreadIndicator>
            <SpreadPrice>
              97,420
            </SpreadPrice>
          </SpreadIndicator>
          {mockBook.bids.map((bid, i) => (
            <BookRow key={`bid-${i}`} $side="bid">
              <span>{bid.total.toFixed(3)}</span>
              <span>{bid.size.toFixed(3)}</span>
              <span>{bid.price.toLocaleString()}</span>
            </BookRow>
          ))}
        </ColumnContent>
      </Column>

      {/* Order Entry */}
      <Column>
        <ColumnHeader>
          <ColumnTitle>Order Entry</ColumnTitle>
        </ColumnHeader>
        <ColumnContent>
          <OrderForm>
            <FormGroup>
              <Label>Symbol</Label>
              <Input value={symbol} onChange={(e) => setSymbol(e.target.value)} />
            </FormGroup>
            <FormGroup>
              <Label>Quantity</Label>
              <Input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </FormGroup>
            <FormGroup>
              <Label>Limit Price</Label>
              <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
            </FormGroup>
            <ButtonRow>
              <OrderButton $side="buy">Buy / Long</OrderButton>
              <OrderButton $side="sell">Sell / Short</OrderButton>
            </ButtonRow>
          </OrderForm>
        </ColumnContent>
      </Column>

      {/* Positions & P&L */}
      <Column>
        <ColumnHeader>
          <ColumnTitle>Positions & P/L</ColumnTitle>
        </ColumnHeader>
        <ColumnContent>
          <TotalPnL $positive={totalPnL >= 0}>
            <TotalLabel>Total P&L</TotalLabel>
            <TotalValue $positive={totalPnL >= 0}>
              {totalPnL >= 0 ? '+' : ''}${totalPnL.toLocaleString()}
            </TotalValue>
          </TotalPnL>

          <PositionsContainer>
            {mockPositions.map((pos) => (
              <PositionCard key={pos.symbol}>
                <PositionHeader>
                  <PositionSymbol>{pos.symbol}</PositionSymbol>
                  <PositionPnL $positive={pos.pnl >= 0}>
                    {pos.pnl >= 0 ? '+' : ''}${pos.pnl}
                  </PositionPnL>
                </PositionHeader>
                <PositionMeta>
                  {pos.side.toUpperCase()} {pos.size} @ {pos.entry.toLocaleString()} → {pos.current.toLocaleString()}
                </PositionMeta>
              </PositionCard>
            ))}
          </PositionsContainer>
        </ColumnContent>
      </Column>
    </Container>
  );
});
