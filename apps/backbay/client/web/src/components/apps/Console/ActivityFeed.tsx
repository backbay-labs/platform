'use client';

/**
 * ActivityFeed
 *
 * Side panel that slides in from the right edge showing activity feed.
 * Displays state changes, connections, agent actions, errors, and completions.
 *
 * Design spec: lines 281-309
 */

import { useState, useMemo, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type FeedItemType =
  | 'state-change'
  | 'connection'
  | 'agent-action'
  | 'error'
  | 'completion';

export type FeedItemSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export interface FeedItem {
  id: string;
  type: FeedItemType;
  severity: FeedItemSeverity;
  title: string;
  description?: string;
  itemId?: string;
  itemTitle?: string;
  timestamp: Date;
}

// -----------------------------------------------------------------------------
// Animation Keyframes
// -----------------------------------------------------------------------------

const slideIn = keyframes`
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
`;

const slideOut = keyframes`
  from {
    transform: translateX(0);
    opacity: 1;
  }
  to {
    transform: translateX(100%);
    opacity: 0;
  }
`;

const fadeInUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
`;

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const FeedContainer = styled.div<{ $isOpen: boolean }>`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 340px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderMid};
  display: flex;
  flex-direction: column;
  z-index: 45;
  animation: ${({ $isOpen }) => ($isOpen ? slideIn : slideOut)} 0.25s
    cubic-bezier(0.4, 0, 0.2, 1) forwards;
  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.3);
`;

const FeedHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgRaised};
`;

const HeaderTitle = styled.h3`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0;
`;

const LiveIndicator = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  font-weight: ${({ theme }) => theme.fontWeights.normal};
  text-transform: none;
  letter-spacing: 0;
`;

const LiveDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  animation: ${pulse} 2s ease-in-out infinite;
`;

const CloseButton = styled.button`
  width: 28px;
  height: 28px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: transparent;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.gold}10;
  }
`;

const FilterBar = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow-x: auto;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const FilterChip = styled.button<{ $active: boolean; $color?: string }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $active, $color, theme }) =>
    $active
      ? css`
          background: ${$color ?? theme.colors.gold}22;
          border: 1px solid ${$color ?? theme.colors.gold};
          color: ${$color ?? theme.colors.gold};
        `
      : css`
          background: transparent;
          border: 1px solid ${theme.colors.borderSubtle};
          color: ${theme.colors.textMuted};

          &:hover {
            border-color: ${$color ?? theme.colors.borderMid};
            color: ${theme.colors.textDim};
          }
        `}
`;

const FeedContent = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px 0;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
  }
`;

const FeedItemCard = styled.div<{ $severity: FeedItemSeverity }>`
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  animation: ${fadeInUp} 0.2s ease-out;
  transition: background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:last-child {
    border-bottom: none;
  }
`;

const SeverityDot = styled.div<{ $severity: FeedItemSeverity }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 4px;
  background: ${({ $severity }) => {
    switch ($severity) {
      case 'critical':
        return '#ef4444';
      case 'high':
        return '#f97316';
      case 'medium':
        return '#f59e0b';
      case 'low':
        return '#10b981';
      case 'info':
      default:
        return '#3b82f6';
    }
  }};
  box-shadow: ${({ $severity }) => {
    switch ($severity) {
      case 'critical':
        return '0 0 8px #ef4444';
      case 'high':
        return '0 0 6px #f97316';
      default:
        return 'none';
    }
  }};
`;

const FeedItemContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const FeedItemHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
`;

const FeedItemTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.4;
`;

const FeedItemTime = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  white-space: nowrap;
  flex-shrink: 0;
`;

const FeedItemDescription = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
  line-height: 1.5;
`;

const FeedItemSource = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const TypeBadge = styled.span<{ $type: FeedItemType }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: ${({ $type }) => {
    switch ($type) {
      case 'state-change':
        return '#3b82f622';
      case 'connection':
        return '#8b5cf622';
      case 'agent-action':
        return '#00f0ff22';
      case 'error':
        return '#ef444422';
      case 'completion':
        return '#10b98122';
      default:
        return '#88888822';
    }
  }};
  color: ${({ $type }) => {
    switch ($type) {
      case 'state-change':
        return '#3b82f6';
      case 'connection':
        return '#8b5cf6';
      case 'agent-action':
        return '#00f0ff';
      case 'error':
        return '#ef4444';
      case 'completion':
        return '#10b981';
      default:
        return '#888888';
    }
  }};
  margin-top: 6px;
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  text-align: center;
`;

const EmptyIcon = styled.div`
  font-size: 32px;
  margin-bottom: 12px;
  opacity: 0.4;
`;

const EmptyText = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
`;

// -----------------------------------------------------------------------------
// Mock Data
// -----------------------------------------------------------------------------

const createMockFeedItems = (): FeedItem[] => {
  const now = new Date();
  const minutesAgo = (mins: number) => new Date(now.getTime() - mins * 60000);

  return [
    {
      id: 'feed-1',
      type: 'agent-action',
      severity: 'info',
      title: 'Chart Refactor Agent started task',
      description: 'Implementing lightweight chart rendering with canvas fallback',
      itemId: 'agent-chart-work',
      itemTitle: 'Chart Refactor Agent',
      timestamp: minutesAgo(0),
    },
    {
      id: 'feed-2',
      type: 'state-change',
      severity: 'low',
      title: 'Workcell wc-01 status changed',
      description: 'Running tests... 42/56 passed',
      itemId: 'wc-01',
      itemTitle: 'wc-01',
      timestamp: minutesAgo(1),
    },
    {
      id: 'feed-3',
      type: 'completion',
      severity: 'info',
      title: 'Research Summarizer completed analysis',
      description: 'Generated summary for 3 papers',
      itemId: 'agent-research-summary',
      itemTitle: 'Research Summarizer',
      timestamp: minutesAgo(2),
    },
    {
      id: 'feed-4',
      type: 'error',
      severity: 'high',
      title: 'Build failed in wc-03',
      description: 'TypeScript error: Property does not exist on type',
      itemId: 'wc-03',
      itemTitle: 'wc-03',
      timestamp: minutesAgo(5),
    },
    {
      id: 'feed-5',
      type: 'connection',
      severity: 'info',
      title: 'New connection established',
      description: 'KDOT now feeds data to backbay-main terminal',
      itemId: 'industry-kdot',
      itemTitle: 'KDOT',
      timestamp: minutesAgo(8),
    },
    {
      id: 'feed-6',
      type: 'state-change',
      severity: 'medium',
      title: 'Industry KDOT processing spike',
      description: 'Event rate increased to 1.5M/sec',
      itemId: 'industry-kdot',
      itemTitle: 'KDOT',
      timestamp: minutesAgo(12),
    },
    {
      id: 'feed-7',
      type: 'agent-action',
      severity: 'info',
      title: 'Nexus Store Agent writing selectors',
      description: 'Creating useShallow hooks for performance',
      itemId: 'agent-nexus-store',
      itemTitle: 'Nexus Store Agent',
      timestamp: minutesAgo(15),
    },
    {
      id: 'feed-8',
      type: 'completion',
      severity: 'info',
      title: 'BTC-PERP Long hit target',
      description: 'Unrealized profit reached +2.4%',
      itemId: 'trade-btc-long',
      itemTitle: 'BTC-PERP Long',
      timestamp: minutesAgo(20),
    },
  ];
};

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const formatTime = (date: Date): string => {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return date.toLocaleDateString();
};

const TYPE_LABELS: Record<FeedItemType, string> = {
  'state-change': 'State',
  connection: 'Connect',
  'agent-action': 'Agent',
  error: 'Error',
  completion: 'Done',
};

const TYPE_COLORS: Record<FeedItemType, string> = {
  'state-change': '#3b82f6',
  connection: '#8b5cf6',
  'agent-action': '#00f0ff',
  error: '#ef4444',
  completion: '#10b981',
};

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface ActivityFeedProps {
  isOpen: boolean;
  onClose: () => void;
  onItemClick?: (itemId: string) => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function ActivityFeed({ isOpen, onClose, onItemClick }: ActivityFeedProps) {
  const [activeFilters, setActiveFilters] = useState<Set<FeedItemType>>(new Set());

  // Get mock feed items (in real app, this would come from store/API)
  const feedItems = useMemo(() => createMockFeedItems(), []);

  // Filter items
  const filteredItems = useMemo(() => {
    if (activeFilters.size === 0) return feedItems;
    return feedItems.filter((item) => activeFilters.has(item.type));
  }, [feedItems, activeFilters]);

  // Toggle filter
  const toggleFilter = useCallback((type: FeedItemType) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  // Handle item source click
  const handleSourceClick = useCallback(
    (itemId: string) => {
      onItemClick?.(itemId);
    },
    [onItemClick]
  );

  if (!isOpen) return null;

  const allTypes: FeedItemType[] = [
    'state-change',
    'agent-action',
    'error',
    'completion',
    'connection',
  ];

  return (
    <FeedContainer $isOpen={isOpen}>
      <FeedHeader>
        <HeaderTitle>
          Activity Feed
          <LiveIndicator>
            <LiveDot />
            Live
          </LiveIndicator>
        </HeaderTitle>
        <CloseButton onClick={onClose} aria-label="Close feed">
          {'\u2715'}
        </CloseButton>
      </FeedHeader>

      <FilterBar>
        {allTypes.map((type) => (
          <FilterChip
            key={type}
            $active={activeFilters.has(type)}
            $color={TYPE_COLORS[type]}
            onClick={() => toggleFilter(type)}
          >
            {TYPE_LABELS[type]}
          </FilterChip>
        ))}
      </FilterBar>

      <FeedContent>
        {filteredItems.length === 0 ? (
          <EmptyState>
            <EmptyIcon>{'\u2139'}</EmptyIcon>
            <EmptyText>No activity matching filters</EmptyText>
          </EmptyState>
        ) : (
          filteredItems.map((item) => (
            <FeedItemCard key={item.id} $severity={item.severity}>
              <SeverityDot $severity={item.severity} />
              <FeedItemContent>
                <FeedItemHeader>
                  <FeedItemTitle>{item.title}</FeedItemTitle>
                  <FeedItemTime>{formatTime(item.timestamp)}</FeedItemTime>
                </FeedItemHeader>
                {item.description && (
                  <FeedItemDescription>{item.description}</FeedItemDescription>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <TypeBadge $type={item.type}>{TYPE_LABELS[item.type]}</TypeBadge>
                  {item.itemId && item.itemTitle && (
                    <FeedItemSource onClick={() => handleSourceClick(item.itemId!)}>
                      {'\u2192'} {item.itemTitle}
                    </FeedItemSource>
                  )}
                </div>
              </FeedItemContent>
            </FeedItemCard>
          ))
        )}
      </FeedContent>
    </FeedContainer>
  );
}

export default ActivityFeed;
