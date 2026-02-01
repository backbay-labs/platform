'use client';

import { useMemo, memo } from 'react';
import styled from 'styled-components';
import type { PackDefinition, Anticipation } from './types';

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Attribution = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const PackBadge = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PackGlyph = styled.span`
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Timestamp = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const Anticipations = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const AnticipationChip = styled.button`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const AnticipationGlyph = styled.span`
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
`;

// ============================================================================
// Helper Functions
// ============================================================================

function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ============================================================================
// Component
// ============================================================================

export interface PanelFooterProps {
  pack?: PackDefinition;
  timestamp?: number;
  anticipations?: Anticipation[];
  onSelectAnticipation?: (anticipation: Anticipation) => void;
  className?: string;
}

function PanelFooterInner({
  pack,
  timestamp,
  anticipations = [],
  onSelectAnticipation,
  className,
}: PanelFooterProps) {
  const timeAgo = useMemo(() => {
    if (!timestamp) return null;
    return formatTimeAgo(timestamp);
  }, [timestamp]);

  // Don't render if no content
  if (!pack && !timestamp && anticipations.length === 0) {
    return null;
  }

  return (
    <Container className={className}>
      <Attribution>
        {pack && (
          <PackBadge>
            <PackGlyph>{pack.glyph}</PackGlyph>
            {pack.shortName}
          </PackBadge>
        )}
        {timeAgo && <Timestamp>{pack ? '\u00B7 ' : ''}{timeAgo}</Timestamp>}
      </Attribution>

      {anticipations.length > 0 && (
        <Anticipations>
          {anticipations.slice(0, 3).map((ant) => (
            <AnticipationChip
              key={ant.id}
              onClick={() => onSelectAnticipation?.(ant)}
              title={`Execute: ${ant.query}`}
            >
              {ant.packGlyph && <AnticipationGlyph>{ant.packGlyph}</AnticipationGlyph>}
              {'\u21B3'} {ant.label}
            </AnticipationChip>
          ))}
        </Anticipations>
      )}
    </Container>
  );
}

export const PanelFooter = memo(PanelFooterInner);
