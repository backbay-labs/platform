'use client';

import styled, { keyframes } from 'styled-components';
import type { NodeStatus } from '@/types/entities';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
`;

const Dot = styled.span<{ $status: NodeStatus }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;

  ${({ $status, theme }) => {
    switch ($status) {
      case 'online':
        return `
          background: #2ecc71;
          box-shadow: 0 0 6px #2ecc7180;
        `;
      case 'offline':
        return `
          background: ${theme.colors.textMuted};
          opacity: 0.6;
        `;
      case 'degraded':
        return `
          background: #f39c12;
          box-shadow: 0 0 6px #f39c1280;
          animation: ${pulse} 1.5s ease-in-out infinite;
        `;
      default:
        return `
          background: ${theme.colors.textMuted};
        `;
    }
  }}
`;

const Label = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const Container = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

interface StatusIndicatorProps {
  status: NodeStatus;
  showLabel?: boolean;
  className?: string;
}

export function StatusIndicator({ status, showLabel = false, className }: StatusIndicatorProps) {
  return (
    <Container className={className}>
      <Dot $status={status} />
      {showLabel && <Label>{status}</Label>}
    </Container>
  );
}
