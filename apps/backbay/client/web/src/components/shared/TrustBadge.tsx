'use client';

import styled from 'styled-components';
import type { TrustTier } from '@/types/entities';

const Badge = styled.span<{ $tier: TrustTier; $size: 'sm' | 'md' }>`
  display: inline-flex;
  align-items: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ $size }) => ($size === 'sm' ? '9px' : '11px')};
  padding: ${({ $size }) => ($size === 'sm' ? '2px 6px' : '4px 10px')};
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 600;

  ${({ $tier, theme }) => {
    switch ($tier) {
      case 'gold':
        return `
          background: ${theme.colors.goldGlow};
          border: 1px solid ${theme.colors.goldDim};
          color: ${theme.colors.gold};
        `;
      case 'silver':
        return `
          background: ${theme.colors.steelGlow};
          border: 1px solid ${theme.colors.steel}40;
          color: ${theme.colors.steelBright};
        `;
      case 'bronze':
        return `
          background: rgba(139, 105, 20, 0.15);
          border: 1px solid rgba(139, 105, 20, 0.4);
          color: #b8860b;
        `;
      default:
        return `
          background: ${theme.colors.bgRaised};
          border: 1px solid ${theme.colors.borderMid};
          color: ${theme.colors.textDim};
        `;
    }
  }}
`;

interface TrustBadgeProps {
  tier: TrustTier;
  size?: 'sm' | 'md';
  className?: string;
}

export function TrustBadge({ tier, size = 'md', className }: TrustBadgeProps) {
  return (
    <Badge $tier={tier} $size={size} className={className}>
      {tier}
    </Badge>
  );
}
