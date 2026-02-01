'use client';

/**
 * VideoStreamPlayer - LiveKit-based video player for NPC.TV
 *
 * Displays WebRTC video streams from agent workcells.
 * Falls back to a "no signal" state when video is unavailable.
 */

import { useRef, useEffect, useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useLiveKitRoom, type LiveKitStatus } from '@/hooks/useLiveKitRoom';

// =============================================================================
// Animations
// =============================================================================

const scanlineMove = keyframes`
  0% { transform: translateY(0); }
  100% { transform: translateY(4px); }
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

const pulse = keyframes`
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  background: #0a0a0a;
  overflow: hidden;

  /* CRT scanlines overlay */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(
      0deg,
      transparent,
      transparent 1px,
      rgba(0, 0, 0, 0.12) 1px,
      rgba(0, 0, 0, 0.12) 2px
    );
    pointer-events: none;
    z-index: 10;
    animation: ${scanlineMove} 0.08s linear infinite;
  }

  /* Vignette effect */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse at center,
      transparent 60%,
      rgba(0, 0, 0, 0.3) 90%,
      rgba(0, 0, 0, 0.6) 100%
    );
    pointer-events: none;
    z-index: 11;
  }
`;

const VideoElement = styled.video`
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #000;
`;

const AudioElement = styled.audio`
  display: none;
`;

const NoSignalOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  z-index: 5;

  /* Static noise background */
  background:
    repeating-conic-gradient(
      from 0deg at 50% 50%,
      rgba(255, 255, 255, 0.05) 0deg 90deg,
      rgba(0, 0, 0, 0.05) 90deg 180deg
    ),
    radial-gradient(circle at 20% 30%, rgba(255, 255, 255, 0.08) 1px, transparent 1px),
    radial-gradient(circle at 80% 70%, rgba(255, 255, 255, 0.06) 1px, transparent 1px),
    #0a0a0a;
  background-size: 4px 4px, 6px 6px, 8px 8px, 100% 100%;
  animation: ${staticNoise} 0.2s steps(8) infinite;
`;

const NoSignalText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.15em;
  text-shadow: 0 0 10px rgba(255, 255, 255, 0.3);
  animation: ${pulse} 2s ease-in-out infinite;
`;

const NoSignalIcon = styled.div`
  font-size: 48px;
  opacity: 0.4;
`;

const StatusOverlay = styled.div<{ $visible: boolean }>`
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(4px);
  border-radius: 4px;
  z-index: 15;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.3s ease;
  pointer-events: ${({ $visible }) => ($visible ? 'auto' : 'none')};
`;

const StatusDot = styled.div<{ $status: LiveKitStatus }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $status }) => {
    switch ($status) {
      case 'connected':
        return '#4ade80';
      case 'connecting':
      case 'reconnecting':
        return '#fbbf24';
      case 'disconnected':
        return '#f87171';
      default:
        return '#6b7280';
    }
  }};
  box-shadow: 0 0 6px ${({ $status }) => {
    switch ($status) {
      case 'connected':
        return 'rgba(74, 222, 128, 0.5)';
      case 'connecting':
      case 'reconnecting':
        return 'rgba(251, 191, 36, 0.5)';
      case 'disconnected':
        return 'rgba(248, 113, 113, 0.5)';
      default:
        return 'transparent';
    }
  }};
`;

const StatusText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const ConnectingOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: rgba(0, 0, 0, 0.8);
  z-index: 20;
`;

const Spinner = styled.div`
  width: 40px;
  height: 40px;
  border: 3px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 1s linear infinite;
`;

const ConnectingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const Controls = styled.div<{ $visible: boolean }>`
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.8));
  z-index: 15;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.3s ease;
`;

const ControlButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBase};
  font-size: 16px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.2);
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const QualityBadge = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  padding: 4px 8px;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 4px;
`;

// =============================================================================
// Component
// =============================================================================

export interface VideoStreamConfig {
  url: string;
  token: string;
}

interface VideoStreamPlayerProps {
  /** LiveKit connection config */
  config: VideoStreamConfig | null;
  /** Whether video should be muted */
  muted?: boolean;
  /** Volume level (0-1) */
  volume?: number;
  /** Called when connection status changes */
  onStatusChange?: (status: LiveKitStatus) => void;
  /** Called on error */
  onError?: (error: string) => void;
  /** Called when MediaStream becomes available for recording */
  onMediaStreamReady?: (stream: MediaStream | null) => void;
}

export function VideoStreamPlayer({
  config,
  muted = false,
  volume = 1,
  onStatusChange,
  onError,
  onMediaStreamReady,
}: VideoStreamPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [showControls, setShowControls] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const controlsTimeoutRef = useRef<number | null>(null);

  const {
    status,
    videoTrack,
    audioTrack,
    connect,
    disconnect,
  } = useLiveKitRoom();

  // Notify parent of status changes
  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  // Connect when config is provided
  useEffect(() => {
    if (config) {
      connect(config).catch((err) => {
        console.error('[VideoStreamPlayer] Connection failed:', err);
        onError?.(err.message || 'Failed to connect to video stream');
      });
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [config, connect, disconnect, onError]);

  // Attach video track to element
  useEffect(() => {
    if (videoTrack && videoRef.current) {
      const el = videoRef.current;
      videoTrack.attach(el);
      return () => {
        videoTrack.detach(el);
      };
    }
  }, [videoTrack]);

  // Attach audio track to element
  useEffect(() => {
    if (audioTrack && audioRef.current) {
      const el = audioRef.current;
      audioTrack.attach(el);
      return () => {
        audioTrack.detach(el);
      };
    }
  }, [audioTrack]);

  // Update audio volume/muted state
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
      audioRef.current.volume = volume;
    }
  }, [muted, volume]);

  // Create combined MediaStream for recording when tracks are available
  useEffect(() => {
    if (!onMediaStreamReady) return;

    if (videoTrack) {
      const stream = new MediaStream();

      // Add video track
      if (videoTrack.mediaStreamTrack) {
        stream.addTrack(videoTrack.mediaStreamTrack);
      }

      // Add audio track if available
      if (audioTrack?.mediaStreamTrack) {
        stream.addTrack(audioTrack.mediaStreamTrack);
      }

      onMediaStreamReady(stream);
    } else {
      onMediaStreamReady(null);
    }
  }, [videoTrack, audioTrack, onMediaStreamReady]);

  // Show/hide controls on mouse movement
  const handleMouseMove = useCallback(() => {
    setShowControls(true);

    if (controlsTimeoutRef.current) {
      window.clearTimeout(controlsTimeoutRef.current);
    }

    controlsTimeoutRef.current = window.setTimeout(() => {
      setShowControls(false);
    }, 3000);
  }, []);

  // Toggle fullscreen
  const handleFullscreen = useCallback(() => {
    const container = videoRef.current?.parentElement;
    if (!container) return;

    if (!document.fullscreenElement) {
      container.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch(() => {
        onError?.('Failed to enter fullscreen');
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      });
    }
  }, [onError]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) {
        window.clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, []);

  const hasVideo = status === 'connected' && videoTrack !== null;
  const isConnecting = status === 'connecting' || status === 'reconnecting';

  return (
    <Container
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
    >
      <VideoElement
        ref={videoRef}
        autoPlay
        playsInline
        muted
      />
      <AudioElement ref={audioRef} />

      {/* No signal overlay when disconnected or no video */}
      {!hasVideo && !isConnecting && (
        <NoSignalOverlay>
          <NoSignalIcon>&#9632;</NoSignalIcon>
          <NoSignalText>No Signal</NoSignalText>
        </NoSignalOverlay>
      )}

      {/* Connecting overlay */}
      {isConnecting && (
        <ConnectingOverlay>
          <Spinner />
          <ConnectingText>
            {status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...'}
          </ConnectingText>
        </ConnectingOverlay>
      )}

      {/* Status indicator */}
      <StatusOverlay $visible={showControls || isConnecting}>
        <StatusDot $status={status} />
        <StatusText>
          {status === 'connected' ? 'LIVE' : status.toUpperCase()}
        </StatusText>
      </StatusOverlay>

      {/* Video controls */}
      {hasVideo && (
        <Controls $visible={showControls}>
          <QualityBadge>
            {videoTrack?.dimensions?.width || '?'}x{videoTrack?.dimensions?.height || '?'}
          </QualityBadge>
          <ControlButton
            onClick={handleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? '⤓' : '⤢'}
          </ControlButton>
        </Controls>
      )}
    </Container>
  );
}

export default VideoStreamPlayer;
