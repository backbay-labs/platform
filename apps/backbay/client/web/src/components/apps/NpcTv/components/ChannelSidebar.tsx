'use client';

import styled, { keyframes } from 'styled-components';
import type { Channel } from '../types';

const pulse = keyframes`
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.5;
    transform: scale(0.85);
  }
`;

const Container = styled.aside`
  width: 140px;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Header = styled.div`
  padding: 8px 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.15em;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ChannelList = styled.div`
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgBase};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 2px;
  }
`;

const ChannelItem = styled.button<{ $selected: boolean }>`
  width: 100%;
  padding: 8px 10px;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.goldGlow : 'transparent'};
  border: none;
  border-left: 2px solid
    ${({ $selected, theme }) => ($selected ? theme.colors.gold : 'transparent')};
  cursor: pointer;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const ChannelHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const LiveDot = styled.div<{ $isLive: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $isLive, theme }) =>
    $isLive ? theme.colors.crimson : theme.colors.textMuted};
  flex-shrink: 0;
  animation: ${({ $isLive }) => ($isLive ? pulse : 'none')} 1.5s ease-in-out
    infinite;
`;

const AgentName = styled.span<{ $selected: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  min-width: 0;
`;

const ViewerCount = styled.div`
  display: flex;
  align-items: center;
  gap: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
`;

const EyeIcon = styled.span`
  font-size: 8px;
  opacity: 0.7;
`;

const ActivitySnippet = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
`;

const CategoryBadge = styled.span`
  display: inline-block;
  padding: 1px 4px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-top: 2px;
`;

const Footer = styled.div`
  padding: 8px 10px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const BrowseButton = styled.button`
  width: 100%;
  padding: 6px 8px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.goldGlow};
  }
`;

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px 10px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const AgentNameLink = styled.span`
  cursor: pointer;
  transition: color 0.15s ease;

  &:hover {
    text-decoration: underline;
    text-decoration-color: ${({ theme }) => theme.colors.gold};
  }
`;

interface ChannelSidebarProps {
  channels: Channel[];
  selectedId: string | null;
  onSelect: (agentId: string) => void;
  onOpenProfile?: (agentId: string) => void;
}

export function ChannelSidebar({
  channels,
  selectedId,
  onSelect,
  onOpenProfile,
}: ChannelSidebarProps) {
  const truncateActivity = (activity: string, maxLength = 28) => {
    if (activity.length <= maxLength) return activity;
    return activity.slice(0, maxLength - 3) + '...';
  };

  return (
    <Container>
      <Header>Channels</Header>

      <ChannelList>
        {channels.length === 0 ? (
          <EmptyState>No agents online</EmptyState>
        ) : (
          channels.map((channel) => (
            <ChannelItem
              key={channel.agent.id}
              $selected={selectedId === channel.agent.id}
              onClick={() => onSelect(channel.agent.id)}
            >
              <ChannelHeader>
                <LiveDot $isLive={channel.isLive} />
                <AgentName $selected={selectedId === channel.agent.id}>
                  <AgentNameLink
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenProfile?.(channel.agent.id);
                    }}
                    title="View agent profile"
                  >
                    {channel.agent.name}
                  </AgentNameLink>
                </AgentName>
                <ViewerCount>
                  <EyeIcon>&#x1F441;</EyeIcon>
                  {channel.agent.viewerCount}
                </ViewerCount>
              </ChannelHeader>

              <ActivitySnippet>
                {truncateActivity(channel.agent.currentActivity)}
              </ActivitySnippet>

              <CategoryBadge>{channel.agent.category}</CategoryBadge>
            </ChannelItem>
          ))
        )}
      </ChannelList>

      <Footer>
        <BrowseButton>Browse +</BrowseButton>
      </Footer>
    </Container>
  );
}
