'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { AudioEngine } from './components/AudioEngine';
import { StreamView } from './components/StreamView';
import { StreamViewErrorBoundary } from './components/StreamViewErrorBoundary';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatPanel } from './components/ChatPanel';
import { Ticker } from './components/Ticker';
import { ReactionsBar } from './components/ReactionsBar';
import { HypeDisplay } from './components/HypeSystem';
import { useClipSystem, ClipNotificationUI, ClipGallery, ClipFlash } from './components/ClipSystem';
import { CategoryTabs, type Category } from './components/CategoryTabs';
import { ViewerMilestone } from './components/ViewerMilestone';
import { useNpcChannels, useChannelStream, useLiveTicker } from './hooks';
import {
  mockChannels,
  mockTickerItems,
  formatViewerCount,
} from './data/mockAgents';
import type { Channel, Agent, Stream } from './types';
import type { NpcChannel, Toolchain } from './api/types';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;
`;

// Header - Broadcast news style with live branding
const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgRaised} 0%,
    ${({ theme }) => theme.colors.bgBase} 100%
  );
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
`;

const BrandingGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Logo = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.05em;

  span {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const LiveBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: ${({ theme }) => theme.colors.crimson};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.1em;

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    background: ${({ theme }) => theme.colors.textBright};
    border-radius: 50%;
    animation: pulse 1.5s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }
`;

const OnlineCount = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};

  span {
    color: ${({ theme }) => theme.colors.gold};
    font-weight: ${({ theme }) => theme.fontWeights.semibold};
  }
`;

// Main content area
const MainContent = styled.div`
  flex: 1;
  display: flex;
  min-height: 0;
`;

// Stream view - main viewing area
const StreamViewArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

// Bottom bar - reactions and chat
const BottomBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;


const VolumeControl = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const VolumeButton = styled.button<{ $muted?: boolean }>`
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-size: 14px;
  cursor: pointer;
  opacity: ${({ $muted }) => ($muted ? 0.5 : 1)};
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const VolumeSlider = styled.input`
  width: 60px;
  height: 4px;
  -webkit-appearance: none;
  background: ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 12px;
    height: 12px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    cursor: pointer;
  }
`;

const KeyboardHints = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
`;

const KeyHint = styled.span`
  display: flex;
  align-items: center;
  gap: 3px;
`;

const Key = styled.kbd`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  font-family: inherit;
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const LoadingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const LoadingSpinner = styled.div`
  width: 32px;
  height: 32px;
  border: 2px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 1s linear infinite;
`;

const LoadingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const ErrorContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 16px;
  padding: 24px;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const ErrorIcon = styled.div`
  font-size: 40px;
  opacity: 0.5;
`;

const ErrorMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.crimson};
  text-align: center;
  max-width: 300px;
`;

const RetryButton = styled.button`
  padding: 8px 16px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.goldGlow};
  }
`;

const ConnectionIndicator = styled.div<{ $connected: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $connected, theme }) =>
    $connected ? theme.colors.textDim : theme.colors.crimson};

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: ${({ $connected, theme }) =>
      $connected ? '#4ade80' : theme.colors.crimson};
  }
`;

// -----------------------------------------------------------------------------
// Helper Functions
// -----------------------------------------------------------------------------

/**
 * Map toolchain to model type for UI display
 */
function toolchainToModel(toolchain: Toolchain): Agent['model'] {
  switch (toolchain) {
    case 'codex':
      return 'codex';
    case 'claude':
      return 'opus';
    case 'opencode':
      return 'haiku';
    case 'crush':
      return 'gemini';
    default:
      return 'opus';
  }
}

/**
 * Map NpcChannel API response to Channel component type
 */
function npcChannelToChannel(npc: NpcChannel, events: Stream['events'] = []): Channel {
  const agent: Agent = {
    id: npc.id,
    name: npc.agentName || npc.name,
    model: toolchainToModel(npc.toolchain),
    status: npc.status === 'running' ? 'live' : npc.status === 'queued' ? 'idle' : 'offline',
    currentActivity: npc.prompt || `Running ${npc.toolchain}`,
    viewerCount: npc.viewerCount,
    category: npc.category,
  };

  const stream: Stream = {
    agentId: npc.id,
    events,
    progress: undefined, // Progress comes from stream events
    taskDescription: npc.prompt,
  };

  return {
    agent,
    isLive: npc.status === 'running',
    stream,
  };
}

interface NpcTvProps {
  id: string;
}

export function NpcTv({ id }: NpcTvProps) {
  // ---------------------------------------------------------------------------
  // API Hooks
  // ---------------------------------------------------------------------------
  const {
    channels: apiChannels,
    isLoading: isLoadingChannels,
    error: channelsError,
    refetch: refetchChannels,
  } = useNpcChannels();

  const { items: tickerItems } = useLiveTicker();

  // ---------------------------------------------------------------------------
  // Local State
  // ---------------------------------------------------------------------------
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [loveCount, setLoveCount] = useState(247);
  const [fireCount, setFireCount] = useState(89);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [audioVolume, setAudioVolume] = useState(0.3); // Start at 30%
  const [selectedCategory, setSelectedCategory] = useState<Category>('all');

  // ---------------------------------------------------------------------------
  // Channel Stream (for selected channel)
  // ---------------------------------------------------------------------------
  const {
    events: streamEvents,
    isConnected,
  } = useChannelStream(selectedChannelId);

  // ---------------------------------------------------------------------------
  // Clip System
  // ---------------------------------------------------------------------------
  const {
    clips,
    showFlash,
    showNotification,
    latestClip,
    showGallery,
    setShowGallery,
    bufferEvent,
    createClip,
    shareClip,
  } = useClipSystem();

  // ---------------------------------------------------------------------------
  // Derived State
  // ---------------------------------------------------------------------------

  // Convert API channels to component format, with fallback to mock data
  const channels: Channel[] = useMemo(() => {
    if (apiChannels.length > 0) {
      return apiChannels.map((npc) => {
        // Inject stream events for selected channel
        const events = npc.id === selectedChannelId ? streamEvents : [];
        return npcChannelToChannel(npc, events);
      });
    }
    // Fall back to mock data for demo purposes
    return mockChannels;
  }, [apiChannels, selectedChannelId, streamEvents]);

  // Use API ticker items with fallback to mock
  const displayTickerItems = tickerItems.length > 0 ? tickerItems : mockTickerItems;

  // Find selected channel
  const selectedChannel = channels.find((c) => c.agent.id === selectedChannelId);

  // Total viewers
  const totalViewers = useMemo(() => {
    return channels.reduce((sum, ch) => sum + ch.agent.viewerCount, 0);
  }, [channels]);

  // Filter channels by category
  const filteredChannels = useMemo(() => {
    if (selectedCategory === 'all') return channels;
    return channels.filter(ch => ch.agent.category === selectedCategory);
  }, [channels, selectedCategory]);

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<Category, number> = {
      all: channels.length,
      coding: 0,
      gaming: 0,
      fab: 0,
      research: 0,
      testing: 0,
    };
    channels.forEach(ch => {
      const cat = ch.agent.category as Category;
      if (cat in counts) counts[cat]++;
    });
    return counts;
  }, [channels]);

  // Live counts by category
  const liveCounts = useMemo(() => {
    const counts: Record<Category, number> = {
      all: channels.filter(ch => ch.isLive).length,
      coding: 0,
      gaming: 0,
      fab: 0,
      research: 0,
      testing: 0,
    };
    channels.filter(ch => ch.isLive).forEach(ch => {
      const cat = ch.agent.category as Category;
      if (cat in counts) counts[cat]++;
    });
    return counts;
  }, [channels]);

  // ---------------------------------------------------------------------------
  // Auto-select first channel when loaded
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (channels.length > 0 && !selectedChannelId) {
      setSelectedChannelId(channels[0].agent.id);
    }
  }, [channels, selectedChannelId]);

  // ---------------------------------------------------------------------------
  // Buffer stream events for clips
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (selectedChannel && selectedChannel.stream.events.length > 0) {
      const latestEvent = selectedChannel.stream.events[selectedChannel.stream.events.length - 1];
      bufferEvent(selectedChannel.agent.id, latestEvent);
    }
  }, [selectedChannel?.stream.events, selectedChannel?.agent.id, bufferEvent]);

  // ---------------------------------------------------------------------------
  // Keyboard shortcuts for channel navigation
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      // Number keys 1-9 for quick channel select
      if (e.key >= '1' && e.key <= '9') {
        const index = parseInt(e.key, 10) - 1;
        if (index < channels.length) {
          setSelectedChannelId(channels[index].agent.id);
        }
        return;
      }

      // Arrow keys for prev/next channel
      const currentIndex = channels.findIndex((c) => c.agent.id === selectedChannelId);
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : channels.length - 1;
        setSelectedChannelId(channels[prevIndex].agent.id);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIndex = currentIndex < channels.length - 1 ? currentIndex + 1 : 0;
        setSelectedChannelId(channels[nextIndex].agent.id);
      }

      // M to toggle mute
      if (e.key === 'm' || e.key === 'M') {
        setAudioEnabled((prev) => !prev);
      }

      // C to toggle chat
      if (e.key === 'c' || e.key === 'C') {
        setIsChatOpen((prev) => !prev);
      }

      // X to create clip
      if (e.key === 'x' || e.key === 'X') {
        if (selectedChannel) {
          createClip(selectedChannel.agent.id, selectedChannel.agent.name);
        }
      }

      // G to toggle gallery
      if (e.key === 'g' || e.key === 'G') {
        setShowGallery((prev) => !prev);
      }

      // Escape to close gallery
      if (e.key === 'Escape' && showGallery) {
        setShowGallery(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [channels, selectedChannelId, selectedChannel, createClip, showGallery, setShowGallery]);

  // ---------------------------------------------------------------------------
  // Event Handlers
  // ---------------------------------------------------------------------------
  const handleReaction = useCallback((type: 'tip' | 'love' | 'fire' | 'clip') => {
    switch (type) {
      case 'love':
        setLoveCount((prev) => prev + 1);
        break;
      case 'fire':
        setFireCount((prev) => prev + 1);
        break;
      case 'tip':
        // Could trigger tip modal
        break;
      case 'clip':
        // Capture the last 30 seconds as a clip
        if (selectedChannel) {
          createClip(selectedChannel.agent.id, selectedChannel.agent.name);
        }
        break;
    }
  }, [selectedChannel, createClip]);

  const handleChannelSelect = useCallback((agentId: string) => {
    setSelectedChannelId(agentId);
  }, []);

  const handleChatToggle = useCallback(() => {
    setIsChatOpen((prev) => !prev);
  }, []);

  const handleAudioToggle = useCallback(() => {
    setAudioEnabled((prev) => !prev);
  }, []);

  // ---------------------------------------------------------------------------
  // Loading State
  // ---------------------------------------------------------------------------
  if (isLoadingChannels && apiChannels.length === 0) {
    return (
      <Container>
        <LoadingContainer>
          <LoadingSpinner />
          <LoadingText>Loading channels...</LoadingText>
        </LoadingContainer>
      </Container>
    );
  }

  // ---------------------------------------------------------------------------
  // Error State (only if no fallback data)
  // ---------------------------------------------------------------------------
  if (channelsError && channels.length === 0) {
    return (
      <Container>
        <ErrorContainer>
          <ErrorIcon>&#9888;</ErrorIcon>
          <ErrorMessage>
            Failed to load channels: {channelsError.message}
          </ErrorMessage>
          <RetryButton onClick={() => refetchChannels()}>
            Retry
          </RetryButton>
        </ErrorContainer>
      </Container>
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <Container>
      <AudioEngine
        events={selectedChannel?.stream.events ?? []}
        volume={audioVolume}
        enabled={audioEnabled}
      />
      <Header>
        <BrandingGroup>
          <Logo>
            npc<span>.tv</span>
          </Logo>
          <LiveBadge>LIVE</LiveBadge>
          <ConnectionIndicator $connected={isConnected}>
            {isConnected ? 'STREAM' : 'OFFLINE'}
          </ConnectionIndicator>
        </BrandingGroup>
        <OnlineCount>
          <span>{formatViewerCount(totalViewers)}</span> watching
        </OnlineCount>
      </Header>

      <Ticker items={displayTickerItems} />

      <CategoryTabs
        counts={categoryCounts}
        liveCountsByCategory={liveCounts}
        trendingCategories={['coding', 'gaming']}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />

      <MainContent>
        <ChatPanel
          isOpen={isChatOpen}
          onToggle={handleChatToggle}
          agentName={selectedChannel?.agent.name ?? ''}
        />

        <StreamViewArea>
          <HypeDisplay
            events={selectedChannel?.stream.events ?? []}
            reactionCount={loveCount + fireCount}
          />
          <StreamViewErrorBoundary>
            <StreamView
              stream={selectedChannel?.stream ?? null}
              agentName={selectedChannel?.agent.name ?? ''}
            />
          </StreamViewErrorBoundary>
        </StreamViewArea>

        <ChannelSidebar
          channels={filteredChannels}
          selectedId={selectedChannelId}
          onSelect={handleChannelSelect}
        />
      </MainContent>

      <BottomBar>
        <ReactionsBar
          loveCount={loveCount}
          fireCount={fireCount}
          onReact={handleReaction}
        />
        <KeyboardHints>
          <KeyHint><Key>1-9</Key> channel</KeyHint>
          <KeyHint><Key>&#x2191;&#x2193;</Key> nav</KeyHint>
          <KeyHint><Key>M</Key> mute</KeyHint>
          <KeyHint><Key>C</Key> chat</KeyHint>
          <KeyHint><Key>X</Key> clip</KeyHint>
          <KeyHint><Key>G</Key> gallery</KeyHint>
        </KeyboardHints>
        <VolumeControl>
          <VolumeButton
            $muted={!audioEnabled}
            onClick={handleAudioToggle}
            title={audioEnabled ? 'Mute' : 'Unmute'}
          >
            {audioEnabled ? '🔊' : '🔇'}
          </VolumeButton>
          <VolumeSlider
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={audioVolume}
            onChange={(e) => setAudioVolume(parseFloat(e.target.value))}
          />
        </VolumeControl>
      </BottomBar>

      {/* Viewer Milestone Celebration */}
      <ViewerMilestone viewerCount={totalViewers} />

      {/* Clip System Overlays */}
      <ClipFlash active={showFlash} />
      <ClipNotificationUI
        visible={showNotification}
        clip={latestClip}
        onShare={() => latestClip && shareClip(latestClip)}
        onViewGallery={() => setShowGallery(true)}
        onDismiss={() => {}}
      />
      <ClipGallery
        visible={showGallery}
        clips={clips}
        onClose={() => setShowGallery(false)}
        onShare={shareClip}
      />
    </Container>
  );
}
