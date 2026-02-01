'use client';

import styled from 'styled-components';
import type { EventSeverity } from '@/types/events';

const Badge = styled.span<{ $severity: EventSeverity }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 600;

  ${({ $severity, theme }) => {
    switch ($severity) {
      case 'critical':
        return `
          background: rgba(170, 51, 51, 0.2);
          border: 1px solid rgba(170, 51, 51, 0.5);
          color: #ff6b6b;
        `;
      case 'warn':
        return `
          background: rgba(201, 162, 39, 0.15);
          border: 1px solid rgba(201, 162, 39, 0.4);
          color: #c9a227;
        `;
      case 'info':
      default:
        return `
          background: ${theme.colors.bgRaised};
          border: 1px solid ${theme.colors.borderMid};
          color: ${theme.colors.textDim};
        `;
    }
  }}
`;

const Dot = styled.span<{ $severity: EventSeverity }>`
  width: 5px;
  height: 5px;
  border-radius: 50%;

  ${({ $severity }) => {
    switch ($severity) {
      case 'critical':
        return 'background: #ff6b6b;';
      case 'warn':
        return 'background: #c9a227;';
      default:
        return 'background: currentColor;';
    }
  }}
`;

interface SeverityBadgeProps {
  severity: EventSeverity;
  showLabel?: boolean;
  className?: string;
}

export function SeverityBadge({ severity, showLabel = true, className }: SeverityBadgeProps) {
  return (
    <Badge $severity={severity} className={className}>
      <Dot $severity={severity} />
      {showLabel && severity}
    </Badge>
  );
}
