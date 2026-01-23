'use client';

import { useMemo, useState } from 'react';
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
  padding: 16px 24px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 22px;
  color: var(--text-bright);
`;

const EnvironmentTabs = styled.div`
  display: flex;
  gap: 8px;
`;

const TabButton = styled.button<{ $active?: boolean }>`
  padding: 6px 12px;
  border-radius: 4px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'var(--border-mid)')};
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  cursor: pointer;
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const DeploymentList = styled.div`
  width: 260px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  overflow-y: auto;
  padding: 12px;
`;

const DeploymentItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 12px;
  border-radius: 4px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  cursor: pointer;
  margin-bottom: 6px;
  transition: all 0.15s ease;

  &:hover {
    background: var(--bg-raised);
  }
`;

const DeploymentTitle = styled.div`
  font-size: 13px;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const DeploymentMeta = styled.div`
  font-size: 11px;
  color: var(--text-dim);
`;

const Main = styled.main`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const SidePanel = styled.aside`
  width: 280px;
  background: var(--bg-surface);
  border-left: 1px solid var(--border-subtle);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const SectionTitle = styled.h3`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  margin-bottom: 12px;
`;

const SummaryCard = styled.div`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SummaryTitle = styled.div`
  font-size: 14px;
  color: var(--text-bright);
`;

const SummaryMeta = styled.div`
  font-size: 12px;
  color: var(--text-dim);
`;

const DiffList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const DiffItem = styled(motion.div)<{ $type?: 'add' | 'update' | 'remove' }>`
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 3px;
    border-radius: 4px 0 0 4px;
    background: ${({ $type }) =>
      $type === 'add' ? 'var(--status-healthy)' :
      $type === 'remove' ? 'var(--status-critical)' :
      'var(--accent)'
    };
  }
`;

const DiffTitle = styled.div`
  font-size: 12px;
  color: var(--text-bright);
  padding-left: 6px;
`;

const DiffMeta = styled.div`
  font-size: 11px;
  color: var(--text-dim);
  padding-left: 6px;
`;

const PanelCard = styled.div`
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const PanelTitle = styled.div`
  font-size: 12px;
  color: var(--text-bright);
`;

const PanelMeta = styled.div`
  font-size: 10px;
  color: var(--text-muted);
`;

const RollbackButton = styled.button`
  width: 100%;
  padding: 10px 12px;
  border-radius: 4px;
  border: 1px solid var(--status-critical);
  background: rgba(248, 113, 113, 0.12);
  color: var(--status-critical);
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  cursor: pointer;
`;

const DEPLOYMENTS = {
  sandbox: [
    { id: 'sb-1.4', version: 'v1.4.2', date: 'Today 09:12', status: 'Canary' },
    { id: 'sb-1.3', version: 'v1.3.9', date: 'Yesterday 17:05', status: 'Stable' },
  ],
  staging: [
    { id: 'st-1.3', version: 'v1.3.7', date: '2 days ago', status: 'Stable' },
    { id: 'st-1.2', version: 'v1.2.5', date: '5 days ago', status: 'Stable' },
  ],
  live: [
    { id: 'live-1.3', version: 'v1.3.2', date: '7 days ago', status: 'Live' },
    { id: 'live-1.2', version: 'v1.2.8', date: '14 days ago', status: 'Live' },
  ],
};

const DIFFS = [
  { title: 'Protocol Pack: Chest Pain Pathway v2.1', meta: 'Updated criteria thresholds', type: 'update' as const },
  { title: 'Guardrail: Consent Gate (High-Risk)', meta: 'New enforcement rule', type: 'add' as const },
  { title: 'Integration: Lab Connector Pack', meta: 'Deprecated legacy mapping', type: 'remove' as const },
];

interface DeploymentsProps {
  windowId: string;
  templateId?: string;
}

export function Deployments({ windowId, templateId }: DeploymentsProps) {
  const [environment, setEnvironment] = useState<'sandbox' | 'staging' | 'live'>('sandbox');
  const deployments = DEPLOYMENTS[environment];
  const [selectedId, setSelectedId] = useState(deployments[0]?.id ?? '');

  const selectedDeployment = useMemo(() => deployments.find((d) => d.id === selectedId) ?? deployments[0], [deployments, selectedId]);

  return (
    <Container>
      <Header>
        <Title>Deployments</Title>
        <EnvironmentTabs>
          {(['sandbox', 'staging', 'live'] as const).map((env) => (
            <TabButton
              key={env}
              $active={environment === env}
              onClick={() => {
                setEnvironment(env);
                setSelectedId(DEPLOYMENTS[env][0]?.id ?? '');
              }}
            >
              {env}
            </TabButton>
          ))}
        </EnvironmentTabs>
      </Header>

      <Content>
        <DeploymentList>
          {deployments.map((deployment) => (
            <DeploymentItem
              key={deployment.id}
              $active={deployment.id === selectedId}
              onClick={() => setSelectedId(deployment.id)}
            >
              <DeploymentTitle>{deployment.version}</DeploymentTitle>
              <DeploymentMeta>{deployment.date} · {deployment.status}</DeploymentMeta>
            </DeploymentItem>
          ))}
        </DeploymentList>

        <Main>
          <SummaryCard>
            <SummaryTitle>{selectedDeployment?.version ?? 'v1.4.2'} Release</SummaryTitle>
            <SummaryMeta>Canary rollout · 12% traffic · Updated 4 assets</SummaryMeta>
          </SummaryCard>

          <div>
            <SectionTitle>Diff View</SectionTitle>
            <DiffList>
              {DIFFS.map((diff, index) => (
                <DiffItem
                  key={diff.title}
                  $type={diff.type}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <DiffTitle>{diff.title}</DiffTitle>
                  <DiffMeta>{diff.meta}</DiffMeta>
                </DiffItem>
              ))}
            </DiffList>
          </div>
        </Main>

        <SidePanel>
          <div>
            <SectionTitle>Dependencies</SectionTitle>
            <PanelCard>
              <PanelTitle>Auto Clinic Runtime</PanelTitle>
              <PanelMeta>Depends on Protocols v2.1 + Sentinel v1.3</PanelMeta>
            </PanelCard>
            <PanelCard>
              <PanelTitle>FHIR Relay</PanelTitle>
              <PanelMeta>Mapping pack 3.4 · Last validated today</PanelMeta>
            </PanelCard>
          </div>

          <div>
            <SectionTitle>Rollback</SectionTitle>
            <RollbackButton>Rollback to v1.3.9</RollbackButton>
          </div>
        </SidePanel>
      </Content>
    </Container>
  );
}
