'use client';

import { useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { ProgressBlocks } from '@/components/shared/ProgressBlocks';
import { stubJobs, stubOpsStats } from './stubData';
import type { Job, JobStatus, JobType } from '@/types/entities';

// ============================================================================
// Animations
// ============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
`;

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const Header = styled.header`
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Icon = styled.span`
  font-size: 24px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const StatsRow = styled.div`
  display: flex;
  gap: 24px;
  margin-top: 12px;
`;

const StatItem = styled.div`
  display: flex;
  flex-direction: column;
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const StatValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBase};
`;

// Tab Navigation
const TabBar = styled.div`
  display: flex;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 0 16px;
`;

const Tab = styled.button<{ $active: boolean }>`
  padding: 12px 20px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  background: transparent;
  border: none;
  border-bottom: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

// Content Area
const ContentArea = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const JobList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const JobRow = styled.div<{ $selected: boolean; $status: JobStatus }>`
  display: grid;
  grid-template-columns: 100px 80px 100px 1fr 60px 60px;
  gap: 12px;
  padding: 12px 16px;
  margin-bottom: 4px;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.bgRaised : theme.colors.bgVoid};
  border: 1px solid ${({ theme, $selected }) =>
    $selected ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $status, theme }) =>
    ($status === 'blocked' || $status === 'quarantine') &&
    `border-left: 3px solid #c9a227;`}

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const JobCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: flex;
  align-items: center;
`;

const JobId = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.gold};
`;

const TypeBadge = styled.span<{ $type: JobType }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'render':
        return `background: ${theme.colors.goldGlow}; color: ${theme.colors.gold};`;
      case 'verify':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'anchor':
        return `background: rgba(46, 204, 113, 0.15); color: #2ecc71;`;
      case 'export':
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
      default:
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
    }
  }}
`;

const StatusBadge = styled.span<{ $status: JobStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;
  display: inline-flex;
  align-items: center;
  gap: 4px;

  ${({ $status, theme }) => {
    switch ($status) {
      case 'running':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'completed':
        return `background: rgba(46, 204, 113, 0.15); color: #2ecc71;`;
      case 'queued':
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
      case 'blocked':
        return `background: rgba(201, 162, 39, 0.15); color: #c9a227;`;
      case 'quarantine':
        return `background: rgba(170, 51, 51, 0.15); color: #ff6b6b;`;
      default:
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
    }
  }}
`;

const RunningDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  animation: ${pulse} 1s ease-in-out infinite;
`;

const GateBadge = styled.span<{ $status: 'pass' | 'fail' | 'pending' | undefined }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ $status }) => {
    switch ($status) {
      case 'pass': return '#2ecc71';
      case 'fail': return '#ff6b6b';
      default: return '#888';
    }
  }};
  text-transform: uppercase;
`;

const ActionButton = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Detail Panel
const DetailPanel = styled.div`
  width: 320px;
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow-y: auto;
  padding: 16px;
`;

const DetailHeader = styled.div`
  margin-bottom: 16px;
`;

const DetailTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 8px 0;
`;

const DetailMeta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const MetaRow = styled.div`
  display: flex;
  justify-content: space-between;
`;

const MetaLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const MetaValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 16px 0 8px 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const StepsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const StepItem = styled.div<{ $status: 'pending' | 'running' | 'completed' | 'failed' }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-radius: 2px;
`;

const StepIcon = styled.span<{ $status: 'pending' | 'running' | 'completed' | 'failed' }>`
  font-size: 12px;
  color: ${({ $status }) => {
    switch ($status) {
      case 'completed': return '#2ecc71';
      case 'running': return '#6b8cbe';
      case 'failed': return '#ff6b6b';
      default: return '#555';
    }
  }};
`;

const StepInfo = styled.div`
  flex: 1;
`;

const StepName = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: block;
`;

const StepDuration = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LogViewer = styled.pre`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
  background: ${({ theme }) => theme.colors.bgBase};
  padding: 12px;
  border-radius: 2px;
  margin: 0;
  max-height: 120px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-all;
`;

const ActionButtons = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 16px;
`;

const DetailButton = styled.button<{ $variant?: 'primary' | 'secondary' | 'danger' }>`
  flex: 1;
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return `
          background: ${theme.colors.gold};
          border: none;
          color: ${theme.colors.bgVoid};
          &:hover { filter: brightness(1.15); }
        `;
      case 'danger':
        return `
          background: transparent;
          border: 1px solid #c9a227;
          color: #c9a227;
          &:hover { background: rgba(201, 162, 39, 0.1); }
        `;
      default:
        return `
          background: transparent;
          border: 1px solid ${theme.colors.borderMid};
          color: ${theme.colors.textDim};
          &:hover { border-color: ${theme.colors.gold}; color: ${theme.colors.gold}; }
        `;
    }
  }}
`;

// Create Job Button
const CreateButton = styled.button`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.bgVoid};
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    filter: brightness(1.15);
  }
`;

// Footer
const Footer = styled.footer`
  padding: 10px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const FooterItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

// ============================================================================
// Component
// ============================================================================

type TabId = 'queue' | 'running' | 'completed' | 'blocked';

interface OpsProps {
  id: string;
}

export function Ops({ id }: OpsProps) {
  const [activeTab, setActiveTab] = useState<TabId>('queue');
  const [selectedJob, setSelectedJob] = useState<Job | null>(stubJobs[0]);

  const stats = stubOpsStats;

  const filteredJobs = stubJobs.filter((job) => {
    switch (activeTab) {
      case 'queue':
        return job.status === 'queued';
      case 'running':
        return job.status === 'running';
      case 'completed':
        return job.status === 'completed';
      case 'blocked':
        return job.status === 'blocked' || job.status === 'quarantine';
      default:
        return true;
    }
  });

  const allJobs = stubJobs;

  const formatDuration = (ms?: number) => {
    if (!ms) return '—';
    const secs = Math.floor(ms / 1000);
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
  };

  const getStepIcon = (status: 'pending' | 'running' | 'completed' | 'failed') => {
    switch (status) {
      case 'completed': return '✓';
      case 'running': return '▶';
      case 'failed': return '✗';
      default: return '○';
    }
  };

  return (
    <Container>
      <Header>
        <HeaderTop>
          <TitleRow>
            <Icon>⚙</Icon>
            <Title>Ops</Title>
          </TitleRow>
          <CreateButton>CREATE JOB</CreateButton>
        </HeaderTop>
        <StatsRow>
          <StatItem>
            <StatLabel>Throughput</StatLabel>
            <StatValue>{stats.throughput_per_day} jobs/day</StatValue>
          </StatItem>
          <StatItem>
            <StatLabel>Cost (24h)</StatLabel>
            <StatValue>◈ {stats.cost_24h}</StatValue>
          </StatItem>
          <StatItem>
            <StatLabel>Pass Rate</StatLabel>
            <StatValue>{stats.pass_rate}%</StatValue>
          </StatItem>
        </StatsRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'queue'} onClick={() => setActiveTab('queue')}>
          ⚙ Queue
        </Tab>
        <Tab $active={activeTab === 'running'} onClick={() => setActiveTab('running')}>
          Running
        </Tab>
        <Tab $active={activeTab === 'completed'} onClick={() => setActiveTab('completed')}>
          Completed
        </Tab>
        <Tab $active={activeTab === 'blocked'} onClick={() => setActiveTab('blocked')}>
          Blocked
        </Tab>
      </TabBar>

      <ContentArea>
        <JobList>
          {(activeTab === 'queue' ? allJobs : filteredJobs).map((job) => (
            <JobRow
              key={job.id}
              $selected={selectedJob?.id === job.id}
              $status={job.status}
              onClick={() => setSelectedJob(job)}
            >
              <JobCell><JobId>{job.id}</JobId></JobCell>
              <JobCell><TypeBadge $type={job.type}>{job.type}</TypeBadge></JobCell>
              <JobCell>
                <StatusBadge $status={job.status}>
                  {job.status === 'running' && <RunningDot />}
                  {job.status}
                </StatusBadge>
              </JobCell>
              <JobCell>
                <ProgressBlocks value={job.progress} segments={8} />
              </JobCell>
              <JobCell>
                <GateBadge $status={job.gate_status}>
                  {job.gate_status ?? '—'}
                </GateBadge>
              </JobCell>
              <JobCell>
                <ActionButton>→</ActionButton>
              </JobCell>
            </JobRow>
          ))}
        </JobList>

        {selectedJob && (
          <DetailPanel>
            <DetailHeader>
              <DetailTitle>JOB: {selectedJob.id}</DetailTitle>
              <DetailMeta>
                <MetaRow>
                  <MetaLabel>Type</MetaLabel>
                  <MetaValue>{selectedJob.type.toUpperCase()}</MetaValue>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Status</MetaLabel>
                  <MetaValue>{selectedJob.status.toUpperCase()}</MetaValue>
                </MetaRow>
                {selectedJob.node_id && (
                  <MetaRow>
                    <MetaLabel>Node</MetaLabel>
                    <MetaValue>{selectedJob.node_id}</MetaValue>
                  </MetaRow>
                )}
                <MetaRow>
                  <MetaLabel>Cost (est.)</MetaLabel>
                  <MetaValue>◈ {selectedJob.cost_estimate}</MetaValue>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Priority</MetaLabel>
                  <MetaValue>{selectedJob.priority.toUpperCase()}</MetaValue>
                </MetaRow>
              </DetailMeta>
            </DetailHeader>

            {selectedJob.steps.length > 0 && (
              <>
                <SectionTitle>Steps</SectionTitle>
                <StepsList>
                  {selectedJob.steps.map((step) => (
                    <StepItem key={step.index} $status={step.status}>
                      <StepIcon $status={step.status}>{getStepIcon(step.status)}</StepIcon>
                      <StepInfo>
                        <StepName>{step.index}. {step.name}</StepName>
                        {step.duration_ms && (
                          <StepDuration>{formatDuration(step.duration_ms)}</StepDuration>
                        )}
                      </StepInfo>
                    </StepItem>
                  ))}
                </StepsList>
              </>
            )}

            {selectedJob.logs.length > 0 && (
              <>
                <SectionTitle>Logs (last 10 lines)</SectionTitle>
                <LogViewer>{selectedJob.logs.join('\n')}</LogViewer>
              </>
            )}

            {selectedJob.gate_status && (
              <>
                <SectionTitle>Gate Results</SectionTitle>
                <MetaRow>
                  <MetaLabel>Status</MetaLabel>
                  <GateBadge $status={selectedJob.gate_status}>
                    {selectedJob.gate_status.toUpperCase()}
                  </GateBadge>
                </MetaRow>
                <DetailButton style={{ marginTop: 8 }}>VIEW IN VERIFY</DetailButton>
              </>
            )}

            <ActionButtons>
              <DetailButton>PAUSE</DetailButton>
              <DetailButton $variant="primary">RERUN</DetailButton>
              <DetailButton $variant="danger">QUARANTINE</DetailButton>
            </ActionButtons>
          </DetailPanel>
        )}
      </ContentArea>

      <Footer>
        <FooterItem>⚙ OPS v0.1.0</FooterItem>
        <FooterItem>QUEUE: {stats.queue_count}</FooterItem>
        <FooterItem>RUNNING: {stats.running_count}</FooterItem>
        <FooterItem>INSTANCE: OPS-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}
