'use client';

import { useState } from 'react';
import styled from 'styled-components';
import type { WatchlistItem } from '../types';
import { getDefaultWatchlist } from '../terminalData';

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

interface WatchPanelProps {
  onSelectSymbol?: (symbol: string) => void;
  onAddSymbol?: (symbol: string) => void;
}

export function WatchPanel({ onSelectSymbol, onAddSymbol }: WatchPanelProps) {
  const [items, setItems] = useState<WatchlistItem[]>(getDefaultWatchlist);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [addInput, setAddInput] = useState('');

  const handleSelect = (symbol: string) => {
    setSelectedSymbol(symbol);
    onSelectSymbol?.(symbol);
  };

  const handleAdd = () => {
    if (!addInput.trim()) return;
    const symbol = addInput.trim().toUpperCase();
    if (items.some((item) => item.symbol === symbol)) {
      setAddInput('');
      return;
    }
    // In real app, would fetch data for the symbol
    const newItem: WatchlistItem = {
      symbol,
      name: symbol.replace(/_/g, ' '),
      price: 0,
      delta: 0,
      volume: 0,
      category: 'asset',
    };
    setItems((prev) => [...prev, newItem]);
    onAddSymbol?.(symbol);
    setAddInput('');
  };

  const formatVolume = (vol: number) => {
    if (vol >= 1000) return `${(vol / 1000).toFixed(0)}K`;
    return vol.toString();
  };

  return (
    <Container>
      <Table>
        <HeaderRow>
          <HeaderCell>SYM</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>PRICE</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>Δ%</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>VOL</HeaderCell>
        </HeaderRow>
        {items.map((item) => (
          <DataRow
            key={item.symbol}
            $selected={selectedSymbol === item.symbol}
            onClick={() => handleSelect(item.symbol)}
          >
            <Symbol>{item.symbol}</Symbol>
            <Price>◈ {item.price.toLocaleString()}</Price>
            <Delta $positive={item.delta >= 0}>
              {item.delta >= 0 ? '▲' : '▼'}{item.delta >= 0 ? '+' : ''}{item.delta.toFixed(1)}
            </Delta>
            <Volume>{formatVolume(item.volume)}</Volume>
          </DataRow>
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
        <FooterText>{items.length} ITEMS</FooterText>
        <FooterText>LAST UPD: {new Date().toLocaleTimeString()}</FooterText>
      </Footer>
    </Container>
  );
}
