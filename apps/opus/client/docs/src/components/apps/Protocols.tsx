'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  display: flex;
`;

const Sidebar = styled.aside`
  width: 260px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
`;

const SidebarHeader = styled.div`
  padding: 16px;
  border-bottom: 1px solid var(--border-subtle);
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 8px 12px;
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  color: var(--text-base);
  font-size: 13px;
  font-family: var(--font-body);

  &::placeholder {
    color: var(--text-muted);
  }

  &:focus {
    outline: none;
    border-color: var(--accent);
  }
`;

const ProtocolList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 8px;
`;

const ProtocolItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 12px;
  background: ${({ $active }) => $active ? 'var(--accent-glow)' : 'transparent'};
  border: 1px solid ${({ $active }) => $active ? 'var(--accent)' : 'transparent'};
  border-radius: 4px;
  cursor: pointer;
  margin-bottom: 4px;
  transition: all 0.15s ease;

  &:hover {
    background: var(--bg-raised);
  }
`;

const ProtocolTitle = styled.div`
  font-size: 14px;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const ProtocolMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const VersionBadge = styled.span`
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 2px 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-mid);
  border-radius: 2px;
  color: var(--accent);
`;

const StatusDot = styled.span<{ $status: 'verified' | 'draft' }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $status }) => $status === 'verified' ? 'var(--status-healthy)' : 'var(--status-warning)'};
`;

const Main = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
`;

const Header = styled.div`
  padding: 20px 24px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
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
  gap: 8px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  padding: 8px 16px;
  background: ${({ $primary }) => $primary ? 'var(--accent)' : 'var(--bg-raised)'};
  border: 1px solid ${({ $primary }) => $primary ? 'var(--accent)' : 'var(--border-mid)'};
  border-radius: 4px;
  color: ${({ $primary }) => $primary ? 'var(--bg-void)' : 'var(--text-base)'};
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    opacity: 0.9;
  }
`;

const Content = styled.div`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
`;

const SectionTitle = styled.h3`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  margin-bottom: 16px;
`;

const StepList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Step = styled(motion.div)`
  display: flex;
  gap: 16px;
  padding: 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
`;

const StepNumber = styled.div`
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-glow);
  border: 1px solid var(--accent);
  border-radius: 50%;
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 600;
  color: var(--accent);
  flex-shrink: 0;
`;

const StepContent = styled.div`
  flex: 1;
`;

const StepTitle = styled.div`
  font-size: 15px;
  font-weight: 500;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const StepDescription = styled.div`
  font-size: 13px;
  color: var(--text-dim);
  line-height: 1.5;
`;

const StepMeta = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
`;

const MetaBadge = styled.span<{ $variant?: 'gate' | 'handoff' | 'criteria' }>`
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 2px;
  background: ${({ $variant }) =>
    $variant === 'gate' ? 'rgba(248, 113, 113, 0.2)' :
    $variant === 'handoff' ? 'rgba(91, 164, 212, 0.2)' :
    'rgba(251, 191, 36, 0.2)'
  };
  color: ${({ $variant }) =>
    $variant === 'gate' ? 'var(--status-critical)' :
    $variant === 'handoff' ? 'var(--accent)' :
    'var(--status-warning)'
  };
`;

const PROTOCOLS = [
  { id: 'chest-pain', title: 'Chest Pain Pathway', version: 'v2.1', status: 'verified' as const },
  { id: 'med-rec', title: 'Medication Reconciliation', version: 'v1.4', status: 'verified' as const },
  { id: 'post-op', title: 'Post-Op Follow-up', version: 'v3.0', status: 'verified' as const },
  { id: 'stroke', title: 'Stroke Pathway', version: 'v2.0', status: 'verified' as const },
  { id: 'sepsis', title: 'Sepsis Protocol', version: 'v1.2', status: 'draft' as const },
];

const CHEST_PAIN_STEPS = [
  {
    title: 'Initial Assessment',
    description: 'Obtain vital signs, 12-lead ECG within 10 minutes of arrival. Document symptom onset time and characteristics.',
    badges: [{ type: 'gate' as const, label: 'TIME CRITICAL' }],
  },
  {
    title: 'Risk Stratification',
    description: 'Apply HEART score. High-risk patients (score ≥7) proceed to immediate cardiology consult.',
    badges: [{ type: 'criteria' as const, label: 'HEART ≥7' }],
  },
  {
    title: 'Diagnostic Workup',
    description: 'Order troponin (serial if initial negative), chest X-ray, basic metabolic panel. Consider CT angiography for intermediate risk.',
    badges: [],
  },
  {
    title: 'Cardiology Handoff',
    description: 'Transfer to cardiology service with complete documentation package including all imaging and lab results.',
    badges: [{ type: 'handoff' as const, label: 'HANDOFF' }],
  },
  {
    title: 'Disposition',
    description: 'Document final diagnosis, treatment plan, and follow-up schedule. Generate patient education materials.',
    badges: [],
  },
];

interface ProtocolsProps {
  windowId: string;
  templateId?: string;
}

export function Protocols({ windowId, templateId }: ProtocolsProps) {
  const [selectedProtocol, setSelectedProtocol] = useState(templateId || 'chest-pain');

  const activeProtocol = PROTOCOLS.find(p => p.id === selectedProtocol) || PROTOCOLS[0];

  return (
    <Container>
      <Sidebar>
        <SidebarHeader>
          <SearchInput placeholder="Search protocols..." />
        </SidebarHeader>
        <ProtocolList>
          {PROTOCOLS.map((protocol) => (
            <ProtocolItem
              key={protocol.id}
              $active={selectedProtocol === protocol.id}
              onClick={() => setSelectedProtocol(protocol.id)}
            >
              <ProtocolTitle>{protocol.title}</ProtocolTitle>
              <ProtocolMeta>
                <VersionBadge>{protocol.version}</VersionBadge>
                <StatusDot $status={protocol.status} />
              </ProtocolMeta>
            </ProtocolItem>
          ))}
        </ProtocolList>
      </Sidebar>

      <Main>
        <Header>
          <HeaderLeft>
            <Title>{activeProtocol.title}</Title>
            <Subtitle>Version {activeProtocol.version} · Last updated 3 days ago</Subtitle>
          </HeaderLeft>
          <HeaderActions>
            <ActionButton>Compare</ActionButton>
            <ActionButton>Fork</ActionButton>
            <ActionButton $primary>Edit</ActionButton>
          </HeaderActions>
        </Header>

        <Content>
          <SectionTitle>Protocol Steps</SectionTitle>
          <StepList>
            {CHEST_PAIN_STEPS.map((step, index) => (
              <Step
                key={index}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <StepNumber>{index + 1}</StepNumber>
                <StepContent>
                  <StepTitle>{step.title}</StepTitle>
                  <StepDescription>{step.description}</StepDescription>
                  {step.badges.length > 0 && (
                    <StepMeta>
                      {step.badges.map((badge, i) => (
                        <MetaBadge key={i} $variant={badge.type}>{badge.label}</MetaBadge>
                      ))}
                    </StepMeta>
                  )}
                </StepContent>
              </Step>
            ))}
          </StepList>
        </Content>
      </Main>
    </Container>
  );
}
