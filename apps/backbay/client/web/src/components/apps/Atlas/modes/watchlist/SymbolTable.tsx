'use client';

import { memo, useCallback } from 'react';
import styled from 'styled-components';
import { useWatchlistStore, type WatchlistSymbol } from './watchlistStore';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0;
`;

const AddButton = styled.button`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const GroupList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const Group = styled.div`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const GroupHeader = styled.button<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 10px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: none;
  cursor: pointer;
`;

const GroupName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
`;

const GroupMeta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const SymbolList = styled.div<{ $collapsed: boolean }>`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'block')};
`;

const SymbolRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: 80px 100px 70px 60px 50px;
  align-items: center;
  padding: 8px 16px;
  cursor: pointer;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold + '15' : 'transparent'};
  border-left: 2px solid ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : 'transparent'};

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const Symbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const Change = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const Signal = styled.span<{ $signal: 'long' | 'short' | 'hold' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  color: ${({ $signal }) =>
    $signal === 'long' ? '#2ecc71' : $signal === 'short' ? '#ff6b6b' : '#888'};
`;

const Score = styled.span<{ $score: number }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  color: ${({ $score, theme }) =>
    $score >= 80 ? '#2ecc71' : $score >= 60 ? theme.colors.gold : '#888'};
`;

function formatPrice(price: number): string {
  if (price >= 1000) return price.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return price.toFixed(2);
}

export const SymbolTable = memo(function SymbolTable() {
  const groups = useWatchlistStore((s) => s.groups);
  const symbols = useWatchlistStore((s) => s.symbols);
  const selectedSymbol = useWatchlistStore((s) => s.selectedSymbol);
  const setSelectedSymbol = useWatchlistStore((s) => s.setSelectedSymbol);
  const toggleGroupCollapse = useWatchlistStore((s) => s.toggleGroupCollapse);

  const getGroupTotal = useCallback(
    (group: { symbols: string[] }) => {
      const groupSymbols = group.symbols.map((s) => symbols[s]).filter(Boolean);
      const total = groupSymbols.reduce((sum, s) => sum + s.change24h, 0) / groupSymbols.length;
      return total || 0;
    },
    [symbols]
  );

  return (
    <Container>
      <Header>
        <Title>Watchlist</Title>
        <AddButton>+ Add</AddButton>
      </Header>
      <GroupList>
        {groups.map((group) => {
          const total = getGroupTotal(group);
          return (
            <Group key={group.id}>
              <GroupHeader
                $collapsed={group.collapsed}
                onClick={() => toggleGroupCollapse(group.id)}
              >
                <GroupName>
                  {group.collapsed ? '▶' : '▼'} {group.name} ({group.symbols.length})
                </GroupName>
                <GroupMeta $positive={total >= 0}>
                  Σ {total >= 0 ? '+' : ''}{total.toFixed(1)}%
                </GroupMeta>
              </GroupHeader>
              <SymbolList $collapsed={group.collapsed}>
                {group.symbols.map((sym) => {
                  const data = symbols[sym];
                  if (!data) return null;
                  return (
                    <SymbolRow
                      key={sym}
                      $selected={selectedSymbol === sym}
                      onClick={() => setSelectedSymbol(sym)}
                    >
                      <Symbol>{data.symbol}</Symbol>
                      <Price>{formatPrice(data.price)}</Price>
                      <Change $positive={data.change24h >= 0}>
                        {data.change24h >= 0 ? '+' : ''}{data.change24h.toFixed(1)}%
                      </Change>
                      <Signal $signal={data.signal}>
                        {data.signal === 'long' ? '▲' : data.signal === 'short' ? '▼' : '—'} {data.signal.toUpperCase()}
                      </Signal>
                      <Score $score={data.score}>{data.score}</Score>
                    </SymbolRow>
                  );
                })}
              </SymbolList>
            </Group>
          );
        })}
      </GroupList>
    </Container>
  );
});
