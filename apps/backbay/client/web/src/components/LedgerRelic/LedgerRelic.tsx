'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';
import {
  useLedger,
  useRotatingMetric,
  useLedgerProvider,
  type LedgerState,
  type ConnectionStatus,
} from '@/lib/ledger';
import { LedgerRelicPanel } from './LedgerRelicPanel';
import { OnboardingRitual } from './OnboardingRitual';

// =============================================================================
// Animations
// =============================================================================

const subtleGlow = keyframes`
  0%, 100% {
    filter: drop-shadow(0 0 2px #d4a84b33);
  }
  50% {
    filter: drop-shadow(0 0 6px #d4a84b55);
  }
`;

const pulseReconnect = keyframes`
  0%, 100% {
    opacity: 0.6;
  }
  50% {
    opacity: 1;
  }
`;

const runePulse = keyframes`
  0%, 100% {
    box-shadow: 0 0 4px var(--rune-glow);
  }
  50% {
    box-shadow: 0 0 8px var(--rune-glow), 0 0 12px var(--rune-glow);
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const RelicContainer = styled.div`
  position: relative;
  display: flex;
  align-items: center;
`;

const RelicButton = styled.button<{
  $state: LedgerState;
  $connection: ConnectionStatus;
  $expanded: boolean;
}>`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  padding: 8px 12px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 3px;
  cursor: pointer;
  transition: all ${({ theme }) => theme.transitions.fast};
  min-width: 140px;
  text-align: right;

  /* Subtle gold border on hover/expanded */
  ${({ $expanded, theme }) =>
    $expanded &&
    css`
      border-color: ${theme.colors.goldDim};
    `}

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
    animation: ${subtleGlow} 2s ease-in-out infinite;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }

  /* Reconnecting animation */
  ${({ $connection }) =>
    $connection === 'reconnecting' &&
    css`
      animation: ${pulseReconnect} 1.5s ease-in-out infinite;
    `}
`;

const RelicTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  display: flex;
  align-items: center;
  gap: 4px;
`;

const CrimsonLetter = styled.span`
  color: ${({ theme }) => theme.colors.crimson};
`;

const StatusRune = styled.span<{ $state: LedgerState; $tier?: string }>`
  display: inline-block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  margin-left: 4px;
  background: ${({ $state, $tier, theme }) => {
    if ($state === 'offline') return theme.colors.textMuted;
    if ($state === 'dormant') return theme.colors.goldDim;
    if ($state === 'restricted' || $tier === 'LIMITED') return theme.colors.crimson;
    return theme.colors.gold;
  }};
  --rune-glow: ${({ $state, $tier, theme }) => {
    if ($state === 'offline' || $state === 'dormant') return 'transparent';
    if ($state === 'restricted' || $tier === 'LIMITED') return theme.colors.crimsonGlow;
    return theme.colors.goldGlow;
  }};
  box-shadow: 0 0 4px var(--rune-glow);

  ${({ $state }) =>
    $state !== 'offline' &&
    $state !== 'dormant' &&
    css`
      animation: ${runePulse} 3s ease-in-out infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

const MetricLine = styled.span<{ $muted?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ $muted, theme }) =>
    $muted ? theme.colors.textMuted : theme.colors.textDim};
`;

const AnimatedMetricLine = styled(motion.span)<{ $muted?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ $muted, theme }) =>
    $muted ? theme.colors.textMuted : theme.colors.textDim};
  display: block;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const StatusLabel = styled.span<{ $variant: 'warning' | 'error' | 'info' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${({ $variant, theme }) => {
    if ($variant === 'error') return theme.colors.crimson;
    if ($variant === 'warning') return theme.colors.goldDim;
    return theme.colors.textMuted;
  }};
`;

const LimitedBadge = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.06em;
  padding: 1px 4px;
  background: ${({ theme }) => theme.colors.crimsonDim}44;
  color: ${({ theme }) => theme.colors.crimson};
  border-radius: 2px;
  margin-left: 6px;
`;

// =============================================================================
// LedgerTitle Component
// =============================================================================

interface LedgerTitleProps {
  state: LedgerState;
  tier?: string;
  showBadge?: boolean;
}

function LedgerTitle({ state, tier, showBadge }: LedgerTitleProps) {
  return (
    <RelicTitle>
      LE<CrimsonLetter>D</CrimsonLetter>GER
      <StatusRune $state={state} $tier={tier} />
      {showBadge && tier === 'LIMITED' && <LimitedBadge>LIMITED</LimitedBadge>}
    </RelicTitle>
  );
}

// =============================================================================
// Component
// =============================================================================

export interface LedgerRelicProps {
  /** Rotation interval in ms (default: 30000) */
  rotationIntervalMs?: number;
}

export function LedgerRelic({ rotationIntervalMs = 30000 }: LedgerRelicProps) {
  // Initialize provider
  useLedgerProvider();

  const { metrics, state, connection } = useLedger();
  const [expanded, setExpanded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Rotation pauses while expanded
  const { metric, metricType } = useRotatingMetric({
    intervalMs: rotationIntervalMs,
    paused: expanded,
  });

  // Handle click - toggle expand or show onboarding for dormant
  const handleClick = useCallback(() => {
    if (state === 'dormant') {
      setShowOnboarding(true);
    } else if (state !== 'offline') {
      setExpanded((prev) => !prev);
    }
  }, [state]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && expanded) {
        setExpanded(false);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleClick();
      }
    },
    [expanded, handleClick]
  );

  // Close on click outside
  useEffect(() => {
    if (!expanded) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [expanded]);

  // Handle onboarding completion
  const handleOnboardingComplete = useCallback(() => {
    setShowOnboarding(false);
    // Provider state is updated by OnboardingRitual via actions.completeOnboarding
  }, []);

  // Determine display content based on state
  const renderCollapsedContent = () => {
    // Offline state
    if (connection === 'disconnected' || state === 'offline') {
      return (
        <>
          <LedgerTitle state="offline" />
          <StatusLabel $variant="warning">RECONNECTING</StatusLabel>
        </>
      );
    }

    // Reconnecting
    if (connection === 'reconnecting') {
      return (
        <>
          <LedgerTitle state="offline" />
          <StatusLabel $variant="info">OUTPUT UNKNOWN</StatusLabel>
        </>
      );
    }

    // Dormant (new user)
    if (state === 'dormant') {
      return (
        <>
          <LedgerTitle state="dormant" />
          <StatusLabel $variant="info">UNSEALED</StatusLabel>
        </>
      );
    }

    // Restricted
    if (state === 'restricted' || metrics.trust.tier === 'LIMITED') {
      return (
        <>
          <LedgerTitle state="restricted" tier={metrics.trust.tier} showBadge />
          <AnimatePresence mode="wait">
            <AnimatedMetricLine
              key={metricType}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {metric.label}: {metric.value}
            </AnimatedMetricLine>
          </AnimatePresence>
        </>
      );
    }

    // Active (normal)
    return (
      <>
        <LedgerTitle state="active" />
        <AnimatePresence mode="wait">
          <AnimatedMetricLine
            key={metricType}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {metric.label}: {metric.value}
          </AnimatedMetricLine>
        </AnimatePresence>
      </>
    );
  };

  return (
    <>
      <RelicContainer ref={containerRef}>
        <RelicButton
          $state={state}
          $connection={connection}
          $expanded={expanded}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          aria-label="Seller Ledger"
          aria-expanded={expanded}
          aria-haspopup="true"
        >
          {renderCollapsedContent()}
        </RelicButton>

        <AnimatePresence>
          {expanded && state !== 'offline' && state !== 'dormant' && (
            <LedgerRelicPanel
              metrics={metrics}
              state={state}
              onClose={() => setExpanded(false)}
              onOpenAegis={() => {
                // TODO: Route to Aegis app
                console.log('[LedgerRelic] Open Aegis requested');
              }}
              onOpenSellerConsole={() => {
                // TODO: Route to seller console
                console.log('[LedgerRelic] Open Seller Console requested');
              }}
            />
          )}
        </AnimatePresence>
      </RelicContainer>

      <AnimatePresence>
        {showOnboarding && (
          <OnboardingRitual
            onComplete={handleOnboardingComplete}
            onCancel={() => setShowOnboarding(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
