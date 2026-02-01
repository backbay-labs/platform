'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import type { AgentRun, CanonAgentProfile } from './types';

interface CanonAgentPanelProps {
  agents: CanonAgentProfile[];
  runs: AgentRun[];
  activeRunId: string | null;
  onStartRun: (agentId: string, prompt: string) => void;
  onCancelRun: (runId: string) => void;
  onApplyRunResult: (runId: string, mode?: 'replace' | 'append') => void;
  onClose: () => void;
}

const Panel = styled.div`
  width: 320px;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const HeaderIcon = styled.span`
  font-size: 16px;
`;

const CloseButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 16px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const Content = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const Section = styled.div`
  padding: 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 12px;
`;

const AgentList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const AgentCard = styled.div<{ $selected?: boolean }>`
  padding: 12px;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.gold + '15' : theme.colors.bgVoid};
  border: 1px solid ${({ theme, $selected }) =>
    $selected ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold}88;
  }
`;

const AgentHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
`;

const AgentName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  color: ${({ theme }) => theme.colors.textBase};
`;

const AgentPrice = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
`;

const AgentDescription = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  line-height: 1.4;
`;

const AgentTasks = styled.div`
  display: flex;
  gap: 4px;
  margin-top: 8px;
`;

const TaskTag = styled.span`
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const PromptSection = styled.div`
  padding: 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const PromptTextarea = styled.textarea`
  width: 100%;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  resize: vertical;
  min-height: 100px;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const HireButton = styled.button<{ $disabled?: boolean }>`
  width: 100%;
  padding: 12px;
  margin-top: 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  background: ${({ theme, $disabled }) =>
    $disabled ? theme.colors.borderMid : theme.colors.gold};
  color: ${({ theme }) => theme.colors.bgVoid};
  border: none;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $disabled }) => $disabled ? 'not-allowed' : 'pointer'};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    box-shadow: ${({ theme }) => theme.shadows.goldGlow};
  }
`;

const CostEstimate = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

const CostLabel = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
`;

const CostValue = styled.span`
  color: ${({ theme }) => theme.colors.gold};
`;

const RunHistory = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
`;

const RunItem = styled.div<{ $status: string; $active?: boolean }>`
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-left: 3px solid ${({ theme, $status }) =>
    $status === 'running' ? theme.colors.gold :
    $status === 'completed' ? theme.colors.steel :
    $status === 'failed' ? theme.colors.crimson :
    theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  ${({ $active, theme }) => $active && `
    box-shadow: 0 0 0 1px ${theme.colors.gold}55;
  `}
`;

const RunHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  gap: 8px;
`;

const RunAgent = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const RunStatus = styled.div<{ $status: string }>`
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  color: ${({ theme, $status }) =>
    $status === 'running' ? theme.colors.gold :
    $status === 'completed' ? theme.colors.steel :
    $status === 'failed' ? theme.colors.crimson :
    theme.colors.textMuted};

  ${({ $status }) => $status === 'running' && `
    animation: ${pulse} 1.5s ease-in-out infinite;
  `}
`;

const RunStatusGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const RunPrompt = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RunMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const RunOutput = styled.div`
  margin-top: 6px;
  padding: 6px 8px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  max-height: 64px;
  overflow: hidden;
  white-space: pre-wrap;
`;

const CancelButton = styled.button`
  padding: 2px 8px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.crimson}88;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.crimson};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.crimson}22;
  }
`;

const RunActions = styled.div`
  display: flex;
  gap: 6px;
  margin-top: 8px;
`;

const ApplyButton = styled.button`
  flex: 1;
  padding: 4px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const EmptyRuns = styled.div`
  text-align: center;
  padding: 24px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

const QuickPrompts = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
`;

const QuickPrompt = styled.button`
  padding: 4px 8px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const QUICK_PROMPTS = [
  'Draft a scene based on the outline',
  'Check for continuity errors',
  'Polish the dialogue',
  'Expand the beat sheet',
  'Tighten the action lines',
];

export function CanonAgentPanel({
  agents,
  runs,
  activeRunId,
  onStartRun,
  onCancelRun,
  onApplyRunResult,
  onClose,
}: CanonAgentPanelProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) ?? null,
    [agents, selectedAgentId]
  );

  const handleHire = useCallback(() => {
    if (!selectedAgent || !prompt.trim()) return;
    onStartRun(selectedAgent.id, prompt.trim());
    setPrompt('');
  }, [selectedAgent, prompt, onStartRun]);

  const handleQuickPrompt = useCallback((text: string) => {
    setPrompt(text);
  }, []);

  useEffect(() => {
    if (selectedAgentId && !agents.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(null);
    }
  }, [agents, selectedAgentId]);

  const isRunning = runs.some((r) => r.status === 'running' || r.status === 'queued');
  const canHire = Boolean(selectedAgentId && prompt.trim() && !isRunning);

  const formatLatency = (latency?: number) => {
    if (!latency) return null;
    if (latency >= 1000) {
      return `${(latency / 1000).toFixed(1)}s`;
    }
    return `${latency}ms`;
  };

  return (
    <Panel>
      <Header>
        <HeaderTitle>
          <HeaderIcon>🤖</HeaderIcon>
          Hire Agent
        </HeaderTitle>
        <CloseButton onClick={onClose}>×</CloseButton>
      </Header>

      <Content>
        <Section>
          <SectionTitle>Available Agents</SectionTitle>
          <AgentList>
            {agents.length === 0 && (
              <EmptyRuns>No agents available yet.</EmptyRuns>
            )}
            {agents.map((agent) => (
              <AgentCard
                key={agent.id}
                $selected={selectedAgentId === agent.id}
                onClick={() => setSelectedAgentId(agent.id)}
              >
                <AgentHeader>
                  <AgentName>{agent.name}</AgentName>
                  <AgentPrice>${agent.price_usd.toFixed(2)}</AgentPrice>
                </AgentHeader>
                <AgentDescription>{agent.description}</AgentDescription>
                <AgentTasks>
                  {agent.tasks.map((task) => (
                    <TaskTag key={task}>{task}</TaskTag>
                  ))}
                </AgentTasks>
              </AgentCard>
            ))}
          </AgentList>
        </Section>

        {selectedAgent && (
          <PromptSection>
            <SectionTitle>Your Instructions</SectionTitle>
            <QuickPrompts>
              {QUICK_PROMPTS.map((text) => (
                <QuickPrompt key={text} onClick={() => handleQuickPrompt(text)}>
                  {text}
                </QuickPrompt>
              ))}
            </QuickPrompts>
            <PromptTextarea
              placeholder={`Tell ${selectedAgent.name} what you need...`}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <CostEstimate>
              <CostLabel>Estimated cost:</CostLabel>
              <CostValue>${selectedAgent.price_usd.toFixed(2)}</CostValue>
            </CostEstimate>
            <HireButton
              $disabled={!canHire}
              onClick={handleHire}
              disabled={!canHire}
            >
              {isRunning ? 'Agent Running...' : `Hire ${selectedAgent.name.split(' ')[0]}`}
            </HireButton>
          </PromptSection>
        )}

        <Section>
          <SectionTitle>Run History</SectionTitle>
          {runs.length > 0 ? (
            <RunHistory>
              {runs.slice(0, 10).map((run) => (
                <RunItem key={run.id} $status={run.status} $active={run.id === activeRunId}>
                  <RunHeader>
                    <RunAgent>{run.agent_name.replace(' Agent', '')}</RunAgent>
                    <RunStatusGroup>
                      <RunStatus $status={run.status}>
                        {run.status === 'queued' && '…'}
                        {run.status === 'running' && '⏳'}
                        {run.status === 'completed' && '✓'}
                        {run.status === 'failed' && '✗'}
                        {run.status === 'cancelled' && '○'}
                        {run.status}
                      </RunStatus>
                      {(run.status === 'running' || run.status === 'queued') && (
                        <CancelButton onClick={() => onCancelRun(run.id)}>
                          Cancel
                        </CancelButton>
                      )}
                    </RunStatusGroup>
                  </RunHeader>
                  <RunPrompt>{run.prompt}</RunPrompt>
                  <RunMeta>
                    <span>${run.cost_usd.toFixed(2)}</span>
                    {run.latency_ms !== undefined && (
                      <span>Latency {formatLatency(run.latency_ms)}</span>
                    )}
                    {run.token_count !== undefined && (
                      <span>{run.token_count} tokens</span>
                    )}
                  </RunMeta>
                  {run.output_preview && (
                    <RunOutput>{run.output_preview}</RunOutput>
                  )}
                  {run.status === 'completed' && (
                    <RunActions>
                      <ApplyButton onClick={() => onApplyRunResult(run.id, 'append')}>
                        Insert
                      </ApplyButton>
                      <ApplyButton onClick={() => onApplyRunResult(run.id, 'replace')}>
                        Replace
                      </ApplyButton>
                    </RunActions>
                  )}
                </RunItem>
              ))}
            </RunHistory>
          ) : (
            <EmptyRuns>No runs yet. Hire an agent to get started!</EmptyRuns>
          )}
        </Section>
      </Content>
    </Panel>
  );
}
