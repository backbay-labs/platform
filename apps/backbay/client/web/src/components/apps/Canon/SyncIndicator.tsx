'use client';

// Sync Indicator for Canon
// Shows sync status: idle, pending, syncing, error

import styled, { keyframes } from 'styled-components';

interface SyncIndicatorProps {
  isSyncing: boolean;
  pendingChanges: boolean;
  syncError: string | null;
  lastSyncedAt: string | null;
}

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const Container = styled.div<{ $hasError: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  background: ${({ theme, $hasError }) =>
    $hasError ? theme.colors.crimson + '15' : theme.colors.bgBase + 'cc'};
  border: 1px solid ${({ theme, $hasError }) =>
    $hasError ? theme.colors.crimson + '44' : theme.colors.borderSubtle};
  border-radius: 4px;
  backdrop-filter: blur(4px);
`;

const Dot = styled.div<{ $status: 'idle' | 'pending' | 'syncing' | 'error' }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme, $status }) => {
    switch ($status) {
      case 'syncing':
        return theme.colors.gold;
      case 'pending':
        return theme.colors.gold;
      case 'error':
        return theme.colors.crimson;
      default:
        return theme.colors.steel;
    }
  }};
  opacity: ${({ $status }) => ($status === 'idle' ? 0.5 : 1)};

  ${({ $status }) =>
    $status === 'pending' &&
    `animation: ${pulse} 1.5s ease-in-out infinite;`}

  ${({ $status }) =>
    $status === 'syncing' &&
    `animation: ${spin} 1s linear infinite;
     border-radius: 2px;`}
`;

const SpinnerRing = styled.div`
  width: 10px;
  height: 10px;
  border: 1.5px solid ${({ theme }) => theme.colors.gold}33;
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const Label = styled.span<{ $error?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme, $error }) =>
    $error ? theme.colors.crimson : theme.colors.textMuted};
`;

const Tooltip = styled.div`
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 4px;
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  white-space: nowrap;
  z-index: 1000;

  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const Wrapper = styled.div`
  position: relative;

  &:hover ${Tooltip} {
    display: block;
  }

  ${Tooltip} {
    display: none;
  }
`;

function getStatus(
  isSyncing: boolean,
  pendingChanges: boolean,
  syncError: string | null
): 'idle' | 'pending' | 'syncing' | 'error' {
  if (syncError) return 'error';
  if (isSyncing) return 'syncing';
  if (pendingChanges) return 'pending';
  return 'idle';
}

function getLabel(status: 'idle' | 'pending' | 'syncing' | 'error'): string {
  switch (status) {
    case 'syncing':
      return 'Syncing...';
    case 'pending':
      return 'Unsaved';
    case 'error':
      return 'Sync failed';
    default:
      return 'Saved';
  }
}

function formatLastSynced(lastSyncedAt: string | null): string {
  if (!lastSyncedAt) return 'Never synced';

  const date = new Date(lastSyncedAt);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);

  if (diffSecs < 5) return 'Just now';
  if (diffSecs < 60) return `${diffSecs}s ago`;
  if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m ago`;
  if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h ago`;
  return date.toLocaleDateString();
}

export function SyncIndicator({
  isSyncing,
  pendingChanges,
  syncError,
  lastSyncedAt,
}: SyncIndicatorProps) {
  const status = getStatus(isSyncing, pendingChanges, syncError);
  const label = getLabel(status);

  // Don't show indicator when idle and recently synced
  if (status === 'idle' && !syncError) {
    const timeSinceSync = lastSyncedAt
      ? Date.now() - new Date(lastSyncedAt).getTime()
      : Infinity;

    // Hide after 5 seconds of successful sync
    if (timeSinceSync > 5000) {
      return null;
    }
  }

  return (
    <Wrapper>
      <Container $hasError={status === 'error'}>
        {status === 'syncing' ? (
          <SpinnerRing />
        ) : (
          <Dot $status={status} />
        )}
        <Label $error={status === 'error'}>{label}</Label>
      </Container>

      {(syncError || lastSyncedAt) && (
        <Tooltip>
          {syncError ? (
            <span style={{ color: 'var(--color-error)' }}>{syncError}</span>
          ) : (
            `Last synced: ${formatLastSynced(lastSyncedAt)}`
          )}
        </Tooltip>
      )}
    </Wrapper>
  );
}
