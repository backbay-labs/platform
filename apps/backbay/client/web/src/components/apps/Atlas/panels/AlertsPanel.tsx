'use client';

/**
 * Alerts Panel
 *
 * Configurable watchdogs with auto-actions.
 * Uses expression DSL for flexible alert conditions.
 *
 * Wired to atlasStore for persistence.
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { useFieldEmitters } from '@/providers/FieldBusProvider';
import {
  parseExpression,
  type AlertCondition,
} from '../lib/alerts/expressions';
import {
  useAlerts,
  useAtlasActions,
  type Alert,
  type AlertSeverity,
  type AlertStatus,
} from '@/state/atlasStore';

// =============================================================================
// Styled Components
// =============================================================================

const pulseAnimation = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const ActiveCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
  margin-left: 8px;
`;

const AddButton = styled.button`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  background: ${({ theme }) => theme.colors.gold};
  color: #000;
  border: none;
  border-radius: 3px;
  cursor: pointer;

  &:hover {
    opacity: 0.9;
  }
`;

const ScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px;
`;

const Section = styled.div`
  margin-bottom: 16px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 8px;
`;

const AlertCard = styled.div<{ $status: AlertStatus; $severity: AlertSeverity }>`
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ $status, $severity }) => {
    if ($status === 'triggered') {
      switch ($severity) {
        case 'critical':
          return '#ff6b6b';
        case 'warning':
          return '#f39c12';
        default:
          return '#3498db';
      }
    }
    return '#333';
  }};
  border-radius: 6px;
  margin-bottom: 8px;

  ${({ $status }) =>
    $status === 'triggered' &&
    `
    animation: ${pulseAnimation} 2s ease-in-out infinite;
  `}
`;

const AlertHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
`;

const SeverityBadge = styled.span<{ $severity: AlertSeverity }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 2px;
  background: ${({ $severity }) => {
    switch ($severity) {
      case 'critical':
        return 'rgba(255, 107, 107, 0.2)';
      case 'warning':
        return 'rgba(243, 156, 18, 0.2)';
      default:
        return 'rgba(52, 152, 219, 0.2)';
    }
  }};
  color: ${({ $severity }) => {
    switch ($severity) {
      case 'critical':
        return '#ff6b6b';
      case 'warning':
        return '#f39c12';
      default:
        return '#3498db';
    }
  }};
`;

const AlertActions = styled.div`
  display: flex;
  gap: 4px;
`;

const SmallButton = styled.button`
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  font-weight: 600;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const AlertExpression = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  margin-bottom: 4px;
`;

const AlertMeta = styled.div`
  display: flex;
  justify-content: space-between;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const WatchingRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  margin-bottom: 4px;
`;

const WatchingIndicator = styled.span`
  color: #666;
  margin-right: 8px;
`;

const WatchingExpression = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textBase};
  flex: 1;
`;

const WatchingValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const NewAlertForm = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 6px;
  margin-bottom: 16px;
`;

const FormTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  margin-bottom: 8px;
`;

const InputRow = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
`;

const ExpressionInput = styled.input`
  flex: 1;
  padding: 8px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBright};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const SeveritySelect = styled.select`
  padding: 8px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBright};
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const FormError = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: #ff6b6b;
  margin-bottom: 8px;
`;

const FormButtons = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
`;

const FormButton = styled.button<{ $primary?: boolean }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  background: ${({ $primary, theme }) => ($primary ? theme.colors.gold : 'transparent')};
  color: ${({ $primary, theme }) => ($primary ? '#000' : theme.colors.textBase)};
  border: 1px solid ${({ $primary, theme }) =>
    $primary ? theme.colors.gold : theme.colors.borderMid};
  border-radius: 4px;
  cursor: pointer;

  &:hover {
    opacity: 0.9;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 24px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-style: italic;
`;

// =============================================================================
// Demo Data (used to seed initial state)
// =============================================================================

const DEMO_ALERTS_SEED: Array<Omit<Alert, "id" | "createdAt" | "status">> = [
  {
    expression: 'BTC.volatility_1h > 4',
    severity: 'warning',
    lastValue: 4.7,
    lastTriggered: Date.now() - 60000,
  },
  {
    expression: 'PIPELINE("ETH Arb").runway < 2',
    severity: 'critical',
    lastValue: 1.4,
    lastTriggered: Date.now() - 120000,
  },
  {
    expression: 'ETH.price > 3500',
    severity: 'info',
    lastValue: 3218,
  },
  {
    expression: 'CORR(BTC, ETH) < 0.70',
    severity: 'warning',
    lastValue: 0.82,
  },
  {
    expression: 'AGT_SENT.cost > 20',
    severity: 'info',
    lastValue: 12,
  },
];

// =============================================================================
// Component
// =============================================================================

export function AlertsPanel() {
  const alerts = useAlerts();
  const {
    addAlert,
    snoozeAlert: snoozeAlertAction,
    dismissAlert: dismissAlertAction,
    removeAlert,
    triggerAlert,
  } = useAtlasActions();

  const [showNewForm, setShowNewForm] = useState(false);
  const [newExpression, setNewExpression] = useState('');
  const [newSeverity, setNewSeverity] = useState<AlertSeverity>('info');
  const [parseError, setParseError] = useState<string | null>(null);

  const { emitBurst } = useFieldEmitters();

  // Seed demo alerts if none exist
  useEffect(() => {
    if (alerts.length === 0) {
      DEMO_ALERTS_SEED.forEach((alert) => {
        addAlert(alert);
      });
    }
  }, [alerts.length, addAlert]);

  // Separate triggered vs watching
  const triggeredAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'triggered'),
    [alerts]
  );
  const watchingAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'active'),
    [alerts]
  );

  // Handle expression change
  const handleExpressionChange = useCallback((value: string) => {
    setNewExpression(value);
    if (value.trim()) {
      const result = parseExpression(value);
      setParseError(result.success ? null : result.error || 'Invalid expression');
    } else {
      setParseError(null);
    }
  }, []);

  // Create new alert
  const handleCreateAlert = useCallback(() => {
    if (!newExpression.trim() || parseError) return;

    const result = parseExpression(newExpression);
    if (!result.success) return;

    addAlert({
      expression: newExpression,
      severity: newSeverity,
    });

    setNewExpression('');
    setNewSeverity('info');
    setShowNewForm(false);
    emitBurst(window.innerWidth / 2, window.innerHeight / 2, 0.3);
  }, [newExpression, newSeverity, parseError, emitBurst, addAlert]);

  // Alert actions (wrapped for consistent naming)
  const dismissAlert = useCallback((id: string) => {
    dismissAlertAction(id);
  }, [dismissAlertAction]);

  const snoozeAlert = useCallback((id: string, hours: number) => {
    snoozeAlertAction(id, hours * 3600000);
  }, [snoozeAlertAction]);

  const deleteAlert = useCallback((id: string) => {
    removeAlert(id);
  }, [removeAlert]);

  // Format time ago
  const formatTimeAgo = useCallback((timestamp?: number): string => {
    if (!timestamp) return '';
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }, []);

  return (
    <Container>
      <Header>
        <div>
          <Title>Alerts</Title>
          <ActiveCount>Active: {watchingAlerts.length}</ActiveCount>
        </div>
        <AddButton onClick={() => setShowNewForm(!showNewForm)}>
          {showNewForm ? 'Cancel' : '+ New'}
        </AddButton>
      </Header>

      <ScrollArea>
        {/* New Alert Form */}
        {showNewForm && (
          <NewAlertForm>
            <FormTitle>Create New Alert</FormTitle>
            <InputRow>
              <ExpressionInput
                value={newExpression}
                onChange={(e) => handleExpressionChange(e.target.value)}
                placeholder="ETH.price > 3500, CORR(BTC, ETH) < 0.7, ..."
              />
              <SeveritySelect
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as AlertSeverity)}
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </SeveritySelect>
            </InputRow>
            {parseError && <FormError>{parseError}</FormError>}
            <FormButtons>
              <FormButton onClick={() => setShowNewForm(false)}>Cancel</FormButton>
              <FormButton
                $primary
                onClick={handleCreateAlert}
                disabled={!newExpression.trim() || !!parseError}
              >
                Create
              </FormButton>
            </FormButtons>
          </NewAlertForm>
        )}

        {/* Triggered Alerts */}
        {triggeredAlerts.length > 0 && (
          <Section>
            <SectionTitle>Triggered ({triggeredAlerts.length})</SectionTitle>
            {triggeredAlerts.map((alert) => (
              <AlertCard
                key={alert.id}
                $status={alert.status}
                $severity={alert.severity}
              >
                <AlertHeader>
                  <SeverityBadge $severity={alert.severity}>
                    ⚠ {alert.severity}
                  </SeverityBadge>
                  <AlertActions>
                    <SmallButton onClick={() => dismissAlert(alert.id)}>
                      Dismiss
                    </SmallButton>
                    <SmallButton onClick={() => snoozeAlert(alert.id, 1)}>
                      Snooze 1H
                    </SmallButton>
                  </AlertActions>
                </AlertHeader>
                <AlertExpression>{alert.expression}</AlertExpression>
                <AlertMeta>
                  <span>
                    Value: {alert.lastValue !== undefined ? alert.lastValue : '—'}
                  </span>
                  <span>Triggered: {formatTimeAgo(alert.lastTriggered)}</span>
                </AlertMeta>
              </AlertCard>
            ))}
          </Section>
        )}

        {/* Watching Alerts */}
        <Section>
          <SectionTitle>Watching ({watchingAlerts.length})</SectionTitle>
          {watchingAlerts.length > 0 ? (
            watchingAlerts.map((alert) => (
              <WatchingRow key={alert.id}>
                <WatchingIndicator>○</WatchingIndicator>
                <WatchingExpression>{alert.expression}</WatchingExpression>
                <WatchingValue>
                  last: {alert.lastValue !== undefined ? alert.lastValue : '—'}
                </WatchingValue>
                <SmallButton
                  onClick={() => deleteAlert(alert.id)}
                  style={{ marginLeft: '8px' }}
                >
                  ×
                </SmallButton>
              </WatchingRow>
            ))
          ) : (
            <EmptyState>
              No alerts configured.
              <br />
              Click + New to create one.
            </EmptyState>
          )}
        </Section>
      </ScrollArea>
    </Container>
  );
}
