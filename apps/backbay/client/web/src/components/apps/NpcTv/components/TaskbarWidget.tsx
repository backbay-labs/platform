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
  bottom: calc(100% + 10px);
  right: -4px;
  width: 220px;
  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgSurface}f8 0%,
    ${({ theme }) => theme.colors.bgBase}fa 100%
  );
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 6px;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.5),
    0 2px 8px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.03);
  overflow: hidden;
  z-index: 10000;
  backdrop-filter: blur(12px);

  ${({ $visible }) =>
    $visible
      ? css`
          animation: ${slideIn} 0.12s ease-out forwards;
        `
      : css`
          display: none;
        `}
`;

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px 10px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle}80;
`;

const PanelTitle = styled.div`
  display: flex;
  align-items: baseline;
  gap: 0;
`;

const Logo = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.12em;
  text-transform: uppercase;

  span {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const LiveIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.crimson};
  text-transform: uppercase;
  letter-spacing: 0.15em;

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    background: ${({ theme }) => theme.colors.crimson};
    border-radius: 50%;
    box-shadow: 0 0 4px ${({ theme }) => theme.colors.crimson};
    animation: ${pulse} 1.5s ease-in-out infinite;
  }
`;

const ChannelList = styled.div`
  max-height: 180px;
  overflow-y: auto;
  padding: 4px 0;

  &::-webkit-scrollbar {
    width: 3px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 2px;
  }
`;

const ChannelItem = styled.button`
  width: 100%;
  padding: 8px 14px;
  background: transparent;
  border: none;
  cursor: pointer;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: all 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised}80;

    & > div:first-child span:first-of-type {
      color: ${({ theme }) => theme.colors.gold};
    }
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
  gap: 8px;
  flex: 1;
  min-width: 0;
`;

const ChannelDot = styled.div<{ $isLive: boolean }>`
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
  background: ${({ $isLive, theme }) =>
    $isLive ? theme.colors.crimson : theme.colors.textMuted};
  ${({ $isLive, theme }) =>
    $isLive &&
    css`
      box-shadow: 0 0 4px ${theme.colors.crimson}80;
      animation: ${pulse} 2s ease-in-out infinite;
    `}
`;

const ChannelName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.1s ease;
`;

const ViewerCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
  opacity: 0.7;
`;

const ActivitySnippet = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-left: 13px;
  opacity: 0.8;
`;

const EmptyState = styled.div`
  padding: 24px 14px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  letter-spacing: 0.05em;
`;

const PanelFooter = styled.div`
  padding: 10px 14px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle}60;
`;

const OpenAppButton = styled.button`
  width: 100%;
  padding: 8px 12px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;
  letter-spacing: 0.08em;
  text-transform: uppercase;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold}80;
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.gold}08;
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
                    {formatViewers(channel.agent.viewerCount)}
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
            Launch
          </OpenAppButton>
        </PanelFooter>
      </DropdownPanel>
    </WidgetContainer>
  );
}
