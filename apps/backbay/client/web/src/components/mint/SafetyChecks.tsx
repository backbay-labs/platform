'use client';

import styled, { keyframes } from 'styled-components';
import type { SafetyCheck, SafetyCheckStatus } from './types';
import { SAFETY_CHECK_CONFIG } from './types';

interface SafetyChecksProps {
  checks: SafetyCheck[];
  isScanning?: boolean;
}

const Container = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textBase};
`;

const OverallStatus = styled.div<{ $status: 'passed' | 'warning' | 'failed' | 'pending' }>`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ $status }) => {
    switch ($status) {
      case 'passed': return '#27ae60';
      case 'warning': return '#d4a84b';
      case 'failed': return '#ef4444';
      case 'pending': return '#888888';
    }
  }};
`;

const ChecksList = styled.div`
  display: flex;
  flex-direction: column;
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const CheckItem = styled.div<{ $status: SafetyCheckStatus }>`
  display: flex;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const CheckIcon = styled.div<{ $status: SafetyCheckStatus }>`
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  margin-right: 12px;
  font-size: 14px;
  background: ${({ $status }) => {
    switch ($status) {
      case 'passed': return '#27ae6022';
      case 'warning': return '#d4a84b22';
      case 'failed': return '#ef444422';
      case 'pending': return '#88888822';
    }
  }};
`;

const Spinner = styled.div`
  width: 16px;
  height: 16px;
  border: 2px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const CheckInfo = styled.div`
  flex: 1;
`;

const CheckName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const CheckDetails = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 2px;
`;

const StatusBadge = styled.div<{ $status: SafetyCheckStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 4px 8px;
  border-radius: 4px;
  background: ${({ $status }) => {
    switch ($status) {
      case 'passed': return '#27ae6022';
      case 'warning': return '#d4a84b22';
      case 'failed': return '#ef444422';
      case 'pending': return '#88888822';
    }
  }};
  color: ${({ $status }) => {
    switch ($status) {
      case 'passed': return '#27ae60';
      case 'warning': return '#d4a84b';
      case 'failed': return '#ef4444';
      case 'pending': return '#888888';
    }
  }};
`;

function getStatusIcon(status: SafetyCheckStatus): string {
  switch (status) {
    case 'passed': return '✓';
    case 'warning': return '⚠';
    case 'failed': return '✗';
    case 'pending': return '…';
  }
}

function getOverallStatus(checks: SafetyCheck[]): 'passed' | 'warning' | 'failed' | 'pending' {
  if (checks.some(c => c.status === 'pending')) return 'pending';
  if (checks.some(c => c.status === 'failed')) return 'failed';
  if (checks.some(c => c.status === 'warning')) return 'warning';
  return 'passed';
}

export function SafetyChecks({ checks, isScanning = false }: SafetyChecksProps) {
  const overall = isScanning ? 'pending' : getOverallStatus(checks);

  return (
    <Container>
      <Header>
        <Title>Safety Checks</Title>
        <OverallStatus $status={overall}>
          {isScanning ? (
            <>
              <Spinner /> Scanning...
            </>
          ) : (
            <>
              {getStatusIcon(overall)} {overall === 'passed' ? 'All Passed' : overall === 'warning' ? 'Warnings' : overall === 'failed' ? 'Issues Found' : 'Pending'}
            </>
          )}
        </OverallStatus>
      </Header>

      <ChecksList>
        {checks.map((check) => {
          const config = SAFETY_CHECK_CONFIG[check.check];
          return (
            <CheckItem key={check.check} $status={check.status}>
              <CheckIcon $status={check.status}>
                {check.status === 'pending' ? <Spinner /> : config.icon}
              </CheckIcon>
              <CheckInfo>
                <CheckName>{config.label}</CheckName>
                {check.details && <CheckDetails>{check.details}</CheckDetails>}
              </CheckInfo>
              <StatusBadge $status={check.status}>
                {check.status}
              </StatusBadge>
            </CheckItem>
          );
        })}
      </ChecksList>
    </Container>
  );
}
