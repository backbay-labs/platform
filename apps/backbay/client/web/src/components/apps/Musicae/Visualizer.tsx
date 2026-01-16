'use client';

import { useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';

const pulse = keyframes`
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.6; }
`;

const Container = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  height: 100px;
  padding: 16px 8px;
`;

const Bar = styled.div<{ $height: number; $color: 'gold' | 'steel'; $idle: boolean }>`
  width: 8px;
  min-height: 4px;
  height: ${({ $height }) => Math.max(4, $height)}%;
  background: ${({ theme, $color }) =>
    $color === 'gold' ? theme.colors.gold : theme.colors.steel};
  border-radius: 2px;
  transition: height 0.05s ease-out;

  ${({ $idle }) =>
    $idle &&
    css`
      animation: ${pulse} 2s ease-in-out infinite;
    `}
`;

interface VisualizerProps {
  analyserData: Uint8Array;
  isPlaying: boolean;
}

export function Visualizer({ analyserData, isPlaying }: VisualizerProps) {
  // Sample 20 bars from the frequency data
  const bars = useMemo(() => {
    const numBars = 20;
    const result: number[] = [];

    if (!isPlaying || analyserData.length === 0) {
      // Idle state - gentle random heights
      for (let i = 0; i < numBars; i++) {
        result.push(15 + Math.sin(i * 0.5) * 10);
      }
      return result;
    }

    // Map analyser data to bar heights
    const step = Math.floor(analyserData.length / numBars);
    for (let i = 0; i < numBars; i++) {
      const index = i * step;
      // Normalize to 0-100 range, with some minimum visibility
      const value = analyserData[index] || 0;
      const normalized = (value / 255) * 100;
      result.push(Math.max(8, normalized));
    }

    return result;
  }, [analyserData, isPlaying]);

  return (
    <Container>
      {bars.map((height, i) => (
        <Bar
          key={i}
          $height={height}
          $color={i % 3 === 0 ? 'gold' : 'steel'}
          $idle={!isPlaying}
        />
      ))}
    </Container>
  );
}
