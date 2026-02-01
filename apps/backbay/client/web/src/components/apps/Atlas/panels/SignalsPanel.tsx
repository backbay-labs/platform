'use client';

/**
 * Signals Panel
 *
 * Real-time feed of market signals, agent outputs, and alerts.
 * Connects to atlasStore for live signal stream.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import styled, { keyframes } from 'styled-components';
import { useMarketSignals, useAtlasStore, type MarketSignal, type MarketSignalType } from '@/state/atlasStore';
import { useFieldEmitters } from '@/providers/FieldBusProvider';

// =============================================================================
// Styled Components
// =============================================================================

const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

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

const SignalsList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const SignalRow = styled.div<{ $type: MarketSignalType; $isNew: boolean }>`
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  transition: background 0.1s ease;
  animation: ${({ $isNew }) => ($isNew ? fadeIn : 'none')} 0.3s ease-out;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  border-left: 2px solid ${({ $type }) => {
    switch ($type) {
      case 'price_alert': return '#ff6b6b';
      case 'correlation_anomaly': return '#f1c40f';
      case 'agent_output': return '#2ecc71';
      case 'order_trigger': return '#3498db';
      case 'subscription': return '#9b59b6';
      case 'published': return '#1abc9c';
      default: return 'transparent';
    }
  }};
`;

const TypeIcon = styled.span<{ $type: MarketSignalType }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 4px;
  background: ${({ $type }) => {
    switch ($type) {
      case 'price_alert': return 'rgba(255, 107, 107, 0.15)';
      case 'correlation_anomaly': return 'rgba(241, 196, 15, 0.15)';
      case 'agent_output': return 'rgba(46, 204, 113, 0.15)';
      case 'order_trigger': return 'rgba(52, 152, 219, 0.15)';
      case 'subscription': return 'rgba(155, 89, 182, 0.15)';
      case 'published': return 'rgba(26, 188, 156, 0.15)';
      default: return 'transparent';
    }
  }};
  color: ${({ $type }) => {
    switch ($type) {
      case 'price_alert': return '#ff6b6b';
      case 'correlation_anomaly': return '#f1c40f';
      case 'agent_output': return '#2ecc71';
      case 'order_trigger': return '#3498db';
      case 'subscription': return '#9b59b6';
      case 'published': return '#1abc9c';
      default: return '#888';
    }
  }};
`;

const SignalContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const SignalMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 4px;
  line-height: 1.4;
`;

const SignalMeta = styled.div`
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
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
  cursor: pointer;
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const ValueTag = styled.span<{ $positive?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  padding: 2px 6px;
  background: ${({ $positive }) =>
    $positive === undefined
      ? 'rgba(255, 215, 0, 0.15)'
      : $positive
      ? 'rgba(46, 204, 113, 0.15)'
      : 'rgba(255, 107, 107, 0.15)'};
  color: ${({ $positive, theme }) =>
    $positive === undefined
      ? theme.colors.gold
      : $positive
      ? '#2ecc71'
      : '#ff6b6b'};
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

const ClearButton = styled.button`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  gap: 8px;
  padding: 24px;
`;

const EmptyIcon = styled.span`
  font-size: 24px;
  opacity: 0.5;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
`;

// =============================================================================
// Helpers
// =============================================================================

function getTypeIcon(type: MarketSignalType): string {
  switch (type) {
    case 'price_alert': return '!';
    case 'correlation_anomaly': return '~';
    case 'agent_output': return '↑';
    case 'order_trigger': return '◈';
    case 'subscription': return '⟳';
    case 'published': return '★';
    default: return '•';
  }
}

function formatTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

// =============================================================================
// Component
// =============================================================================

type FilterType = 'all' | MarketSignalType;

interface SignalsPanelProps {
  onSymbolClick?: (symbol: string) => void;
}

export function SignalsPanel({ onSymbolClick }: SignalsPanelProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const signals = useMarketSignals();
  const clearSignals = useAtlasStore((s) => s.clearSignals);
  const { emitBurst } = useFieldEmitters();

  // Track new signals for animation
  const prevCountRef = useRef(signals.length);
  const newSignalIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (signals.length > prevCountRef.current) {
      // New signals added - mark them as new
      const newIds = signals.slice(0, signals.length - prevCountRef.current).map((s) => s.id);
      newIds.forEach((id) => newSignalIds.current.add(id));

      // Clear the "new" flag after animation
      setTimeout(() => {
        newIds.forEach((id) => newSignalIds.current.delete(id));
      }, 500);
    }
    prevCountRef.current = signals.length;
  }, [signals.length]);

  const filteredSignals = filter === 'all'
    ? signals
    : signals.filter((s) => s.type === filter);

  const handleSymbolClick = useCallback((symbol: string, event: React.MouseEvent) => {
    event.stopPropagation();
    onSymbolClick?.(symbol);
    emitBurst(event.clientX, event.clientY, 0.4);
  }, [onSymbolClick, emitBurst]);

  return (
    <Container>
      <FilterBar>
        {(['all', 'price_alert', 'agent_output', 'correlation_anomaly', 'order_trigger'] as FilterType[]).map((f) => (
          <FilterButton key={f} $active={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'ALL' : f.replace('_', ' ').toUpperCase().slice(0, 8)}
          </FilterButton>
        ))}
      </FilterBar>

      <SignalsList>
        {filteredSignals.length === 0 ? (
          <EmptyState>
            <EmptyIcon>↑</EmptyIcon>
            <EmptyText>
              No signals yet.
              <br />
              Signals will appear as market events occur.
            </EmptyText>
          </EmptyState>
        ) : (
          filteredSignals.map((signal) => (
            <SignalRow
              key={signal.id}
              $type={signal.type}
              $isNew={newSignalIds.current.has(signal.id)}
            >
              <TypeIcon $type={signal.type}>{getTypeIcon(signal.type)}</TypeIcon>
              <SignalContent>
                <SignalMessage>{signal.message}</SignalMessage>
                <SignalMeta>
                  <MetaText>{formatTime(signal.timestamp)}</MetaText>
                  {signal.instrument && (
                    <SymbolTag onClick={(e) => handleSymbolClick(signal.instrument!, e)}>
                      {signal.instrument}
                    </SymbolTag>
                  )}
                  {signal.value !== undefined && (
                    <ValueTag $positive={signal.value > 0}>
                      {signal.value > 0 ? '+' : ''}{signal.value.toFixed(2)}
                    </ValueTag>
                  )}
                </SignalMeta>
              </SignalContent>
            </SignalRow>
          ))
        )}
      </SignalsList>

      <Footer>
        <FooterText>
          <LiveDot />LIVE FEED
        </FooterText>
        <FooterText>{filteredSignals.length} SIGNALS</FooterText>
        {signals.length > 0 && (
          <ClearButton onClick={clearSignals}>CLEAR</ClearButton>
        )}
      </Footer>
    </Container>
  );
}
