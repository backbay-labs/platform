'use client';

import { useEffect, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { BackbayIcon } from './icons/BackbayIcon';

const fadeOut = keyframes`
  from { opacity: 1; }
  to { opacity: 0; }
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 1; }
`;

const Container = styled.div<{ $fading: boolean }>`
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;

  ${({ $fading }) =>
    $fading &&
    css`
      animation: ${fadeOut} 0.5s ease forwards;
      pointer-events: none;
    `}
`;

const Logo = styled.div`
  color: ${({ theme }) => theme.colors.gold};
  animation: ${pulse} 2s ease-in-out infinite;
`;

const Text = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.2em;
`;

const ProgressBar = styled.div`
  width: 200px;
  height: 2px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 1px;
  overflow: hidden;
`;

const Progress = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme }) => theme.colors.gold};
  transition: width 0.3s ease;
`;

interface BootScreenProps {
  onComplete: () => void;
}

export function BootScreen({ onComplete }: BootScreenProps) {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    // Simulate boot progress
    const steps = [20, 45, 70, 90, 100];
    let i = 0;

    const interval = setInterval(() => {
      if (i < steps.length) {
        setProgress(steps[i]);
        i++;
      } else {
        clearInterval(interval);
        setFading(true);
        setTimeout(onComplete, 500);
      }
    }, 200);

    return () => clearInterval(interval);
  }, [onComplete]);

  return (
    <Container $fading={fading}>
      <Logo><BackbayIcon size={64} /></Logo>
      <Text>Initializing Machine Spirit</Text>
      <ProgressBar>
        <Progress $percent={progress} />
      </ProgressBar>
    </Container>
  );
}
