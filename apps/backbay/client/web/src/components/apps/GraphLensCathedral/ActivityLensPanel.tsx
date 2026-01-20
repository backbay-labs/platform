'use client';

import { useCallback, useMemo, useState } from 'react';
import styled from 'styled-components';

import type {
  ActivityFocusState,
  ActivityLensPayload,
  ActivityWindowId,
  EvidenceItem,
  NextAction,
  OpenLoop,
} from '@/types/activityLens';
import type { ActionType } from '@/types/primitives';
import { LensConsole } from '@/components/shared/Console';
import { useLensStore } from '@/state/lensStore';

interface ActivityLensPanelProps {
  payload: ActivityLensPayload;
  className?: string;
  statusLabel?: string;
}

const Panel = styled.aside`
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: 16px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: linear-gradient(160deg, rgba(6, 7, 10, 0.95), rgba(12, 12, 16, 0.98));
  overflow: hidden;
`;

const PanelHeader = styled.div`
  padding: 14px 16px 10px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(5, 6, 9, 0.9);
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  letter-spacing: 0.26em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const RangeText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TabsRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const Tabs = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
`;

const Tab = styled.button<{ $active: boolean }>`
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid
    ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.borderMid)};
  background: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.18)' : 'transparent')};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textDim)};
  transition: all 0.2s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    border-color: ${({ theme }) => theme.colors.goldDim};
  }
`;

const FocusBadge = styled.div<{ $state: ActivityFocusState }>`
  padding: 4px 10px;
  border-radius: 999px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  border: 1px solid
    ${({ $state, theme }) => {
      if ($state === 'drifting') return theme.colors.gold;
      if ($state === 'refocus') return theme.colors.crimson;
      return theme.colors.steel;
    }};
  color: ${({ $state, theme }) => {
    if ($state === 'drifting') return theme.colors.gold;
    if ($state === 'refocus') return theme.colors.crimson;
    return theme.colors.steelBright;
  }};
  background: ${({ $state, theme }) => {
    if ($state === 'drifting') return theme.colors.goldGlow;
    if ($state === 'refocus') return theme.colors.crimsonGlow;
    return theme.colors.steelGlow;
  }};
`;

const FocusStack = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
`;

const ResetButton = styled.button`
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

const PanelBody = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
`;

const Section = styled.section`
  padding: 14px 16px 18px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const SectionMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ConfidencePill = styled.span<{ $tone: 'high' | 'medium' | 'low' }>`
  padding: 3px 8px;
  border-radius: 999px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  border: 1px solid
    ${({ $tone, theme }) =>
      $tone === 'high'
        ? theme.colors.gold
        : $tone === 'medium'
          ? theme.colors.steel
          : theme.colors.crimsonDim};
  color: ${({ $tone, theme }) =>
    $tone === 'high'
      ? theme.colors.gold
      : $tone === 'medium'
        ? theme.colors.steelBright
        : theme.colors.crimson};
  background: ${({ $tone, theme }) =>
    $tone === 'high'
      ? theme.colors.goldGlow
      : $tone === 'medium'
        ? theme.colors.steelGlow
        : theme.colors.crimsonGlow};
`;

const ExplainButton = styled.button`
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

const SummaryText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.7;
`;

const EventList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const EventCard = styled.div`
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(8, 9, 13, 0.75);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const EventTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
`;

const EventSummary = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBright};
`;

const EventMeta = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EventWhy = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const EvidenceRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
`;

const EvidenceChip = styled.a`
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  background: rgba(10, 10, 12, 0.8);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  text-decoration: none;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.goldDim};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const EvidenceMeta = styled.span`
  margin-left: 6px;
  font-size: 8px;
  letter-spacing: 0.18em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const GridSplit = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
`;

const SubSection = styled.div`
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(7, 8, 12, 0.7);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SubSectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 10px;
`;

const LoopList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const LoopCard = styled.div`
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(8, 8, 12, 0.75);
`;

const LoopHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const LoopTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBright};
`;

const StatusPill = styled.span<{ $status: OpenLoop['status'] }>`
  padding: 2px 6px;
  border-radius: 999px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  border: 1px solid
    ${({ $status, theme }) => {
      if ($status === 'blocked') return theme.colors.crimsonDim;
      if ($status === 'waiting') return theme.colors.steel;
      if ($status === 'stale') return theme.colors.goldDim;
      return theme.colors.gold;
    }};
  color: ${({ $status, theme }) => {
    if ($status === 'blocked') return theme.colors.crimson;
    if ($status === 'waiting') return theme.colors.steelBright;
    if ($status === 'stale') return theme.colors.goldDim;
    return theme.colors.gold;
  }};
`;

const LoopMeta = styled.div`
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const Meter = styled.div`
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  margin-top: 8px;
  overflow: hidden;
`;

const MeterFill = styled.div<{ $value: number }>`
  height: 100%;
  width: ${({ $value }) => Math.min(100, Math.max(0, $value * 100))}%;
  background: linear-gradient(90deg, rgba(212, 168, 75, 0.4), rgba(212, 168, 75, 0.9));
`;

const ActionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const ActionCard = styled.div`
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: rgba(9, 9, 13, 0.75);
`;

const ActionHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
`;

const ActionLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBright};
`;

const ActionTypeTag = styled.span`
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

const ActionReason = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const ActionImpact = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ActionFooter = styled.div`
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const ActionButton = styled.button<{ disabled?: boolean }>`
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  opacity: ${({ disabled }) => (disabled ? 0.5 : 1)};
`;

const EmptyState = styled.div`
  padding: 12px;
  border-radius: 12px;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ConsoleSection = styled(Section)`
  background: rgba(5, 6, 10, 0.75);
`;

const ConsoleFrame = styled.div`
  border-radius: 14px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow: hidden;
`;

const windowLabels: Record<ActivityWindowId, string> = {
  now: 'Now',
  '1h': '1h',
  '24h': '24h',
  xday: 'X-day',
};

const ACTION_TYPE_MAP: Record<string, ActionType> = {
  open_artifact: 'focus',
  create_note: 'annotate',
  create_task: 'split',
  defer: 'defer',
  request_clarification: 'link',
  rerun: 'rerun',
};

const ACTION_LABELS: Partial<Record<ActionType, string>> = {
  focus: 'Open',
  annotate: 'Note',
  split: 'Task',
  link: 'Clarify',
  defer: 'Defer',
  rerun: 'Rerun',
};

function formatRelativeAge(timestamp: number, now: number): string {
  const diffMs = Math.max(0, now - timestamp);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function getConfidenceTone(value: number): 'high' | 'medium' | 'low' {
  if (value >= 0.75) return 'high';
  if (value >= 0.55) return 'medium';
  return 'low';
}

function formatActionType(value: string) {
  return value.replace(/_/g, ' ');
}

function renderEvidenceChip(item: EvidenceItem) {
  if (item.url) {
    return (
      <EvidenceChip key={item.id} href={item.url}>
        {item.title}
        <EvidenceMeta>{item.source}</EvidenceMeta>
      </EvidenceChip>
    );
  }

  return (
    <EvidenceChip key={item.id} as="span">
      {item.title}
      <EvidenceMeta>{item.source}</EvidenceMeta>
    </EvidenceChip>
  );
}

function renderOpenLoop(loop: OpenLoop, now: number) {
  return (
    <LoopCard key={loop.id}>
      <LoopHeader>
        <LoopTitle>{loop.title}</LoopTitle>
        <StatusPill $status={loop.status}>{loop.status}</StatusPill>
      </LoopHeader>
      <LoopMeta>
        <span>Owner {loop.owner ?? 'Unassigned'}</span>
        <span>{loop.lastTouchedTs ? formatRelativeAge(loop.lastTouchedTs, now) : 'No touch'}</span>
      </LoopMeta>
      <Meter>
        <MeterFill $value={loop.urgency} />
      </Meter>
    </LoopCard>
  );
}

function renderAction(
  action: NextAction,
  mappedType: ActionType | null,
  onPropose: (nextAction: NextAction, actionType: ActionType) => void
) {
  const disabled = mappedType == null;
  return (
    <ActionCard key={action.id}>
      <ActionHeader>
        <ActionLabel>{action.label}</ActionLabel>
        <ActionTypeTag>{formatActionType(action.actionType)}</ActionTypeTag>
      </ActionHeader>
      <ActionReason>{action.reason}</ActionReason>
      {action.impactPreview ? <ActionImpact>{action.impactPreview}</ActionImpact> : null}
      <ActionFooter>
        <RangeText>Confirm required</RangeText>
        <ActionButton
          type="button"
          disabled={disabled}
          onClick={() => (mappedType ? onPropose(action, mappedType) : null)}
        >
          Propose
        </ActionButton>
      </ActionFooter>
    </ActionCard>
  );
}

export function ActivityLensPanel({ payload, className, statusLabel }: ActivityLensPanelProps) {
  const [activeWindowId, setActiveWindowId] = useState<ActivityWindowId>(
    payload.defaults.activeWindowId
  );
  const activeWindow = payload.windows[activeWindowId];
  const now = Date.now();
  const showCommand = useLensStore((s) => s.showCommand);

  const evidenceById = useMemo(() => {
    return new Map(activeWindow.evidence.map((item) => [item.id, item]));
  }, [activeWindow.evidence]);

  const summaryConfidenceTone = getConfidenceTone(activeWindow.summary.confidence);
  const focusLabel =
    activeWindow.focusState === 'refocus' ? 'refocus' : activeWindow.focusState;

  const handlePropose = useCallback(
    (nextAction: NextAction, actionType: ActionType) => {
      const command = {
        type: actionType,
        targetId: nextAction.target.id,
        timestamp: Date.now(),
      };
      showCommand(command, `${nextAction.label}. ${nextAction.reason}`);
    },
    [showCommand]
  );

  const tabLabels = {
    ...windowLabels,
    xday: `${payload.defaults.xdayDays}d`,
  } satisfies Record<ActivityWindowId, string>;

  return (
    <Panel className={className}>
      <PanelHeader>
        <HeaderTop>
          <div>
            <Title>Activity Lens</Title>
            <RangeText>
              Updated {formatRelativeAge(activeWindow.updatedAt, now)}
              {statusLabel ? ` · ${statusLabel}` : null}
            </RangeText>
          </div>
        </HeaderTop>
        <TabsRow>
          <Tabs>
            {(Object.keys(windowLabels) as ActivityWindowId[]).map((windowId) => (
              <Tab
                key={windowId}
                $active={windowId === activeWindowId}
                onClick={() => setActiveWindowId(windowId)}
              >
                {tabLabels[windowId]}
              </Tab>
            ))}
          </Tabs>
          <FocusStack>
            <FocusBadge $state={activeWindow.focusState}>{focusLabel}</FocusBadge>
            {activeWindow.focusState === 'steady' ? null : (
              <ResetButton type="button">Re-align</ResetButton>
            )}
          </FocusStack>
        </TabsRow>
      </PanelHeader>
      <PanelBody>
        <Section>
          <SectionHeader>
            <SectionTitle>Narrative Summary</SectionTitle>
            <SectionMeta>
              <ConfidencePill $tone={summaryConfidenceTone}>
                {Math.round(activeWindow.summary.confidence * 100)}%
              </ConfidencePill>
              <ExplainButton type="button">Explain</ExplainButton>
            </SectionMeta>
          </SectionHeader>
          <SummaryText>{activeWindow.summary.summary}</SummaryText>
        </Section>
        <Section>
          <SectionHeader>
            <SectionTitle>Signals & Evidence</SectionTitle>
          </SectionHeader>
          {activeWindow.events.length === 0 ? (
            <EmptyState>No signal activity in this window</EmptyState>
          ) : (
            <EventList>
              {activeWindow.events.map((event) => {
                const evidence = evidenceById.get(event.evidenceId);
                const confidenceTone = getConfidenceTone(event.confidence);
                return (
                  <EventCard key={event.id}>
                    <EventTop>
                      <EventSummary>{event.summary}</EventSummary>
                      <ConfidencePill $tone={confidenceTone}>
                        {Math.round(event.confidence * 100)}%
                      </ConfidencePill>
                    </EventTop>
                    <EventMeta>
                      {event.source} · {event.actor} · {formatRelativeAge(event.ts, now)}
                    </EventMeta>
                    {evidence?.excerpt ? <EventWhy>{evidence.excerpt}</EventWhy> : null}
                  </EventCard>
                );
              })}
            </EventList>
          )}
          {activeWindow.evidence.length === 0 ? null : (
            <EvidenceRow>{activeWindow.evidence.map(renderEvidenceChip)}</EvidenceRow>
          )}
        </Section>
        <Section>
          <SectionHeader>
            <SectionTitle>Open Loops & Next Actions</SectionTitle>
          </SectionHeader>
          <GridSplit>
            <SubSection>
              <SubSectionTitle>Open Loops</SubSectionTitle>
              {activeWindow.openLoops.length === 0 ? (
                <EmptyState>No open loops in this window</EmptyState>
              ) : (
                <LoopList>
                  {activeWindow.openLoops.map((loop) => renderOpenLoop(loop, now))}
                </LoopList>
              )}
            </SubSection>
            <SubSection>
              <SubSectionTitle>Next Actions</SubSectionTitle>
              {activeWindow.nextActions.length === 0 ? (
                <EmptyState>No actions suggested</EmptyState>
              ) : (
                <ActionList>
                  {activeWindow.nextActions.map((action) =>
                    renderAction(action, ACTION_TYPE_MAP[action.actionType] ?? null, handlePropose)
                  )}
                </ActionList>
              )}
            </SubSection>
          </GridSplit>
        </Section>
        <ConsoleSection>
          <SectionHeader>
            <SectionTitle>Lens Console</SectionTitle>
          </SectionHeader>
          <ConsoleFrame>
            <LensConsole actionLabels={ACTION_LABELS} />
          </ConsoleFrame>
        </ConsoleSection>
      </PanelBody>
    </Panel>
  );
}
