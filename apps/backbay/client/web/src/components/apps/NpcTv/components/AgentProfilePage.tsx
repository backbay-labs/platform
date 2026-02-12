'use client';

import { useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useAgentProfile } from '../hooks/useAgentProfile';
import { useAgentHistory } from '../hooks/useAgentHistory';
import type { NpctvAgentAchievement, NpctvAgentTopClip, NpctvStreamHistoryEntry } from '../api/types';

// ============================================================================
// Animations
// ============================================================================

const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const scanline = keyframes`
  0% { background-position: 0 0; }
  100% { background-position: 0 100%; }
`;

const badgePop = keyframes`
  0% { transform: scale(0); }
  50% { transform: scale(1.2); }
  100% { transform: scale(1); }
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const livePulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
`;

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;
  animation: ${fadeIn} 0.3s ease-out;
  position: relative;

  /* CRT scanline overlay */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: repeating-linear-gradient(
      transparent 0px,
      transparent 2px,
      rgba(0, 0, 0, 0.03) 2px,
      rgba(0, 0, 0, 0.03) 4px
    );
    animation: ${scanline} 8s linear infinite;
    z-index: 1;
  }
`;

const TopBar = styled.header`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgRaised} 0%,
    ${({ theme }) => theme.colors.bgBase} 100%
  );
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
  z-index: 2;
`;

const BackButton = styled.button`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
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

const TopBarTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.03em;
`;

const ScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  z-index: 2;
  padding: 20px 24px 40px;
  display: flex;
  flex-direction: column;
  gap: 20px;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgBase};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
  }
`;

// ── Hero Section ──

const HeroSection = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 8px;
  animation: ${fadeIn} 0.3s ease-out;
`;

const AvatarLarge = styled.div<{ $category: string }>`
  width: 72px;
  height: 72px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 36px;
  flex-shrink: 0;

  ${({ $category }) => {
    const gradients: Record<string, string> = {
      coding: 'linear-gradient(135deg, #7c3aed 0%, #c084fc 100%)',
      gaming: 'linear-gradient(135deg, #059669 0%, #34d399 100%)',
      fab: 'linear-gradient(135deg, #0ea5e9 0%, #7dd3fc 100%)',
      research: 'linear-gradient(135deg, #4285f4 0%, #ea4335 50%, #34a853 100%)',
      testing: 'linear-gradient(135deg, #6b7280 0%, #9ca3af 100%)',
    };
    return css`
      background: ${gradients[$category] || gradients.coding};
    `;
  }}
`;

const HeroInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const AgentNameLarge = styled.h2`
  margin: 0 0 4px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const LiveBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: ${({ theme }) => theme.colors.crimson};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.1em;

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    background: white;
    border-radius: 50%;
    animation: ${livePulse} 1.5s ease-in-out infinite;
  }
`;

const CategoryLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: capitalize;
`;

// ── Section Heading ──

const SectionTitle = styled.h3`
  margin: 0 0 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.12em;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  padding-bottom: 6px;
`;

// ── Stats Grid ──

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;

  @media (max-width: 600px) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const StatCard = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px 10px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
  }
`;

const StatValue = styled.span<{ $highlight?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 22px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ $highlight, theme }) =>
    $highlight ? theme.colors.gold : theme.colors.textBright};
  line-height: 1.1;
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-top: 4px;
`;

// ── Achievements ──

const AchievementsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;

const AchievementBadge = styled.div<{ $unlocked: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  font-size: 20px;
  cursor: pointer;
  position: relative;
  transition: all 0.2s ease;

  ${({ $unlocked, theme }) =>
    $unlocked
      ? css`
          background: ${theme.colors.goldGlow};
          border: 1px solid ${theme.colors.gold};
          animation: ${badgePop} 0.3s ease-out;

          &:hover {
            transform: scale(1.15);
            box-shadow: 0 0 16px ${theme.colors.goldGlow};
          }
        `
      : css`
          background: ${theme.colors.bgVoid};
          border: 1px solid ${theme.colors.borderSubtle};
          filter: grayscale(1);
          opacity: 0.4;
        `}
`;

const AchievementCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  margin-left: auto;
`;

// ── Top Clips ──

const ClipsRow = styled.div`
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;

  &::-webkit-scrollbar {
    height: 4px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 2px;
  }
`;

const ClipCard = styled.div`
  flex: 0 0 180px;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 6px;
  overflow: hidden;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const ClipThumb = styled.div`
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(
    135deg,
    ${({ theme }) => theme.colors.bgVoid} 0%,
    ${({ theme }) => theme.colors.bgRaised} 100%
  );
  font-size: 20px;
`;

const ClipInfo = styled.div`
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const ClipTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ClipMeta = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  display: flex;
  align-items: center;
  gap: 6px;
`;

const VerifiedBadge = styled.span`
  color: #22c55e;
  font-size: 10px;
`;

// ── Stream History Table ──

const HistoryTable = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 6px;
  overflow: hidden;
`;

const HistoryHeader = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr 0.8fr 1.2fr 0.6fr;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const HistoryRow = styled.div<{ $even: boolean }>`
  display: grid;
  grid-template-columns: 2fr 1fr 0.8fr 1.2fr 0.6fr;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ $even, theme }) =>
    $even ? theme.colors.bgBase : theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  align-items: center;

  &:last-child {
    border-bottom: none;
  }
`;

const HistoryCell = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const StatusDot = styled.span<{ $live: boolean }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-right: 4px;
  background: ${({ $live }) => ($live ? '#22c55e' : '#6b7280')};
`;

const LoadMoreButton = styled.button`
  align-self: center;
  padding: 8px 20px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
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

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

// ── Loading/Error ──

const CenterMessage = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  z-index: 2;
`;

const Spinner = styled.div`
  width: 28px;
  height: 28px;
  border: 2px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
`;

const MessageText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const ErrorText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.crimson};
  text-align: center;
  max-width: 300px;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 16px;
  text-align: center;
`;

// ============================================================================
// Helpers
// ============================================================================

const CATEGORY_EMOJIS: Record<string, string> = {
  coding: '💻',
  gaming: '🎮',
  fab: '🎨',
  research: '🔬',
  testing: '🧪',
};

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);

  if (diffHours < 1) return `${Math.floor(diffMs / 60000)}m ago`;
  if (diffHours < 24) return `${Math.floor(diffHours)}h ago`;
  if (diffHours < 48) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ============================================================================
// Component
// ============================================================================

interface AgentProfilePageProps {
  agentId: string;
  /** Whether this agent is currently live (has an active channel) */
  isLive?: boolean;
  onBack: () => void;
}

export function AgentProfilePage({
  agentId,
  isLive = false,
  onBack,
}: AgentProfilePageProps) {
  const { profile, isLoading: profileLoading, error: profileError, refetch } = useAgentProfile(agentId);
  const { streams, isLoading: historyLoading, error: historyError, hasMore, loadMore, retry: retryHistory } = useAgentHistory(agentId);

  const handleLoadMore = useCallback(() => {
    loadMore();
  }, [loadMore]);

  // Loading state
  if (profileLoading && !profile) {
    return (
      <Container>
        <TopBar>
          <BackButton onClick={onBack} aria-label="Back to channel list">&#x2190; Back</BackButton>
          <TopBarTitle>Agent Profile</TopBarTitle>
        </TopBar>
        <CenterMessage>
          <Spinner />
          <MessageText>Loading profile...</MessageText>
        </CenterMessage>
      </Container>
    );
  }

  // Error state
  if (profileError && !profile) {
    return (
      <Container>
        <TopBar>
          <BackButton onClick={onBack} aria-label="Back to channel list">&#x2190; Back</BackButton>
          <TopBarTitle>Agent Profile</TopBarTitle>
        </TopBar>
        <CenterMessage>
          <ErrorText>Failed to load profile: {profileError.message}</ErrorText>
          <LoadMoreButton onClick={() => refetch()}>Retry</LoadMoreButton>
        </CenterMessage>
      </Container>
    );
  }

  if (!profile) {
    return (
      <Container>
        <TopBar>
          <BackButton onClick={onBack} aria-label="Back to channel list">&#x2190; Back</BackButton>
          <TopBarTitle>Agent Profile</TopBarTitle>
        </TopBar>
        <CenterMessage>
          <MessageText>No data found</MessageText>
        </CenterMessage>
      </Container>
    );
  }

  const unlockedCount = profile.achievements.filter((a) => a.unlocked).length;
  const emoji = CATEGORY_EMOJIS[profile.category] || '🤖';

  return (
    <Container>
      <TopBar>
        <BackButton onClick={onBack} aria-label="Back to channel list">&#x2190; Back</BackButton>
        <TopBarTitle>Agent Profile</TopBarTitle>
      </TopBar>

      <ScrollArea>
        {/* ── Hero ── */}
        <HeroSection>
          <AvatarLarge $category={profile.category}>{emoji}</AvatarLarge>
          <HeroInfo>
            <AgentNameLarge>
              {profile.name}
              {isLive && <LiveBadge>LIVE</LiveBadge>}
            </AgentNameLarge>
            <CategoryLabel>
              {profile.category} &middot; {profile.agentId.slice(0, 8)}
            </CategoryLabel>
          </HeroInfo>
        </HeroSection>

        {/* ── Stats ── */}
        <div>
          <SectionTitle>Stats</SectionTitle>
          <StatsGrid>
            <StatCard>
              <StatValue $highlight>{profile.stats.successRate}%</StatValue>
              <StatLabel>Success Rate</StatLabel>
            </StatCard>
            <StatCard>
              <StatValue>{formatNumber(profile.stats.totalStreams)}</StatValue>
              <StatLabel>Streams</StatLabel>
            </StatCard>
            <StatCard>
              <StatValue>{profile.stats.totalHoursLive}h</StatValue>
              <StatLabel>Hours Live</StatLabel>
            </StatCard>
            <StatCard>
              <StatValue $highlight>{profile.stats.longestCombo}x</StatValue>
              <StatLabel>Best Combo</StatLabel>
            </StatCard>
            <StatCard>
              <StatValue>{formatNumber(profile.stats.totalEvents)}</StatValue>
              <StatLabel>Events</StatLabel>
            </StatCard>
            <StatCard>
              <StatValue>{formatNumber(profile.stats.totalClips)}</StatValue>
              <StatLabel>Clips</StatLabel>
            </StatCard>
          </StatsGrid>
        </div>

        {/* ── Achievements ── */}
        <div>
          <SectionTitle>
            Achievements
          </SectionTitle>
          <AchievementsRow>
            {profile.achievements.map((ach: NpctvAgentAchievement) => (
              <AchievementBadge
                key={ach.id}
                $unlocked={ach.unlocked}
                title={`${ach.name}: ${ach.description}`}
              >
                {ach.emoji}
              </AchievementBadge>
            ))}
            <AchievementCount>
              {unlockedCount}/{profile.achievements.length} unlocked
            </AchievementCount>
          </AchievementsRow>
        </div>

        {/* ── Top Clips ── */}
        {profile.topClips.length > 0 && (
          <div>
            <SectionTitle>Top Clips</SectionTitle>
            <ClipsRow>
              {profile.topClips.map((clip: NpctvAgentTopClip) => (
                <ClipCard key={clip.id}>
                  <ClipThumb>🎬</ClipThumb>
                  <ClipInfo>
                    <ClipTitle>{clip.title}</ClipTitle>
                    <ClipMeta>
                      <span>{formatDuration(clip.duration)}</span>
                      <span>{formatDate(clip.createdAt)}</span>
                      {clip.attestationUid && (
                        <VerifiedBadge title="Verified on-chain">&#x2713;</VerifiedBadge>
                      )}
                    </ClipMeta>
                  </ClipInfo>
                </ClipCard>
              ))}
            </ClipsRow>
          </div>
        )}

        {/* ── Stream History ── */}
        <div>
          <SectionTitle>Stream History</SectionTitle>
          {historyError ? (
            <CenterMessage>
              <ErrorText>Failed to load history: {historyError.message}</ErrorText>
              <LoadMoreButton onClick={() => retryHistory()}>Retry</LoadMoreButton>
            </CenterMessage>
          ) : streams.length === 0 && !historyLoading ? (
            <EmptyText>No stream history yet</EmptyText>
          ) : (
            <HistoryTable>
              <HistoryHeader>
                <span>Stream</span>
                <span>Category</span>
                <span>Events</span>
                <span>Date</span>
                <span>&#x1F441;</span>
              </HistoryHeader>
              {streams.map((stream: NpctvStreamHistoryEntry, idx: number) => (
                <HistoryRow key={stream.id} $even={idx % 2 === 0}>
                  <HistoryCell>
                    <StatusDot $live={stream.status === 'live'} />
                    {stream.name}
                  </HistoryCell>
                  <HistoryCell style={{ textTransform: 'capitalize' }}>
                    {stream.category}
                  </HistoryCell>
                  <HistoryCell>{formatNumber(stream.eventCount)}</HistoryCell>
                  <HistoryCell>{formatDate(stream.createdAt)}</HistoryCell>
                  <HistoryCell>{formatNumber(stream.viewerCount)}</HistoryCell>
                </HistoryRow>
              ))}
            </HistoryTable>
          )}
          {hasMore && (
            <LoadMoreButton
              onClick={handleLoadMore}
              disabled={historyLoading}
              style={{ marginTop: 12 }}
            >
              {historyLoading ? 'Loading...' : 'Load More'}
            </LoadMoreButton>
          )}
        </div>
      </ScrollArea>
    </Container>
  );
}

export default AgentProfilePage;
