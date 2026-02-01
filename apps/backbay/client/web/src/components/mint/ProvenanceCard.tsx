'use client';

import styled from 'styled-components';
import type { Provenance, RunRef } from './types';

interface ProvenanceCardProps {
  provenance: Provenance;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

const Container = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textBase};
`;

const Stats = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const Stat = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const StatValue = styled.span`
  color: ${({ theme }) => theme.colors.gold};
`;

const ExpandButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Summary = styled.div`
  padding: 16px;
`;

const HashRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
`;

const HashLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const HashValue = styled.code`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 4px 8px;
  border-radius: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CopyButton = styled.button`
  padding: 4px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 12px;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const RunsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const RunItem = styled.div`
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const RunIcon = styled.span`
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.gold}22;
  border-radius: 50%;
  font-size: 12px;
  margin-right: 12px;
`;

const RunInfo = styled.div`
  flex: 1;
`;

const RunName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const RunMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const RunCost = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
`;

const NoRuns = styled.div`
  text-align: center;
  padding: 16px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
`;

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProvenanceCard({
  provenance,
  expanded = false,
  onToggleExpand,
}: ProvenanceCardProps) {
  const handleCopyHash = () => {
    if (provenance.receipt_hash) {
      navigator.clipboard.writeText(provenance.receipt_hash);
    }
  };

  return (
    <Container>
      <Header>
        <Title>Provenance</Title>
        <Stats>
          <Stat>
            Runs: <StatValue>{provenance.runs.length}</StatValue>
          </Stat>
          <Stat>
            Total Cost: <StatValue>${provenance.total_cost_usd.toFixed(2)}</StatValue>
          </Stat>
          {onToggleExpand && (
            <ExpandButton onClick={onToggleExpand}>
              {expanded ? 'Collapse' : 'Expand'}
            </ExpandButton>
          )}
        </Stats>
      </Header>

      <Summary>
        {provenance.receipt_hash && (
          <HashRow>
            <HashLabel>Receipt Hash:</HashLabel>
            <HashValue title={provenance.receipt_hash}>
              {provenance.receipt_hash}
            </HashValue>
            <CopyButton onClick={handleCopyHash} title="Copy hash">
              📋
            </CopyButton>
          </HashRow>
        )}

        {expanded && (
          <RunsList>
            {provenance.runs.length === 0 ? (
              <NoRuns>No agent runs - created manually</NoRuns>
            ) : (
              provenance.runs.map((run: RunRef) => (
                <RunItem key={run.id}>
                  <RunIcon>🤖</RunIcon>
                  <RunInfo>
                    <RunName>{run.agent_name}</RunName>
                    <RunMeta>
                      {run.toolchain} • {formatDate(run.timestamp)}
                    </RunMeta>
                  </RunInfo>
                  <RunCost>${run.cost_usd.toFixed(2)}</RunCost>
                </RunItem>
              ))
            )}
          </RunsList>
        )}
      </Summary>
    </Container>
  );
}
