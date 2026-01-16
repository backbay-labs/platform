'use client';

import { useState, useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import {
  useLiveStreams,
  useStreamPlayer,
  useStreamFollowing,
  useStreamChat,
  useGoLive,
} from '../../../hooks/useStreams';
import { GoLiveModal } from "./GoLiveModal";
import { useStreamStore } from '../../../state/streamStore';
import type { LiveStream, StreamCategory, Streamer } from '../../../types/stream';

// Category definitions mapped to new StreamCategory enum
interface VideoCategory {
  id: StreamCategory;
  name: string;
  icon: string;
}

const streamCategories: VideoCategory[] = [
  { id: 'fab', name: 'Fab', icon: '◈' },
  { id: 'trading', name: 'Trading', icon: '◉' },
  { id: 'verification', name: 'Verification', icon: '◎' },
  { id: 'general', name: 'General', icon: '◇' },
];

// Default gradient for avatars without URLs
const defaultAvatarGradient = 'linear-gradient(135deg, #3a3a5c 0%, #2a2a4c 100%)';

interface LiveProps {
  id: string;
}

// Animations
const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

// Layout
const Container = styled.div`
  display: flex;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const Sidebar = styled.nav`
  width: 220px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  overflow-y: auto;

  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const SidebarSection = styled.div`
  padding: 12px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SidebarTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 0 16px 8px;
`;

const NavItem = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  background: ${({ $active, theme }) => $active ? theme.colors.bgRaised : 'transparent'};
  border: none;
  border-left: 2px solid ${({ $active, theme }) => $active ? theme.colors.gold : 'transparent'};
  color: ${({ $active, theme }) => $active ? theme.colors.textBright : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;
  text-align: left;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const NavIcon = styled.span`
  font-size: 14px;
`;

// Channel Item in Sidebar
const ChannelItem = styled.button<{ $isLive?: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 16px;
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.15s ease;
  text-align: left;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
  }
`;

const ChannelAvatar = styled.div<{ $bg: string; $isLive?: boolean }>`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: ${({ $bg }) => $bg};
  flex-shrink: 0;
  position: relative;

  ${({ $isLive, theme }) => $isLive && css`
    &::after {
      content: '';
      position: absolute;
      bottom: -2px;
      right: -2px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: ${theme.colors.gold};
      border: 2px solid ${theme.colors.bgVoid};
    }
  `}
`;

const ChannelInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const ChannelName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBright};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ChannelCategory = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LiveBadge = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 4px;
  background: ${({ theme }) => theme.colors.gold};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.bgVoid};
  animation: ${pulse} 2s ease-in-out infinite;
`;

// Main Content
const MainArea = styled.main`
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;

  &::-webkit-scrollbar {
    width: 8px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgBase};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 4px;
  }
`;

// Video Player Section
const PlayerSection = styled.div`
  background: #000;
  aspect-ratio: 16 / 9;
  max-height: 360px;
  position: relative;
`;

const PlayerPlaceholder = styled.div<{ $bg: string }>`
  width: 100%;
  height: 100%;
  background: ${({ $bg }) => $bg};
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 48px;
`;

const PlayerOverlay = styled.div`
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 16px 20px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, transparent 100%);
`;

const PlayerTitle = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: #fff;
  margin: 0 0 8px;
`;

const PlayerMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const PlayerChannel = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const PlayerChannelAvatar = styled.div<{ $bg: string }>`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: ${({ $bg }) => $bg};
`;

const PlayerChannelName = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: #fff;
`;

const PlayerStats = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  margin-left: auto;
`;

const ViewerCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.gold};
  display: flex;
  align-items: center;
  gap: 6px;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.gold};
    animation: ${pulse} 1.5s ease-in-out infinite;
  }
`;

// Content Sections
const Section = styled.section`
  padding: 20px 24px;
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const LiveDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.gold};
  animation: ${pulse} 1.5s ease-in-out infinite;
`;

const SeeAll = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
  background: none;
  border: none;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;

// Video Grid
const VideoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
`;

const VideoCard = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    transform: translateY(-4px);
    border-color: ${({ theme }) => theme.colors.gold};
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  }
`;

const VideoThumbnail = styled.div<{ $bg: string }>`
  aspect-ratio: 16 / 9;
  background: ${({ $bg }) => $bg};
  position: relative;
`;

const VideoDuration = styled.span<{ $isLive?: boolean }>`
  position: absolute;
  bottom: 8px;
  right: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 2px;
  background: ${({ $isLive, theme }) => $isLive ? theme.colors.gold : 'rgba(0, 0, 0, 0.8)'};
  color: ${({ $isLive, theme }) => $isLive ? theme.colors.bgVoid : theme.colors.textBright};

  ${({ $isLive }) => $isLive && css`
    animation: ${pulse} 2s ease-in-out infinite;
  `}
`;

const VideoViewers = styled.span`
  position: absolute;
  top: 8px;
  left: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 2px;
  background: rgba(0, 0, 0, 0.8);
  color: ${({ theme }) => theme.colors.gold};
  display: flex;
  align-items: center;
  gap: 4px;

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.gold};
  }
`;

const VideoInfo = styled.div`
  padding: 12px;
  display: flex;
  gap: 12px;
`;

const VideoChannelAvatar = styled.div<{ $bg: string }>`
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: ${({ $bg }) => $bg};
  flex-shrink: 0;
`;

const VideoDetails = styled.div`
  flex: 1;
  min-width: 0;
`;

const VideoTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 4px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const VideoMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

// Category Pills
const CategoryRow = styled.div`
  display: flex;
  gap: 8px;
  padding: 12px 24px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow-x: auto;

  &::-webkit-scrollbar {
    height: 4px;
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const CategoryPill = styled.button<{ $active?: boolean }>`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  background: ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.bgRaised};
  border: none;
  border-radius: 20px;
  color: ${({ $active, theme }) => $active ? theme.colors.bgVoid : theme.colors.textBright};
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.bgSurface};
  }
`;

// Subscribe Button
const SubscribeButton = styled.button<{ $subscribed?: boolean }>`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $subscribed, theme }) => $subscribed ? css`
    background: transparent;
    border: 1px solid ${theme.colors.borderMid};
    color: ${theme.colors.textDim};
    &:hover {
      border-color: ${theme.colors.gold};
      color: ${theme.colors.textBright};
    }
  ` : css`
    background: ${theme.colors.gold};
    border: none;
    color: ${theme.colors.bgVoid};
    &:hover {
      background: ${theme.colors.goldDim};
      box-shadow: ${theme.shadows.goldGlow};
    }
  `}
`;

const GoLiveButton = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  color: ${({ theme }) => theme.colors.bgVoid};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.goldDim};
    box-shadow: ${({ theme }) => theme.shadows.goldGlow};
  }

  &::before {
    content: '\u25C9';
    color: ${({ theme }) => theme.colors.bgVoid};
    animation: ${pulse} 1.5s ease-in-out infinite;
  }
`;

const TopBar = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 24px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

// Loading & Error States
const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const LoadingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  gap: 16px;
`;

const LoadingSpinner = styled.div`
  width: 32px;
  height: 32px;
  border: 2px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const LoadingText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  letter-spacing: 0.05em;
`;

const ErrorContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  gap: 12px;
`;

const ErrorIcon = styled.span`
  font-size: 24px;
  color: ${({ theme }) => theme.colors.gold};
`;

const ErrorText = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const RetryButton = styled.button`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBright};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 64px 24px;
  gap: 12px;
`;

const EmptyIcon = styled.span`
  font-size: 32px;
  opacity: 0.5;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

type ViewType = 'home' | 'browse' | 'subscriptions' | 'category';

// Helper: get avatar gradient or URL
const getAvatarBg = (avatarUrl?: string): string => {
  if (avatarUrl) {
    // If it's a URL, use it as background-image
    return avatarUrl.startsWith('http') ? `url(${avatarUrl})` : avatarUrl;
  }
  return defaultAvatarGradient;
};

// Helper: generate a gradient based on DID for fallback avatars
const generateAvatarGradient = (did: string): string => {
  const hash = did.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const hue1 = hash % 360;
  const hue2 = (hash * 7) % 360;
  return `linear-gradient(135deg, hsl(${hue1}, 45%, 35%) 0%, hsl(${hue2}, 45%, 25%) 100%)`;
};

export function Live({ id }: LiveProps) {
  const [view, setView] = useState<ViewType>('home');
  const [selectedCategory, setSelectedCategory] = useState<StreamCategory | null>(null);
  const [showGoLive, setShowGoLive] = useState(false);
  const { goLive } = useGoLive();

  // Stream hooks
  const { streams, isLoading, error, refetch } = useLiveStreams({
    category: selectedCategory ?? undefined,
  });
  const { currentStream, playbackState, watchStream, stopWatching } = useStreamPlayer();
  const { following, liveFollowing, follow, unfollow, isFollowing } = useStreamFollowing();

  // Chat hook (for Phase 3 - prepare connection)
  const { messages: chatMessages } = useStreamChat(currentStream?.streamer.did ?? null);

  // Filter streams based on view
  const displayedStreams = useMemo(() => {
    if (view === 'subscriptions') {
      return streams.filter(s => isFollowing(s.streamer.did));
    }
    return streams;
  }, [streams, view, isFollowing]);

  // Recommended streamers (not following, for sidebar)
  const recommendedStreams = useMemo(() => {
    return streams.filter(s => !isFollowing(s.streamer.did)).slice(0, 3);
  }, [streams, isFollowing]);

  const formatViewCount = (count: number) => {
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

  const formatTimeAgo = (date: string) => {
    const now = new Date();
    const then = new Date(date);
    const diff = Math.floor((now.getTime() - then.getTime()) / 1000);

    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return `${Math.floor(diff / 604800)}w ago`;
  };

  const handleCategoryClick = (categoryId: StreamCategory) => {
    setSelectedCategory(categoryId === selectedCategory ? null : categoryId);
    setView('category');
  };

  const handleStreamClick = (stream: LiveStream) => {
    watchStream(stream.streamer.did);
  };

  const handleFollowToggle = (did: string) => {
    if (isFollowing(did)) {
      unfollow(did);
    } else {
      follow(did);
    }
  };

  // Helper to render a stream card
  const renderStreamCard = (stream: LiveStream) => {
    const avatarBg = stream.streamer.avatar_url
      ? getAvatarBg(stream.streamer.avatar_url)
      : generateAvatarGradient(stream.streamer.did);
    const thumbnailBg = generateAvatarGradient(stream.streamer.did + stream.title);

    return (
      <VideoCard key={stream.streamer.did} onClick={() => handleStreamClick(stream)}>
        <VideoThumbnail $bg={thumbnailBg}>
          <VideoDuration $isLive>LIVE</VideoDuration>
          <VideoViewers>{formatViewCount(stream.viewer_count)}</VideoViewers>
        </VideoThumbnail>
        <VideoInfo>
          <VideoChannelAvatar $bg={avatarBg} />
          <VideoDetails>
            <VideoTitle>{stream.title}</VideoTitle>
            <VideoMeta>{stream.streamer.display_name}</VideoMeta>
            <VideoMeta>{stream.category}</VideoMeta>
          </VideoDetails>
        </VideoInfo>
      </VideoCard>
    );
  };

  // Helper to render loading state
  const renderLoading = () => (
    <LoadingContainer>
      <LoadingSpinner />
      <LoadingText>Loading streams...</LoadingText>
    </LoadingContainer>
  );

  // Helper to render error state
  const renderError = () => (
    <ErrorContainer>
      <ErrorIcon>!</ErrorIcon>
      <ErrorText>{error}</ErrorText>
      <RetryButton onClick={refetch}>Retry</RetryButton>
    </ErrorContainer>
  );

  // Helper to render empty state
  const renderEmpty = (message: string) => (
    <EmptyState>
      <EmptyIcon>◌</EmptyIcon>
      <EmptyText>{message}</EmptyText>
    </EmptyState>
  );

  return (
    <Container>
      <Sidebar>
        <SidebarSection>
          <NavItem $active={view === 'home'} onClick={() => { setView('home'); setSelectedCategory(null); }}>
            <NavIcon>◉</NavIcon>
            Home
          </NavItem>
          <NavItem $active={view === 'browse'} onClick={() => { setView('browse'); setSelectedCategory(null); }}>
            <NavIcon>◎</NavIcon>
            Browse
          </NavItem>
          <NavItem $active={view === 'subscriptions'} onClick={() => { setView('subscriptions'); setSelectedCategory(null); }}>
            <NavIcon>◈</NavIcon>
            Subscriptions
          </NavItem>
        </SidebarSection>

        <SidebarSection>
          <SidebarTitle>Following</SidebarTitle>
          {liveFollowing.length > 0 ? (
            liveFollowing.map(stream => {
              const avatarBg = stream.streamer.avatar_url
                ? getAvatarBg(stream.streamer.avatar_url)
                : generateAvatarGradient(stream.streamer.did);
              return (
                <ChannelItem key={stream.streamer.did} $isLive onClick={() => handleStreamClick(stream)}>
                  <ChannelAvatar $bg={avatarBg} $isLive />
                  <ChannelInfo>
                    <ChannelName>{stream.streamer.display_name}</ChannelName>
                    <ChannelCategory>
                      <span style={{ color: 'var(--gold, #d4a84b)' }}>
                        {formatViewCount(stream.viewer_count)} viewers
                      </span>
                    </ChannelCategory>
                  </ChannelInfo>
                  <LiveBadge>LIVE</LiveBadge>
                </ChannelItem>
              );
            })
          ) : (
            <ChannelCategory style={{ padding: '8px 16px', opacity: 0.6 }}>
              No followed streamers live
            </ChannelCategory>
          )}
        </SidebarSection>

        <SidebarSection>
          <SidebarTitle>Recommended</SidebarTitle>
          {recommendedStreams.map(stream => {
            const avatarBg = stream.streamer.avatar_url
              ? getAvatarBg(stream.streamer.avatar_url)
              : generateAvatarGradient(stream.streamer.did);
            return (
              <ChannelItem key={stream.streamer.did} $isLive onClick={() => handleStreamClick(stream)}>
                <ChannelAvatar $bg={avatarBg} $isLive />
                <ChannelInfo>
                  <ChannelName>{stream.streamer.display_name}</ChannelName>
                  <ChannelCategory>
                    <span style={{ color: 'var(--gold, #d4a84b)' }}>
                      {formatViewCount(stream.viewer_count)} viewers
                    </span>
                  </ChannelCategory>
                </ChannelInfo>
                <LiveBadge>LIVE</LiveBadge>
              </ChannelItem>
            );
          })}
        </SidebarSection>
      </Sidebar>

      <MainArea>
        {/* Video Player */}
        {currentStream && (
          <PlayerSection>
            <PlayerPlaceholder $bg={generateAvatarGradient(currentStream.streamer.did + currentStream.title)}>
              {playbackState === 'loading' ? '...' : '▶'}
            </PlayerPlaceholder>
            <PlayerOverlay>
              <PlayerTitle>{currentStream.title}</PlayerTitle>
              <PlayerMeta>
                <PlayerChannel>
                  <PlayerChannelAvatar
                    $bg={
                      currentStream.streamer.avatar_url
                        ? getAvatarBg(currentStream.streamer.avatar_url)
                        : generateAvatarGradient(currentStream.streamer.did)
                    }
                  />
                  <PlayerChannelName>{currentStream.streamer.display_name}</PlayerChannelName>
                  <SubscribeButton
                    $subscribed={isFollowing(currentStream.streamer.did)}
                    onClick={() => handleFollowToggle(currentStream.streamer.did)}
                  >
                    {isFollowing(currentStream.streamer.did) ? 'Following' : 'Follow'}
                  </SubscribeButton>
                </PlayerChannel>
                <PlayerStats>
                  <ViewerCount>{formatViewCount(currentStream.viewer_count)} watching</ViewerCount>
                </PlayerStats>
              </PlayerMeta>
            </PlayerOverlay>
          </PlayerSection>
        )}

        {/* Category Pills */}
        <CategoryRow>
          <CategoryPill $active={!selectedCategory} onClick={() => setSelectedCategory(null)}>
            All
          </CategoryPill>
          {streamCategories.map(cat => (
            <CategoryPill
              key={cat.id}
              $active={selectedCategory === cat.id}
              onClick={() => handleCategoryClick(cat.id)}
            >
              {cat.icon} {cat.name}
            </CategoryPill>
          ))}
        </CategoryRow>

        <TopBar>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '13px', color: 'var(--text-dim)' }}>
            {streams.length} streams live now
          </span>
          <GoLiveButton onClick={() => setShowGoLive(true)}>
            GO LIVE
          </GoLiveButton>
        </TopBar>

        {/* Loading State */}
        {isLoading && renderLoading()}

        {/* Error State */}
        {error && !isLoading && renderError()}

        {/* Home View */}
        {view === 'home' && !isLoading && !error && (
          <Section>
            <SectionHeader>
              <SectionTitle>
                <LiveDot />
                Live Now
              </SectionTitle>
              <SeeAll onClick={() => setView('browse')}>See All</SeeAll>
            </SectionHeader>
            {streams.length > 0 ? (
              <VideoGrid>
                {streams.map(renderStreamCard)}
              </VideoGrid>
            ) : (
              renderEmpty('No live streams at the moment')
            )}
          </Section>
        )}

        {/* Browse View */}
        {view === 'browse' && !isLoading && !error && (
          <Section>
            <SectionHeader>
              <SectionTitle>Browse All</SectionTitle>
            </SectionHeader>
            {displayedStreams.length > 0 ? (
              <VideoGrid>
                {displayedStreams.map(renderStreamCard)}
              </VideoGrid>
            ) : (
              renderEmpty('No streams found')
            )}
          </Section>
        )}

        {/* Subscriptions View */}
        {view === 'subscriptions' && !isLoading && !error && (
          <Section>
            <SectionHeader>
              <SectionTitle>From Your Following</SectionTitle>
            </SectionHeader>
            {displayedStreams.length > 0 ? (
              <VideoGrid>
                {displayedStreams.map(renderStreamCard)}
              </VideoGrid>
            ) : (
              renderEmpty('No followed streamers are live')
            )}
          </Section>
        )}

        {/* Category View */}
        {view === 'category' && selectedCategory && !isLoading && !error && (
          <Section>
            <SectionHeader>
              <SectionTitle>
                {streamCategories.find(c => c.id === selectedCategory)?.name || 'Category'}
              </SectionTitle>
            </SectionHeader>
            {displayedStreams.length > 0 ? (
              <VideoGrid>
                {displayedStreams.map(renderStreamCard)}
              </VideoGrid>
            ) : (
              renderEmpty(`No streams in ${streamCategories.find(c => c.id === selectedCategory)?.name || 'this category'}`)
            )}
          </Section>
        )}
      </MainArea>

      <GoLiveModal
        isOpen={showGoLive}
        onClose={() => setShowGoLive(false)}
        onGoLive={(result) => {
          console.log("Stream started:", result);
        }}
        goLive={goLive}
      />
    </Container>
  );
}
