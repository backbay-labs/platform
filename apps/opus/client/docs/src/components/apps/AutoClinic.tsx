'use client';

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
  width: 240px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Main = styled.main`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
`;

const ActivityPanel = styled.aside`
  width: 280px;
  background: var(--bg-surface);
  border-left: 1px solid var(--border-subtle);
  padding: 20px;
  overflow-y: auto;
`;

const SectionTitle = styled.h3`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  margin-bottom: 12px;
`;

const StatusCard = styled.div`
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 16px;
`;

const StatusRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const StatusLabel = styled.span`
  font-size: 13px;
  color: var(--text-dim);
`;

const StatusValue = styled.span<{ $variant?: 'accent' | 'healthy' | 'warning' }>`
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 500;
  color: ${({ $variant }) =>
    $variant === 'accent' ? 'var(--accent)' :
    $variant === 'healthy' ? 'var(--status-healthy)' :
    $variant === 'warning' ? 'var(--status-warning)' :
    'var(--text-bright)'
  };
`;

const PipelineContainer = styled.div`
  display: flex;
  gap: 16px;
  margin-top: 24px;
`;

const PipelineStage = styled(motion.div)<{ $active?: boolean }>`
  flex: 1;
  background: ${({ $active }) => $active ? 'var(--accent-glow)' : 'var(--bg-surface)'};
  border: 1px solid ${({ $active }) => $active ? 'var(--accent)' : 'var(--border-subtle)'};
  border-radius: 4px;
  padding: 20px;
  text-align: center;
  position: relative;

  &::after {
    content: '→';
    position: absolute;
    right: -12px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-muted);
    font-size: 18px;
  }

  &:last-child::after {
    display: none;
  }
`;

const StageIcon = styled.div`
  font-size: 28px;
  margin-bottom: 8px;
`;

const StageTitle = styled.div`
  font-family: var(--font-display);
  font-size: 14px;
  font-weight: 500;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const StageCount = styled.div`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted);
`;

const ActivityItem = styled.div`
  padding: 12px;
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  margin-bottom: 8px;
`;

const ActivityTime = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-muted);
  margin-bottom: 4px;
`;

const ActivityText = styled.div`
  font-size: 13px;
  color: var(--text-base);
`;

const AlertBadge = styled.span`
  display: inline-block;
  padding: 2px 6px;
  background: var(--status-warning);
  color: var(--bg-void);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  border-radius: 2px;
  margin-left: 8px;
`;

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

const ClinicBadge = styled.span`
  display: inline-block;
  padding: 4px 10px;
  background: var(--accent-glow);
  border: 1px solid var(--accent);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-radius: 2px;
  margin-left: 12px;
`;

interface AutoClinicProps {
  windowId: string;
  templateId?: string;
}

export function AutoClinic({ windowId, templateId }: AutoClinicProps) {
  const clinicName = templateId === 'urgent-care' ? 'Urgent Care Starter' :
                     templateId === 'recovery-30' ? 'Recovery: 30-Day' :
                     templateId === 'diabetes-followup' ? 'Diabetes Follow-up' :
                     'Default Clinic';

  return (
    <Container>
      <Sidebar>
        <div>
          <SectionTitle>Clinic Status</SectionTitle>
          <StatusCard>
            <StatusRow>
              <StatusLabel>Queue</StatusLabel>
              <StatusValue $variant="accent">12</StatusValue>
            </StatusRow>
            <StatusRow>
              <StatusLabel>In Progress</StatusLabel>
              <StatusValue>4</StatusValue>
            </StatusRow>
            <StatusRow>
              <StatusLabel>Completed Today</StatusLabel>
              <StatusValue $variant="healthy">28</StatusValue>
            </StatusRow>
          </StatusCard>
        </div>

        <div>
          <SectionTitle>Escalations</SectionTitle>
          <StatusCard>
            <StatusRow>
              <StatusLabel>Pending Review</StatusLabel>
              <StatusValue $variant="warning">2</StatusValue>
            </StatusRow>
            <StatusRow>
              <StatusLabel>Awaiting Approval</StatusLabel>
              <StatusValue>1</StatusValue>
            </StatusRow>
          </StatusCard>
        </div>

        <div>
          <SectionTitle>Resources</SectionTitle>
          <StatusCard>
            <StatusRow>
              <StatusLabel>Providers Online</StatusLabel>
              <StatusValue $variant="healthy">3</StatusValue>
            </StatusRow>
            <StatusRow>
              <StatusLabel>Avg Wait Time</StatusLabel>
              <StatusValue>8m</StatusValue>
            </StatusRow>
          </StatusCard>
        </div>
      </Sidebar>

      <Main>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <Title>Auto Clinic</Title>
            <Subtitle>Clinic-in-a-box runtime</Subtitle>
          </div>
          <ClinicBadge>{clinicName}</ClinicBadge>
        </div>

        <SectionTitle>Care Pipeline</SectionTitle>
        <PipelineContainer>
          <PipelineStage
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <StageIcon>📥</StageIcon>
            <StageTitle>Intake</StageTitle>
            <StageCount>5 waiting</StageCount>
          </PipelineStage>

          <PipelineStage
            $active
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <StageIcon>🔍</StageIcon>
            <StageTitle>Triage</StageTitle>
            <StageCount>3 active</StageCount>
          </PipelineStage>

          <PipelineStage
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <StageIcon>📋</StageIcon>
            <StageTitle>Care Plan</StageTitle>
            <StageCount>4 in progress</StageCount>
          </PipelineStage>

          <PipelineStage
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <StageIcon>📞</StageIcon>
            <StageTitle>Follow-up</StageTitle>
            <StageCount>12 scheduled</StageCount>
          </PipelineStage>
        </PipelineContainer>
      </Main>

      <ActivityPanel>
        <SectionTitle>Recent Activity</SectionTitle>

        <ActivityItem>
          <ActivityTime>2 min ago</ActivityTime>
          <ActivityText>
            Patient P-4821 moved to Care Plan
            <AlertBadge>URGENT</AlertBadge>
          </ActivityText>
        </ActivityItem>

        <ActivityItem>
          <ActivityTime>5 min ago</ActivityTime>
          <ActivityText>Triage completed for P-4820</ActivityText>
        </ActivityItem>

        <ActivityItem>
          <ActivityTime>8 min ago</ActivityTime>
          <ActivityText>New intake: P-4822</ActivityText>
        </ActivityItem>

        <ActivityItem>
          <ActivityTime>12 min ago</ActivityTime>
          <ActivityText>Follow-up scheduled for P-4815</ActivityText>
        </ActivityItem>

        <ActivityItem>
          <ActivityTime>15 min ago</ActivityTime>
          <ActivityText>Care plan approved by Dr. Chen</ActivityText>
        </ActivityItem>

        <ActivityItem>
          <ActivityTime>18 min ago</ActivityTime>
          <ActivityText>Escalation resolved: P-4818</ActivityText>
        </ActivityItem>
      </ActivityPanel>
    </Container>
  );
}
