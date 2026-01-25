'use client';

import { useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { Agent } from '../types';

// ============================================================================
// Types
// ============================================================================

export type Category = Agent['category'] | 'all';

interface CategoryMeta {
  emoji: string;
  label: string;
  color: string;
}

const CATEGORIES: Record<Category, CategoryMeta> = {
  all: { emoji: '📺', label: 'All', color: '#a78bfa' },
  coding: { emoji: '💻', label: 'Coding', color: '#22c55e' },
  gaming: { emoji: '🎮', label: 'Gaming', color: '#f97316' },
  fab: { emoji: '🏭', label: 'Fab', color: '#0ea5e9' },
  research: { emoji: '🔬', label: 'Research', color: '#8b5cf6' },
  testing: { emoji: '🧪', label: 'Testing', color: '#eab308' },
};

// ============================================================================
// Animations
// ============================================================================

const slideUnderline = keyframes`
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
`;

const countPop = keyframes`
  0% { transform: scale(1); }
  50% { transform: scale(1.2); }
  100% { transform: scale(1); }
`;

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.nav`
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const Tab = styled.button<{ $active: boolean; $color: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
  position: relative;
  transition: all 0.15s ease;

  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 8px;
    right: 8px;
    height: 2px;
    background: ${({ $color }) => $color};
    transform: scaleX(0);
    transform-origin: center;
    transition: transform 0.2s ease;
  }

  ${({ $active }) => $active && css`
    background: rgba(255, 255, 255, 0.05);

    &::after {
      transform: scaleX(1);
      animation: ${slideUnderline} 0.2s ease-out;
    }
  `}

  &:hover {
    background: rgba(255, 255, 255, 0.08);
  }
`;

const TabEmoji = styled.span`
  font-size: 14px;
`;

const TabLabel = styled.span<{ $active: boolean; $color: string; }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ $active, theme }) =>
    $active ? theme.fontWeights.bold : theme.fontWeights.medium};
  color: ${({ $active, $color, theme }) =>
    $active ? $color : theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  transition: color 0.15s ease;
`;

const TabCount = styled.span<{ $active: boolean; $isAnimating: boolean }>`
  padding: 2px 6px;
  border-radius: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  background: ${({ $active, theme }) =>
    $active ? 'rgba(255, 255, 255, 0.15)' : theme.colors.bgRaised};
  color: ${({ $active, theme }) =>
    $active ? 'white' : theme.colors.textMuted};
  transition: all 0.15s ease;

  ${({ $isAnimating }) => $isAnimating && css`
    animation: ${countPop} 0.3s ease-out;
  `}
`;

const LiveIndicator = styled.span`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ef4444;
  margin-left: 4px;
  animation: pulse 1.5s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.8); }
  }
`;

const TrendingBadge = styled.span`
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 5px;
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  background: rgba(34, 197, 94, 0.2);
  color: #22c55e;
  margin-left: 4px;
`;

// ============================================================================
// Component
// ============================================================================

interface CategoryTabsProps {
  counts: Record<Category, number>;
  liveCountsByCategory: Record<Category, number>;
  trendingCategories?: Category[];
  selected: Category;
  onSelect: (category: Category) => void;
}

export function CategoryTabs({
  counts,
  liveCountsByCategory,
  trendingCategories = [],
  selected,
  onSelect,
}: CategoryTabsProps) {
  const [animatingCounts, setAnimatingCounts] = useState<Set<Category>>(new Set());

  const handleSelect = (category: Category) => {
    if (category !== selected) {
      setAnimatingCounts(prev => new Set(prev).add(category));
      setTimeout(() => {
        setAnimatingCounts(prev => {
          const next = new Set(prev);
          next.delete(category);
          return next;
        });
      }, 300);
    }
    onSelect(category);
  };

  return (
    <Container>
      {(Object.keys(CATEGORIES) as Category[]).map(category => {
        const meta = CATEGORIES[category];
        const count = counts[category] ?? 0;
        const liveCount = liveCountsByCategory[category] ?? 0;
        const isTrending = trendingCategories.includes(category);
        const isActive = selected === category;

        return (
          <Tab
            key={category}
            $active={isActive}
            $color={meta.color}
            onClick={() => handleSelect(category)}
          >
            <TabEmoji>{meta.emoji}</TabEmoji>
            <TabLabel $active={isActive} $color={meta.color}>
              {meta.label}
            </TabLabel>
            <TabCount
              $active={isActive}
              $isAnimating={animatingCounts.has(category)}
            >
              {count}
            </TabCount>
            {liveCount > 0 && <LiveIndicator title={`${liveCount} live`} />}
            {isTrending && (
              <TrendingBadge>
                ↑ HOT
              </TrendingBadge>
            )}
          </Tab>
        );
      })}
    </Container>
  );
}

export default CategoryTabs;
