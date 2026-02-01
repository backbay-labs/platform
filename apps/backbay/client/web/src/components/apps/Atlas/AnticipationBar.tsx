'use client';

/**
 * AnticipationBar Component
 *
 * Displays intelligent suggestions as clickable chips below the command bar.
 * Supports keyboard navigation (1-4 keys) and shows pack glyphs when present.
 */

import { useCallback, useEffect } from 'react';
import styled from 'styled-components';
import type { Anticipation } from './lib/anticipation/types';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div<{ $visible: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow-x: auto;
  min-height: 36px;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transform: translateY(${({ $visible }) => ($visible ? 0 : -4)}px);
  transition: opacity 0.15s ease, transform 0.15s ease;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const Prefix = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
`;

const Chip = styled.button<{ $hasGlyph: boolean; $category: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.1s ease;
  white-space: nowrap;
  flex-shrink: 0;
  border-radius: 2px;

  /* Category-specific accent on hover */
  &:hover {
    border-color: ${({ theme, $category }) => {
      switch ($category) {
        case 'explore':
          return theme.colors.gold;
        case 'calculate':
          return '#4fc3f7';
        case 'visualize':
          return '#ba68c8';
        case 'explain':
          return '#81c784';
        case 'action':
          return '#ff8a65';
        default:
          return theme.colors.gold;
      }
    }};
    color: ${({ theme, $category }) => {
      switch ($category) {
        case 'explore':
          return theme.colors.gold;
        case 'calculate':
          return '#4fc3f7';
        case 'visualize':
          return '#ba68c8';
        case 'explain':
          return '#81c784';
        case 'action':
          return '#ff8a65';
        default:
          return theme.colors.gold;
      }
    }};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Glyph = styled.span`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Shortcut = styled.span`
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
  margin-left: 2px;
`;

const LoadingIndicator = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  animation: pulse 1.5s ease-in-out infinite;

  @keyframes pulse {
    0%,
    100% {
      opacity: 0.4;
    }
    50% {
      opacity: 1;
    }
  }
`;

// =============================================================================
// Component
// =============================================================================

export interface AnticipationBarProps {
  anticipations: Anticipation[];
  onSelect: (anticipation: Anticipation) => void;
  isLoading?: boolean;
  disabled?: boolean;
}

export function AnticipationBar({
  anticipations,
  onSelect,
  isLoading,
  disabled,
}: AnticipationBarProps) {
  // Keyboard shortcuts (1-4 keys)
  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle if not in input/textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      // Check for modifier keys - don't interfere with shortcuts
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 4 && anticipations[num - 1]) {
        e.preventDefault();
        onSelect(anticipations[num - 1]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [anticipations, onSelect, disabled]);

  const handleChipClick = useCallback(
    (anticipation: Anticipation) => {
      if (!disabled) {
        onSelect(anticipation);
      }
    },
    [onSelect, disabled]
  );

  const visible = anticipations.length > 0 || isLoading;

  if (!visible) {
    return null;
  }

  return (
    <Container $visible={visible}>
      <Prefix>&#8627;</Prefix>
      {isLoading && anticipations.length === 0 ? (
        <LoadingIndicator>thinking...</LoadingIndicator>
      ) : (
        anticipations.map((ant, index) => (
          <Chip
            key={ant.id}
            $hasGlyph={!!ant.packGlyph}
            $category={ant.category}
            onClick={() => handleChipClick(ant)}
            title={ant.description || ant.query}
            disabled={disabled}
          >
            {ant.packGlyph && <Glyph>{ant.packGlyph}</Glyph>}
            {ant.label}
            <Shortcut>{index + 1}</Shortcut>
          </Chip>
        ))
      )}
    </Container>
  );
}

// =============================================================================
// Compact Variant
// =============================================================================

const CompactContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const CompactChip = styled.button<{ $active?: boolean }>`
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  border: 1px solid
    ${({ $active, theme }) =>
      $active ? theme.colors.gold : theme.colors.borderSubtle};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  border-radius: 2px;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

export interface AnticipationBarCompactProps {
  anticipations: Anticipation[];
  onSelect: (anticipation: Anticipation) => void;
  maxItems?: number;
}

/**
 * Compact version for inline use in panels.
 */
export function AnticipationBarCompact({
  anticipations,
  onSelect,
  maxItems = 3,
}: AnticipationBarCompactProps) {
  const items = anticipations.slice(0, maxItems);

  if (items.length === 0) {
    return null;
  }

  return (
    <CompactContainer>
      {items.map((ant) => (
        <CompactChip key={ant.id} onClick={() => onSelect(ant)}>
          {ant.packGlyph && <span>{ant.packGlyph} </span>}
          {ant.label}
        </CompactChip>
      ))}
    </CompactContainer>
  );
}
