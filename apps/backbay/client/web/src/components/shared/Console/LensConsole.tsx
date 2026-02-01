'use client';

/**
 * Lens Console
 *
 * Progressive-disclosure console for Lens interactions.
 * See: docs/specs/backbay/lens-console-primitives.md
 *
 * States:
 * - Passive: single-line system health
 * - Assist: one suggestion plus reason
 * - Command: explicit action and confirmation
 *
 * Accessibility:
 * - Auto-scrolls to bottom when new messages appear
 * - Respects prefers-reduced-motion media query
 */

import React, { useCallback, useEffect, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useLensStore } from '@/state/lensStore';
import type { ActionType, ConsoleMessage } from '@/types/primitives';
import { ACTION_SHORTCUTS } from '@/types/primitives';

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface LensConsoleProps {
  /** Optional className for styling */
  className?: string;
  /** Callback when user executes an action */
  onAction?: (type: ActionType, targetId: string, targetId2?: string) => void;
  /** Custom action labels */
  actionLabels?: Partial<Record<ActionType, string>>;
}

// -----------------------------------------------------------------------------
// Animations
// -----------------------------------------------------------------------------

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
`;

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
`;

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Container = styled.div<{ $state: 'passive' | 'assist' | 'command' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  padding: 12px 16px;
  min-height: 48px;
  max-height: 200px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: all ${({ theme }) => theme.transitions.normal};

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }

  ${({ $state, theme }) =>
    $state === 'command' &&
    css`
      border-color: ${theme.colors.gold};
      box-shadow: ${theme.shadows.goldGlow};
    `}
`;

const ScrollContainer = styled.div`
  flex: 1;
  overflow-y: auto;
  scroll-behavior: smooth;

  @media (prefers-reduced-motion: reduce) {
    scroll-behavior: auto;
  }

  /* Subtle scrollbar styling */
  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 2px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const PassiveRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const StatusDot = styled.span<{ $status: 'ok' | 'warning' | 'error' }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $status, theme }) =>
    $status === 'ok'
      ? '#7aa2f7'
      : $status === 'warning'
        ? '#f2c96b'
        : theme.colors.crimson};
`;

const AssistSection = styled.div`
  animation: ${fadeIn} 0.2s ease;
`;

const SummaryText = styled.p`
  margin: 0 0 8px 0;
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.4;
`;

const SuggestionRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  margin-top: 8px;
`;

const SuggestionAction = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: transparent;
  color: ${({ theme }) => theme.colors.gold};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: all ${({ theme }) => theme.transitions.fast};

  &:hover {
    background: ${({ theme }) => theme.colors.goldGlow};
  }
`;

const SuggestionReason = styled.span`
  flex: 1;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

const Shortcut = styled.kbd`
  padding: 2px 4px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  background: ${({ theme }) => theme.colors.bgBase};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const CommandSection = styled.div`
  animation: ${fadeIn} 0.15s ease;
`;

const CommandPreview = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  margin-bottom: 12px;
`;

const CommandLabel = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const CommandTarget = styled.span`
  color: ${({ theme }) => theme.colors.textBright};
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  justify-content: flex-end;
`;

const ConfirmButton = styled.button`
  padding: 6px 16px;
  border: none;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: ${({ theme }) => theme.colors.gold};
  color: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  text-transform: uppercase;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: all ${({ theme }) => theme.transitions.fast};

  &:hover {
    filter: brightness(1.1);
  }
`;

const CancelButton = styled.button`
  padding: 6px 16px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: transparent;
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: all ${({ theme }) => theme.transitions.fast};

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
    border-color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const HistoryHint = styled.div`
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const RunningIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #f2c96b;
  animation: ${pulse} 1.5s ease-in-out infinite;
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

const DEFAULT_ACTION_LABELS: Record<ActionType, string> = {
  focus: 'Focus',
  pin: 'Pin',
  link: 'Link',
  split: 'Split',
  resolve: 'Resolve',
  defer: 'Defer',
  rerun: 'Rerun',
  annotate: 'Annotate',
};

export const LensConsole: React.FC<LensConsoleProps> = ({
  className,
  onAction,
  actionLabels = {},
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotionRef = useRef(false);

  const consoleState = useLensStore((s) => s.consoleState);
  const consoleMessage = useLensStore((s) => s.consoleMessage);
  const pendingAction = useLensStore((s) => s.pendingAction);
  const actionHistory = useLensStore((s) => s.actionHistory);
  const confirmAction = useLensStore((s) => s.confirmAction);
  const cancelAction = useLensStore((s) => s.cancelAction);

  const labels = { ...DEFAULT_ACTION_LABELS, ...actionLabels };

  // Detect reduced motion preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotionRef.current = mediaQuery.matches;

    const handler = (e: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = e.matches;
    };

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollContainerRef.current) {
      const behavior = prefersReducedMotionRef.current ? 'auto' : 'smooth';
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior,
      });
    }
  }, [consoleMessage, consoleState, actionHistory.length]);

  // Callbacks must be defined before useEffects that reference them
  const handleConfirm = useCallback(() => {
    if (pendingAction && onAction) {
      onAction(pendingAction.type, pendingAction.targetId, pendingAction.targetId2);
    }
    confirmAction();
  }, [pendingAction, onAction, confirmAction]);

  const handleSuggestionClick = useCallback(
    (suggestion: NonNullable<ConsoleMessage['suggestion']>) => {
      if (onAction) {
        onAction(suggestion.action, suggestion.targetId);
      }
    },
    [onAction]
  );

  // Handle keyboard shortcuts for command state
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (consoleState === 'command' && pendingAction) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleConfirm();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelAction();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [consoleState, pendingAction, cancelAction, handleConfirm]);

  const lastAction = actionHistory.length > 0 ? actionHistory[actionHistory.length - 1] : null;

  return (
    <Container ref={containerRef} className={className} $state={consoleState}>
      <ScrollContainer ref={scrollContainerRef}>
        {/* Passive State */}
        {consoleState === 'passive' && consoleMessage && (
          <PassiveRow>
            <StatusDot $status="ok" />
            <span>{consoleMessage.summary}</span>
          </PassiveRow>
        )}

        {/* Assist State */}
        {consoleState === 'assist' && consoleMessage && (
          <AssistSection>
            <SummaryText>{consoleMessage.summary}</SummaryText>

            {consoleMessage.suggestion && (
              <SuggestionRow>
                <SuggestionAction
                  onClick={() => handleSuggestionClick(consoleMessage.suggestion!)}
                >
                  {labels[consoleMessage.suggestion.action]}
                  <Shortcut>{ACTION_SHORTCUTS[consoleMessage.suggestion.action]}</Shortcut>
                </SuggestionAction>
                <SuggestionReason>{consoleMessage.suggestion.reason}</SuggestionReason>
              </SuggestionRow>
            )}

            {lastAction && (
              <HistoryHint>
                Last: {labels[lastAction.type]} on {lastAction.targetId}
              </HistoryHint>
            )}
          </AssistSection>
        )}

        {/* Command State */}
        {consoleState === 'command' && pendingAction && (
          <CommandSection>
            <CommandPreview>
              <CommandLabel>{labels[pendingAction.type]}</CommandLabel>
              <CommandTarget>{pendingAction.targetId}</CommandTarget>
              {pendingAction.targetId2 && (
                <>
                  <span style={{ color: '#555' }}>→</span>
                  <CommandTarget>{pendingAction.targetId2}</CommandTarget>
                </>
              )}
            </CommandPreview>

            {consoleMessage && <SummaryText>{consoleMessage.summary}</SummaryText>}

            <ButtonRow>
              <CancelButton onClick={cancelAction}>
                Cancel <Shortcut>esc</Shortcut>
              </CancelButton>
              <ConfirmButton onClick={handleConfirm}>
                Apply <Shortcut>↵</Shortcut>
              </ConfirmButton>
            </ButtonRow>
          </CommandSection>
        )}

        {/* Empty state */}
        {!consoleMessage && consoleState === 'passive' && (
          <PassiveRow>
            <StatusDot $status="ok" />
            <span>Stable</span>
          </PassiveRow>
        )}
      </ScrollContainer>
    </Container>
  );
};

export default LensConsole;
