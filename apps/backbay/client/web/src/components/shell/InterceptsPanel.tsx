'use client';

import { useState, useEffect, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useProcessStore } from '@/state/processStore';
import { useIntercepts } from '@/hooks/useIntercepts';
import type { Intercept, DossierKeyPayload } from '@/content/intercepts';

// ============================================================================
// Animations
// ============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

const scanline = keyframes`
  0% { transform: translateX(-100%); opacity: 0; }
  10% { opacity: 0.3; }
  90% { opacity: 0.3; }
  100% { transform: translateX(100%); opacity: 0; }
`;

// ============================================================================
// Styled Components
// ============================================================================

const PanelContainer = styled.div`
  position: relative;
  padding: 16px;
  background: ${({ theme }) => `${theme.colors.bgVoid}cc`};
  backdrop-filter: blur(8px);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.2s ease;
  overflow: hidden;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
    background: ${({ theme }) => `${theme.colors.bgSurface}ee`};
  }

  /* Subtle scanline effect on hover */
  &:hover::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent,
      ${({ theme }) => theme.colors.gold}40,
      ${({ theme }) => theme.colors.gold},
      ${({ theme }) => theme.colors.gold}40,
      transparent
    );
    animation: ${scanline} 1.5s ease-out;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LiveIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const LiveDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.steel};
  animation: ${pulse} 2s ease-in-out infinite;
`;

const LiveText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const HeadlineContainer = styled(motion.div)`
  min-height: 48px;
`;

const Headline = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.5;
  margin: 0 0 4px 0;
`;

const Subline = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
  font-style: italic;
`;

const MetaRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const MetaInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const MetaItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const Tag = styled.span<{ $type: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 2px;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'ALERT':
        return `
          background: rgba(180, 60, 60, 0.2);
          border: 1px solid rgba(180, 60, 60, 0.4);
          color: #e07070;
        `;
      case 'UPDATE':
        return `
          background: ${theme.colors.steelGlow};
          border: 1px solid ${theme.colors.steel}40;
          color: ${theme.colors.steelBright};
        `;
      default:
        return `
          background: ${theme.colors.bgRaised};
          border: 1px solid ${theme.colors.borderMid};
          color: ${theme.colors.textDim};
        `;
    }
  }}
`;

const HintRow = styled(motion.div)`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-top: 8px;
`;

const HintText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.8;

  &::before {
    content: '[ ';
  }
  &::after {
    content: ' ]';
  }
`;

const RecentDots = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 12px;
`;

const RecentDot = styled.span<{ $active: boolean; $solved: boolean }>`
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: ${({ $active, $solved, theme }) =>
    $active
      ? theme.colors.gold
      : $solved
        ? theme.colors.steel
        : theme.colors.borderMid};
  transition: all 0.2s ease;
`;

// ============================================================================
// Component
// ============================================================================

interface InterceptsPanelProps {
  onOpenBrief: (intercept: Intercept) => void;
}

export function InterceptsPanel({ onOpenBrief }: InterceptsPanelProps) {
  const openProcess = useProcessStore((state) => state.open);
  const {
    currentIntercept,
    getNextIntercept,
    solveIntercept,
    state,
    isLoaded,
  } = useIntercepts();

  const [isHovered, setIsHovered] = useState(false);
  const [revealed, setRevealed] = useState(false);

  // Get initial intercept on mount
  useEffect(() => {
    if (isLoaded && !currentIntercept) {
      getNextIntercept();
    }
  }, [isLoaded, currentIntercept, getNextIntercept]);

  // Handle click on the panel
  const handleClick = useCallback(() => {
    if (!currentIntercept) return;

    // If it's a hook with reveal, show the reveal
    if (
      currentIntercept.hook?.kind === 'reveal' &&
      !revealed &&
      currentIntercept.hook.payload
    ) {
      setRevealed(true);
      solveIntercept(currentIntercept.id);
      return;
    }

    // If it's a hook with unlock_trigger
    if (currentIntercept.hook?.kind === 'unlock_trigger') {
      solveIntercept(currentIntercept.id);
      onOpenBrief(currentIntercept);
      return;
    }

    // If it's a hook with dossier_key
    if (currentIntercept.hook?.kind === 'dossier_key') {
      const payload = currentIntercept.hook.payload as DossierKeyPayload;
      solveIntercept(currentIntercept.id);
      openProcess('dossier', { documentId: payload.dossierId });
      return;
    }

    // If it's a hook with terminal_hint
    if (currentIntercept.hook?.kind === 'terminal_hint') {
      solveIntercept(currentIntercept.id);
      openProcess('terminal');
      return;
    }

    // If it's a hook with baia_seed
    if (currentIntercept.hook?.kind === 'baia_seed') {
      solveIntercept(currentIntercept.id);
      openProcess('baia');
      return;
    }

    // Default: open Brief window
    onOpenBrief(currentIntercept);
  }, [currentIntercept, revealed, solveIntercept, openProcess, onOpenBrief]);

  // Reset revealed state when intercept changes
  useEffect(() => {
    setRevealed(false);
  }, [currentIntercept?.id]);

  if (!currentIntercept) {
    return (
      <PanelContainer>
        <Header>
          <Title>MARKET FEED</Title>
        </Header>
        <Headline>INITIALIZING...</Headline>
      </PanelContainer>
    );
  }

  const hasHook = currentIntercept.type === 'hook' && currentIntercept.hook;
  const showHint = isHovered && hasHook && !revealed;

  // Determine display text
  let displayHeadline = currentIntercept.headline;
  if (revealed && currentIntercept.hook?.kind === 'reveal' && currentIntercept.hook.payload) {
    displayHeadline = (currentIntercept.hook.payload as { revealText: string }).revealText;
  }

  // Get recent intercepts for dots display
  const recentIds = state.recentBuffer.slice(0, 5);

  return (
    <PanelContainer
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Header>
        <Title>MARKET FEED</Title>
        <LiveIndicator>
          <LiveDot />
          <LiveText>Live</LiveText>
        </LiveIndicator>
      </Header>

      <AnimatePresence mode="wait">
        <HeadlineContainer
          key={currentIntercept.id + (revealed ? '-revealed' : '')}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
        >
          <Headline>{displayHeadline}</Headline>
          {currentIntercept.subline && !revealed && (
            <Subline>{currentIntercept.subline}</Subline>
          )}
        </HeadlineContainer>
      </AnimatePresence>

      <MetaRow>
        <MetaInfo>
          {currentIntercept.meta?.channel && (
            <MetaItem>{currentIntercept.meta.channel}</MetaItem>
          )}
          <MetaItem>{currentIntercept.id}</MetaItem>
        </MetaInfo>
        {currentIntercept.tag && <Tag $type={currentIntercept.tag}>{currentIntercept.tag}</Tag>}
      </MetaRow>

      <AnimatePresence>
        {showHint && currentIntercept.hook?.hint && (
          <HintRow
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
          >
            <HintText>{currentIntercept.hook.hint}</HintText>
          </HintRow>
        )}
      </AnimatePresence>

      {recentIds.length > 1 && (
        <RecentDots>
          {recentIds.map((id) => (
            <RecentDot
              key={id}
              $active={id === currentIntercept.id}
              $solved={state.solvedInterceptIds.includes(id)}
            />
          ))}
        </RecentDots>
      )}
    </PanelContainer>
  );
}
