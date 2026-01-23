'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { NpcTvGlyph } from '@/components/icons/BackbayGlyphs';
import type { Channel } from '../types';

// =============================================================================
// Animations
// =============================================================================

const pulse = keyframes`
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
`;

const orbGlow = keyframes`
  0%, 100% {
    box-shadow: 0 0 3px #8b1538, 0 0 6px #8b153880;
  }
  50% {
    box-shadow: 0 0 5px #8b1538, 0 0 10px #8b1538a0;
  }
`;

const waveRadiate = keyframes`
  0%, 100% {
    opacity: 0.4;
    stroke-width: 1.2;
  }
  50% {
    opacity: 1;
    stroke-width: 1.5;
  }
`;

const dotPulse = keyframes`
  0%, 100% {
    opacity: 0.6;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
`;

const slideIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const fadeIn = keyframes`
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const WidgetContainer = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  height: 100%;
`;

const TriggerButton = styled.button<{ $hasLive: boolean; $isExpanded: boolean }>`
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ $isExpanded, theme }) =>
    $isExpanded ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ $isExpanded, theme }) =>
    $isExpanded ? theme.colors.borderMid : 'transparent'};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.borderMid};
  }
`;

const GlyphWrapper = styled.div<{ $hasLive: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ $hasLive, theme }) =>
    $hasLive ? theme.colors.gold : theme.colors.textMuted};
  transition: color 0.15s ease;

  ${TriggerButton}:hover & {
    color: ${({ theme }) => theme.colors.gold};
    filter: drop-shadow(0 0 3px ${({ theme }) => theme.colors.gold}40);
  }

  /* Animate TV internal elements when live */
  ${({ $hasLive, theme }) =>
    $hasLive &&
    css`
      .tv-wave-1 {
        animation: ${waveRadiate} 1.2s ease-in-out infinite;
      }
      .tv-wave-2 {
        animation: ${waveRadiate} 1.2s ease-in-out infinite 0.3s;
      }
      .tv-dot {
        fill: ${theme.colors.crimson};
        animation: ${dotPulse} 1s ease-in-out infinite;
        transform-origin: center;
        transform-box: fill-box;
      }
    `}
`;

const StatusOrb = styled.div<{ $status: 'live' | 'busy' | 'idle' }>`
  position: absolute;
  top: 3px;
  right: 3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;

  ${({ $status }) => {
    switch ($status) {
      case 'live':
        return css`
          background: radial-gradient(
            circle at 35% 35%,
            #c44 0%,
            #8b1538 40%,
            #5a0f24 100%
          );
          box-shadow:
            0 0 3px #8b1538,
            0 0 6px #8b153880,
            inset 0 -1px 1px rgba(0, 0, 0, 0.4),
            inset 0 1px 1px rgba(255, 150, 150, 0.3);
          animation: ${orbGlow} 2s ease-in-out infinite;
        `;
      case 'busy':
        return css`
          background: radial-gradient(
            circle at 35% 35%,
            #d4a84b 0%,
            #a67c30 40%,
            #6b4f1f 100%
          );
          box-shadow:
            0 0 2px #a67c30,
            0 0 4px #a67c3060,
            inset 0 -1px 1px rgba(0, 0, 0, 0.4),
            inset 0 1px 1px rgba(255, 220, 150, 0.3);
          animation: ${orbGlow} 3s ease-in-out infinite;
        `;
      case 'idle':
      default:
        return css`
          background: radial-gradient(
            circle at 35% 35%,
            #555 0%,
            #3a3a3a 50%,
            #222 100%
          );
          box-shadow:
            inset 0 -1px 1px rgba(0, 0, 0, 0.5),
            inset 0 1px 1px rgba(255, 255, 255, 0.08);
        `;
    }
  }}
`;

const DropdownPanel = styled.div<{ $visible: boolean }>`
  position: absolute;
  bottom: calc(100% + 8px);
  right: 0;
  width: 240px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: ${({ theme }) => theme.shadows.window};
  overflow: hidden;
  z-index: 10000;

  ${({ $visible }) =>
    $visible
      ? css`
          animation: ${slideIn} 0.15s ease-out forwards;
        `
      : css`
          display: none;
        `}
`;

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgRaised} 0%,
    ${({ theme }) => theme.colors.bgSurface} 100%
  );
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const PanelTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const Logo = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.05em;

  span {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const LiveIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.crimson};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.1em;

  &::before {
    content: '';
    width: 4px;
    height: 4px;
    background: ${({ theme }) => theme.colors.textBright};
    border-radius: 50%;
    animation: ${fadeIn} 0.5s ease-in-out infinite alternate;
  }
`;

const ChannelList = styled.div`
  max-height: 200px;
  overflow-y: auto;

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

const ChannelItem = styled.button`
  width: 100%;
  padding: 10px 12px;
  background: transparent;
  border: none;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:last-child {
    border-bottom: none;
  }
`;

const ChannelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const ChannelInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
`;

const ChannelDot = styled.div<{ $isLive: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: ${({ $isLive, theme }) =>
    $isLive ? theme.colors.crimson : theme.colors.textMuted};
  ${({ $isLive }) =>
    $isLive &&
    css`
      animation: ${pulse} 1.5s ease-in-out infinite;
    `}
`;

const ChannelName = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ViewerCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
`;

const ActivitySnippet = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const EmptyState = styled.div`
  padding: 20px 12px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PanelFooter = styled.div`
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const OpenAppButton = styled.button`
  width: 100%;
  padding: 8px 12px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.goldGlow};
  }
`;

// =============================================================================
// Component
// =============================================================================

export interface TaskbarWidgetProps {
  channels: Channel[];
  onOpenApp: () => void;
  onSelectChannel: (agentId: string) => void;
}

export function TaskbarWidget({
  channels,
  onOpenApp,
  onSelectChannel,
}: TaskbarWidgetProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const liveChannels = channels.filter((c) => c.isLive);
  const liveCount = liveChannels.length;
  const displayChannels = liveChannels.slice(0, 5);

  // Handle mouse enter with slight delay for smoother UX
  const handleMouseEnter = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsExpanded(true);
  }, []);

  // Handle mouse leave with delay to prevent flicker
  const handleMouseLeave = useCallback(() => {
    timeoutRef.current = setTimeout(() => {
      setIsExpanded(false);
    }, 150);
  }, []);

  // Handle channel click
  const handleChannelClick = useCallback(
    (agentId: string) => {
      onSelectChannel(agentId);
      onOpenApp();
      setIsExpanded(false);
    },
    [onSelectChannel, onOpenApp]
  );

  // Handle open app click
  const handleOpenApp = useCallback(() => {
    onOpenApp();
    setIsExpanded(false);
  }, [onOpenApp]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // Truncate activity text
  const truncateActivity = (activity: string, maxLength = 32) => {
    if (activity.length <= maxLength) return activity;
    return activity.slice(0, maxLength - 3) + '...';
  };

  // Format viewer count
  const formatViewers = (count: number) => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}k`;
    }
    return count.toString();
  };

  return (
    <WidgetContainer
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <TriggerButton
        $hasLive={liveCount > 0}
        $isExpanded={isExpanded}
        title={`npc.tv - ${liveCount} live`}
      >
        <GlyphWrapper $hasLive={liveCount > 0}>
          <NpcTvGlyph size={16} />
        </GlyphWrapper>
        <StatusOrb
          $status={liveCount >= 3 ? 'live' : liveCount > 0 ? 'busy' : 'idle'}
        />
      </TriggerButton>

      <DropdownPanel $visible={isExpanded}>
        <PanelHeader>
          <PanelTitle>
            <Logo>
              npc<span>.tv</span>
            </Logo>
          </PanelTitle>
          {liveCount > 0 && <LiveIndicator>LIVE</LiveIndicator>}
        </PanelHeader>

        <ChannelList>
          {displayChannels.length === 0 ? (
            <EmptyState>No agents streaming</EmptyState>
          ) : (
            displayChannels.map((channel) => (
              <ChannelItem
                key={channel.agent.id}
                onClick={() => handleChannelClick(channel.agent.id)}
              >
                <ChannelHeader>
                  <ChannelInfo>
                    <ChannelDot $isLive={channel.isLive} />
                    <ChannelName>{channel.agent.name}</ChannelName>
                  </ChannelInfo>
                  <ViewerCount>
                    &#x1F441; {formatViewers(channel.agent.viewerCount)}
                  </ViewerCount>
                </ChannelHeader>
                <ActivitySnippet>
                  {truncateActivity(channel.agent.currentActivity)}
                </ActivitySnippet>
              </ChannelItem>
            ))
          )}
        </ChannelList>

        <PanelFooter>
          <OpenAppButton onClick={handleOpenApp}>
            Open npc.tv
          </OpenAppButton>
        </PanelFooter>
      </DropdownPanel>
    </WidgetContainer>
  );
}
