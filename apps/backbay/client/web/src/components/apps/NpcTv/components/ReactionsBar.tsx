'use client';

import { useState, useCallback, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';

// Keyframe animations
const floatUp = keyframes`
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  50% {
    opacity: 0.8;
    transform: translateY(-20px) scale(1.2);
  }
  100% {
    opacity: 0;
    transform: translateY(-50px) scale(0.8);
  }
`;

const countPop = keyframes`
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.3);
  }
  100% {
    transform: scale(1);
  }
`;

const pressIn = keyframes`
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(0.85);
  }
  100% {
    transform: scale(1);
  }
`;

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const ButtonWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
`;

const ReactionButton = styled.button<{
  $variant?: 'tip' | 'love' | 'fire' | 'clip';
  $isAnimating?: boolean;
}>`
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-size: 14px;
  cursor: pointer;
  transition: all 0.15s ease;
  position: relative;

  ${({ $isAnimating }) =>
    $isAnimating &&
    css`
      animation: ${pressIn} 0.2s ease-out;
    `}

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    transform: scale(1.1);

    ${({ $variant, theme }) => {
      switch ($variant) {
        case 'tip':
          return css`
            border-color: ${theme.colors.gold};
            box-shadow: 0 0 8px ${theme.colors.goldGlow};
          `;
        case 'love':
          return css`
            border-color: ${theme.colors.crimson};
            box-shadow: 0 0 8px rgba(220, 38, 38, 0.3);
          `;
        case 'fire':
          return css`
            border-color: #f97316;
            box-shadow: 0 0 8px rgba(249, 115, 22, 0.3);
          `;
        case 'clip':
          return css`
            border-color: ${theme.colors.azure};
            box-shadow: 0 0 8px rgba(59, 130, 246, 0.3);
          `;
        default:
          return css`
            border-color: ${theme.colors.gold};
          `;
      }
    }}
  }

  &:active {
    transform: scale(0.95);
  }
`;

const Count = styled.span<{ $isAnimating?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 16px;
  text-align: left;

  ${({ $isAnimating }) =>
    $isAnimating &&
    css`
      animation: ${countPop} 0.3s ease-out;
    `}
`;

const FloatingEmoji = styled.span<{ $left: number }>`
  position: absolute;
  bottom: 100%;
  left: ${({ $left }) => $left}px;
  font-size: 18px;
  pointer-events: none;
  animation: ${floatUp} 0.8s ease-out forwards;
  z-index: 10;
`;

// Floating reactions container at button level
const FloatContainer = styled.div`
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
`;

interface FloatingReaction {
  id: number;
  emoji: string;
  left: number;
}

interface ReactionsBarProps {
  loveCount: number;
  fireCount: number;
  onReact: (type: 'tip' | 'love' | 'fire' | 'clip') => void;
}

export function ReactionsBar({ loveCount, fireCount, onReact }: ReactionsBarProps) {
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [animatingButtons, setAnimatingButtons] = useState<Set<string>>(new Set());
  const [animatingCounts, setAnimatingCounts] = useState<Set<string>>(new Set());
  const idCounter = useRef(0);

  const handleReaction = useCallback(
    (type: 'tip' | 'love' | 'fire' | 'clip', emoji: string) => {
      // Trigger button press animation
      setAnimatingButtons((prev) => new Set(prev).add(type));
      setTimeout(() => {
        setAnimatingButtons((prev) => {
          const next = new Set(prev);
          next.delete(type);
          return next;
        });
      }, 200);

      // Trigger count animation for love and fire
      if (type === 'love' || type === 'fire') {
        setAnimatingCounts((prev) => new Set(prev).add(type));
        setTimeout(() => {
          setAnimatingCounts((prev) => {
            const next = new Set(prev);
            next.delete(type);
            return next;
          });
        }, 300);
      }

      // Create floating emoji with slight random offset
      const newId = idCounter.current++;
      const randomOffset = Math.random() * 12 - 6; // -6 to +6px
      setFloatingReactions((prev) => [
        ...prev,
        { id: newId, emoji, left: 8 + randomOffset },
      ]);

      // Remove after animation completes
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== newId));
      }, 800);

      // Trigger callback
      onReact(type);
    },
    [onReact]
  );

  const formatCount = (count: number): string => {
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

  return (
    <Container>
      {/* Tip Button */}
      <ButtonWrapper>
        <ReactionButton
          $variant="tip"
          $isAnimating={animatingButtons.has('tip')}
          onClick={() => handleReaction('tip', '💎')}
          title="Tip"
          aria-label="Send tip reaction"
        >
          💎
        </ReactionButton>
        <FloatContainer>
          {floatingReactions
            .filter((r) => r.emoji === '💎')
            .map((r) => (
              <FloatingEmoji key={r.id} $left={r.left}>
                {r.emoji}
              </FloatingEmoji>
            ))}
        </FloatContainer>
      </ButtonWrapper>

      {/* Love Button with Count */}
      <ButtonWrapper>
        <ReactionButton
          $variant="love"
          $isAnimating={animatingButtons.has('love')}
          onClick={() => handleReaction('love', '❤️')}
          title="Love"
          aria-label="Send love reaction"
        >
          ❤️
        </ReactionButton>
        <Count $isAnimating={animatingCounts.has('love')}>
          {formatCount(loveCount)}
        </Count>
        <FloatContainer>
          {floatingReactions
            .filter((r) => r.emoji === '❤️')
            .map((r) => (
              <FloatingEmoji key={r.id} $left={r.left}>
                {r.emoji}
              </FloatingEmoji>
            ))}
        </FloatContainer>
      </ButtonWrapper>

      {/* Fire Button with Count */}
      <ButtonWrapper>
        <ReactionButton
          $variant="fire"
          $isAnimating={animatingButtons.has('fire')}
          onClick={() => handleReaction('fire', '🔥')}
          title="Fire"
          aria-label="Send fire reaction"
        >
          🔥
        </ReactionButton>
        <Count $isAnimating={animatingCounts.has('fire')}>
          {formatCount(fireCount)}
        </Count>
        <FloatContainer>
          {floatingReactions
            .filter((r) => r.emoji === '🔥')
            .map((r) => (
              <FloatingEmoji key={r.id} $left={r.left}>
                {r.emoji}
              </FloatingEmoji>
            ))}
        </FloatContainer>
      </ButtonWrapper>

      {/* Clip Button */}
      <ButtonWrapper>
        <ReactionButton
          $variant="clip"
          $isAnimating={animatingButtons.has('clip')}
          onClick={() => handleReaction('clip', '🎬')}
          title="Clip"
          aria-label="Create clip"
        >
          🎬
        </ReactionButton>
        <FloatContainer>
          {floatingReactions
            .filter((r) => r.emoji === '🎬')
            .map((r) => (
              <FloatingEmoji key={r.id} $left={r.left}>
                {r.emoji}
              </FloatingEmoji>
            ))}
        </FloatContainer>
      </ButtonWrapper>
    </Container>
  );
}
