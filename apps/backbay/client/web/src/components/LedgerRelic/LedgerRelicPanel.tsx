'use client';

import React from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';
import type { LedgerMetrics, LedgerState } from '@/lib/ledger';
import { formatCompactNumber, formatRevenue, getTrustTierColor } from '@/lib/ledger';

// =============================================================================
// Styled Components
// =============================================================================

const PanelContainer = styled(motion.div)`
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 280px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  overflow: hidden;
  z-index: 9100;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);

  /* Glass effect */
  backdrop-filter: blur(8px);
`;

const PanelSection = styled.div`
  padding: 12px 14px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const SectionHeader = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin-bottom: 8px;
`;

const MetricRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 4px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const MetricLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MetricValue = styled.span<{ $color?: 'gold' | 'textBase' | 'crimson' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ $color, theme }) => {
    if ($color === 'gold') return theme.colors.gold;
    if ($color === 'crimson') return theme.colors.crimson;
    return theme.colors.textBase;
  }};
`;

const ActionButton = styled.button`
  width: 100%;
  padding: 8px 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all ${({ theme }) => theme.transitions.fast};
  margin-top: 8px;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const ResolveButton = styled(ActionButton)`
  border-color: ${({ theme }) => theme.colors.crimsonDim};
  color: ${({ theme }) => theme.colors.crimson};

  &:hover {
    border-color: ${({ theme }) => theme.colors.crimson};
    background: ${({ theme }) => theme.colors.crimsonDim}22;
  }
`;

const FlagsWarning = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: ${({ theme }) => theme.colors.crimsonDim}22;
  border-radius: 2px;
  margin-top: 8px;

  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.crimson};
`;

// =============================================================================
// Component
// =============================================================================

export interface LedgerRelicPanelProps {
  metrics: LedgerMetrics;
  state: LedgerState;
  onClose: () => void;
  onOpenAegis?: () => void;
  onOpenSellerConsole?: () => void;
}

export function LedgerRelicPanel({
  metrics,
  state,
  onClose,
  onOpenAegis,
  onOpenSellerConsole,
}: LedgerRelicPanelProps) {
  const { production, commerce, trust } = metrics;
  const isRestricted = state === 'restricted' || trust.tier === 'LIMITED';
  const tierColor = getTrustTierColor(trust.tier);

  // Handle keyboard escape
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <PanelContainer
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.15 }}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-label="Ledger Details"
    >
      {/* Production Section */}
      <PanelSection>
        <SectionHeader>Production</SectionHeader>
        <MetricRow>
          <MetricLabel>YOU</MetricLabel>
          <MetricValue>
            +{formatCompactNumber(production.sessionPRD)} PRD (SESSION)
          </MetricValue>
        </MetricRow>
        <MetricRow>
          <MetricLabel>NET</MetricLabel>
          <MetricValue>{formatCompactNumber(production.net24hPRD)} PRD (24H)</MetricValue>
        </MetricRow>
      </PanelSection>

      {/* Commerce Section */}
      <PanelSection>
        <SectionHeader>Commerce</SectionHeader>
        <MetricRow>
          <MetricLabel>LISTINGS</MetricLabel>
          <MetricValue>{commerce.liveListings} LIVE</MetricValue>
        </MetricRow>
        <MetricRow>
          <MetricLabel>ORDERS</MetricLabel>
          <MetricValue>{commerce.openOrders} OPEN</MetricValue>
        </MetricRow>
        <MetricRow>
          <MetricLabel>REVENUE</MetricLabel>
          <MetricValue>
            {formatRevenue(commerce.revenue24h, commerce.revenueCurrency)} / 24H
          </MetricValue>
        </MetricRow>
        {onOpenSellerConsole && (
          <ActionButton onClick={onOpenSellerConsole}>Open Seller Console</ActionButton>
        )}
      </PanelSection>

      {/* Trust/Clearance Section */}
      <PanelSection>
        <SectionHeader>Trust / Clearance</SectionHeader>
        <MetricRow>
          <MetricLabel>AEGIS</MetricLabel>
          <MetricValue $color={tierColor}>
            {trust.tier}
            {trust.flagCount > 0 && ` (${trust.flagCount} FLAGS)`}
          </MetricValue>
        </MetricRow>

        {isRestricted && trust.flagCount > 0 && (
          <FlagsWarning>
            ⚠ {trust.flagCount} unresolved flag{trust.flagCount > 1 ? 's' : ''} affecting
            your trust tier
          </FlagsWarning>
        )}

        {onOpenAegis && (
          <>
            {isRestricted ? (
              <ResolveButton onClick={onOpenAegis}>Resolve Flags</ResolveButton>
            ) : (
              <ActionButton onClick={onOpenAegis}>Open Aegis</ActionButton>
            )}
          </>
        )}
      </PanelSection>
    </PanelContainer>
  );
}
