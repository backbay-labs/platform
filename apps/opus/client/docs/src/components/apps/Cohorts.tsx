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
  gap: 12px;
`;

const CohortButton = styled.button`
  padding: 8px 14px;
  border-radius: 4px;
  border: 1px solid var(--border-mid);
  background: transparent;
  color: var(--text-dim);
  font-size: 12px;
  cursor: pointer;
`;

const ActionButton = styled.button`
  padding: 8px 14px;
  border-radius: 4px;
  border: 1px solid var(--accent);
  background: var(--accent-glow);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  cursor: pointer;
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
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const SidePanel = styled.aside`
  width: 300px;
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

const MetricGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(160px, 1fr));
  gap: 16px;
`;

const MetricCard = styled(motion.div)`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const MetricLabel = styled.div`
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
`;

const MetricValue = styled.div`
  font-family: var(--font-display);
  font-size: 22px;
  color: var(--text-bright);
`;

const MetricDelta = styled.div<{ $positive?: boolean }>`
  font-family: var(--font-mono);
  font-size: 11px;
  color: ${({ $positive }) => ($positive ? 'var(--status-healthy)' : 'var(--status-warning)')};
`;

const ChartCard = styled.div`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 18px;
`;

const ChartHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
`;

const ChartTitle = styled.div`
  font-size: 13px;
  color: var(--text-bright);
`;

const ChartRange = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-muted);
`;

const ChartBars = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 120px;
`;

const ChartBar = styled.div<{ $height: number }>`
  flex: 1;
  height: ${({ $height }) => $height}%;
  background: linear-gradient(180deg, var(--accent), transparent);
  border-radius: 4px 4px 0 0;
`;

const BreakdownCard = styled.div`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 18px;
`;

const BreakdownItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const BreakdownLabel = styled.div`
  font-size: 12px;
  color: var(--text-dim);
`;

const ProgressBar = styled.div<{ $value: number }>`
  height: 6px;
  border-radius: 999px;
  background: var(--bg-raised);
  overflow: hidden;

  &::after {
    content: '';
    display: block;
    height: 100%;
    width: ${({ $value }) => $value}%;
    background: var(--accent);
  }
`;

const PanelCard = styled.div`
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const PanelTitle = styled.div`
  font-size: 12px;
  color: var(--text-bright);
`;

const PanelMeta = styled.div`
  font-size: 10px;
  color: var(--text-muted);
`;

const METRICS = [
  { label: 'Active Patients', value: '1,248', delta: '+6.2%', positive: true },
  { label: 'Adherence', value: '84%', delta: '+2.1%', positive: true },
  { label: 'Escalations', value: '3.2%', delta: '-0.4%', positive: true },
  { label: 'Avg Response', value: '14m', delta: '-3m', positive: true },
  { label: 'Readmissions', value: '4.8%', delta: '+0.3%', positive: false },
  { label: 'NPS', value: '52', delta: '+4', positive: true },
];

const BARS = [42, 55, 68, 74, 61, 79, 85, 91, 88, 93];

interface CohortsProps {
  windowId: string;
  templateId?: string;
}

export function Cohorts({ windowId, templateId }: CohortsProps) {
  return (
    <Container>
      <Header>
        <HeaderLeft>
          <Title>Cohorts</Title>
          <Subtitle>Measure outcomes across deployed programs</Subtitle>
        </HeaderLeft>
        <HeaderActions>
          <CohortButton>Diabetes Follow-up ▾</CohortButton>
          <ActionButton>New Cohort</ActionButton>
        </HeaderActions>
      </Header>

      <Content>
        <Main>
          <div>
            <SectionTitle>Key Metrics</SectionTitle>
            <MetricGrid>
              {METRICS.map((metric, index) => (
                <MetricCard
                  key={metric.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <MetricLabel>{metric.label}</MetricLabel>
                  <MetricValue>{metric.value}</MetricValue>
                  <MetricDelta $positive={metric.positive}>{metric.delta} vs last month</MetricDelta>
                </MetricCard>
              ))}
            </MetricGrid>
          </div>

          <ChartCard>
            <ChartHeader>
              <ChartTitle>Outcome Trend</ChartTitle>
              <ChartRange>Last 10 weeks</ChartRange>
            </ChartHeader>
            <ChartBars>
              {BARS.map((height, index) => (
                <ChartBar key={index} $height={height} />
              ))}
            </ChartBars>
          </ChartCard>

          <BreakdownCard>
            <SectionTitle>Protocol Impact</SectionTitle>
            <BreakdownItem>
              <BreakdownLabel>Medication Adherence</BreakdownLabel>
              <ProgressBar $value={82} />
            </BreakdownItem>
            <BreakdownItem>
              <BreakdownLabel>Follow-up Completion</BreakdownLabel>
              <ProgressBar $value={74} />
            </BreakdownItem>
            <BreakdownItem>
              <BreakdownLabel>High-Risk Escalations</BreakdownLabel>
              <ProgressBar $value={32} />
            </BreakdownItem>
          </BreakdownCard>
        </Main>

        <SidePanel>
          <div>
            <SectionTitle>Exports</SectionTitle>
            <PanelCard>
              <PanelTitle>De-ID Export</PanelTitle>
              <PanelMeta>HIPAA Safe Harbor · 14 fields removed</PanelMeta>
            </PanelCard>
            <PanelCard>
              <PanelTitle>Research Snapshot</PanelTitle>
              <PanelMeta>CSV + Protocol version mapping</PanelMeta>
            </PanelCard>
          </div>

          <div>
            <SectionTitle>Trials</SectionTitle>
            <PanelCard>
              <PanelTitle>A/B Protocol Study</PanelTitle>
              <PanelMeta>v2.1 vs v2.2 · 42 days running</PanelMeta>
            </PanelCard>
          </div>
        </SidePanel>
      </Content>
    </Container>
  );
}
