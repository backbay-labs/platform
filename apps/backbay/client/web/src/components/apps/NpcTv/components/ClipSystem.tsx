'use client';

import { useState, useCallback, useRef, useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { StreamEvent, VideoClip, ClipUploadState } from '../types';
import type { UploadedClipInfo } from '../hooks/useClipVault';

// ============================================================================
// Animations
// ============================================================================

const flashCapture = keyframes`
  0% { opacity: 0; }
  10% { opacity: 0.8; }
  100% { opacity: 0; }
`;

const slideUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

// ============================================================================
// Types
// ============================================================================

export interface Clip {
  id: string;
  title: string;
  agentName: string;
  events: StreamEvent[];
  createdAt: number;
  duration: number; // in seconds
  thumbnail?: string;
}

// ============================================================================
// Styled Components
// ============================================================================

const FlashOverlay = styled.div<{ $active: boolean }>`
  position: fixed;
  inset: 0;
  background: white;
  pointer-events: none;
  z-index: 200;
  opacity: 0;

  ${({ $active }) => $active && css`
    animation: ${flashCapture} 0.4s ease-out;
  `}
`;

const ClipNotification = styled.div<{ $visible: boolean }>`
  position: fixed;
  bottom: 80px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3), 0 0 20px ${({ theme }) => theme.colors.goldGlow};
  z-index: 150;
  opacity: ${({ $visible }) => $visible ? 1 : 0};
  pointer-events: ${({ $visible }) => $visible ? 'auto' : 'none'};
  animation: ${({ $visible }) => $visible ? slideUp : 'none'} 0.3s ease-out;
  transition: opacity 0.3s ease;
`;

const ClipIcon = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.gold};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
`;

const ClipInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const ClipTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
`;

const ClipDuration = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const ClipActions = styled.div`
  display: flex;
  gap: 8px;
`;

const ClipButton = styled.button<{ $primary?: boolean }>`
  padding: 6px 12px;
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $primary, theme }) => $primary
    ? css`
        background: ${theme.colors.gold};
        border: none;
        color: ${theme.colors.bgVoid};
        font-weight: ${theme.fontWeights.bold};

        &:hover {
          background: ${theme.colors.goldGlow};
          transform: scale(1.05);
        }
      `
    : css`
        background: transparent;
        border: 1px solid ${theme.colors.borderSubtle};
        color: ${theme.colors.textDim};

        &:hover {
          border-color: ${theme.colors.gold};
          color: ${theme.colors.gold};
        }
      `
  }
`;

// Clip Gallery
const GalleryOverlay = styled.div<{ $visible: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 300;
  opacity: ${({ $visible }) => $visible ? 1 : 0};
  pointer-events: ${({ $visible }) => $visible ? 'auto' : 'none'};
  transition: opacity 0.3s ease;
`;

const GalleryContent = styled.div`
  width: 90%;
  max-width: 800px;
  max-height: 80vh;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
`;

const GalleryHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const GalleryTitle = styled.h2`
  margin: 0;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const CloseButton = styled.button`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 18px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.crimson};
    color: ${({ theme }) => theme.colors.crimson};
  }
`;

const GalleryGrid = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
`;

const ClipCard = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  }
`;

const ClipThumbnail = styled.div`
  aspect-ratio: 16/9;
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32px;
  position: relative;
`;

const ClipDurationBadge = styled.span`
  position: absolute;
  bottom: 8px;
  right: 8px;
  padding: 2px 6px;
  background: rgba(0, 0, 0, 0.8);
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: white;
`;

const ClipMeta = styled.div`
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const ClipName = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBright};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ClipAgent = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
`;

const ClipDate = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyGallery = styled.div`
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px;
  gap: 16px;
`;

const EmptyIcon = styled.div`
  font-size: 48px;
  opacity: 0.3;
`;

const EmptyText = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
`;

// Video playback modal
const VideoPlayerOverlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.95);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: 400;
`;

const VideoPlayerContainer = styled.div`
  position: relative;
  max-width: 90%;
  max-height: 80%;
`;

const VideoElement = styled.video`
  max-width: 100%;
  max-height: 70vh;
  border-radius: 8px;
  background: #000;
`;

const VideoControls = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 16px;
`;

const VideoControlButton = styled.button<{ $danger?: boolean }>`
  padding: 8px 16px;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  cursor: pointer;
  transition: all 0.15s ease;
  display: flex;
  align-items: center;
  gap: 6px;

  ${({ $danger, theme }) =>
    $danger
      ? css`
          background: transparent;
          border: 1px solid ${theme.colors.crimson};
          color: ${theme.colors.crimson};

          &:hover {
            background: rgba(248, 113, 113, 0.1);
          }
        `
      : css`
          background: ${theme.colors.gold};
          border: none;
          color: ${theme.colors.bgVoid};
          font-weight: ${theme.fontWeights.bold};

          &:hover {
            background: ${theme.colors.goldGlow};
            transform: scale(1.02);
          }
        `}
`;

const ClipThumbnailImage = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

const ClipCardActions = styled.div`
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.2s ease;
`;

const ClipCardActionButton = styled.button`
  width: 28px;
  height: 28px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.7);
  border: none;
  color: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.bgVoid};
  }
`;

const ClipCardWrapper = styled.div`
  position: relative;

  &:hover ${ClipCardActions} {
    opacity: 1;
  }
`;

const PlayOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.3);
  opacity: 0;
  transition: opacity 0.2s ease;

  ${ClipCard}:hover & {
    opacity: 1;
  }
`;

const PlayIcon = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: ${({ theme }) => theme.colors.bgVoid};
`;

const VideoBadge = styled.span`
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.gold};
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.bgVoid};
  text-transform: uppercase;
`;

const ClipSizeBadge = styled.span`
  position: absolute;
  bottom: 8px;
  left: 8px;
  padding: 2px 6px;
  background: rgba(0, 0, 0, 0.8);
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: white;
`;

// Share / Upload / Attestation UI
const VerifiedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  background: rgba(34, 197, 94, 0.15);
  color: #22c55e;
  border: 1px solid rgba(34, 197, 94, 0.3);
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  text-transform: uppercase;
`;

const SharedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  text-transform: uppercase;
`;

const ClipBadgeRow = styled.div`
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 2px;
`;

const UploadProgressBar = styled.div<{ $progress: number }>`
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: rgba(0, 0, 0, 0.3);
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: ${({ $progress }) => $progress}%;
    background: ${({ theme }) => theme.colors.gold};
    transition: width 0.3s ease;
  }
`;

const ShareFeedback = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: #22c55e;
  animation: ${slideUp} 0.3s ease-out;
`;

const NotificationProgress = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ProgressText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
`;

// ============================================================================
// Hook: useClipSystem
// ============================================================================

const CLIP_DURATION_SEC = 30;
const MAX_CLIPS = 50;

export function useClipSystem() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [showFlash, setShowFlash] = useState(false);
  const [showNotification, setShowNotification] = useState(false);
  const [latestClip, setLatestClip] = useState<Clip | null>(null);
  const [showGallery, setShowGallery] = useState(false);

  const eventBufferRef = useRef<Map<string, StreamEvent[]>>(new Map());

  // Buffer events for potential clips
  const bufferEvent = useCallback((agentId: string, event: StreamEvent) => {
    const buffer = eventBufferRef.current.get(agentId) || [];
    const now = Date.now();
    const cutoff = now - (CLIP_DURATION_SEC * 1000);

    // Add new event and filter old ones
    const newBuffer = [...buffer.filter(e => e.timestamp > cutoff), event];
    eventBufferRef.current.set(agentId, newBuffer);
  }, []);

  // Create a clip from buffered events
  const createClip = useCallback((agentId: string, agentName: string) => {
    const buffer = eventBufferRef.current.get(agentId) || [];
    if (buffer.length === 0) return null;

    const clip: Clip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: generateClipTitle(buffer),
      agentName,
      events: [...buffer],
      createdAt: Date.now(),
      duration: CLIP_DURATION_SEC,
    };

    // Flash effect
    setShowFlash(true);
    setTimeout(() => setShowFlash(false), 400);

    // Add to clips
    setClips(prev => [clip, ...prev].slice(0, MAX_CLIPS));
    setLatestClip(clip);

    // Show notification
    setShowNotification(true);
    setTimeout(() => setShowNotification(false), 5000);

    return clip;
  }, []);

  // Copy clip share URL
  const shareClip = useCallback((clip: Clip) => {
    const shareUrl = `${window.location.origin}/clip/${clip.id}`;
    navigator.clipboard.writeText(shareUrl);
    // In production, would generate actual share URL
  }, []);

  return {
    clips,
    showFlash,
    showNotification,
    latestClip,
    showGallery,
    setShowGallery,
    bufferEvent,
    createClip,
    shareClip,
  };
}

// Generate a title based on events
function generateClipTitle(events: StreamEvent[]): string {
  const successCount = events.filter(e => e.type === 'success').length;
  const errorCount = events.filter(e => e.type === 'error').length;

  if (successCount >= 5) return 'Epic Combo!';
  if (successCount >= 3) return 'On Fire!';
  if (errorCount >= 2) return 'Disaster Recovery';
  if (events.some(e => e.content.includes('PERFECT'))) return 'Perfect Clear!';
  if (events.some(e => e.content.includes('PR'))) return 'PR Merged!';
  if (events.some(e => e.content.includes('test'))) return 'Tests Passed!';

  return 'Great Moment';
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ============================================================================
// Components
// ============================================================================

interface ClipNotificationUIProps {
  visible: boolean;
  clip: Clip | null;
  onShare: () => void;
  onViewGallery: () => void;
  onDismiss?: () => void;
  /** Upload + share handler for video clips (triggers server upload + share URL) */
  onUploadAndShare?: () => void;
  /** Current upload state for the notification clip */
  uploadState?: ClipUploadState | null;
  /** Whether the "Copy Link" text should show copied feedback */
  linkCopied?: boolean;
}

export function ClipNotificationUI({
  visible,
  clip,
  onShare,
  onViewGallery,
  onUploadAndShare,
  uploadState,
  linkCopied,
}: ClipNotificationUIProps) {
  if (!clip) return null;

  const isUploading = uploadState?.status === 'creating' ||
    uploadState?.status === 'uploading' ||
    uploadState?.status === 'attesting';

  return (
    <ClipNotification $visible={visible}>
      <ClipIcon>🎬</ClipIcon>
      <ClipInfo>
        <ClipTitle>Clip Saved!</ClipTitle>
        <ClipDuration>{clip.title} ({formatDuration(clip.duration)})</ClipDuration>
        {isUploading && (
          <NotificationProgress>
            <ProgressText>Uploading {uploadState?.progress ?? 0}%</ProgressText>
          </NotificationProgress>
        )}
        {linkCopied && <ShareFeedback>Link copied!</ShareFeedback>}
      </ClipInfo>
      <ClipActions>
        {onUploadAndShare ? (
          <ClipButton
            onClick={onUploadAndShare}
            disabled={isUploading}
          >
            {isUploading ? 'Uploading...' : uploadState?.status === 'done' ? 'Copied!' : 'Share'}
          </ClipButton>
        ) : (
          <ClipButton onClick={onShare}>Copy Link</ClipButton>
        )}
        <ClipButton $primary onClick={onViewGallery}>View</ClipButton>
      </ClipActions>
    </ClipNotification>
  );
}

interface ClipGalleryProps {
  visible: boolean;
  clips: Clip[];
  videoClips?: VideoClip[];
  onClose: () => void;
  onShare: (clip: Clip) => void;
  onDeleteVideoClip?: (clipId: string) => void;
  /** Upload + share handler for video clips */
  onShareVideoClip?: (clip: VideoClip) => void;
  /** Get upload info for a local clip (if it's been uploaded) */
  getUploadInfo?: (clipId: string) => UploadedClipInfo | undefined;
  /** Get in-progress upload state for a clip */
  getUploadState?: (clipId: string) => ClipUploadState | undefined;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ClipGallery({
  visible,
  clips,
  videoClips = [],
  onClose,
  onShare,
  onDeleteVideoClip,
  onShareVideoClip,
  getUploadInfo,
  getUploadState,
}: ClipGalleryProps) {
  const [playingClip, setPlayingClip] = useState<VideoClip | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [copiedClipId, setCopiedClipId] = useState<string | null>(null);

  // Create object URL when playing a clip
  const handlePlayVideoClip = useCallback((clip: VideoClip) => {
    const blob = new Blob([clip.videoData], { type: clip.mimeType });
    const url = URL.createObjectURL(blob);
    setVideoUrl(url);
    setPlayingClip(clip);
  }, []);

  // Clean up object URL when closing player
  const handleClosePlayer = useCallback(() => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoUrl(null);
    setPlayingClip(null);
  }, [videoUrl]);

  // Download a video clip
  const handleDownload = useCallback((clip: VideoClip) => {
    const blob = new Blob([clip.videoData], { type: clip.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clip.title.replace(/[^a-zA-Z0-9]/g, '_')}_${clip.agentName}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  // Handle share: if already uploaded, copy share URL; otherwise trigger upload
  const handleShareVideoClip = useCallback((clip: VideoClip) => {
    const uploadInfo = getUploadInfo?.(clip.id);
    if (uploadInfo?.shareUrl) {
      // Already uploaded — copy the share URL
      navigator.clipboard.writeText(uploadInfo.shareUrl);
      setCopiedClipId(clip.id);
      setTimeout(() => setCopiedClipId(null), 2000);
    } else if (onShareVideoClip) {
      // Not yet uploaded — trigger upload + share
      onShareVideoClip(clip);
    }
  }, [getUploadInfo, onShareVideoClip]);

  // Combine and sort all clips by createdAt
  const allClips = useMemo(() => {
    const combined: Array<{ type: 'event'; clip: Clip } | { type: 'video'; clip: VideoClip }> = [
      ...clips.map((c) => ({ type: 'event' as const, clip: c })),
      ...videoClips.map((c) => ({ type: 'video' as const, clip: c })),
    ];
    return combined.sort((a, b) => b.clip.createdAt - a.clip.createdAt);
  }, [clips, videoClips]);

  return (
    <>
      <GalleryOverlay $visible={visible} onClick={onClose}>
        <GalleryContent onClick={(e) => e.stopPropagation()}>
          <GalleryHeader>
            <GalleryTitle>🎬 Your Clips</GalleryTitle>
            <CloseButton onClick={onClose}>&times;</CloseButton>
          </GalleryHeader>
          <GalleryGrid>
            {allClips.length === 0 ? (
              <EmptyGallery>
                <EmptyIcon>🎬</EmptyIcon>
                <EmptyText>
                  No clips yet! Press X or the clip button during a stream to capture a moment.
                </EmptyText>
              </EmptyGallery>
            ) : (
              allClips.map((item) => {
                if (item.type === 'video') {
                  const clip = item.clip;
                  const uploadInfo = getUploadInfo?.(clip.id);
                  const uploadState = getUploadState?.(clip.id);
                  const isThisUploading = uploadState?.status === 'creating' ||
                    uploadState?.status === 'uploading' ||
                    uploadState?.status === 'attesting';

                  return (
                    <ClipCardWrapper key={clip.id}>
                      <ClipCard onClick={() => handlePlayVideoClip(clip)}>
                        <ClipThumbnail>
                          {clip.thumbnail ? (
                            <ClipThumbnailImage src={clip.thumbnail} alt={clip.title} />
                          ) : (
                            '📹'
                          )}
                          <VideoBadge>VIDEO</VideoBadge>
                          <ClipDurationBadge>{formatDuration(clip.duration)}</ClipDurationBadge>
                          <ClipSizeBadge>{formatFileSize(clip.size)}</ClipSizeBadge>
                          <PlayOverlay>
                            <PlayIcon>▶</PlayIcon>
                          </PlayOverlay>
                          {isThisUploading && (
                            <UploadProgressBar $progress={uploadState?.progress ?? 0} />
                          )}
                        </ClipThumbnail>
                        <ClipMeta>
                          <ClipName>{clip.title}</ClipName>
                          <ClipAgent>{clip.agentName}</ClipAgent>
                          <ClipDate>{formatDate(clip.createdAt)}</ClipDate>
                          <ClipBadgeRow>
                            {uploadInfo?.attestationUid && (
                              <VerifiedBadge>✓ Verified</VerifiedBadge>
                            )}
                            {uploadInfo?.shareUrl && (
                              <SharedBadge>Shared</SharedBadge>
                            )}
                            {copiedClipId === clip.id && (
                              <ShareFeedback>Link copied!</ShareFeedback>
                            )}
                          </ClipBadgeRow>
                        </ClipMeta>
                      </ClipCard>
                      <ClipCardActions>
                        <ClipCardActionButton
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShareVideoClip(clip);
                          }}
                          title={uploadInfo?.shareUrl ? 'Copy share link' : 'Upload & share'}
                        >
                          {isThisUploading ? '⏳' : '🔗'}
                        </ClipCardActionButton>
                        <ClipCardActionButton
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownload(clip);
                          }}
                          title="Download"
                        >
                          ⬇
                        </ClipCardActionButton>
                        {onDeleteVideoClip && (
                          <ClipCardActionButton
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteVideoClip(clip.id);
                            }}
                            title="Delete"
                          >
                            🗑
                          </ClipCardActionButton>
                        )}
                      </ClipCardActions>
                    </ClipCardWrapper>
                  );
                } else {
                  const clip = item.clip;
                  return (
                    <ClipCard key={clip.id} onClick={() => onShare(clip)}>
                      <ClipThumbnail>
                        📺
                        <ClipDurationBadge>{formatDuration(clip.duration)}</ClipDurationBadge>
                      </ClipThumbnail>
                      <ClipMeta>
                        <ClipName>{clip.title}</ClipName>
                        <ClipAgent>{clip.agentName}</ClipAgent>
                        <ClipDate>{formatDate(clip.createdAt)}</ClipDate>
                      </ClipMeta>
                    </ClipCard>
                  );
                }
              })
            )}
          </GalleryGrid>
        </GalleryContent>
      </GalleryOverlay>

      {/* Video Player Modal */}
      {playingClip && videoUrl && (
        <VideoPlayerOverlay onClick={handleClosePlayer}>
          <VideoPlayerContainer onClick={(e) => e.stopPropagation()}>
            <VideoElement src={videoUrl} controls autoPlay />
            <VideoControls>
              {onShareVideoClip && (
                <VideoControlButton onClick={() => handleShareVideoClip(playingClip)}>
                  🔗 Share
                </VideoControlButton>
              )}
              <VideoControlButton onClick={() => handleDownload(playingClip)}>
                ⬇ Download
              </VideoControlButton>
              <VideoControlButton onClick={handleClosePlayer}>Close</VideoControlButton>
              {onDeleteVideoClip && (
                <VideoControlButton
                  $danger
                  onClick={() => {
                    onDeleteVideoClip(playingClip.id);
                    handleClosePlayer();
                  }}
                >
                  🗑 Delete
                </VideoControlButton>
              )}
            </VideoControls>
          </VideoPlayerContainer>
        </VideoPlayerOverlay>
      )}
    </>
  );
}

interface ClipFlashProps {
  active: boolean;
}

export function ClipFlash({ active }: ClipFlashProps) {
  return <FlashOverlay $active={active} />;
}

export default {
  useClipSystem,
  ClipNotificationUI,
  ClipGallery,
  ClipFlash,
};
