'use client';

import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
`;

const Header = styled.div`
  padding: 20px 24px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const HeaderLeft = styled.div``;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const Subtitle = styled.p`
  font-size: 14px;
  color: var(--text-dim);
`;

const StatusBadge = styled.div<{ $status: 'active' | 'paused' }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: ${({ $status }) => $status === 'active' ? 'rgba(74, 222, 128, 0.1)' : 'rgba(251, 191, 36, 0.1)'};
  border: 1px solid ${({ $status }) => $status === 'active' ? 'var(--status-healthy)' : 'var(--status-warning)'};
  border-radius: 4px;
`;

const StatusDot = styled.div<{ $status: 'active' | 'paused' }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $status }) => $status === 'active' ? 'var(--status-healthy)' : 'var(--status-warning)'};
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
`;

const StatusText = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-bright);
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const MainPanel = styled.main`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
`;

const AlertPanel = styled.aside`
  width: 340px;
  background: var(--bg-surface);
  border-left: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
`;

const SectionTitle = styled.h3`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  margin-bottom: 16px;
`;

const GuardrailGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  margin-bottom: 32px;
`;

const GuardrailCard = styled(motion.div)<{ $status: 'healthy' | 'warning' | 'critical' }>`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 16px;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: ${({ $status }) =>
      $status === 'healthy' ? 'var(--status-healthy)' :
      $status === 'warning' ? 'var(--status-warning)' :
      'var(--status-critical)'
    };
    border-radius: 4px 4px 0 0;
  }
`;

const GuardrailHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
`;

const GuardrailIcon = styled.span`
  font-size: 24px;
`;

const GuardrailStatus = styled.div<{ $status: 'healthy' | 'warning' | 'critical' }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ $status }) =>
    $status === 'healthy' ? 'var(--status-healthy)' :
    $status === 'warning' ? 'var(--status-warning)' :
    'var(--status-critical)'
  };
`;

const GuardrailTitle = styled.div`
  font-size: 14px;
  font-weight: 500;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const GuardrailDescription = styled.div`
  font-size: 12px;
  color: var(--text-dim);
  line-height: 1.4;
`;

const GuardrailMeta = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
`;

const MetaItem = styled.div`
  text-align: center;
`;

const MetaValue = styled.div`
  font-family: var(--font-mono);
  font-size: 16px;
  font-weight: 500;
  color: var(--accent);
`;

const MetaLabel = styled.div`
  font-size: 10px;
  color: var(--text-muted);
  text-transform: uppercase;
`;

const AlertHeader = styled.div`
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-subtle);
`;

const AlertList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
`;

const AlertItem = styled(motion.div)<{ $severity: 'info' | 'warning' | 'critical' }>`
  padding: 12px;
  background: var(--bg-raised);
  border: 1px solid ${({ $severity }) =>
    $severity === 'critical' ? 'var(--status-critical)' :
    $severity === 'warning' ? 'var(--status-warning)' :
    'var(--border-subtle)'
  };
  border-radius: 4px;
  margin-bottom: 8px;
`;

const AlertTime = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-muted);
  margin-bottom: 4px;
`;

const AlertText = styled.div`
  font-size: 13px;
  color: var(--text-base);
  margin-bottom: 8px;
`;

const AlertAction = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  color: var(--accent);
`;

const GUARDRAILS = [
  { id: 1, icon: '💊', title: 'Contraindication Check', description: 'Validates medication orders against known allergies and interactions', status: 'healthy' as const, blocked: 3, passed: 847 },
  { id: 2, icon: '✋', title: 'Consent Gate', description: 'Requires explicit consent before high-risk procedures', status: 'healthy' as const, blocked: 1, passed: 156 },
  { id: 3, icon: '📊', title: 'Model Drift Monitor', description: 'Detects statistical drift in AI recommendations', status: 'warning' as const, blocked: 0, passed: 2341 },
  { id: 4, icon: '🔐', title: 'Access Control', description: 'Enforces RBAC policies on patient data access', status: 'healthy' as const, blocked: 12, passed: 4521 },
  { id: 5, icon: '⚡', title: 'Rate Limiter', description: 'Prevents system overload from bulk operations', status: 'healthy' as const, blocked: 45, passed: 12847 },
  { id: 6, icon: '🚨', title: 'Critical Value Alert', description: 'Immediate escalation for dangerous lab results', status: 'critical' as const, blocked: 2, passed: 89 },
];

const ALERTS = [
  { id: 1, time: '2 min ago', text: 'Critical lab value detected for P-4821: Troponin > 0.4', action: 'Escalated to cardiology', severity: 'critical' as const },
  { id: 2, time: '8 min ago', text: 'Model drift warning: Care Plan recommendations showing 12% deviation', action: 'Flagged for review', severity: 'warning' as const },
  { id: 3, time: '15 min ago', text: 'Contraindication blocked: Penicillin order for allergic patient', action: 'Order cancelled', severity: 'warning' as const },
  { id: 4, time: '23 min ago', text: 'Consent required for invasive procedure on P-4818', action: 'Awaiting signature', severity: 'info' as const },
  { id: 5, time: '31 min ago', text: 'Unauthorized PHI access attempt blocked', action: 'Logged and reported', severity: 'critical' as const },
];

interface SentinelProps {
  windowId: string;
  templateId?: string;
}

export function Sentinel({ windowId, templateId }: SentinelProps) {
  return (
    <Container>
      <Header>
        <HeaderLeft>
          <Title>Sentinel</Title>
          <Subtitle>Safety as enforcement, not advice</Subtitle>
        </HeaderLeft>
        <StatusBadge $status="active">
          <StatusDot $status="active" />
          <StatusText>All Systems Active</StatusText>
        </StatusBadge>
      </Header>

      <Content>
        <MainPanel>
          <SectionTitle>Active Guardrails</SectionTitle>
          <GuardrailGrid>
            {GUARDRAILS.map((guardrail, index) => (
              <GuardrailCard
                key={guardrail.id}
                $status={guardrail.status}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <GuardrailHeader>
                  <GuardrailIcon>{guardrail.icon}</GuardrailIcon>
                  <GuardrailStatus $status={guardrail.status} />
                </GuardrailHeader>
                <GuardrailTitle>{guardrail.title}</GuardrailTitle>
                <GuardrailDescription>{guardrail.description}</GuardrailDescription>
                <GuardrailMeta>
                  <MetaItem>
                    <MetaValue>{guardrail.blocked}</MetaValue>
                    <MetaLabel>Blocked</MetaLabel>
                  </MetaItem>
                  <MetaItem>
                    <MetaValue>{guardrail.passed.toLocaleString()}</MetaValue>
                    <MetaLabel>Passed</MetaLabel>
                  </MetaItem>
                </GuardrailMeta>
              </GuardrailCard>
            ))}
          </GuardrailGrid>
        </MainPanel>

        <AlertPanel>
          <AlertHeader>
            <SectionTitle style={{ marginBottom: 0 }}>Recent Alerts</SectionTitle>
          </AlertHeader>
          <AlertList>
            {ALERTS.map((alert, index) => (
              <AlertItem
                key={alert.id}
                $severity={alert.severity}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <AlertTime>{alert.time}</AlertTime>
                <AlertText>{alert.text}</AlertText>
                <AlertAction>
                  → {alert.action}
                </AlertAction>
              </AlertItem>
            ))}
          </AlertList>
        </AlertPanel>
      </Content>
    </Container>
  );
}
