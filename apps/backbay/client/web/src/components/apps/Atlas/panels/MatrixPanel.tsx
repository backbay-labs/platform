'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { getMatrixData } from '../terminalData';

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
  grid-template-columns: 140px 80px 60px 60px 60px 70px 80px;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: sticky;
  top: 0;
  z-index: 10;
`;

const HeaderCell = styled.button<{ $sortable?: boolean; $active?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  background: none;
  border: none;
  padding: 0;
  cursor: ${({ $sortable }) => ($sortable ? 'pointer' : 'default')};
  text-align: left;
  transition: color 0.1s ease;

  &:hover {
    color: ${({ $sortable, theme }) =>
      $sortable ? theme.colors.gold : theme.colors.textMuted};
  }
`;

const DataRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: 140px 80px 60px 60px 60px 70px 80px;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.bgRaised : 'transparent'};

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const SymbolCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PriceCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  text-align: right;
`;

const DeltaCell = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
  text-align: right;
`;

const ValueCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SortIndicator = styled.span`
  margin-left: 4px;
`;

type SortKey = 'symbol' | 'price' | 'delta1h' | 'delta24h' | 'delta7d' | 'volume' | 'marketCap';
type SortDir = 'asc' | 'desc';

interface MatrixPanelProps {
  onSelectSymbol?: (symbol: string) => void;
}

export function MatrixPanel({ onSelectSymbol }: MatrixPanelProps) {
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('delta24h');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const data = getMatrixData();

  const sortedData = [...data].sort((a, b) => {
    const aVal = a[sortKey];
    const bVal = b[sortKey];
    if (typeof aVal === 'string' && typeof bVal === 'string') {
      return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    }
    return sortDir === 'asc'
      ? (aVal as number) - (bVal as number)
      : (bVal as number) - (aVal as number);
  });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const handleSelect = (symbol: string) => {
    setSelectedSymbol(symbol);
    onSelectSymbol?.(symbol);
  };

  const formatValue = (val: number) => {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${(val / 1000).toFixed(0)}K`;
    return val.toLocaleString();
  };

  const renderSortIndicator = (key: SortKey) => {
    if (sortKey !== key) return null;
    return <SortIndicator>{sortDir === 'asc' ? '▲' : '▼'}</SortIndicator>;
  };

  return (
    <Container>
      <Table>
        <HeaderRow>
          <HeaderCell $sortable $active={sortKey === 'symbol'} onClick={() => handleSort('symbol')}>
            Symbol{renderSortIndicator('symbol')}
          </HeaderCell>
          <HeaderCell $sortable $active={sortKey === 'price'} onClick={() => handleSort('price')} style={{ textAlign: 'right' }}>
            Price{renderSortIndicator('price')}
          </HeaderCell>
          <HeaderCell $sortable $active={sortKey === 'delta1h'} onClick={() => handleSort('delta1h')} style={{ textAlign: 'right' }}>
            1H%{renderSortIndicator('delta1h')}
          </HeaderCell>
          <HeaderCell $sortable $active={sortKey === 'delta24h'} onClick={() => handleSort('delta24h')} style={{ textAlign: 'right' }}>
            24H%{renderSortIndicator('delta24h')}
          </HeaderCell>
          <HeaderCell $sortable $active={sortKey === 'delta7d'} onClick={() => handleSort('delta7d')} style={{ textAlign: 'right' }}>
            7D%{renderSortIndicator('delta7d')}
          </HeaderCell>
          <HeaderCell $sortable $active={sortKey === 'volume'} onClick={() => handleSort('volume')} style={{ textAlign: 'right' }}>
            Vol{renderSortIndicator('volume')}
          </HeaderCell>
          <HeaderCell $sortable $active={sortKey === 'marketCap'} onClick={() => handleSort('marketCap')} style={{ textAlign: 'right' }}>
            MCap{renderSortIndicator('marketCap')}
          </HeaderCell>
        </HeaderRow>

        {sortedData.map((row) => (
          <DataRow
            key={row.symbol}
            $selected={selectedSymbol === row.symbol}
            onClick={() => handleSelect(row.symbol)}
          >
            <SymbolCell>{row.symbol}</SymbolCell>
            <PriceCell>◈ {row.price.toLocaleString()}</PriceCell>
            <DeltaCell $positive={row.delta1h >= 0}>
              {row.delta1h >= 0 ? '+' : ''}{row.delta1h.toFixed(1)}
            </DeltaCell>
            <DeltaCell $positive={row.delta24h >= 0}>
              {row.delta24h >= 0 ? '+' : ''}{row.delta24h.toFixed(1)}
            </DeltaCell>
            <DeltaCell $positive={row.delta7d >= 0}>
              {row.delta7d >= 0 ? '+' : ''}{row.delta7d.toFixed(1)}
            </DeltaCell>
            <ValueCell>{formatValue(row.volume)}</ValueCell>
            <ValueCell>{formatValue(row.marketCap)}</ValueCell>
          </DataRow>
        ))}
      </Table>

      <Footer>
        <FooterText>{data.length} ASSETS</FooterText>
        <FooterText>SORT: {sortKey.toUpperCase()} {sortDir.toUpperCase()}</FooterText>
      </Footer>
    </Container>
  );
}
