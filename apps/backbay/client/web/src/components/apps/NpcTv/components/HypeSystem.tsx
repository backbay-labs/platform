'use client';

import { useState, useEffect, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { StreamEvent } from '../types';

// ============================================================================
// Animations
// ============================================================================

const pulseGlow = keyframes`
  0%, 100% {
    box-shadow: 0 0 10px currentColor, 0 0 20px currentColor;
  }
  50% {
    box-shadow: 0 0 20px currentColor, 0 0 40px currentColor, 0 0 60px currentColor;
  }
`;

const fireFlicker = keyframes`
  0%, 100% { opacity: 1; filter: brightness(1); }
  25% { opacity: 0.9; filter: brightness(1.1); }
  50% { opacity: 1; filter: brightness(1.2); }
  75% { opacity: 0.95; filter: brightness(1.05); }
`;

const confettiDrop = keyframes`
  0% {
    transform: translateY(-100%) rotate(0deg);
    opacity: 1;
  }
  100% {
    transform: translateY(100vh) rotate(720deg);
    opacity: 0;
  }
`;

const trainSlide = keyframes`
  0% { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
`;

const numberBounce = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.4); }
`;

// ============================================================================
// Styled Components
// ============================================================================

const HypeContainer = styled.div<{ $momentum: 'cold' | 'warm' | 'hot' | 'fire' }>`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: relative;
  overflow: hidden;

  ${({ $momentum }) => $momentum === 'fire' && css`
    animation: ${fireFlicker} 0.5s ease-in-out infinite;
    background: linear-gradient(
      135deg,
      rgba(249, 115, 22, 0.1) 0%,
      rgba(239, 68, 68, 0.1) 50%,
      rgba(249, 115, 22, 0.1) 100%
    );
  `}
`;

const HypeRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const ComboSection = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ComboLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const ComboCounter = styled.div<{ $active: boolean; $level: number }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  transition: all 0.2s ease;

  ${({ $active, $level, theme }) => {
    if (!$active) {
      return css`
        background: ${theme.colors.bgVoid};
        color: ${theme.colors.textMuted};
        border: 1px solid ${theme.colors.borderSubtle};
      `;
    }

    if ($level >= 10) {
      return css`
        background: linear-gradient(135deg, #f97316 0%, #ef4444 100%);
        color: white;
        border: none;
        animation: ${pulseGlow} 1s ease-in-out infinite;
        text-shadow: 0 0 10px rgba(255, 255, 255, 0.8);
      `;
    }

    if ($level >= 5) {
      return css`
        background: linear-gradient(135deg, #eab308 0%, #f97316 100%);
        color: white;
        border: none;
        animation: ${pulseGlow} 1.5s ease-in-out infinite;
      `;
    }

    return css`
      background: ${theme.colors.gold};
      color: ${theme.colors.bgVoid};
      border: none;
    `;
  }}
`;

const ComboNumber = styled.span<{ $isAnimating: boolean }>`
  ${({ $isAnimating }) => $isAnimating && css`
    animation: ${numberBounce} 0.3s ease-out;
  `}
`;

const ComboMultiplier = styled.span`
  font-size: 10px;
  opacity: 0.8;
`;

const MomentumBadge = styled.div<{ $momentum: 'cold' | 'warm' | 'hot' | 'fire' }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  text-transform: uppercase;
  letter-spacing: 0.05em;

  ${({ $momentum }) => {
    switch ($momentum) {
      case 'fire':
        return css`
          background: linear-gradient(135deg, #f97316 0%, #ef4444 100%);
          color: white;
          animation: ${fireFlicker} 0.5s ease-in-out infinite;
        `;
      case 'hot':
        return css`
          background: #eab308;
          color: black;
        `;
      case 'warm':
        return css`
          background: rgba(234, 179, 8, 0.2);
          color: #eab308;
          border: 1px solid #eab308;
        `;
      case 'cold':
      default:
        return css`
          background: rgba(100, 116, 139, 0.2);
          color: #64748b;
          border: 1px solid #64748b;
        `;
    }
  }}
`;

const HypeTrainSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const HypeTrainHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const HypeTrainLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const HypeTrainLevel = styled.span<{ $level: number }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ $level, theme }) =>
    $level >= 4 ? '#ef4444' :
    $level >= 3 ? '#f97316' :
    $level >= 2 ? '#eab308' :
    $level >= 1 ? theme.colors.gold :
    theme.colors.textMuted
  };
`;

const HypeTrainBar = styled.div`
  height: 8px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 4px;
  overflow: hidden;
  position: relative;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HypeTrainFill = styled.div<{ $percent: number; $level: number }>`
  height: 100%;
  width: ${({ $percent }) => $percent}%;
  border-radius: 4px;
  transition: width 0.3s ease, background 0.3s ease;
  position: relative;
  overflow: hidden;

  ${({ $level }) => {
    if ($level >= 4) {
      return css`
        background: linear-gradient(90deg, #f97316 0%, #ef4444 50%, #f97316 100%);
        background-size: 200% 100%;
        animation: ${trainSlide} 1s linear infinite;
      `;
    }
    if ($level >= 3) {
      return css`
        background: linear-gradient(90deg, #eab308 0%, #f97316 100%);
      `;
    }
    if ($level >= 2) {
      return css`
        background: linear-gradient(90deg, #84cc16 0%, #eab308 100%);
      `;
    }
    return css`
      background: linear-gradient(90deg, #22c55e 0%, #84cc16 100%);
    `;
  }}
`;

const HypeTrainMilestones = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
`;

const Milestone = styled.div<{ $position: number; $reached: boolean }>`
  position: absolute;
  left: ${({ $position }) => $position}%;
  width: 2px;
  height: 100%;
  background: ${({ $reached }) => $reached ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.3)'};
  transform: translateX(-50%);
`;

// Confetti for hype train level ups
const ConfettiContainer = styled.div`
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 100;
  overflow: hidden;
`;

const ConfettiPiece = styled.div<{ $left: number; $delay: number; $color: string }>`
  position: absolute;
  top: -20px;
  left: ${({ $left }) => $left}%;
  width: 10px;
  height: 10px;
  background: ${({ $color }) => $color};
  animation: ${confettiDrop} 2s ease-in forwards;
  animation-delay: ${({ $delay }) => $delay}s;
`;

// ============================================================================
// Types
// ============================================================================

export interface HypeState {
  combo: number;
  maxCombo: number;
  momentum: 'cold' | 'warm' | 'hot' | 'fire';
  hypeTrainLevel: number;
  hypeTrainProgress: number; // 0-100 within current level
  totalReactions: number;
}

interface HypeSystemProps {
  events: StreamEvent[];
  reactionCount: number;
  onShake?: (intensity: 'light' | 'medium' | 'heavy') => void;
  onConfetti?: () => void;
}

// ============================================================================
// Hook: useHypeEngine
// ============================================================================

const COMBO_TIMEOUT_MS = 5000;
const HYPE_DECAY_MS = 3000;

export function useHypeEngine(events: StreamEvent[], reactionCount: number) {
  const [state, setState] = useState<HypeState>({
    combo: 0,
    maxCombo: 0,
    momentum: 'cold',
    hypeTrainLevel: 0,
    hypeTrainProgress: 0,
    totalReactions: 0,
  });

  const comboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hypeDecayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastEventIdRef = useRef<string | null>(null);
  const lastReactionCountRef = useRef(reactionCount);

  // Process new events
  useEffect(() => {
    if (events.length === 0) return;

    const lastEvent = events[events.length - 1];
    if (lastEvent.id === lastEventIdRef.current) return;
    lastEventIdRef.current = lastEvent.id;

    if (lastEvent.type === 'success') {
      // Clear existing timer BEFORE setState
      if (comboTimerRef.current) {
        clearTimeout(comboTimerRef.current);
      }

      setState(prev => {
        const newCombo = prev.combo + 1;

        // Update momentum based on new combo
        let newMomentum: 'cold' | 'warm' | 'hot' | 'fire';
        if (newCombo >= 10) newMomentum = 'fire';
        else if (newCombo >= 5) newMomentum = 'hot';
        else if (newCombo >= 2) newMomentum = 'warm';
        else newMomentum = 'cold';

        return {
          ...prev,
          combo: newCombo,
          maxCombo: Math.max(prev.maxCombo, newCombo),
          momentum: newMomentum,
        };
      });

      // Set new timer AFTER setState
      comboTimerRef.current = setTimeout(() => {
        setState(s => ({ ...s, combo: 0, momentum: 'cold' }));
      }, COMBO_TIMEOUT_MS);

    } else if (lastEvent.type === 'error') {
      // Clear timer on error
      if (comboTimerRef.current) {
        clearTimeout(comboTimerRef.current);
        comboTimerRef.current = null;
      }

      setState(prev => ({
        ...prev,
        combo: 0,
        momentum: 'cold',
      }));
    }
  }, [events]);

  // Process reactions for hype train
  useEffect(() => {
    const newReactions = reactionCount - lastReactionCountRef.current;
    if (newReactions <= 0) {
      lastReactionCountRef.current = reactionCount;
      return;
    }

    lastReactionCountRef.current = reactionCount;

    // Clear existing decay timer BEFORE setState
    if (hypeDecayRef.current) {
      clearTimeout(hypeDecayRef.current);
    }

    setState(prev => {
      let newProgress = prev.hypeTrainProgress + (newReactions * 10);
      let newLevel = prev.hypeTrainLevel;

      // Level up check
      while (newProgress >= 100) {
        newProgress -= 100;
        newLevel = Math.min(newLevel + 1, 5);
      }

      return {
        ...prev,
        hypeTrainProgress: newProgress,
        hypeTrainLevel: newLevel,
        totalReactions: prev.totalReactions + newReactions,
      };
    });

    // Set new decay timer AFTER setState
    hypeDecayRef.current = setTimeout(() => {
      setState(s => ({
        ...s,
        hypeTrainProgress: Math.max(0, s.hypeTrainProgress - 10),
        hypeTrainLevel: s.hypeTrainProgress <= 10 && s.hypeTrainLevel > 0
          ? s.hypeTrainLevel - 1
          : s.hypeTrainLevel,
      }));
    }, HYPE_DECAY_MS);
  }, [reactionCount]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
      if (hypeDecayRef.current) clearTimeout(hypeDecayRef.current);
    };
  }, []);

  return state;
}

// ============================================================================
// Component: HypeDisplay
// ============================================================================

export function HypeDisplay({ events, reactionCount }: HypeSystemProps) {
  const state = useHypeEngine(events, reactionCount);
  const [comboAnimating, setComboAnimating] = useState(false);
  const prevComboRef = useRef(0);
  const [showConfetti, setShowConfetti] = useState(false);
  const prevLevelRef = useRef(0);

  // Animate combo number on change
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    if (state.combo !== prevComboRef.current && state.combo > 0) {
      setComboAnimating(true);
      timeoutId = setTimeout(() => setComboAnimating(false), 300);
    }
    prevComboRef.current = state.combo;

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [state.combo]);

  // Confetti on level up
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    if (state.hypeTrainLevel > prevLevelRef.current && state.hypeTrainLevel >= 2) {
      setShowConfetti(true);
      timeoutId = setTimeout(() => setShowConfetti(false), 2000);
    }
    prevLevelRef.current = state.hypeTrainLevel;

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [state.hypeTrainLevel]);

  const getMomentumEmoji = () => {
    switch (state.momentum) {
      case 'fire': return '🔥';
      case 'hot': return '🌡️';
      case 'warm': return '✨';
      case 'cold': return '❄️';
    }
  };

  const getMomentumText = () => {
    switch (state.momentum) {
      case 'fire': return 'ON FIRE';
      case 'hot': return 'HOT';
      case 'warm': return 'WARMING UP';
      case 'cold': return 'COLD';
    }
  };

  const getHypeLevelText = () => {
    if (state.hypeTrainLevel === 0) return 'HYPE';
    if (state.hypeTrainLevel >= 5) return 'MAX HYPE!';
    return `LEVEL ${state.hypeTrainLevel}`;
  };

  const confettiColors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6'];

  return (
    <>
      <HypeContainer $momentum={state.momentum}>
        <HypeRow>
          {/* Combo Counter */}
          <ComboSection>
            <ComboLabel>Combo</ComboLabel>
            <ComboCounter $active={state.combo > 0} $level={state.combo}>
              <ComboNumber $isAnimating={comboAnimating}>
                {state.combo}
              </ComboNumber>
              {state.combo >= 2 && (
                <ComboMultiplier>×{Math.min(state.combo, 10)}</ComboMultiplier>
              )}
            </ComboCounter>
          </ComboSection>

          {/* Momentum Badge */}
          <MomentumBadge $momentum={state.momentum}>
            {getMomentumEmoji()} {getMomentumText()}
          </MomentumBadge>
        </HypeRow>

        {/* Hype Train */}
        <HypeTrainSection>
          <HypeTrainHeader>
            <HypeTrainLabel>🚂 HYPE TRAIN</HypeTrainLabel>
            <HypeTrainLevel $level={state.hypeTrainLevel}>
              {getHypeLevelText()}
            </HypeTrainLevel>
          </HypeTrainHeader>
          <HypeTrainBar>
            <HypeTrainFill
              $percent={state.hypeTrainProgress}
              $level={state.hypeTrainLevel}
            />
            <HypeTrainMilestones>
              <Milestone $position={25} $reached={state.hypeTrainProgress >= 25} />
              <Milestone $position={50} $reached={state.hypeTrainProgress >= 50} />
              <Milestone $position={75} $reached={state.hypeTrainProgress >= 75} />
            </HypeTrainMilestones>
          </HypeTrainBar>
        </HypeTrainSection>
      </HypeContainer>

      {/* Confetti overlay */}
      {showConfetti && (
        <ConfettiContainer>
          {Array.from({ length: 50 }).map((_, i) => (
            <ConfettiPiece
              key={i}
              $left={Math.random() * 100}
              $delay={Math.random() * 0.5}
              $color={confettiColors[i % confettiColors.length]}
            />
          ))}
        </ConfettiContainer>
      )}
    </>
  );
}

export default HypeDisplay;
