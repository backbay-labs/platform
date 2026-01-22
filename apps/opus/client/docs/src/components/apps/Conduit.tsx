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

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  padding: 8px 16px;
  border-radius: 4px;
  border: 1px solid ${({ $primary }) => ($primary ? 'var(--accent)' : 'var(--border-mid)')};
  background: ${({ $primary }) => ($primary ? 'var(--accent-glow)' : 'transparent')};
  color: ${({ $primary }) => ($primary ? 'var(--accent)' : 'var(--text-dim)')};
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: var(--bg-raised);
    color: var(--text-bright);
  }
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const Main = styled.main`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
`;

const SidePanel = styled.aside`
  width: 320px;
  background: var(--bg-surface);
  border-left: 1px solid var(--border-subtle);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const SectionTitle = styled.h3`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  margin-bottom: 12px;
`;

const ConnectorGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(220px, 1fr));
  gap: 16px;
`;

const ConnectorCard = styled(motion.div)<{ $status: 'connected' | 'syncing' | 'attention' }>`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 16px;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    border-radius: 4px 4px 0 0;
    background: ${({ $status }) =>
      $status === 'connected' ? 'var(--status-healthy)' :
      $status === 'syncing' ? 'var(--status-processing)' :
      'var(--status-warning)'
    };
  }
`;

const ConnectorHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const ConnectorIcon = styled.div`
  font-size: 24px;
`;

const StatusBadge = styled.span<{ $status: 'connected' | 'syncing' | 'attention' }>`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  padding: 4px 8px;
  border-radius: 999px;
  background: ${({ $status }) =>
    $status === 'connected' ? 'rgba(74, 222, 128, 0.15)' :
    $status === 'syncing' ? 'rgba(91, 164, 212, 0.18)' :
    'rgba(251, 191, 36, 0.15)'
  };
  color: ${({ $status }) =>
    $status === 'connected' ? 'var(--status-healthy)' :
    $status === 'syncing' ? 'var(--accent)' :
    'var(--status-warning)'
  };
`;

const ConnectorTitle = styled.div`
  font-size: 14px;
  font-weight: 500;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const ConnectorDescription = styled.div`
  font-size: 12px;
  color: var(--text-dim);
  line-height: 1.5;
`;

const ConnectorMeta = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
`;

const MetaItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const MetaLabel = styled.span`
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
`;

const MetaValue = styled.span`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-bright);
`;

const MappingList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const MappingItem = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 10px 12px;
`;

const MappingText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const MappingTitle = styled.div`
  font-size: 12px;
  color: var(--text-bright);
`;

const MappingSubtitle = styled.div`
  font-size: 10px;
  color: var(--text-muted);
`;

const MappingStatus = styled.span`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--status-healthy);
  text-transform: uppercase;
`;

const VaultCard = styled.div`
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const VaultTitle = styled.div`
  font-size: 13px;
  color: var(--text-bright);
`;

const VaultMeta = styled.div`
  font-size: 11px;
  color: var(--text-dim);
`;

const CONNECTORS = [
  {
    id: 'fhir-relay',
    name: 'FHIR Relay',
    description: 'Bidirectional clinical data sync across systems.',
    status: 'connected' as const,
    icon: '🧬',
    lastSync: '2 min ago',
    volume: '18k msgs/day',
  },
  {
    id: 'labs',
    name: 'Lab Connector Pack',
    description: 'Inbound lab results with validation and flagging.',
    status: 'syncing' as const,
    icon: '🧪',
    lastSync: 'Syncing',
    volume: '2.1k reports',
  },
  {
    id: 'telehealth',
    name: 'Telehealth Adapter',
    description: 'Session scheduling + visit summaries.',
    status: 'connected' as const,
    icon: '📹',
    lastSync: '12 min ago',
    volume: '340 visits',
  },
  {
    id: 'pharmacy',
    name: 'Pharmacy Router',
    description: 'eRx routing with formulary checks.',
    status: 'attention' as const,
    icon: '💊',
    lastSync: '1 hr ago',
    volume: '98 orders',
  },
];

const MAPPINGS = [
  {
    title: 'Patient',
    subtitle: 'FHIR Patient → Opus Person',
  },
  {
    title: 'Encounter',
    subtitle: 'FHIR Encounter → Visit Session',
  },
  {
    title: 'Observation',
    subtitle: 'FHIR Observation → Clinical Signal',
  },
];

interface ConduitProps {
  windowId: string;
  templateId?: string;
}

export function Conduit({ windowId, templateId }: ConduitProps) {
  return (
    <Container>
      <Header>
        <HeaderLeft>
          <Title>Conduit</Title>
          <Subtitle>Interoperability, integrations, and validation</Subtitle>
        </HeaderLeft>
        <HeaderActions>
          <ActionButton>Run Mapping</ActionButton>
          <ActionButton $primary>Add Integration</ActionButton>
        </HeaderActions>
      </Header>

      <Content>
        <Main>
          <SectionTitle>Active Connectors</SectionTitle>
          <ConnectorGrid>
            {CONNECTORS.map((connector, index) => (
              <ConnectorCard
                key={connector.id}
                $status={connector.status}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
              >
                <ConnectorHeader>
                  <ConnectorIcon>{connector.icon}</ConnectorIcon>
                  <StatusBadge $status={connector.status}>{connector.status}</StatusBadge>
                </ConnectorHeader>
                <ConnectorTitle>{connector.name}</ConnectorTitle>
                <ConnectorDescription>{connector.description}</ConnectorDescription>
                <ConnectorMeta>
                  <MetaItem>
                    <MetaLabel>Last Sync</MetaLabel>
                    <MetaValue>{connector.lastSync}</MetaValue>
                  </MetaItem>
                  <MetaItem>
                    <MetaLabel>Volume</MetaLabel>
                    <MetaValue>{connector.volume}</MetaValue>
                  </MetaItem>
                </ConnectorMeta>
              </ConnectorCard>
            ))}
          </ConnectorGrid>
        </Main>

        <SidePanel>
          <div>
            <SectionTitle>Data Mapping</SectionTitle>
            <MappingList>
              {MAPPINGS.map((mapping) => (
                <MappingItem key={mapping.title}>
                  <MappingText>
                    <MappingTitle>{mapping.title}</MappingTitle>
                    <MappingSubtitle>{mapping.subtitle}</MappingSubtitle>
                  </MappingText>
                  <MappingStatus>Validated</MappingStatus>
                </MappingItem>
              ))}
            </MappingList>
          </div>

          <div>
            <SectionTitle>Token Vault</SectionTitle>
            <VaultCard>
              <VaultTitle>Bring Your Own Key</VaultTitle>
              <VaultMeta>Keys active: 6 · Rotation policy: 30 days</VaultMeta>
              <VaultMeta>Last audit: 2 days ago</VaultMeta>
            </VaultCard>
          </div>
        </SidePanel>
      </Content>
    </Container>
  );
}
