'use client';

import styled from 'styled-components';
import type { VerificationTier } from './types';
import { VERIFICATION_TIER_CONFIG } from './types';

interface VerificationBadgeProps {
  tier: VerificationTier;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  showDescription?: boolean;
}

const Container = styled.div<{ $size: 'sm' | 'md' | 'lg' }>`
  display: inline-flex;
  align-items: center;
  gap: ${({ $size }) => ($size === 'sm' ? '4px' : $size === 'md' ? '6px' : '8px')};
`;

const Badge = styled.div<{ $color: string; $size: 'sm' | 'md' | 'lg' }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: ${({ $size }) => ($size === 'sm' ? '20px' : $size === 'md' ? '28px' : '36px')};
  height: ${({ $size }) => ($size === 'sm' ? '20px' : $size === 'md' ? '28px' : '36px')};
  border-radius: 50%;
  background: ${({ $color }) => $color}22;
  border: 2px solid ${({ $color }) => $color};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ $size }) => ($size === 'sm' ? '9px' : $size === 'md' ? '11px' : '14px')};
  font-weight: 700;
  color: ${({ $color }) => $color};
`;

const LabelContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

const Label = styled.span<{ $size: 'sm' | 'md' | 'lg' }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ $size, theme }) =>
    $size === 'sm' ? theme.fontSizes.xs : $size === 'md' ? theme.fontSizes.sm : theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const Description = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export function VerificationBadge({
  tier,
  size = 'md',
  showLabel = false,
  showDescription = false,
}: VerificationBadgeProps) {
  const config = VERIFICATION_TIER_CONFIG[tier];

  return (
    <Container $size={size}>
      <Badge $color={config.color} $size={size} title={config.description}>
        {tier}
      </Badge>
      {(showLabel || showDescription) && (
        <LabelContainer>
          {showLabel && <Label $size={size}>{config.label}</Label>}
          {showDescription && <Description>{config.description}</Description>}
        </LabelContainer>
      )}
    </Container>
  );
}
