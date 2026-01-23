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

const SidebarTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--text-bright);
`;

const ProgramList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
`;

const ProgramItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 12px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  border-radius: 4px;
  cursor: pointer;
  margin-bottom: 6px;
  transition: all 0.15s ease;

  &:hover {
    background: var(--bg-raised);
  }
`;

const ProgramTitle = styled.div`
  font-size: 14px;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const ProgramMeta = styled.div`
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
  width: 320px;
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

const TimelineCard = styled.div`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 18px;
`;

const TimelineItem = styled.div`
  display: flex;
  gap: 12px;
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const TimelineDot = styled.div<{ $variant?: 'active' | 'upcoming' }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-top: 4px;
  background: ${({ $variant }) =>
    $variant === 'active' ? 'var(--accent)' : 'var(--border-mid)'};
`;

const TimelineContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const TimelineTitle = styled.div`
  font-size: 13px;
  color: var(--text-bright);
`;

const TimelineMeta = styled.div`
  font-size: 11px;
  color: var(--text-dim);
`;

const CheckInGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(140px, 1fr));
  gap: 12px;
`;

const CheckInCard = styled(motion.div)`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const CheckInLabel = styled.div`
  font-size: 11px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const CheckInValue = styled.div`
  font-size: 14px;
  color: var(--text-bright);
`;

const CommunityCard = styled.div`
  background: var(--bg-raised);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const CommunityTitle = styled.div`
  font-size: 12px;
  color: var(--text-bright);
`;

const CommunityMeta = styled.div`
  font-size: 10px;
  color: var(--text-muted);
`;

const PROGRAMS = [
  { id: 'recovery-30', title: '30-Day Stabilization', meta: 'Daily check-ins · 128 enrolled' },
  { id: 'recovery-60', title: '60-Day Momentum', meta: 'Bi-weekly sessions · 92 enrolled' },
  { id: 'recovery-90', title: '90-Day Continuity', meta: 'Weekly sessions · 64 enrolled' },
  { id: 'caregiver', title: 'Caregiver Bridge', meta: 'Family coaching · 38 enrolled' },
];

const TIMELINE = [
  { title: 'Day 1 Intake Call', meta: 'Assessment + baseline metrics', variant: 'active' as const },
  { title: 'Day 7 Milestone', meta: 'Stability check + plan review', variant: 'upcoming' as const },
  { title: 'Day 14 Group Session', meta: 'Peer support + accountability', variant: 'upcoming' as const },
  { title: 'Day 21 Progress Review', meta: 'Outcomes + risk check', variant: 'upcoming' as const },
];

interface RecoverForeverProps {
  windowId: string;
  templateId?: string;
}

export function RecoverForever({ windowId, templateId }: RecoverForeverProps) {
  const [selectedProgram, setSelectedProgram] = useState(templateId || 'recovery-30');

  const activeProgram = PROGRAMS.find((program) => program.id === selectedProgram) ?? PROGRAMS[0];

  return (
    <Container>
      <Sidebar>
        <SidebarHeader>
          <SidebarTitle>Recover Forever</SidebarTitle>
        </SidebarHeader>
        <ProgramList>
          {PROGRAMS.map((program) => (
            <ProgramItem
              key={program.id}
              $active={program.id === activeProgram.id}
              onClick={() => setSelectedProgram(program.id)}
            >
              <ProgramTitle>{program.title}</ProgramTitle>
              <ProgramMeta>{program.meta}</ProgramMeta>
            </ProgramItem>
          ))}
        </ProgramList>
      </Sidebar>

      <Main>
        <div>
          <SectionTitle>Program Timeline</SectionTitle>
          <TimelineCard>
            {TIMELINE.map((item, index) => (
              <TimelineItem key={index}>
                <TimelineDot $variant={item.variant} />
                <TimelineContent>
                  <TimelineTitle>{item.title}</TimelineTitle>
                  <TimelineMeta>{item.meta}</TimelineMeta>
                </TimelineContent>
              </TimelineItem>
            ))}
          </TimelineCard>
        </div>

        <div>
          <SectionTitle>Check-In Schedule</SectionTitle>
          <CheckInGrid>
            {[
              { label: 'Next Call', value: 'Tomorrow · 9:00 AM' },
              { label: 'Milestone', value: 'Day 7 Review' },
              { label: 'Sponsor Match', value: '2 pending' },
            ].map((item, index) => (
              <CheckInCard
                key={item.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <CheckInLabel>{item.label}</CheckInLabel>
                <CheckInValue>{item.value}</CheckInValue>
              </CheckInCard>
            ))}
          </CheckInGrid>
        </div>
      </Main>

      <SidePanel>
        <div>
          <SectionTitle>Community Rooms</SectionTitle>
          <CommunityCard>
            <CommunityTitle>Recovery Circle · 18 active</CommunityTitle>
            <CommunityMeta>Next session: Tonight 7:00 PM</CommunityMeta>
          </CommunityCard>
          <CommunityCard>
            <CommunityTitle>Caregiver Mesh · 12 active</CommunityTitle>
            <CommunityMeta>Next session: Friday 5:00 PM</CommunityMeta>
          </CommunityCard>
        </div>

        <div>
          <SectionTitle>Crisis Playbooks</SectionTitle>
          <CommunityCard>
            <CommunityTitle>Relapse Intervention</CommunityTitle>
            <CommunityMeta>Escalation route: On-call clinician</CommunityMeta>
          </CommunityCard>
        </div>
      </SidePanel>
    </Container>
  );
}
