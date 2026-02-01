'use client';

import styled from 'styled-components';
import type { AegisNode, NodeTier } from './types';

// Providence color palette
const PROVIDENCE = {
  navy: '#0A1628',
  navyLight: '#142440',
  navyMid: '#1A2D4A',
  gold: '#C9A227',
  goldDim: '#9E7D1E',
  goldGlow: '#C9A22733',
  parchment: '#F5F0E6',
  parchmentDim: '#E8E0D0',
  parchmentMuted: '#C5BBA8',
  success: '#2ecc71',
  bronze: '#cd7f32',
  silver: '#c0c0c0',
} as const;

// Container
const Card = styled.div`
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 4px;
  overflow: hidden;
`;

const CardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: linear-gradient(135deg, ${PROVIDENCE.navyMid} 0%, ${PROVIDENCE.navyLight} 100%);
  border-bottom: 1px solid ${PROVIDENCE.gold}22;
`;

const CardTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${PROVIDENCE.gold};
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const TitleIcon = styled.span`
  font-size: 14px;
`;

const CardContent = styled.div`
  padding: 16px;
`;

const SellerInfo = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 16px;
`;

const SellerAvatar = styled.div`
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  background: linear-gradient(135deg, ${PROVIDENCE.gold}22 0%, ${PROVIDENCE.gold}11 100%);
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 4px;
  color: ${PROVIDENCE.gold};
  flex-shrink: 0;
`;

const SellerDetails = styled.div`
  flex: 1;
  min-width: 0;
`;

const SellerName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 15px;
  font-weight: 600;
  color: ${PROVIDENCE.parchment};
  margin-bottom: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const TierBadge = styled.span<{ $tier: NodeTier }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  border-radius: 2px;
  color: ${({ $tier }) => {
    switch ($tier) {
      case 'enterprise':
        return PROVIDENCE.gold;
      case 'professional':
        return PROVIDENCE.silver;
      default:
        return PROVIDENCE.bronze;
    }
  }};
  background: ${({ $tier }) => {
    switch ($tier) {
      case 'enterprise':
        return `${PROVIDENCE.gold}22`;
      case 'professional':
        return `${PROVIDENCE.silver}22`;
      default:
        return `${PROVIDENCE.bronze}22`;
    }
  }};
  border: 1px solid ${({ $tier }) => {
    switch ($tier) {
      case 'enterprise':
        return `${PROVIDENCE.gold}44`;
      case 'professional':
        return `${PROVIDENCE.silver}44`;
      default:
        return `${PROVIDENCE.bronze}44`;
    }
  }};
`;

const TierIcon = styled.span`
  font-size: 10px;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-bottom: 16px;
`;

const StatItem = styled.div`
  background: ${PROVIDENCE.navy}66;
  border: 1px solid ${PROVIDENCE.gold}11;
  border-radius: 3px;
  padding: 10px 12px;
`;

const StatValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 700;
  color: ${PROVIDENCE.gold};
  margin-bottom: 2px;
`;

const StatLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchmentMuted};
`;

const ViewProfileButton = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchment};
  background: transparent;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${PROVIDENCE.gold}11;
    border-color: ${PROVIDENCE.gold}66;
    color: ${PROVIDENCE.gold};
  }
`;

const ProfileIcon = styled.span`
  font-size: 12px;
`;

// Helper functions
function formatTierName(tier: NodeTier): string {
  const names: Record<NodeTier, string> = {
    community: 'Community',
    professional: 'Professional',
    enterprise: 'Enterprise',
  };
  return names[tier] || tier;
}

function getTierIcon(tier: NodeTier): string {
  switch (tier) {
    case 'enterprise':
      return '>';
    case 'professional':
      return '>';
    default:
      return '>';
  }
}

function formatReputationScore(score: number): string {
  return score.toFixed(1);
}

interface SellerCardProps {
  node: AegisNode;
  onViewProfile?: () => void;
}

export function SellerCard({ node, onViewProfile }: SellerCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <TitleIcon>{'>'}</TitleIcon>
          Service Provider
        </CardTitle>
      </CardHeader>

      <CardContent>
        <SellerInfo>
          <SellerAvatar>{'>'}</SellerAvatar>
          <SellerDetails>
            <SellerName>{node.name}</SellerName>
            <TierBadge $tier={node.tier}>
              <TierIcon>{getTierIcon(node.tier)}</TierIcon>
              {formatTierName(node.tier)}
            </TierBadge>
          </SellerDetails>
        </SellerInfo>

        <StatsGrid>
          <StatItem>
            <StatValue>{formatReputationScore(node.reputation_score)}</StatValue>
            <StatLabel>Reputation</StatLabel>
          </StatItem>
          <StatItem>
            <StatValue>{node.jobs_completed}</StatValue>
            <StatLabel>Jobs Done</StatLabel>
          </StatItem>
        </StatsGrid>

        {onViewProfile && (
          <ViewProfileButton onClick={onViewProfile}>
            <ProfileIcon>{'>'}</ProfileIcon>
            View Full Profile
          </ViewProfileButton>
        )}
      </CardContent>
    </Card>
  );
}
