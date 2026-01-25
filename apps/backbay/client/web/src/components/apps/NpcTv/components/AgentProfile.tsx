'use client';

import { useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { Agent } from '../types';

// ============================================================================
// Animations
// ============================================================================

const slideIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const badgePop = keyframes`
  0% { transform: scale(0); }
  50% { transform: scale(1.2); }
  100% { transform: scale(1); }
`;

const levelPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 currentColor; }
  50% { box-shadow: 0 0 0 4px transparent; }
`;

// ============================================================================
// Types
// ============================================================================

export interface AgentStats {
  totalSuccesses: number;
  totalErrors: number;
  longestCombo: number;
  hoursLive: number;
  achievements: Achievement[];
}

export interface Achievement {
  id: string;
  name: string;
  emoji: string;
  description: string;
  unlockedAt?: number;
}

// Default achievements
const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-blood', name: 'First Blood', emoji: '🩸', description: 'Complete first task' },
  { id: 'combo-5', name: 'Combo Master', emoji: '🔥', description: 'Achieve 5x combo' },
  { id: 'combo-10', name: 'Unstoppable', emoji: '💥', description: 'Achieve 10x combo' },
  { id: 'zero-errors', name: 'Flawless', emoji: '💎', description: 'Complete 10 tasks with 0 errors' },
  { id: 'speed-demon', name: 'Speed Demon', emoji: '⚡', description: 'Complete task in under 30s' },
  { id: 'night-owl', name: 'Night Owl', emoji: '🦉', description: 'Stream past midnight' },
  { id: 'marathon', name: 'Marathon', emoji: '🏃', description: 'Stream for 4+ hours' },
  { id: 'popular', name: 'Popular', emoji: '⭐', description: 'Reach 1000 viewers' },
];

// ============================================================================
// Styled Components
// ============================================================================

const ProfileCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 8px;
  animation: ${slideIn} 0.3s ease-out;
`;

const ProfileHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const AvatarContainer = styled.div<{ $model: Agent['model'] }>`
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;

  ${({ $model }) => {
    const gradients: Record<string, string> = {
      opus: 'linear-gradient(135deg, #7c3aed 0%, #c084fc 100%)',
      codex: 'linear-gradient(135deg, #059669 0%, #34d399 100%)',
      haiku: 'linear-gradient(135deg, #0ea5e9 0%, #7dd3fc 100%)',
      gemini: 'linear-gradient(135deg, #4285f4 0%, #ea4335 50%, #34a853 100%)',
      workcell: 'linear-gradient(135deg, #6b7280 0%, #9ca3af 100%)',
    };
    return css`
      background: ${gradients[$model] || gradients.opus};
    `;
  }}
`;

const StatusIndicator = styled.div<{ $status: Agent['status'] }>`
  position: absolute;
  bottom: 2px;
  right: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid ${({ theme }) => theme.colors.bgSurface};

  ${({ $status }) => {
    switch ($status) {
      case 'live':
        return css`
          background: #22c55e;
          animation: ${levelPulse} 2s ease-in-out infinite;
          color: #22c55e;
        `;
      case 'idle':
        return css`
          background: #eab308;
        `;
      case 'offline':
        return css`
          background: #6b7280;
        `;
    }
  }}
`;

const ProfileInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const AgentName = styled.h3`
  margin: 0;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ModelBadge = styled.span<{ $model: Agent['model'] }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  padding: 2px 6px;
  border-radius: 3px;
  text-transform: uppercase;
  letter-spacing: 0.05em;

  ${({ $model }) => {
    const colors: Record<string, { bg: string; text: string }> = {
      opus: { bg: 'rgba(124, 58, 237, 0.2)', text: '#a78bfa' },
      codex: { bg: 'rgba(5, 150, 105, 0.2)', text: '#34d399' },
      haiku: { bg: 'rgba(14, 165, 233, 0.2)', text: '#7dd3fc' },
      gemini: { bg: 'rgba(66, 133, 244, 0.2)', text: '#93c5fd' },
      workcell: { bg: 'rgba(107, 114, 128, 0.2)', text: '#9ca3af' },
    };
    const c = colors[$model] || colors.opus;
    return css`
      background: ${c.bg};
      color: ${c.text};
    `;
  }}
`;

const AgentCategory = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: capitalize;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
`;

const StatBox = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const StatValue = styled.span<{ $highlight?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ $highlight, theme }) => $highlight ? theme.colors.gold : theme.colors.textBright};
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-top: 2px;
`;

const AchievementsSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const AchievementsHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const AchievementsTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const AchievementCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
`;

const AchievementsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const AchievementBadge = styled.div<{ $unlocked: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  font-size: 16px;
  cursor: pointer;
  transition: all 0.2s ease;

  ${({ $unlocked, theme }) => $unlocked
    ? css`
        background: ${theme.colors.goldGlow};
        border: 1px solid ${theme.colors.gold};
        animation: ${badgePop} 0.3s ease-out;

        &:hover {
          transform: scale(1.1);
          box-shadow: 0 0 12px ${theme.colors.goldGlow};
        }
      `
    : css`
        background: ${theme.colors.bgVoid};
        border: 1px solid ${theme.colors.borderSubtle};
        filter: grayscale(1);
        opacity: 0.5;
      `
  }
`;

const ActivityBar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const ActivityLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const ActivityText = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 4px;
  border-left: 2px solid ${({ theme }) => theme.colors.gold};
`;

const ViewerInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: linear-gradient(90deg, ${({ theme }) => theme.colors.goldGlow} 0%, transparent 100%);
  border-radius: 4px;
`;

const ViewerCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
`;

const ViewerLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

// ============================================================================
// Component
// ============================================================================

interface AgentProfileProps {
  agent: Agent;
  stats?: Partial<AgentStats>;
  compact?: boolean;
}

const MODEL_EMOJIS: Record<Agent['model'], string> = {
  opus: '🎭',
  codex: '🤖',
  haiku: '📝',
  gemini: '♊',
  workcell: '🏭',
};

function formatNumber(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toString();
}

export function AgentProfile({ agent, stats, compact = false }: AgentProfileProps) {
  const [, setHoveredAchievement] = useState<Achievement | null>(null);

  const defaultStats: AgentStats = {
    totalSuccesses: 847,
    totalErrors: 23,
    longestCombo: 12,
    hoursLive: 4.5,
    achievements: ACHIEVEMENTS.slice(0, 5).map(a => ({ ...a, unlockedAt: Date.now() })),
    ...stats,
  };

  const successRate = Math.round(
    (defaultStats.totalSuccesses / (defaultStats.totalSuccesses + defaultStats.totalErrors)) * 100
  );

  if (compact) {
    return (
      <ProfileCard style={{ padding: '12px' }}>
        <ProfileHeader>
          <AvatarContainer $model={agent.model}>
            {MODEL_EMOJIS[agent.model]}
            <StatusIndicator $status={agent.status} />
          </AvatarContainer>
          <ProfileInfo>
            <AgentName>
              {agent.name}
              <ModelBadge $model={agent.model}>{agent.model}</ModelBadge>
            </AgentName>
            <AgentCategory>{agent.category}</AgentCategory>
          </ProfileInfo>
        </ProfileHeader>
      </ProfileCard>
    );
  }

  return (
    <ProfileCard>
      <ProfileHeader>
        <AvatarContainer $model={agent.model}>
          {MODEL_EMOJIS[agent.model]}
          <StatusIndicator $status={agent.status} />
        </AvatarContainer>
        <ProfileInfo>
          <AgentName>
            {agent.name}
            <ModelBadge $model={agent.model}>{agent.model}</ModelBadge>
          </AgentName>
          <AgentCategory>{agent.category}</AgentCategory>
        </ProfileInfo>
      </ProfileHeader>

      <ViewerInfo>
        <ViewerCount>{formatNumber(agent.viewerCount)}</ViewerCount>
        <ViewerLabel>watching now</ViewerLabel>
      </ViewerInfo>

      <ActivityBar>
        <ActivityLabel>Current Activity</ActivityLabel>
        <ActivityText>{agent.currentActivity}</ActivityText>
      </ActivityBar>

      <StatsGrid>
        <StatBox>
          <StatValue $highlight>{successRate}%</StatValue>
          <StatLabel>Success</StatLabel>
        </StatBox>
        <StatBox>
          <StatValue>{defaultStats.longestCombo}x</StatValue>
          <StatLabel>Best Combo</StatLabel>
        </StatBox>
        <StatBox>
          <StatValue>{formatNumber(defaultStats.totalSuccesses)}</StatValue>
          <StatLabel>Successes</StatLabel>
        </StatBox>
        <StatBox>
          <StatValue>{defaultStats.hoursLive.toFixed(1)}h</StatValue>
          <StatLabel>Live Time</StatLabel>
        </StatBox>
      </StatsGrid>

      <AchievementsSection>
        <AchievementsHeader>
          <AchievementsTitle>Achievements</AchievementsTitle>
          <AchievementCount>
            {defaultStats.achievements.filter(a => a.unlockedAt).length}/{ACHIEVEMENTS.length}
          </AchievementCount>
        </AchievementsHeader>
        <AchievementsRow>
          {ACHIEVEMENTS.map(achievement => {
            const unlocked = defaultStats.achievements.some(
              a => a.id === achievement.id && a.unlockedAt
            );
            return (
              <AchievementBadge
                key={achievement.id}
                $unlocked={unlocked}
                title={`${achievement.name}: ${achievement.description}`}
                onMouseEnter={() => setHoveredAchievement(achievement)}
                onMouseLeave={() => setHoveredAchievement(null)}
              >
                {achievement.emoji}
              </AchievementBadge>
            );
          })}
        </AchievementsRow>
      </AchievementsSection>
    </ProfileCard>
  );
}

export default AgentProfile;
