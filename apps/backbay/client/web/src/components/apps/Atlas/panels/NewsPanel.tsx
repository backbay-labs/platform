'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { getNewsItems } from '../terminalData';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const FilterBar = styled.div`
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FilterButton = styled.button<{ $active: boolean }>`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.borderMid};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const NewsList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const NewsItemRow = styled.div<{ $severity: string }>`
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  border-left: 2px solid ${({ $severity }) => {
    switch ($severity) {
      case 'critical': return '#ff6b6b';
      case 'warning': return '#f1c40f';
      default: return 'transparent';
    }
  }};
`;

const TypeIcon = styled.span<{ $type: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  width: 18px;
  text-align: center;
  flex-shrink: 0;
  color: ${({ $type, theme }) => {
    switch ($type) {
      case 'signal': return '#2ecc71';
      case 'trade': return theme.colors.gold;
      case 'listing': return theme.colors.steelBright;
      case 'alert': return '#ff6b6b';
      default: return theme.colors.textMuted;
    }
  }};
`;

const NewsContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const NewsMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 4px;
  line-height: 1.4;
`;

const NewsMeta = styled.div`
  display: flex;
  gap: 12px;
`;

const MetaText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SymbolTag = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgRaised};
  color: ${({ theme }) => theme.colors.gold};
  letter-spacing: 0.02em;
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LiveDot = styled.span`
  display: inline-block;
  width: 6px;
  height: 6px;
  background: #2ecc71;
  border-radius: 50%;
  margin-right: 6px;
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }
`;

type FilterType = 'all' | 'signal' | 'trade' | 'listing' | 'alert';

function getTypeIcon(type: string): string {
  switch (type) {
    case 'signal': return '↑';
    case 'trade': return '◈';
    case 'listing': return '★';
    case 'alert': return '!';
    default: return '•';
  }
}

function formatTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

interface NewsPanelProps {
  onSymbolClick?: (symbol: string) => void;
}

export function NewsPanel({ onSymbolClick }: NewsPanelProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const items = getNewsItems();

  const filteredItems = filter === 'all'
    ? items
    : items.filter((item) => item.type === filter);

  return (
    <Container>
      <FilterBar>
        {(['all', 'signal', 'trade', 'listing', 'alert'] as FilterType[]).map((f) => (
          <FilterButton key={f} $active={filter === f} onClick={() => setFilter(f)}>
            {f}
          </FilterButton>
        ))}
      </FilterBar>

      <NewsList>
        {filteredItems.map((item) => (
          <NewsItemRow key={item.id} $severity={item.severity}>
            <TypeIcon $type={item.type}>{getTypeIcon(item.type)}</TypeIcon>
            <NewsContent>
              <NewsMessage>{item.message}</NewsMessage>
              <NewsMeta>
                <MetaText>{formatTime(item.timestamp)}</MetaText>
                {item.symbol && (
                  <SymbolTag onClick={() => onSymbolClick?.(item.symbol!)}>
                    {item.symbol}
                  </SymbolTag>
                )}
              </NewsMeta>
            </NewsContent>
          </NewsItemRow>
        ))}
      </NewsList>

      <Footer>
        <FooterText>
          <LiveDot />LIVE FEED
        </FooterText>
        <FooterText>{filteredItems.length} ITEMS</FooterText>
      </Footer>
    </Container>
  );
}
