'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import type { AgentRun } from './types';
import { canonAgents } from './stubData';

interface CanonAgentPanelProps {
  runs: AgentRun[];
  activeRunId: string | null;
  onStartRun: (agentId: string, prompt: string) => void;
  onCancelRun: (runId: string) => void;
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

const RunItem = styled.div<{ $status: string }>`
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-left: 3px solid ${({ theme, $status }) =>
    $status === 'running' ? theme.colors.gold :
    $status === 'completed' ? theme.colors.steel :
    $status === 'failed' ? theme.colors.crimson :
    theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const RunHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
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

const RunPrompt = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RunCost = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 4px;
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
  runs,
  activeRunId,
  onStartRun,
  onCancelRun,
  onClose,
}: CanonAgentPanelProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');

  const selectedAgent = canonAgents.find((a) => a.id === selectedAgentId);

  const handleHire = useCallback(() => {
    if (!selectedAgentId || !prompt.trim()) return;
    onStartRun(selectedAgentId, prompt.trim());
    setPrompt('');
  }, [selectedAgentId, prompt, onStartRun]);

  const handleQuickPrompt = useCallback((text: string) => {
    setPrompt(text);
  }, []);

  const isRunning = runs.some((r) => r.status === 'running');
  const canHire = selectedAgentId && prompt.trim() && !isRunning;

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
            {canonAgents.map((agent) => (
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
                <RunItem key={run.id} $status={run.status}>
                  <RunHeader>
                    <RunAgent>{run.agent_name.replace(' Agent', '')}</RunAgent>
                    <RunStatus $status={run.status}>
                      {run.status === 'running' && '⏳'}
                      {run.status === 'completed' && '✓'}
                      {run.status === 'failed' && '✗'}
                      {run.status === 'cancelled' && '○'}
                      {run.status}
                      {run.status === 'running' && (
                        <CancelButton onClick={() => onCancelRun(run.id)}>
                          Cancel
                        </CancelButton>
                      )}
                    </RunStatus>
                  </RunHeader>
                  <RunPrompt>{run.prompt}</RunPrompt>
                  {run.status === 'completed' && (
                    <RunCost>${run.cost_usd.toFixed(2)}</RunCost>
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
