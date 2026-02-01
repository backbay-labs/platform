'use client';

import styled from 'styled-components';

const Card = styled.div<{ $variant?: 'default' | 'highlight' }>`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme, $variant }) =>
    $variant === 'highlight' ? theme.colors.goldDim : theme.colors.borderSubtle};
  border-radius: 2px;
`;

const Label = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ValueRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 8px;
`;

const Value = styled.div<{ $size?: 'sm' | 'md' | 'lg' }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};

  ${({ $size, theme }) => {
    switch ($size) {
      case 'sm':
        return `font-size: ${theme.fontSizes.lg};`;
      case 'lg':
        return `font-size: ${theme.fontSizes['2xl']};`;
      default:
        return `font-size: ${theme.fontSizes.xl};`;
    }
  }}
`;

const Unit = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
`;

const TrendContainer = styled.div<{ $direction: 'up' | 'down' }>`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ $direction }) =>
    $direction === 'up' ? '#2ecc71' : '#e74c3c'};
`;

const TrendArrow = styled.span<{ $direction: 'up' | 'down' }>`
  font-size: 10px;
`;

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  trend?: { value: number; direction: 'up' | 'down' };
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'highlight';
  className?: string;
}

export function StatCard({
  label,
  value,
  unit,
  trend,
  size = 'md',
  variant = 'default',
  className,
}: StatCardProps) {
  return (
    <Card $variant={variant} className={className}>
      <Label>{label}</Label>
      <ValueRow>
        <Value $size={size}>{value}</Value>
        {unit && <Unit>{unit}</Unit>}
      </ValueRow>
      {trend && (
        <TrendContainer $direction={trend.direction}>
          <TrendArrow $direction={trend.direction}>
            {trend.direction === 'up' ? '▲' : '▼'}
          </TrendArrow>
          {trend.value}%
        </TrendContainer>
      )}
    </Card>
  );
}
