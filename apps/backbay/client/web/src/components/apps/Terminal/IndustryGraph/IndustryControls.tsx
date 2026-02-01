'use client';

/**
 * IndustryControls
 *
 * Control panel for managing industry state (start/stop/restart/deploy).
 */

import { useCallback, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useIndustryStore, useIsExecutingAction } from '@/state/industryStore';
import type { Industry, IndustryStatus, IndustryAction } from '@/lib/api/industry';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgSurface}ee;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  min-width: 240px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const StatusBadge = styled.div<{ $status: IndustryStatus }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ $status }) => {
    switch ($status) {
      case 'active':
        return '#00ff88';
      case 'deploying':
        return '#ffaa00';
      case 'idle':
        return '#4a6fa5';
      case 'stopped':
        return '#666666';
      case 'error':
        return '#ff4444';
      default:
        return '#666666';
    }
  }};
  box-shadow: 0 0 8px ${({ $status }) => {
    switch ($status) {
      case 'active':
        return '#00ff8866';
      case 'deploying':
        return '#ffaa0066';
      case 'error':
        return '#ff444466';
      default:
        return 'transparent';
    }
  }};
  ${({ $status }) =>
    $status === 'deploying' &&
    css`
      animation: ${pulse} 1s ease-in-out infinite;
    `}
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.5; transform: scale(0.9); }
  50% { opacity: 1; transform: scale(1.1); }
`;

const Title = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
  flex: 1;
`;

const TypeLabel = styled.span`
  font-size: 10px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textDim};
  background: ${({ theme }) => theme.colors.bgRaised};
  padding: 2px 6px;
  border-radius: 4px;
`;

const Description = styled.div`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  line-height: 1.4;
`;

const Divider = styled.hr`
  border: none;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin: 4px 0;
`;

const MetricsRow = styled.div`
  display: flex;
  gap: 16px;
`;

const Metric = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const MetricLabel = styled.span`
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const MetricValue = styled.span`
  font-size: 13px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
  font-family: ${({ theme }) => theme.fonts.mono};
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const ActionButton = styled.button<{ $variant?: 'primary' | 'danger' | 'default' }>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return theme.colors.gold;
      case 'danger':
        return theme.colors.crimson || '#c44';
      default:
        return theme.colors.borderSubtle;
    }
  }};
  border-radius: 6px;
  background: ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return `${theme.colors.gold}15`;
      case 'danger':
        return `${theme.colors.crimson || '#c44'}15`;
      default:
        return 'transparent';
    }
  }};
  color: ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return theme.colors.gold;
      case 'danger':
        return theme.colors.crimson || '#c44';
      default:
        return theme.colors.textDim;
    }
  }};
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    background: ${({ $variant, theme }) => {
      switch ($variant) {
        case 'primary':
          return `${theme.colors.gold}25`;
        case 'danger':
          return `${theme.colors.crimson || '#c44'}25`;
        default:
          return theme.colors.bgRaised;
      }
    }};
    border-color: ${({ $variant, theme }) => {
      switch ($variant) {
        case 'primary':
          return theme.colors.gold;
        case 'danger':
          return theme.colors.crimson || '#c44';
        default:
          return theme.colors.borderMid;
      }
    }};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const Spinner = styled.div`
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-top-color: transparent;
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const ConfirmOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: ${({ theme }) => theme.colors.bgVoid}ee;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border-radius: 8px;
  z-index: 10;
`;

const ConfirmText = styled.div`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBase};
  text-align: center;
  max-width: 180px;
`;

const ConfirmButtons = styled.div`
  display: flex;
  gap: 8px;
`;

// -----------------------------------------------------------------------------
// Icons
// -----------------------------------------------------------------------------

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <polygon points="5,3 19,12 5,21" />
  </svg>
);

const StopIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="6" width="12" height="12" rx="1" />
  </svg>
);

const RestartIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M1 4v6h6" />
    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
  </svg>
);

const DeployIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="16 16 12 12 8 16" />
    <line x1="12" y1="12" x2="12" y2="21" />
    <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
  </svg>
);

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export interface IndustryControlsProps {
  industry: Industry;
  onClose?: () => void;
}

export function IndustryControls({ industry, onClose }: IndustryControlsProps) {
  const { executeAction, deleteIndustry } = useIndustryStore();
  const isExecuting = useIsExecutingAction(industry.id);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleAction = useCallback(
    async (action: IndustryAction) => {
      await executeAction(industry.id, action);
    },
    [executeAction, industry.id]
  );

  const handleDeleteClick = useCallback(() => {
    setShowDeleteConfirm(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    await deleteIndustry(industry.id);
    setShowDeleteConfirm(false);
    onClose?.();
  }, [deleteIndustry, industry.id, onClose]);

  const handleDeleteCancel = useCallback(() => {
    setShowDeleteConfirm(false);
  }, []);

  // Format uptime
  const formatUptime = (seconds?: number) => {
    if (!seconds) return '-';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  // Determine available actions based on status
  const canStart = industry.status === 'stopped' || industry.status === 'error';
  const canStop = industry.status === 'active' || industry.status === 'deploying';
  const canRestart = industry.status === 'active';
  const canDeploy = industry.status !== 'deploying';

  return (
    <Container>
      {showDeleteConfirm && (
        <ConfirmOverlay>
          <ConfirmText>
            Delete "{industry.name}"? This action cannot be undone.
          </ConfirmText>
          <ConfirmButtons>
            <ActionButton onClick={handleDeleteCancel}>
              Cancel
            </ActionButton>
            <ActionButton $variant="danger" onClick={handleDeleteConfirm}>
              Delete
            </ActionButton>
          </ConfirmButtons>
        </ConfirmOverlay>
      )}

      <Header>
        <StatusBadge $status={industry.status} />
        <Title>{industry.name}</Title>
        <TypeLabel>{industry.type}</TypeLabel>
      </Header>

      {industry.description && <Description>{industry.description}</Description>}

      <Divider />

      <MetricsRow>
        <Metric>
          <MetricLabel>Status</MetricLabel>
          <MetricValue>{industry.status}</MetricValue>
        </Metric>
        <Metric>
          <MetricLabel>Uptime</MetricLabel>
          <MetricValue>{formatUptime(industry.uptime)}</MetricValue>
        </Metric>
        <Metric>
          <MetricLabel>Requests</MetricLabel>
          <MetricValue>{industry.requestCount?.toLocaleString() || '-'}</MetricValue>
        </Metric>
        <Metric>
          <MetricLabel>Errors</MetricLabel>
          <MetricValue style={{ color: (industry.errorCount || 0) > 0 ? '#ff6b6b' : undefined }}>
            {industry.errorCount || 0}
          </MetricValue>
        </Metric>
      </MetricsRow>

      <Divider />

      <ButtonRow>
        {canStart && (
          <ActionButton
            $variant="primary"
            onClick={() => handleAction('start')}
            disabled={isExecuting}
          >
            {isExecuting ? <Spinner /> : <PlayIcon />}
            Start
          </ActionButton>
        )}
        {canStop && (
          <ActionButton $variant="danger" onClick={() => handleAction('stop')} disabled={isExecuting}>
            {isExecuting ? <Spinner /> : <StopIcon />}
            Stop
          </ActionButton>
        )}
        {canRestart && (
          <ActionButton onClick={() => handleAction('restart')} disabled={isExecuting}>
            {isExecuting ? <Spinner /> : <RestartIcon />}
            Restart
          </ActionButton>
        )}
        {canDeploy && (
          <ActionButton onClick={() => handleAction('deploy')} disabled={isExecuting}>
            {isExecuting ? <Spinner /> : <DeployIcon />}
            Deploy
          </ActionButton>
        )}
        <ActionButton $variant="danger" onClick={handleDeleteClick} disabled={isExecuting}>
          Delete
        </ActionButton>
      </ButtonRow>
    </Container>
  );
}
