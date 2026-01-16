'use client';

import styled from 'styled-components';
import { OperatorSigil, type OperatorStatus } from './OperatorSigil';

// =============================================================================
// Styled Components
// =============================================================================

const HeaderContainer = styled.div`
  padding: 24px 28px;
  display: flex;
  align-items: center;
  gap: 18px;
  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgVoid},
    ${({ theme }) => theme.colors.bgBase}
  );
  position: relative;

  /* Engraved divider line - starts after badge area */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 90px; /* Offset to start after badge */
    right: 20px;
    height: 1px;
    background: linear-gradient(
      90deg,
      ${({ theme }) => theme.colors.borderMid}40,
      ${({ theme }) => theme.colors.borderMid},
      ${({ theme }) => theme.colors.borderMid}40
    );
  }
`;

const BadgeContainer = styled.div`
  color: ${({ theme }) => theme.colors.gold};
  flex-shrink: 0;
`;

const TextBlock = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
`;

const OperatorName = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const ClearanceRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 6px;
`;

const ClearanceLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ClearanceValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const MetadataLine = styled.span<{ $status?: OperatorStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ $status, theme }) =>
    $status === 'ALERT'
      ? '#b84040'
      : $status === 'DEGRADED'
        ? theme.colors.goldDim
        : theme.colors.textMuted};
  margin-top: 2px;
`;

// =============================================================================
// Helpers
// =============================================================================

function formatLevel(level: number): string {
  const numerals: Record<number, string> = {
    1: 'I',
    2: 'II',
    3: 'III',
    4: 'IV',
    5: 'V',
  };
  return `LEVEL ${numerals[level] || level}`;
}

// =============================================================================
// Types
// =============================================================================

export interface OperatorHeaderProps {
  /** Clearance level (3, 4, 5...) */
  clearanceLevel: number;
  /** System status */
  status?: OperatorStatus;
  /** Session identifier (e.g., "XIX-XXVI") */
  sessionId?: string;
  /** Enable animations */
  animate?: boolean;
}

// =============================================================================
// Component
// =============================================================================

export function OperatorHeader({
  clearanceLevel,
  status = 'NOMINAL',
  sessionId,
  animate = true,
}: OperatorHeaderProps) {
  // Determine metadata line content
  let metadataText: string;
  if (status && status !== 'NOMINAL') {
    metadataText = `STATUS: ${status}`;
  } else if (sessionId) {
    metadataText = `SESSION: ${sessionId}`;
  } else {
    metadataText = 'STATUS: NOMINAL';
  }

  return (
    <HeaderContainer>
      <BadgeContainer>
        <OperatorSigil
          level={clearanceLevel}
          status={status}
          animate={animate}
          size={64}
        />
      </BadgeContainer>

      <TextBlock>
        <OperatorName>Operator</OperatorName>
        <ClearanceRow>
          <ClearanceLabel>Clearance</ClearanceLabel>
          <ClearanceValue>{formatLevel(clearanceLevel)}</ClearanceValue>
        </ClearanceRow>
        <MetadataLine $status={status}>{metadataText}</MetadataLine>
      </TextBlock>
    </HeaderContainer>
  );
}
