'use client';

import { memo } from 'react';
import styled, { keyframes } from 'styled-components';
import type { HyperactionProgress as ProgressType } from './executor';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 6px;
  margin: 8px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const StepCounter = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ProgressBar = styled.div`
  height: 3px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-radius: 2px;
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme }) => theme.colors.gold};
  transition: width 0.3s ease;
`;

const Message = styled.div<{ $status: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
  animation: ${({ $status }) => ($status === 'running' ? pulse : 'none')} 1.5s ease-in-out infinite;
`;

const StepIndicator = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  margin-right: 8px;
`;

interface HyperactionProgressProps {
  progress: ProgressType | null;
}

export const HyperactionProgress = memo(function HyperactionProgress({
  progress,
}: HyperactionProgressProps) {
  if (!progress) return null;

  const percent = ((progress.currentStepIndex + 1) / progress.totalSteps) * 100;

  return (
    <Container>
      <Header>
        <Title>{'\u26A1'} {progress.hyperactionId.toUpperCase()}</Title>
        <StepCounter>
          Step {progress.currentStepIndex + 1} of {progress.totalSteps}
        </StepCounter>
      </Header>
      <ProgressBar>
        <ProgressFill $percent={percent} />
      </ProgressBar>
      <Message $status={progress.status}>
        <StepIndicator>{'\u25B6'}</StepIndicator>
        {progress.message}
      </Message>
    </Container>
  );
});
