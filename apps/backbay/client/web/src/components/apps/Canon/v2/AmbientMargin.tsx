'use client';

// Canon v2: Ambient Margin
// Right margin — the AI presence that breathes with you
// Dormant at light, attentive at sustained, active at heavy, leaning-in when stuck

import { useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { IntensityLevel } from './hooks/useIntensity';

interface AmbientMarginProps {
  intensity: IntensityLevel;
  presence: number;
  breathing: number;
  isStuck: boolean;
}

// Gentle breathing animation
const breathe = keyframes`
  0%, 100% { transform: scale(1); opacity: 0.6; }
  50% { transform: scale(1.05); opacity: 0.8; }
`;

// Leaning in animation when stuck
const leanIn = keyframes`
  0% { transform: translateX(0); }
  100% { transform: translateX(-8px); }
`;

// Ambient glow pulse
const ambientGlow = keyframes`
  0%, 100% {
    box-shadow: 0 0 20px rgba(74, 111, 165, 0.1);
  }
  50% {
    box-shadow: 0 0 40px rgba(74, 111, 165, 0.2);
  }
`;

// Thinking dots animation
const thinkingDots = keyframes`
  0%, 20% { opacity: 0.3; }
  40% { opacity: 1; }
  60%, 100% { opacity: 0.3; }
`;

const Container = styled.aside<{
  $presence: number;
  $intensity: IntensityLevel;
  $isStuck: boolean;
}>`
  width: ${({ $isStuck }) => ($isStuck ? '280px' : '60px')};
  min-width: ${({ $isStuck }) => ($isStuck ? '280px' : '60px')};
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 12px;
  background: linear-gradient(
    270deg,
    ${({ theme }) => theme.colors.bgBase}ee 0%,
    ${({ theme }) => theme.colors.bgBase}88 80%,
    transparent 100%
  );
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle}44;
  opacity: ${({ $presence }) => 0.4 + $presence * 0.6};
  transition: all 0.4s ease;

  ${({ $isStuck }) =>
    $isStuck &&
    css`
      animation: ${leanIn} 0.4s ease forwards;
    `}

  /* Subtle right edge glow */
  &::after {
    content: '';
    position: absolute;
    right: 0;
    top: 0;
    bottom: 0;
    width: 1px;
    background: linear-gradient(
      180deg,
      transparent 0%,
      ${({ theme }) => theme.colors.steel}22 30%,
      ${({ theme }) => theme.colors.steel}22 70%,
      transparent 100%
    );
    opacity: var(--glow-intensity, 0.3);
  }
`;

const AIPresence = styled.div<{ $state: 'dormant' | 'attentive' | 'active' | 'leaning' }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px;
  margin-top: 24px;
`;

const AIOrb = styled.div<{ $state: 'dormant' | 'attentive' | 'active' | 'leaning'; $breathing: number }>`
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;

  background: ${({ theme, $state }) => {
    switch ($state) {
      case 'leaning':
        return `radial-gradient(circle, ${theme.colors.gold}44 0%, ${theme.colors.gold}22 50%, transparent 70%)`;
      case 'active':
        return `radial-gradient(circle, ${theme.colors.steel}44 0%, ${theme.colors.steel}22 50%, transparent 70%)`;
      case 'attentive':
        return `radial-gradient(circle, ${theme.colors.steel}33 0%, transparent 60%)`;
      default:
        return `radial-gradient(circle, ${theme.colors.steel}22 0%, transparent 50%)`;
    }
  }};

  border: 1px solid ${({ theme, $state }) =>
    $state === 'leaning' ? theme.colors.gold + '66' :
    $state === 'active' ? theme.colors.steel + '66' :
    theme.colors.borderSubtle + '44'};

  animation: ${({ $state }) =>
    $state === 'leaning' ? css`${ambientGlow} 1.5s ease-in-out infinite` :
    $state === 'active' ? css`${breathe} 2s ease-in-out infinite` :
    'none'};

  transform: scale(${({ $breathing }) => 0.95 + $breathing * 0.1});
  transition: transform 0.3s ease, background 0.3s ease, border-color 0.3s ease;

  /* Inner glow */
  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ theme, $state }) =>
      $state === 'leaning' ? theme.colors.gold :
      $state === 'active' ? theme.colors.steel :
      $state === 'attentive' ? theme.colors.steel + '88' :
      theme.colors.steel + '44'};
    transition: background 0.3s ease;
  }
`;

const AILabel = styled.div<{ $visible: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.2s ease;
`;

const StuckPanel = styled.div<{ $visible: boolean }>`
  display: ${({ $visible }) => ($visible ? 'flex' : 'none')};
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  margin-top: 16px;
  background: ${({ theme }) => theme.colors.bgSurface}cc;
  border: 1px solid ${({ theme }) => theme.colors.gold}33;
  border-radius: 6px;
  animation: ${keyframes`
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  `} 0.3s ease;
`;

const StuckTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.gold};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ThinkingDots = styled.span`
  display: inline-flex;
  gap: 2px;

  span {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.gold};
    animation: ${thinkingDots} 1.2s ease-in-out infinite;

    &:nth-child(2) { animation-delay: 0.2s; }
    &:nth-child(3) { animation-delay: 0.4s; }
  }
`;

const StuckMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  line-height: 1.5;
`;

const StuckActions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const StuckAction = styled.button`
  padding: 8px 12px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  text-align: left;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.gold}11;
    border-color: ${({ theme }) => theme.colors.gold}44;
    color: ${({ theme }) => theme.colors.textBase};
  }

  &::before {
    content: '→ ';
    color: ${({ theme }) => theme.colors.gold}88;
  }
`;

const QuickPrompt = styled.input`
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  margin-top: 8px;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold}66;
  }
`;

const StatusIndicators = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: auto;
  padding-top: 16px;
`;

const StatusDot = styled.div<{ $active: boolean; $color: string }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $color, $active }) => ($active ? $color : 'transparent')};
  border: 1px solid ${({ $color, $active }) => ($active ? $color : $color + '44')};
  opacity: ${({ $active }) => ($active ? 1 : 0.4)};
  transition: all 0.3s ease;
`;

export function AmbientMargin({
  intensity,
  presence,
  breathing,
  isStuck,
}: AmbientMarginProps) {
  const [promptValue, setPromptValue] = useState('');

  const aiState =
    isStuck ? 'leaning' :
    intensity === 'heavy' ? 'active' :
    intensity === 'sustained' ? 'attentive' :
    'dormant';

  const stateLabel =
    aiState === 'leaning' ? 'Here to help' :
    aiState === 'active' ? 'Active' :
    aiState === 'attentive' ? 'Attentive' :
    'Dormant';

  const handleAction = useCallback((action: string) => {
    console.log('[AmbientMargin] Action:', action);
    // TODO: Trigger AI conversation
  }, []);

  return (
    <Container $presence={presence} $intensity={intensity} $isStuck={isStuck}>
      <AIPresence $state={aiState}>
        <AIOrb $state={aiState} $breathing={breathing} />
        <AILabel $visible={intensity !== 'light'}>{stateLabel}</AILabel>
      </AIPresence>

      <StuckPanel $visible={isStuck}>
        <StuckTitle>
          Need a hand?
          <ThinkingDots>
            <span />
            <span />
            <span />
          </ThinkingDots>
        </StuckTitle>

        <StuckMessage>
          I noticed you might be working through something. Want to talk it out?
        </StuckMessage>

        <StuckActions>
          <StuckAction onClick={() => handleAction('brainstorm')}>
            Brainstorm ideas
          </StuckAction>
          <StuckAction onClick={() => handleAction('reframe')}>
            Reframe this scene
          </StuckAction>
          <StuckAction onClick={() => handleAction('skip')}>
            Skip ahead, come back later
          </StuckAction>
          <StuckAction onClick={() => handleAction('research')}>
            Research something
          </StuckAction>
        </StuckActions>

        <QuickPrompt
          placeholder="Or just ask me anything..."
          value={promptValue}
          onChange={(e) => setPromptValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && promptValue.trim()) {
              handleAction(promptValue);
              setPromptValue('');
            }
          }}
        />
      </StuckPanel>

      <StatusIndicators>
        <StatusDot $active={aiState === 'active'} $color="#4a6fa5" />
        <StatusDot $active={aiState === 'attentive'} $color="#4a6fa5" />
        <StatusDot $active={aiState === 'leaning'} $color="#d4a84b" />
      </StatusIndicators>
    </Container>
  );
}
