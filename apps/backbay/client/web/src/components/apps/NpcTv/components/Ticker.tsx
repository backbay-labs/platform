'use client';

import styled, { keyframes } from 'styled-components';

const scroll = keyframes`
  0% {
    transform: translateX(0);
  }
  100% {
    transform: translateX(-50%);
  }
`;

const TickerContainer = styled.div`
  width: 100%;
  height: 24px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow: hidden;
  position: relative;
`;

const TickerTrack = styled.div`
  display: flex;
  align-items: center;
  height: 100%;
  width: max-content;
  animation: ${scroll} 35s linear infinite;

  &:hover {
    animation-play-state: paused;
  }
`;

const TickerContent = styled.div`
  display: flex;
  align-items: center;
  white-space: nowrap;
`;

const TickerItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  padding: 0 12px;
  text-shadow: 0 0 6px ${({ theme }) => theme.colors.goldGlow};
`;

const Separator = styled.span`
  color: ${({ theme }) => theme.colors.borderMid};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

interface TickerProps {
  items: string[];
}

export function Ticker({ items }: TickerProps) {
  if (items.length === 0) {
    return null;
  }

  // Render items with separators
  const renderItems = () =>
    items.map((item, index) => (
      <span key={index}>
        <TickerItem>{item}</TickerItem>
        <Separator>│</Separator>
      </span>
    ));

  return (
    <TickerContainer>
      <TickerTrack>
        {/* Duplicate content for seamless infinite loop */}
        <TickerContent>{renderItems()}</TickerContent>
        <TickerContent>{renderItems()}</TickerContent>
      </TickerTrack>
    </TickerContainer>
  );
}
