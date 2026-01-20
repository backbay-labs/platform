'use client';

/**
 * DetailPanel
 *
 * Slide-in panel that displays detailed information about a focused item.
 * Shows item type, status, title, subtitle, actions, and related items.
 *
 * Animation: slides in from right edge with opacity fade.
 */

import { useMemo, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import {
  useNexusStore,
  useFocusedItem,
  useItemRelations,
  type NexusItem,
  type NexusItemType,
  type NexusItemStatus,
} from '@/state/nexusStore';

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

const pulseGlow = keyframes`
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
`;

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const PanelContainer = styled.div<{ $isOpen: boolean }>`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 320px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderMid};
  display: flex;
  flex-direction: column;
  z-index: 50;
  animation: ${({ $isOpen }) => ($isOpen ? slideIn : slideOut)} 0.3s
    cubic-bezier(0.4, 0, 0.2, 1) forwards;
  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.3);
`;

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgRaised};
`;

const HeaderTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0;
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
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.gold}10;
  }
`;

const PanelContent = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px;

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

const Section = styled.div`
  margin-bottom: 20px;
`;

const SectionLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 8px;
`;

const ItemHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
`;

const ItemIcon = styled.div<{ $color: string }>`
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: ${({ $color }) => $color}22;
  border: 1px solid ${({ $color }) => $color}44;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const IconGlyph = styled.span<{ $color: string }>`
  font-size: 18px;
  color: ${({ $color }) => $color};
`;

const ItemInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const ItemTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0 0 4px 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ItemSubtitle = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const StatusBadge = styled.div<{ $status: NexusItemStatus }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: ${({ $status }) => {
    switch ($status) {
      case 'active':
        return '#10b98122';
      case 'running':
        return '#00f0ff22';
      case 'error':
        return '#ef444422';
      case 'stale':
        return '#f59e0b22';
      default:
        return '#6b728022';
    }
  }};
  color: ${({ $status }) => {
    switch ($status) {
      case 'active':
        return '#10b981';
      case 'running':
        return '#00f0ff';
      case 'error':
        return '#ef4444';
      case 'stale':
        return '#f59e0b';
      default:
        return '#6b7280';
    }
  }};
  border: 1px solid currentColor;
`;

const StatusDot = styled.span<{ $status: NexusItemStatus }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;

  ${({ $status }) =>
    ($status === 'running' || $status === 'active') &&
    css`
      animation: ${pulseGlow} 1.5s ease-in-out infinite;
    `}
`;

const TypeBadge = styled.div<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: ${({ $color }) => $color}15;
  color: ${({ $color }) => $color};
  border: 1px solid ${({ $color }) => $color}44;
  margin-left: 8px;
`;

const BadgeRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
`;

const ContentSnapshot = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  line-height: 1.5;
`;

const ActionsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
`;

const ActionButton = styled.button<{
  $variant?: 'default' | 'primary' | 'danger';
  $active?: boolean;
}>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.03em;
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  ${({ $variant, $active, theme }) => {
    switch ($variant) {
      case 'primary':
        return css`
          background: ${theme.colors.gold}22;
          border: 1px solid ${theme.colors.gold};
          color: ${theme.colors.gold};

          &:hover {
            background: ${theme.colors.gold}33;
          }
        `;
      case 'danger':
        return css`
          background: transparent;
          border: 1px solid ${theme.colors.borderSubtle};
          color: ${theme.colors.textDim};

          &:hover {
            background: #ef444422;
            border-color: #ef4444;
            color: #ef4444;
          }
        `;
      default:
        return css`
          background: ${$active ? `${theme.colors.gold}15` : 'transparent'};
          border: 1px solid
            ${$active ? theme.colors.gold : theme.colors.borderSubtle};
          color: ${$active ? theme.colors.gold : theme.colors.textDim};

          &:hover {
            border-color: ${theme.colors.gold};
            color: ${theme.colors.gold};
            background: ${theme.colors.gold}10;
          }
        `;
    }
  }}
`;

const ActionIcon = styled.span`
  font-size: 14px;
`;

const RelatedList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const RelatedItem = styled.button<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    background: ${({ $color }) => $color}10;
    border-color: ${({ $color }) => $color}55;
  }
`;

const RelatedDot = styled.span<{ $color: string }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const RelatedLabel = styled.span`
  flex: 1;
  text-align: left;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const RelatedType = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyState = styled.div`
  padding: 24px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

// -----------------------------------------------------------------------------
// Type Helpers
// -----------------------------------------------------------------------------

const TYPE_COLORS: Record<NexusItemType, string> = {
  cluster: '#9966ff',
  terminal: '#d4a84b',
  'browser-tab': '#4a6fa5',
  'agent-task': '#00f0ff',
  industry: '#00ff88',
  workcell: '#ff6b9d',
  trade: '#ffaa00',
  index: '#888888',
  'app-window': '#6ca0dc',
};

const TYPE_ICONS: Record<NexusItemType, string> = {
  cluster: '\u25A6', // square with corners
  terminal: '\u25A2', // white square with rounded corners
  'browser-tab': '\u25CB', // circle
  'agent-task': '\u25C6', // diamond
  industry: '\u25B2', // triangle
  workcell: '\u2B22', // hexagon
  trade: '\u25B6', // play
  index: '\u25A3', // square with vertical line
  'app-window': '\u25A1', // square
};

const formatItemType = (type: NexusItemType): string => {
  return type.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface DetailPanelProps {
  /** Whether the panel is visible */
  isOpen: boolean;
  /** Callback when close button is clicked */
  onClose: () => void;
  /** Callback when Open action is clicked */
  onOpen?: (item: NexusItem) => void;
  /** Callback when a related item is clicked */
  onRelatedClick?: (itemId: string) => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function DetailPanel({
  isOpen,
  onClose,
  onOpen,
  onRelatedClick,
}: DetailPanelProps) {
  const focusedItem = useFocusedItem();
  const relatedItems = useItemRelations(focusedItem?.id ?? '');
  const toggleItemPinned = useNexusStore((s) => s.toggleItemPinned);
  const toggleItemArchived = useNexusStore((s) => s.toggleItemArchived);
  const closeItem = useNexusStore((s) => s.closeItem);
  const focusItem = useNexusStore((s) => s.focusItem);

  // Get item color
  const itemColor = useMemo(() => {
    if (!focusedItem) return '#888888';
    return focusedItem.color ?? TYPE_COLORS[focusedItem.type] ?? '#888888';
  }, [focusedItem]);

  // Handle actions
  const handleOpen = useCallback(() => {
    if (focusedItem && onOpen) {
      onOpen(focusedItem);
    }
  }, [focusedItem, onOpen]);

  const handlePin = useCallback(() => {
    if (focusedItem) {
      toggleItemPinned(focusedItem.id);
    }
  }, [focusedItem, toggleItemPinned]);

  const handleArchive = useCallback(() => {
    if (focusedItem) {
      toggleItemArchived(focusedItem.id);
    }
  }, [focusedItem, toggleItemArchived]);

  const handleClose = useCallback(() => {
    if (focusedItem) {
      closeItem(focusedItem.id);
      onClose();
    }
  }, [focusedItem, closeItem, onClose]);

  const handleRelatedClick = useCallback(
    (itemId: string) => {
      focusItem(itemId);
      onRelatedClick?.(itemId);
    },
    [focusItem, onRelatedClick]
  );

  if (!isOpen) return null;

  if (!focusedItem) {
    return (
      <PanelContainer $isOpen={isOpen}>
        <PanelHeader>
          <HeaderTitle>Details</HeaderTitle>
          <CloseButton onClick={onClose} aria-label="Close panel">
            {'\u2715'}
          </CloseButton>
        </PanelHeader>
        <PanelContent>
          <EmptyState>No item selected</EmptyState>
        </PanelContent>
      </PanelContainer>
    );
  }

  const isCloseable = ['terminal', 'browser-tab', 'app-window'].includes(
    focusedItem.type
  );

  return (
    <PanelContainer $isOpen={isOpen}>
      <PanelHeader>
        <HeaderTitle>Details</HeaderTitle>
        <CloseButton onClick={onClose} aria-label="Close panel">
          {'\u2715'}
        </CloseButton>
      </PanelHeader>

      <PanelContent>
        {/* Item header with icon */}
        <ItemHeader>
          <ItemIcon $color={itemColor}>
            <IconGlyph $color={itemColor}>
              {TYPE_ICONS[focusedItem.type]}
            </IconGlyph>
          </ItemIcon>
          <ItemInfo>
            <ItemTitle>{focusedItem.title}</ItemTitle>
            {focusedItem.subtitle && (
              <ItemSubtitle>{focusedItem.subtitle}</ItemSubtitle>
            )}
          </ItemInfo>
        </ItemHeader>

        {/* Status and type badges */}
        <BadgeRow>
          <StatusBadge $status={focusedItem.status}>
            <StatusDot $status={focusedItem.status} />
            {focusedItem.status}
          </StatusBadge>
          <TypeBadge $color={itemColor}>
            {formatItemType(focusedItem.type)}
          </TypeBadge>
        </BadgeRow>

        {/* Content snapshot */}
        {focusedItem.contentSnapshot && (
          <Section>
            <SectionLabel>Activity</SectionLabel>
            <ContentSnapshot>{focusedItem.contentSnapshot}</ContentSnapshot>
          </Section>
        )}

        {/* Actions */}
        <Section>
          <SectionLabel>Actions</SectionLabel>
          <ActionsGrid>
            <ActionButton $variant="primary" onClick={handleOpen}>
              <ActionIcon>{'\u2197'}</ActionIcon>
              Open
            </ActionButton>
            <ActionButton $active={focusedItem.pinned} onClick={handlePin}>
              <ActionIcon>{'\u{1F4CC}'}</ActionIcon>
              {focusedItem.pinned ? 'Unpin' : 'Pin'}
            </ActionButton>
            <ActionButton
              $active={focusedItem.archived}
              onClick={handleArchive}
            >
              <ActionIcon>{'\u{1F4C1}'}</ActionIcon>
              {focusedItem.archived ? 'Unarchive' : 'Archive'}
            </ActionButton>
            <ActionButton
              $variant="danger"
              onClick={handleClose}
              disabled={!isCloseable}
              style={{ opacity: isCloseable ? 1 : 0.5 }}
            >
              <ActionIcon>{'\u2715'}</ActionIcon>
              Close
            </ActionButton>
          </ActionsGrid>
        </Section>

        {/* Related items */}
        {relatedItems.length > 0 && (
          <Section>
            <SectionLabel>Related ({relatedItems.length})</SectionLabel>
            <RelatedList>
              {relatedItems.map((related) => {
                const relatedColor =
                  related.color ?? TYPE_COLORS[related.type] ?? '#888888';
                return (
                  <RelatedItem
                    key={related.id}
                    $color={relatedColor}
                    onClick={() => handleRelatedClick(related.id)}
                  >
                    <RelatedDot $color={relatedColor} />
                    <RelatedLabel>{related.title}</RelatedLabel>
                    <RelatedType>{formatItemType(related.type)}</RelatedType>
                  </RelatedItem>
                );
              })}
            </RelatedList>
          </Section>
        )}
      </PanelContent>
    </PanelContainer>
  );
}

export default DetailPanel;
