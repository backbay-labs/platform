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
import { AgentProfilePage } from './components/AgentProfilePage';
import { useNpcChannels, useChannelStream, useLiveTicker, useReactions, useNpctvVideo } from './hooks';
import { useVideoRecorder } from './hooks/useVideoRecorder';
import { useClipVault } from './hooks/useClipVault';
import {
  mockChannels,
  mockTickerItems,
  formatViewerCount,
} from './data/mockAgents';
import type { Channel, Agent, Stream, StreamEvent } from './types';
import type { NpcChannel, Toolchain, ChannelSource } from './api/types';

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
  position: relative;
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

const channelSwitchFadeIn = keyframes`
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
`;

const channelSwitchFadeOut = keyframes`
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
`;

const ChannelSwitchingOverlay = styled.div<{ $active: boolean }>`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  z-index: 50;
  pointer-events: ${({ $active }) => ($active ? 'auto' : 'none')};
  opacity: ${({ $active }) => ($active ? 1 : 0)};
  animation: ${({ $active }) => ($active ? channelSwitchFadeIn : channelSwitchFadeOut)} 0.2s ease forwards;
`;

const SwitchingSpinner = styled.div`
  width: 24px;
  height: 24px;
  border: 2px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const SwitchingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const ProfileOverlay = styled.div`
  position: absolute;
  inset: 0;
  z-index: 100;
  background: ${({ theme }) => theme.colors.bgVoid};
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
 * Generate a title based on recent events
 */
function generateClipTitle(events: StreamEvent[]): string {
  const successCount = events.filter((e) => e.type === 'success').length;
  const errorCount = events.filter((e) => e.type === 'error').length;

  if (successCount >= 5) return 'Epic Combo!';
  if (successCount >= 3) return 'On Fire!';
  if (errorCount >= 2) return 'Disaster Recovery';
  if (events.some((e) => e.content.includes('PERFECT'))) return 'Perfect Clear!';
  if (events.some((e) => e.content.includes('PR'))) return 'PR Merged!';
  if (events.some((e) => e.content.includes('test'))) return 'Tests Passed!';

  return 'Great Moment';
}

/**
 * Map NpcChannel API response to Channel component type
 */
function npcChannelToChannel(
  npc: NpcChannel,
  events: Stream['events'] = [],
  videoConfig?: Stream['videoConfig'],
): Channel {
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
    videoConfig,
  };

  return {
    agent,
    isLive: npc.status === 'running',
    stream,
    source: npc.source,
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
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [audioVolume, setAudioVolume] = useState(0.3); // Start at 30%
  const [selectedCategory, setSelectedCategory] = useState<Category>('all');
  const [isChannelSwitching, setIsChannelSwitching] = useState(false);
  const [profileAgentId, setProfileAgentId] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // Derive the source type for the selected channel
  // ---------------------------------------------------------------------------
  const selectedChannelSource: ChannelSource = useMemo(() => {
    const npc = apiChannels.find((c) => c.id === selectedChannelId);
    return npc?.source ?? 'run';
  }, [apiChannels, selectedChannelId]);

  // ---------------------------------------------------------------------------
  // Channel Stream (for selected channel) — source-aware
  // ---------------------------------------------------------------------------
  const {
    events: streamEvents,
    isConnected,
    error: streamError,
    reconnect: reconnectStream,
  } = useChannelStream(selectedChannelId, {
    channelType: selectedChannelSource,
  });

  // ---------------------------------------------------------------------------
  // Reactions (real for external channels, local otherwise)
  // ---------------------------------------------------------------------------
  const {
    counts: reactionCounts,
    react: sendReaction,
    isExternal: isExternalChannel,
  } = useReactions(selectedChannelId, selectedChannelSource);

  // ---------------------------------------------------------------------------
  // LiveKit Video Token (for external channels with video)
  // ---------------------------------------------------------------------------
  const selectedNpcChannel = useMemo(
    () => apiChannels.find((c) => c.id === selectedChannelId),
    [apiChannels, selectedChannelId],
  );

  const {
    videoConfig: liveVideoConfig,
  } = useNpctvVideo(selectedChannelId, {
    channelSource: selectedChannelSource,
    hasVideoMetadata: selectedNpcChannel?.hasVideo ?? false,
  });

  // ---------------------------------------------------------------------------
  // Video Recorder & Clip Vault
  // ---------------------------------------------------------------------------
  const {
    isRecording,
    startRecording,
    stopRecording,
    captureClip: captureVideoClip,
    generateThumbnail,
  } = useVideoRecorder();

  const {
    clips: videoClips,
    saveClip: saveVideoClip,
    deleteClip: deleteVideoClip,
    getClipBlob,
  } = useClipVault();

  // ---------------------------------------------------------------------------
  // Clip System (enhanced with video support)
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
        // Inject live video config for the selected channel when available
        const videoConfig =
          npc.id === selectedChannelId && liveVideoConfig
            ? liveVideoConfig
            : undefined;
        return npcChannelToChannel(npc, events, videoConfig);
      });
    }
    // Fall back to mock data for demo purposes
    return mockChannels;
  }, [apiChannels, selectedChannelId, streamEvents, liveVideoConfig]);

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
  // Video Stream Recording
  // ---------------------------------------------------------------------------
  const handleMediaStreamReady = useCallback(
    (stream: MediaStream | null) => {
      if (stream) {
        startRecording(stream);
      } else {
        stopRecording();
      }
    },
    [startRecording, stopRecording]
  );

  /**
   * Create a video clip from the rolling buffer
   * Falls back to event-based clip if no video is available
   */
  const handleCreateVideoClip = useCallback(
    async (agentId: string, agentName: string) => {
      // Try to capture video first
      if (isRecording) {
        try {
          const captured = await captureVideoClip();
          if (captured) {
            const thumbnail = await generateThumbnail(captured.blob);
            const arrayBuffer = await captured.blob.arrayBuffer();

            await saveVideoClip({
              title: generateClipTitle(selectedChannel?.stream.events || []),
              agentName,
              duration: captured.duration,
              videoData: arrayBuffer,
              thumbnail: thumbnail || undefined,
              size: captured.blob.size,
              mimeType: captured.mimeType,
            });

            // Still trigger the flash and notification via the old clip system
            createClip(agentId, agentName);
            return;
          }
        } catch (err) {
          console.error('[NpcTv] Failed to capture video clip:', err);
        }
      }

      // Fall back to event-based clip
      createClip(agentId, agentName);
    },
    [isRecording, captureVideoClip, generateThumbnail, saveVideoClip, createClip, selectedChannel?.stream.events]
  );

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
          handleCreateVideoClip(selectedChannel.agent.id, selectedChannel.agent.name);
        }
      }

      // G to toggle gallery
      if (e.key === 'g' || e.key === 'G') {
        setShowGallery((prev) => !prev);
      }

      // Escape to close profile or gallery
      if (e.key === 'Escape') {
        if (profileAgentId) {
          setProfileAgentId(null);
          return;
        }
        if (showGallery) {
          setShowGallery(false);
        }
      }

      // P to open profile for selected channel's agent
      if ((e.key === 'p' || e.key === 'P') && selectedChannel && !profileAgentId) {
        setProfileAgentId(selectedChannel.agent.id);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [channels, selectedChannelId, selectedChannel, handleCreateVideoClip, showGallery, setShowGallery, profileAgentId]);

  // ---------------------------------------------------------------------------
  // Event Handlers
  // ---------------------------------------------------------------------------
  const handleReaction = useCallback((type: 'tip' | 'love' | 'fire' | 'clip') => {
    switch (type) {
      case 'love':
      case 'fire':
        // useReactions handles optimistic update + API call for external channels
        sendReaction(type);
        break;
      case 'tip':
        // Could trigger tip modal
        break;
      case 'clip':
        // Capture the last 30 seconds as a video clip
        if (selectedChannel) {
          handleCreateVideoClip(selectedChannel.agent.id, selectedChannel.agent.name);
        }
        break;
    }
  }, [selectedChannel, handleCreateVideoClip, sendReaction]);

  const handleChannelSelect = useCallback((agentId: string) => {
    if (agentId === selectedChannelId) return;
    setIsChannelSwitching(true);
    setSelectedChannelId(agentId);
    // Clear switching state after a short delay to allow stream to connect
    const CHANNEL_SWITCH_DELAY_MS = 500;
    setTimeout(() => setIsChannelSwitching(false), CHANNEL_SWITCH_DELAY_MS);
  }, [selectedChannelId]);

  const handleChatToggle = useCallback(() => {
    setIsChatOpen((prev) => !prev);
  }, []);

  const handleAudioToggle = useCallback(() => {
    setAudioEnabled((prev) => !prev);
  }, []);

  const handleOpenProfile = useCallback((agentId: string) => {
    setProfileAgentId(agentId);
  }, []);

  const handleCloseProfile = useCallback(() => {
    setProfileAgentId(null);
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
        <StreamViewErrorBoundary
          fallbackTitle="Chat Error"
          fallbackMessage="Chat panel failed to render."
        >
          <ChatPanel
            isOpen={isChatOpen}
            onToggle={handleChatToggle}
            agentName={selectedChannel?.agent.name ?? ''}
            channelId={selectedChannelId}
            channelSource={selectedChannelSource}
          />
        </StreamViewErrorBoundary>

        <StreamViewArea>
          <HypeDisplay
            events={selectedChannel?.stream.events ?? []}
            reactionCount={reactionCounts.love + reactionCounts.fire}
          />
          <StreamViewErrorBoundary>
            <StreamView
              stream={selectedChannel?.stream ?? null}
              agentName={selectedChannel?.agent.name ?? ''}
              muted={!audioEnabled}
              volume={audioVolume}
              connectionError={streamError}
              isConnected={isConnected}
              onRetry={reconnectStream}
              onMediaStreamReady={handleMediaStreamReady}
            />
          </StreamViewErrorBoundary>
          <ChannelSwitchingOverlay $active={isChannelSwitching}>
            <SwitchingSpinner />
            <SwitchingText>Switching channel...</SwitchingText>
          </ChannelSwitchingOverlay>
        </StreamViewArea>

        <ChannelSidebar
          channels={filteredChannels}
          selectedId={selectedChannelId}
          onSelect={handleChannelSelect}
          onOpenProfile={handleOpenProfile}
        />
      </MainContent>

      <BottomBar>
        <ReactionsBar
          loveCount={reactionCounts.love}
          fireCount={reactionCounts.fire}
          onReact={handleReaction}
        />
        <KeyboardHints>
          <KeyHint><Key>1-9</Key> channel</KeyHint>
          <KeyHint><Key>&#x2191;&#x2193;</Key> nav</KeyHint>
          <KeyHint><Key>M</Key> mute</KeyHint>
          <KeyHint><Key>C</Key> chat</KeyHint>
          <KeyHint><Key>X</Key> clip</KeyHint>
          <KeyHint><Key>G</Key> gallery</KeyHint>
          <KeyHint><Key>P</Key> profile</KeyHint>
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
      <StreamViewErrorBoundary
        fallbackTitle="Gallery Error"
        fallbackMessage="Clip gallery failed to render."
      >
        <ClipGallery
          visible={showGallery}
          clips={clips}
          videoClips={videoClips}
          onClose={() => setShowGallery(false)}
          onShare={shareClip}
          onDeleteVideoClip={deleteVideoClip}
        />
      </StreamViewErrorBoundary>

      {/* Agent Profile Overlay */}
      {profileAgentId && (
        <ProfileOverlay>
          <StreamViewErrorBoundary
            fallbackTitle="Profile Error"
            fallbackMessage="Agent profile failed to render."
          >
            <AgentProfilePage
              agentId={profileAgentId}
              isLive={
                !!channels.find(
                  (c) => c.agent.id === profileAgentId && c.isLive,
                )
              }
              onBack={handleCloseProfile}
            />
          </StreamViewErrorBoundary>
        </ProfileOverlay>
      )}
    </Container>
  );
}
