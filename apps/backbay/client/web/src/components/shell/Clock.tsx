'use client';

import { useState, useEffect } from 'react';
import styled from 'styled-components';
import { toRomanNumeral } from '@/lib/romanNumerals';

const ClockContainer = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  padding: 0 12px;
  letter-spacing: 0.05em;
  cursor: default;
  user-select: none;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const Tooltip = styled.div`
  position: absolute;
  bottom: 100%;
  right: 0;
  margin-bottom: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  box-shadow: ${({ theme }) => theme.shadows.window};
  z-index: 10000;
`;

const ClockWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  height: 100%;
`;

export function Clock() {
  const [time, setTime] = useState<Date | null>(null);
  const [showTooltip, setShowTooltip] = useState(false);

  useEffect(() => {
    setTime(new Date());

    const interval = setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  if (!time) return null;

  const hours = time.getHours();
  const minutes = time.getMinutes();

  const romanHours = toRomanNumeral(hours === 0 ? 24 : hours);
  const romanMinutes = toRomanNumeral(minutes);

  const formattedTime = `${romanHours}:${romanMinutes.padStart(1, 'I')}`;

  const fullDate = time.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <ClockWrapper
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <ClockContainer>{formattedTime}</ClockContainer>
      {showTooltip && <Tooltip>{fullDate}</Tooltip>}
    </ClockWrapper>
  );
}
