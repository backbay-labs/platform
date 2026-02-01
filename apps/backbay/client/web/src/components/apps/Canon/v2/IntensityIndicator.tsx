'use client';

// Canon v2: Intensity Indicator
// Visual display of current writing intensity state
// Subtle, atmospheric, non-intrusive

import styled, { keyframes, css } from 'styled-components';
import type { IntensityLevel } from './hooks/useIntensity';

interface IntensityIndicatorProps {
  level: IntensityLevel;
  breathing: number;
  momentum: number;
}

// Pulse animation for active states
const pulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.1); }
`;

// Glow animation for heavy focus
const intensityGlow = keyframes`
  0%, 100% { box-shadow: 0 0 8px rgba(212, 168, 75, 0.3); }
  50% { box-shadow: 0 0 16px rgba(212, 168, 75, 0.5); }
`;

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const IndicatorBar = styled.div`
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 4px 8px;
  background: ${({ theme }) => theme.colors.bgVoid}88;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
`;

const IndicatorSegment = styled.div<{
  $active: boolean;
  $level: IntensityLevel;
  $index: number;
}>`
  width: 4px;
  height: 12px;
  border-radius: 2px;
  background: ${({ theme, $active, $level, $index }) => {
    if (!$active) return theme.colors.borderSubtle;

    // Color based on level
    switch ($level) {
      case 'stuck':
        return theme.colors.gold;
      case 'heavy':
        return $index < 3 ? theme.colors.gold : theme.colors.gold + '88';
      case 'sustained':
        return $index < 2 ? theme.colors.steel : theme.colors.steel + '88';
      default:
        return theme.colors.borderMid;
    }
  }};
  opacity: ${({ $active }) => ($active ? 1 : 0.3)};
  transition: all 0.3s ease;

  ${({ $active, $level }) =>
    $active && $level === 'heavy' &&
    css`
      animation: ${pulse} 1s ease-in-out infinite;
    `}
`;

const LevelLabel = styled.div<{ $level: IntensityLevel }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme, $level }) => {
    switch ($level) {
      case 'stuck':
        return theme.colors.gold;
      case 'heavy':
        return theme.colors.gold;
      case 'sustained':
        return theme.colors.steel;
      default:
        return theme.colors.textMuted;
    }
  }};
  min-width: 60px;
`;

const MomentumRing = styled.div<{
  $level: IntensityLevel;
  $momentum: number;
  $breathing: number;
}>`
  width: 24px;
  height: 24px;
  border-radius: 50%;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;

  /* Outer ring shows momentum */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: 2px solid transparent;
    border-top-color: ${({ theme, $level }) =>
      $level === 'stuck' ? theme.colors.gold :
      $level === 'heavy' ? theme.colors.gold :
      $level === 'sustained' ? theme.colors.steel :
      theme.colors.borderSubtle};
    opacity: ${({ $momentum }) => 0.3 + $momentum * 0.7};
    transform: rotate(${({ $momentum }) => $momentum * 360}deg);
    transition: transform 0.3s ease, opacity 0.3s ease;
  }

  /* Inner dot */
  &::after {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${({ theme, $level }) =>
      $level === 'stuck' ? theme.colors.gold :
      $level === 'heavy' ? theme.colors.gold :
      $level === 'sustained' ? theme.colors.steel :
      theme.colors.borderMid};
    transform: scale(${({ $breathing }) => 0.8 + $breathing * 0.4});
    transition: transform 0.2s ease, background 0.3s ease;
  }

  ${({ $level }) =>
    $level === 'heavy' &&
    css`
      animation: ${intensityGlow} 2s ease-in-out infinite;
    `}
`;

// Visual level descriptions
const LEVEL_LABELS: Record<IntensityLevel, string> = {
  light: 'Exploring',
  sustained: 'Building',
  heavy: 'In Flow',
  stuck: 'Reflecting',
};

// Active segments per level
const LEVEL_SEGMENTS: Record<IntensityLevel, number> = {
  light: 1,
  sustained: 2,
  heavy: 4,
  stuck: 4, // All lit but different color
};

export function IntensityIndicator({
  level,
  breathing,
  momentum,
}: IntensityIndicatorProps) {
  const activeSegments = LEVEL_SEGMENTS[level];

  return (
    <Container>
      <LevelLabel $level={level}>{LEVEL_LABELS[level]}</LevelLabel>

      <IndicatorBar>
        {[0, 1, 2, 3].map((index) => (
          <IndicatorSegment
            key={index}
            $active={index < activeSegments}
            $level={level}
            $index={index}
          />
        ))}
      </IndicatorBar>

      <MomentumRing
        $level={level}
        $momentum={momentum}
        $breathing={breathing}
      />
    </Container>
  );
}
