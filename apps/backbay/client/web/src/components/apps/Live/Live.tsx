'use client';

import { useState, useEffect, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { SeverityBadge } from '@/components/shared/SeverityBadge';
import { useEventStore, stubEvents } from '@/state/eventStore';
import type { EventCategory, LiveEvent } from '@/types/events';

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

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Icon = styled.span`
  font-size: 24px;
  color: ${({ theme }) => theme.colors.gold};
`;

const LiveDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.steelBright};
  animation: ${pulse} 1.5s ease-in-out infinite;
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
  overflow-y: auto;
  padding: 16px 20px;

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

// Filter Bar
const FilterBar = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
`;

const FilterLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  display: flex;
  align-items: center;
`;

const FilterButton = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  padding: 6px 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $active, theme }) =>
    $active
      ? `
        background: ${theme.colors.goldGlow};
        border: 1px solid ${theme.colors.gold};
        color: ${theme.colors.gold};
      `
      : `
        background: transparent;
        border: 1px solid ${theme.colors.borderMid};
        color: ${theme.colors.textDim};
        &:hover { border-color: ${theme.colors.textMuted}; color: ${theme.colors.textBase}; }
      `}
`;

// Strip Sections
const StripSection = styled.div`
  margin-bottom: 16px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const StripTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
`;

const StripItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }
`;

const StripLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const RunningDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.steelBright};
  animation: ${pulse} 1s ease-in-out infinite;
`;

const WarningDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #c9a227;
`;

const StripAction = styled.button`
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

// Event Feed
const FeedTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const EventList = styled.div`
  display: flex;
  flex-direction: column;
`;

const EventRow = styled.div`
  display: grid;
  grid-template-columns: 80px 80px 1fr 40px;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  align-items: center;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    margin: 0 -12px;
    padding-left: 12px;
    padding-right: 12px;
  }
`;

const EventTime = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const CategoryBadge = styled.span<{ $category: EventCategory }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;

  ${({ $category, theme }) => {
    switch ($category) {
      case 'MARKET':
        return `background: ${theme.colors.goldGlow}; color: ${theme.colors.gold};`;
      case 'OPS':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'VERIFY':
        return `background: rgba(46, 204, 113, 0.15); color: #2ecc71;`;
      case 'SECURITY':
        return `background: rgba(255, 107, 107, 0.15); color: #ff6b6b;`;
      case 'PLAY':
        return `background: rgba(139, 105, 20, 0.15); color: #b8860b;`;
      default:
        return `background: rgba(136, 136, 136, 0.15); color: #888;`;
    }
  }}
`;

const EventTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const EventAction = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 4px 6px;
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

const LoadMoreButton = styled.button`
  width: 100%;
  padding: 12px;
  margin-top: 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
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

type TabId = 'feed' | 'now-running' | 'at-risk';

interface LiveProps {
  id: string;
}

const categoryFilters: { id: EventCategory | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'MARKET', label: 'Market' },
  { id: 'OPS', label: 'Ops' },
  { id: 'VERIFY', label: 'Verify' },
  { id: 'SECURITY', label: 'Security' },
];

export function Live({ id }: LiveProps) {
  const [activeTab, setActiveTab] = useState<TabId>('feed');
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | 'ALL'>('ALL');

  const { events, addEvents } = useEventStore();

  // Initialize with stub events on mount
  useEffect(() => {
    if (events.length === 0) {
      addEvents(stubEvents);
    }
  }, [events.length, addEvents]);

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'ALL') return events;
    return events.filter((e) => e.category === categoryFilter);
  }, [events, categoryFilter]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const hours = date.getHours().toString().padStart(2, '0');
    const mins = date.getMinutes().toString().padStart(2, '0');
    const secs = date.getSeconds().toString().padStart(2, '0');
    return `${hours}:${mins}:${secs}`;
  };

  // Mock data for strips
  const nowRunning = [
    { id: 'JOB-4a2f', label: 'Citadel render batch (2/8 complete)' },
    { id: 'JOB-7c1e', label: 'Gate verification suite' },
    { id: 'JOB-9d3b', label: 'Proof anchoring (pending)' },
  ];

  const atRisk = [
    { id: 'NODE-REL-003', label: 'Policy violation detected' },
    { id: 'DISPUTE-042', label: 'Pending adjudication' },
  ];

  return (
    <Container>
      <Header>
        <TitleRow>
          <Icon>◉</Icon>
          <Title>Live</Title>
          <LiveDot />
        </TitleRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'feed'} onClick={() => setActiveTab('feed')}>
          ◉ Feed
        </Tab>
        <Tab $active={activeTab === 'now-running'} onClick={() => setActiveTab('now-running')}>
          Now Running
        </Tab>
        <Tab $active={activeTab === 'at-risk'} onClick={() => setActiveTab('at-risk')}>
          At Risk
        </Tab>
      </TabBar>

      <ContentArea>
        <FilterBar>
          <FilterLabel>Filter:</FilterLabel>
          {categoryFilters.map((filter) => (
            <FilterButton
              key={filter.id}
              $active={categoryFilter === filter.id}
              onClick={() => setCategoryFilter(filter.id)}
            >
              {filter.label}
            </FilterButton>
          ))}
        </FilterBar>

        <StripSection>
          <StripTitle>Now Running</StripTitle>
          {nowRunning.map((item) => (
            <StripItem key={item.id}>
              <StripLabel>
                <RunningDot />
                {item.id}: {item.label}
              </StripLabel>
              <StripAction>→</StripAction>
            </StripItem>
          ))}
        </StripSection>

        <StripSection>
          <StripTitle>At Risk</StripTitle>
          {atRisk.map((item) => (
            <StripItem key={item.id}>
              <StripLabel>
                <WarningDot />
                {item.id}: {item.label}
              </StripLabel>
              <StripAction>→</StripAction>
            </StripItem>
          ))}
        </StripSection>

        <FeedTitle>Event Feed</FeedTitle>
        <EventList>
          {filteredEvents.map((event: LiveEvent) => (
            <EventRow key={event.event_id}>
              <EventTime>{formatTime(event.timestamp)}</EventTime>
              <CategoryBadge $category={event.category}>{event.category}</CategoryBadge>
              <EventTitle>{event.title}</EventTitle>
              <EventAction>→</EventAction>
            </EventRow>
          ))}
        </EventList>

        <LoadMoreButton>LOAD MORE</LoadMoreButton>
      </ContentArea>

      <Footer>
        <FooterItem>◉ LIVE v0.1.0</FooterItem>
        <FooterItem>EVENTS: {events.length} (24h)</FooterItem>
        <FooterItem>INSTANCE: LIV-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}
