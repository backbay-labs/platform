'use client';

import { useState, useCallback, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';

// =============================================================================
// Types
// =============================================================================

type BountyStatus = 'open' | 'claimed' | 'submitted' | 'verified' | 'settled';

interface Bounty {
  id: string;
  description: string;
  reward: string;
  deadline: number;
  status: BountyStatus;
  creator: string;
  claimer: string | null;
}

// =============================================================================
// Mock Data
// =============================================================================

const MOCK_BOUNTIES: Bounty[] = [
  {
    id: '1',
    description: 'Build a sorting algorithm visualization',
    reward: '0.5',
    deadline: Date.now() + 86400000, // 24h from now
    status: 'open',
    creator: '0xabc123def456789...',
    claimer: null,
  },
  {
    id: '2',
    description: 'Implement dark mode toggle with system preference detection',
    reward: '0.25',
    deadline: Date.now() + 172800000, // 48h from now
    status: 'open',
    creator: '0xfed987cba654321...',
    claimer: null,
  },
  {
    id: '3',
    description: 'Create WebSocket reconnection logic with exponential backoff',
    reward: '0.75',
    deadline: Date.now() + 43200000, // 12h from now
    status: 'claimed',
    creator: '0x111222333444555...',
    claimer: '0xmyaddress12345...',
  },
  {
    id: '4',
    description: 'Write unit tests for authentication flow',
    reward: '0.3',
    deadline: Date.now() + 3600000, // 1h from now
    status: 'submitted',
    creator: '0x666777888999000...',
    claimer: '0xmyaddress12345...',
  },
  {
    id: '5',
    description: 'Optimize database queries for user dashboard',
    reward: '1.2',
    deadline: Date.now() - 3600000, // expired
    status: 'verified',
    creator: '0xaaabbbcccdddeee...',
    claimer: '0xsomeoneelse999...',
  },
  {
    id: '6',
    description: 'Fix memory leak in real-time notification system',
    reward: '0.8',
    deadline: Date.now() - 86400000, // expired yesterday
    status: 'settled',
    creator: '0x123456789abcdef...',
    claimer: '0xsomeoneelse888...',
  },
];

// Mock current user address
const CURRENT_USER = '0xmyaddress12345...';

// =============================================================================
// Animations
// =============================================================================

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

// =============================================================================
// Status Colors
// =============================================================================

const STATUS_COLORS: Record<BountyStatus, string> = {
  open: '#4ade80',
  claimed: '#facc15',
  submitted: '#60a5fa',
  verified: '#a78bfa',
  settled: '#9ca3af',
};

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: linear-gradient(180deg, #0a0a10 0%, #080812 100%);
  overflow: hidden;
`;

const Header = styled.header`
  padding: 16px 20px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.15);
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Title = styled.h1`
  font-family: 'Cormorant Garamond', serif;
  font-size: 18px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.08em;
  margin: 0;
`;

const BountyIcon = styled.span`
  font-size: 18px;
  opacity: 0.8;
`;

const PostBountyButton = styled.button`
  padding: 10px 16px;
  background: rgba(212, 168, 75, 0.15);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  gap: 6px;

  &:hover {
    background: rgba(212, 168, 75, 0.25);
    border-color: rgba(212, 168, 75, 0.5);
  }

  &:active {
    background: rgba(212, 168, 75, 0.3);
  }
`;

const BountyList = styled.div`
  flex: 1;
  padding: 16px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.2);
    border-radius: 2px;

    &:hover {
      background: rgba(212, 168, 75, 0.4);
    }
  }
`;

const BountyCard = styled.div<{ $status: BountyStatus }>`
  padding: 16px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(${({ $status }) => {
    const color = STATUS_COLORS[$status];
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `${r}, ${g}, ${b}`;
  }}, 0.2);
  border-radius: 12px;
  animation: ${fadeIn} 0.3s ease-out;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(${({ $status }) => {
      const color = STATUS_COLORS[$status];
      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);
      return `${r}, ${g}, ${b}`;
    }}, 0.35);
  }
`;

const BountyHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
`;

const BountyDescription = styled.p`
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.85);
  line-height: 1.5;
  margin: 0;
  flex: 1;
`;

const StatusBadge = styled.span<{ $status: BountyStatus }>`
  padding: 4px 10px;
  background: rgba(${({ $status }) => {
    const color = STATUS_COLORS[$status];
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `${r}, ${g}, ${b}`;
  }}, 0.15);
  border: 1px solid rgba(${({ $status }) => {
    const color = STATUS_COLORS[$status];
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `${r}, ${g}, ${b}`;
  }}, 0.3);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 500;
  color: ${({ $status }) => STATUS_COLORS[$status]};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
`;

const BountyMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
`;

const MetaItem = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const MetaLabel = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.5);
  letter-spacing: 0.02em;
  text-transform: uppercase;
`;

const MetaValue = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.8);
`;

const RewardValue = styled(MetaValue)`
  color: rgba(212, 168, 75, 0.9);
  font-weight: 500;
  background: linear-gradient(
    90deg,
    rgba(212, 168, 75, 0.9) 0%,
    rgba(255, 215, 100, 0.9) 50%,
    rgba(212, 168, 75, 0.9) 100%
  );
  background-size: 200% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: ${shimmer} 3s linear infinite;
`;

const CountdownValue = styled(MetaValue)<{ $urgent?: boolean }>`
  color: ${({ $urgent }) => ($urgent ? '#f87171' : 'rgba(255, 255, 255, 0.8)')};
  animation: ${({ $urgent }) => ($urgent ? pulse : 'none')} 1s ease-in-out infinite;
`;

const AddressValue = styled(MetaValue)`
  font-size: 10px;
  color: rgba(255, 255, 255, 0.5);
`;

const BountyActions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(212, 168, 75, 0.08);
`;

const ActionButton = styled.button<{ $variant?: 'primary' | 'secondary' }>`
  padding: 8px 14px;
  background: ${({ $variant }) =>
    $variant === 'primary' ? 'rgba(74, 222, 128, 0.12)' : 'rgba(255, 255, 255, 0.04)'};
  border: 1px solid ${({ $variant }) =>
    $variant === 'primary' ? 'rgba(74, 222, 128, 0.25)' : 'rgba(255, 255, 255, 0.1)'};
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 500;
  color: ${({ $variant }) =>
    $variant === 'primary' ? '#4ade80' : 'rgba(255, 255, 255, 0.7)'};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ $variant }) =>
      $variant === 'primary' ? 'rgba(74, 222, 128, 0.2)' : 'rgba(255, 255, 255, 0.08)'};
    border-color: ${({ $variant }) =>
      $variant === 'primary' ? 'rgba(74, 222, 128, 0.4)' : 'rgba(255, 255, 255, 0.2)'};
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const SubmitButton = styled(ActionButton)`
  background: rgba(96, 165, 250, 0.12);
  border-color: rgba(96, 165, 250, 0.25);
  color: #60a5fa;

  &:hover {
    background: rgba(96, 165, 250, 0.2);
    border-color: rgba(96, 165, 250, 0.4);
  }
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  height: 100%;
  padding: 40px;
  text-align: center;
`;

const EmptyIcon = styled.span`
  font-size: 48px;
  opacity: 0.3;
`;

const EmptyTitle = styled.h2`
  font-family: 'Cormorant Garamond', serif;
  font-size: 20px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.6);
  letter-spacing: 0.08em;
  margin: 0;
`;

const EmptyDescription = styled.p`
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.4);
  line-height: 1.6;
  max-width: 300px;
  margin: 0;
`;

// =============================================================================
// Helpers
// =============================================================================

function formatCountdown(deadline: number): { text: string; urgent: boolean } {
  const now = Date.now();
  const diff = deadline - now;

  if (diff <= 0) {
    return { text: 'Expired', urgent: false };
  }

  const hours = Math.floor(diff / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return { text: `${days}d ${hours % 24}h`, urgent: false };
  }

  if (hours > 0) {
    return { text: `${hours}h ${minutes}m`, urgent: hours < 2 };
  }

  if (minutes > 0) {
    return { text: `${minutes}m ${seconds}s`, urgent: true };
  }

  return { text: `${seconds}s`, urgent: true };
}

function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

// =============================================================================
// Component
// =============================================================================

export interface BountyBoardProps {
  speakeasyId?: string;
}

export function BountyBoard({ speakeasyId }: BountyBoardProps) {
  const [bounties, setBounties] = useState<Bounty[]>(MOCK_BOUNTIES);
  const [, setTick] = useState(0);

  // Update countdown timers every second
  useEffect(() => {
    const interval = setInterval(() => {
      setTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handlePostBounty = useCallback(() => {
    // TODO: Open post bounty modal
    console.log('Post bounty for speakeasy:', speakeasyId);
  }, [speakeasyId]);

  const handleClaimBounty = useCallback((bountyId: string) => {
    setBounties((prev) =>
      prev.map((b) =>
        b.id === bountyId ? { ...b, status: 'claimed' as BountyStatus, claimer: CURRENT_USER } : b
      )
    );
  }, []);

  const handleSubmitSolution = useCallback((bountyId: string) => {
    setBounties((prev) =>
      prev.map((b) =>
        b.id === bountyId ? { ...b, status: 'submitted' as BountyStatus } : b
      )
    );
  }, []);

  const isMyBounty = (bounty: Bounty) => bounty.claimer === CURRENT_USER;

  return (
    <Container>
      <Header>
        <HeaderTitle>
          <BountyIcon>{'\u2B50'}</BountyIcon>
          <Title>Bounty Board</Title>
        </HeaderTitle>
        <PostBountyButton onClick={handlePostBounty}>
          <span>+</span>
          Post Bounty
        </PostBountyButton>
      </Header>

      <BountyList>
        {bounties.length === 0 ? (
          <EmptyState>
            <EmptyIcon>{'\u26A1'}</EmptyIcon>
            <EmptyTitle>No Bounties Yet</EmptyTitle>
            <EmptyDescription>
              Be the first to post a bounty and reward contributors for their work.
            </EmptyDescription>
          </EmptyState>
        ) : (
          bounties.map((bounty) => {
            const countdown = formatCountdown(bounty.deadline);

            return (
              <BountyCard key={bounty.id} $status={bounty.status}>
                <BountyHeader>
                  <BountyDescription>{bounty.description}</BountyDescription>
                  <StatusBadge $status={bounty.status}>{bounty.status}</StatusBadge>
                </BountyHeader>

                <BountyMeta>
                  <MetaItem>
                    <MetaLabel>Reward</MetaLabel>
                    <RewardValue>{bounty.reward} ETH</RewardValue>
                  </MetaItem>

                  <MetaItem>
                    <MetaLabel>Deadline</MetaLabel>
                    <CountdownValue $urgent={countdown.urgent}>
                      {countdown.text}
                    </CountdownValue>
                  </MetaItem>

                  <MetaItem>
                    <MetaLabel>Creator</MetaLabel>
                    <AddressValue>{shortenAddress(bounty.creator)}</AddressValue>
                  </MetaItem>

                  {bounty.claimer && (
                    <MetaItem>
                      <MetaLabel>Claimer</MetaLabel>
                      <AddressValue>
                        {isMyBounty(bounty) ? 'You' : shortenAddress(bounty.claimer)}
                      </AddressValue>
                    </MetaItem>
                  )}
                </BountyMeta>

                <BountyActions>
                  {bounty.status === 'open' && (
                    <ActionButton
                      $variant="primary"
                      onClick={() => handleClaimBounty(bounty.id)}
                    >
                      Claim
                    </ActionButton>
                  )}

                  {bounty.status === 'claimed' && isMyBounty(bounty) && (
                    <SubmitButton onClick={() => handleSubmitSolution(bounty.id)}>
                      Submit Solution
                    </SubmitButton>
                  )}

                  {(bounty.status === 'verified' || bounty.status === 'settled') && (
                    <ActionButton disabled>
                      {bounty.status === 'verified' ? 'Awaiting Settlement' : 'Settled'}
                    </ActionButton>
                  )}

                  {bounty.status === 'submitted' && (
                    <ActionButton disabled>Awaiting Verification</ActionButton>
                  )}
                </BountyActions>
              </BountyCard>
            );
          })
        )}
      </BountyList>
    </Container>
  );
}

export default BountyBoard;
