'use client';

import { useRef, useEffect, useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { Stream, StreamEvent } from '../types';
import { VideoStreamPlayer } from './VideoStreamPlayer';
import { SyntheticTerminalRenderer } from './SyntheticTerminalRenderer';
import type { LiveKitStatus } from '@/hooks/useLiveKitRoom';

// Scanline animation for CRT effect
const scanlineMove = keyframes`
  0% { transform: translateY(0); }
  100% { transform: translateY(4px); }
`;

const flicker = keyframes`
  0%, 100% { opacity: 0.97; }
  50% { opacity: 1; }
`;

const screenGlow = keyframes`
  0%, 100% {
    box-shadow:
      inset 0 0 60px rgba(0, 255, 100, 0.03),
      0 0 20px rgba(0, 255, 100, 0.05);
  }
  50% {
    box-shadow:
      inset 0 0 80px rgba(0, 255, 100, 0.04),
      0 0 30px rgba(0, 255, 100, 0.07);
  }
`;

const staticNoise = keyframes`
  0%, 100% { background-position: 0% 0%; }
  10% { background-position: -5% -10%; }
  20% { background-position: -15% 5%; }
  30% { background-position: 7% -25%; }
  40% { background-position: -5% 25%; }
  50% { background-position: -15% 10%; }
  60% { background-position: 15% 0%; }
  70% { background-position: 0% 15%; }
  80% { background-position: 3% 35%; }
  90% { background-position: -10% 10%; }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
  position: relative;
  animation: ${screenGlow} 4s ease-in-out infinite;

  /* CRT screen effect - scanlines */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background:
      /* Primary scanlines */
      repeating-linear-gradient(
        0deg,
        transparent,
        transparent 1px,
        rgba(0, 0, 0, 0.15) 1px,
        rgba(0, 0, 0, 0.15) 2px
      ),
      /* Subtle RGB subpixel effect */
      repeating-linear-gradient(
        90deg,
        rgba(255, 0, 0, 0.02),
        rgba(0, 255, 0, 0.02) 1px,
        rgba(0, 0, 255, 0.02) 2px,
        transparent 3px
      );
    pointer-events: none;
    z-index: 10;
    animation: ${scanlineMove} 0.08s linear infinite;
  }

  /* Vignette + CRT edge darkening */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse at center,
      transparent 50%,
      rgba(0, 0, 0, 0.25) 80%,
      rgba(0, 0, 0, 0.5) 100%
    );
    pointer-events: none;
    z-index: 11;
  }
`;

const TaskHeader = styled.div`
  padding: 10px 14px;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.bgRaised} 0%,
    ${({ theme }) => theme.colors.bgBase} 100%
  );
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const AgentBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  text-transform: uppercase;
  letter-spacing: 0.08em;
  text-shadow: 0 0 10px ${({ theme }) => theme.colors.gold}, 0 0 3px ${({ theme }) => theme.colors.gold};

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    box-shadow:
      0 0 8px ${({ theme }) => theme.colors.gold},
      0 0 16px ${({ theme }) => theme.colors.gold},
      0 0 24px ${({ theme }) => theme.colors.goldGlow};
  }
`;

const TaskDescription = styled.div`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

const ProgressContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 80px;
`;

const ProgressBar = styled.div`
  flex: 1;
  height: 4px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 2px;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ProgressFill = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.goldDim} 0%,
    ${({ theme }) => theme.colors.gold} 100%
  );
  border-radius: 2px;
  transition: width 0.3s ease;
  box-shadow: 0 0 6px ${({ theme }) => theme.colors.goldGlow};
`;

const ProgressLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 32px;
  text-align: right;
`;

const EventList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: ${flicker} 4s ease-in-out infinite;

  /* Custom scrollbar */
  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;

    &:hover {
      background: ${({ theme }) => theme.colors.borderSubtle};
    }
  }
`;

const eventTypeColors: Record<StreamEvent['type'], ReturnType<typeof css>> = {
  command: css`
    color: #d4a84b;
    text-shadow: 0 0 8px rgba(212, 168, 75, 0.5), 0 0 2px rgba(212, 168, 75, 0.8);
  `,
  output: css`
    color: #a0a0a0;
    text-shadow: 0 0 4px rgba(160, 160, 160, 0.3);
  `,
  success: css`
    color: #4ade80;
    text-shadow: 0 0 10px rgba(74, 222, 128, 0.6), 0 0 2px rgba(74, 222, 128, 0.9);
  `,
  error: css`
    color: #f87171;
    text-shadow: 0 0 10px rgba(248, 113, 113, 0.6), 0 0 2px rgba(248, 113, 113, 0.9);
  `,
  info: css`
    color: #60a5fa;
    text-shadow: 0 0 8px rgba(96, 165, 250, 0.5), 0 0 2px rgba(96, 165, 250, 0.8);
  `,
  commentary: css`
    color: #c084fc;
    text-shadow: 0 0 8px rgba(192, 132, 252, 0.5), 0 0 2px rgba(192, 132, 252, 0.8);
  `,
};

const EventRow = styled.div<{ $type: StreamEvent['type'] }>`
  display: flex;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  line-height: 1.6;
  ${({ $type }) => eventTypeColors[$type]}

  ${({ $type }) => $type === 'command' && css`
    &::before {
      content: '>';
      color: #d4a84b;
      font-weight: bold;
    }
  `}

  ${({ $type }) => $type === 'error' && css`
    &::before {
      content: '!';
      color: #f87171;
      font-weight: bold;
    }
  `}

  ${({ $type }) => $type === 'success' && css`
    &::before {
      content: '+';
      color: #4ade80;
      font-weight: bold;
    }
  `}
`;

const Timestamp = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
  min-width: 70px;
`;

const EventContent = styled.span`
  flex: 1;
  white-space: pre-wrap;
  word-break: break-word;
`;

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const EmptyIcon = styled.div`
  font-size: 40px;
  opacity: 0.4;
  filter: drop-shadow(0 0 10px rgba(0, 255, 100, 0.3));
`;

// View mode toggle buttons
const ViewModeToggle = styled.div`
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  gap: 2px;
  z-index: 25;
  background: rgba(0, 0, 0, 0.6);
  border-radius: 4px;
  padding: 2px;
`;

const ViewModeButton = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 24px;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  border: none;
  border-radius: 3px;
  font-size: 12px;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.bgVoid : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ $active, theme }) =>
      $active ? theme.colors.gold : 'rgba(255, 255, 255, 0.1)'};
  }
`;

const VideoContainer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 1;
`;

const SyntheticVideoContainer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 1;
`;

const SyntheticSplitContainer = styled.div`
  flex: 1;
  min-height: 0;
  position: relative;
`;

const TerminalOverlay = styled.div<{ $videoActive: boolean }>`
  position: ${({ $videoActive }) => ($videoActive ? 'absolute' : 'relative')};
  inset: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  z-index: ${({ $videoActive }) => ($videoActive ? 2 : 1)};
  background: ${({ $videoActive, theme }) =>
    $videoActive ? 'rgba(0, 0, 0, 0.85)' : theme.colors.bgVoid};
  ${({ $videoActive }) =>
    $videoActive &&
    css`
      max-height: 40%;
      bottom: 0;
      top: auto;
      border-top: 1px solid rgba(212, 168, 75, 0.3);
    `}
`;

const DisconnectedOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: rgba(0, 0, 0, 0.9);
  z-index: 30;
`;

const DisconnectedIcon = styled.div`
  font-size: 36px;
  opacity: 0.5;
  color: ${({ theme }) => theme.colors.crimson};
`;

const DisconnectedText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  max-width: 280px;
`;

const RetryButton = styled.button`
  padding: 10px 20px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.goldGlow};
    box-shadow: 0 0 12px ${({ theme }) => theme.colors.goldGlow};
  }

  &:active {
    transform: scale(0.98);
  }
`;

const CursorBlink = keyframes`
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
`;

const Cursor = styled.span`
  display: inline-block;
  width: 8px;
  height: 14px;
  background: ${({ theme }) => theme.colors.gold};
  margin-left: 2px;
  vertical-align: text-bottom;
  animation: ${CursorBlink} 1s step-end infinite;
  box-shadow:
    0 0 8px ${({ theme }) => theme.colors.gold},
    0 0 16px ${({ theme }) => theme.colors.goldGlow};
`;

const staticFadeOut = keyframes`
  0% { opacity: 1; }
  100% { opacity: 0; }
`;

const StaticOverlay = styled.div<{ $active: boolean }>`
  position: absolute;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  opacity: ${({ $active }) => ($active ? 1 : 0)};
  animation: ${({ $active }) => ($active ? css`${staticFadeOut} 300ms ease-out forwards` : 'none')};
  background:
    /* Static noise pattern */
    repeating-conic-gradient(
      from 0deg at 50% 50%,
      rgba(255, 255, 255, 0.03) 0deg 90deg,
      rgba(0, 0, 0, 0.03) 90deg 180deg
    ),
    /* Random dots effect */
    radial-gradient(circle at 20% 30%, rgba(255, 255, 255, 0.1) 1px, transparent 1px),
    radial-gradient(circle at 80% 70%, rgba(255, 255, 255, 0.08) 1px, transparent 1px),
    radial-gradient(circle at 50% 50%, rgba(0, 0, 0, 0.2) 1px, transparent 1px);
  background-size: 4px 4px, 8px 8px, 12px 12px, 6px 6px;
  animation: ${staticNoise} 0.15s steps(5) infinite;
  mix-blend-mode: overlay;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.1) 0%,
      transparent 10%,
      transparent 90%,
      rgba(0, 0, 0, 0.2) 100%
    );
  }
`;

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

type ViewMode = 'video' | 'terminal' | 'split';

interface StreamViewProps {
  stream: Stream | null;
  agentName: string;
  /** Whether video should be muted */
  muted?: boolean;
  /** Audio volume (0-1) */
  volume?: number;
  /** Callback when video status changes */
  onVideoStatusChange?: (status: LiveKitStatus) => void;
  /** Connection error if any */
  connectionError?: Error | null;
  /** Whether stream is connected */
  isConnected?: boolean;
  /** Callback to retry connection */
  onRetry?: () => void;
  /** Called when MediaStream becomes available for recording */
  onMediaStreamReady?: (stream: MediaStream | null) => void;
}

export function StreamView({
  stream,
  agentName,
  muted = false,
  volume = 1,
  onVideoStatusChange,
  connectionError,
  isConnected = true,
  onRetry,
  onMediaStreamReady,
}: StreamViewProps) {
  const eventListRef = useRef<HTMLDivElement>(null);
  const [showStatic, setShowStatic] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [videoStatus, setVideoStatus] = useState<LiveKitStatus>('disconnected');
  const prevAgentRef = useRef<string | null>(null);

  const hasVideo = stream?.videoConfig !== undefined;
  const videoConnected = videoStatus === 'connected';

  // Channel change static effect
  useEffect(() => {
    if (prevAgentRef.current !== null && prevAgentRef.current !== agentName) {
      setShowStatic(true);
      const timer = setTimeout(() => setShowStatic(false), 300);
      return () => clearTimeout(timer);
    }
    prevAgentRef.current = agentName;
  }, [agentName]);

  // Auto-scroll to bottom when new events arrive
  useEffect(() => {
    if (eventListRef.current && stream?.events.length) {
      eventListRef.current.scrollTop = eventListRef.current.scrollHeight;
    }
  }, [stream?.events.length]);

  // Handle video status changes
  const handleVideoStatusChange = useCallback(
    (status: LiveKitStatus) => {
      setVideoStatus(status);
      onVideoStatusChange?.(status);
    },
    [onVideoStatusChange]
  );

  // Synthetic terminal video is available for all channels, so we no longer
  // force-switch to terminal mode when there's no LiveKit video.

  if (!stream) {
    return (
      <Container>
        <EmptyState>
          <EmptyIcon>&#9655;</EmptyIcon>
          Select a channel to view
        </EmptyState>
      </Container>
    );
  }

  const hasProgress = stream.progress !== undefined && stream.progress >= 0;
  const showLiveKitVideo = hasVideo && viewMode !== 'terminal';
  const showSyntheticVideo = !hasVideo && viewMode !== 'terminal';
  const showTerminal = viewMode !== 'video';
  const showDisconnected = connectionError && !isConnected;

  // In split mode with synthetic video, we show the renderer in the top
  // portion and the regular EventList in the bottom.
  const isSyntheticSplit = !hasVideo && viewMode === 'split';

  return (
    <Container>
      <StaticOverlay $active={showStatic} />

      {/* Disconnected overlay with retry button */}
      {showDisconnected && (
        <DisconnectedOverlay>
          <DisconnectedIcon>&#9888;</DisconnectedIcon>
          <DisconnectedText>
            {connectionError?.message || 'Connection lost'}
          </DisconnectedText>
          {onRetry && (
            <RetryButton onClick={onRetry}>
              Reconnect
            </RetryButton>
          )}
        </DisconnectedOverlay>
      )}

      {/* View mode toggle — always visible (synthetic video makes all modes useful) */}
      <ViewModeToggle>
        <ViewModeButton
          $active={viewMode === 'video'}
          onClick={() => setViewMode('video')}
          title="Video only"
          aria-label="Video only mode"
        >
          &#9654;
        </ViewModeButton>
        <ViewModeButton
          $active={viewMode === 'split'}
          onClick={() => setViewMode('split')}
          title="Split view"
          aria-label="Split view mode"
        >
          &#9638;
        </ViewModeButton>
        <ViewModeButton
          $active={viewMode === 'terminal'}
          onClick={() => setViewMode('terminal')}
          title="Terminal only"
          aria-label="Terminal only mode"
        >
          &#9633;
        </ViewModeButton>
      </ViewModeToggle>

      {/* LiveKit video player layer (only when real video is available) */}
      {showLiveKitVideo && (
        <VideoContainer>
          <VideoStreamPlayer
            config={stream.videoConfig || null}
            muted={muted}
            volume={volume}
            onStatusChange={handleVideoStatusChange}
            onMediaStreamReady={onMediaStreamReady}
          />
        </VideoContainer>
      )}

      {/* Synthetic terminal video — full-frame when viewMode is 'video' */}
      {showSyntheticVideo && viewMode === 'video' && (
        <SyntheticVideoContainer>
          <SyntheticTerminalRenderer
            events={stream.events}
            agentName={agentName}
            onMediaStreamReady={onMediaStreamReady}
          />
        </SyntheticVideoContainer>
      )}

      {/* Split mode with synthetic video: renderer on top, EventList below */}
      {isSyntheticSplit && (
        <>
          <SyntheticSplitContainer>
            <SyntheticTerminalRenderer
              events={stream.events}
              agentName={agentName}
              width={1280}
              height={400}
              onMediaStreamReady={onMediaStreamReady}
            />
          </SyntheticSplitContainer>
          <TerminalOverlay $videoActive={true}>
            <TaskHeader>
              <AgentBadge>{agentName}</AgentBadge>
              {stream.taskDescription && (
                <TaskDescription>{stream.taskDescription}</TaskDescription>
              )}
              {hasProgress && (
                <ProgressContainer>
                  <ProgressBar>
                    <ProgressFill $percent={stream.progress!} />
                  </ProgressBar>
                  <ProgressLabel>{Math.round(stream.progress!)}%</ProgressLabel>
                </ProgressContainer>
              )}
            </TaskHeader>

            <EventList ref={eventListRef}>
              {stream.events.length === 0 ? (
                <EventRow $type="info">
                  <EventContent>
                    Waiting for activity<Cursor />
                  </EventContent>
                </EventRow>
              ) : (
                stream.events.map((event) => (
                  <EventRow key={event.id} $type={event.type}>
                    <Timestamp>{formatTimestamp(event.timestamp)}</Timestamp>
                    <EventContent>{event.content}</EventContent>
                  </EventRow>
                ))
              )}
            </EventList>
          </TerminalOverlay>
        </>
      )}

      {/* Terminal overlay — full when in terminal mode, or bottom portion with LiveKit split */}
      {showTerminal && !isSyntheticSplit && (
        <TerminalOverlay $videoActive={showLiveKitVideo && videoConnected}>
          <TaskHeader>
            <AgentBadge>{agentName}</AgentBadge>
            {stream.taskDescription && (
              <TaskDescription>{stream.taskDescription}</TaskDescription>
            )}
            {hasProgress && (
              <ProgressContainer>
                <ProgressBar>
                  <ProgressFill $percent={stream.progress!} />
                </ProgressBar>
                <ProgressLabel>{Math.round(stream.progress!)}%</ProgressLabel>
              </ProgressContainer>
            )}
          </TaskHeader>

          <EventList ref={eventListRef}>
            {stream.events.length === 0 ? (
              <EventRow $type="info">
                <EventContent>
                  Waiting for activity<Cursor />
                </EventContent>
              </EventRow>
            ) : (
              stream.events.map((event) => (
                <EventRow key={event.id} $type={event.type}>
                  <Timestamp>{formatTimestamp(event.timestamp)}</Timestamp>
                  <EventContent>{event.content}</EventContent>
                </EventRow>
              ))
            )}
          </EventList>
        </TerminalOverlay>
      )}
    </Container>
  );
}
