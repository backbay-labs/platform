'use client';

import React, { useState, useCallback, useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';

// =============================================================================
// Types
// =============================================================================

type SpeakeasySigil = 'diamond' | 'eye' | 'wave' | 'crown' | 'spiral' | 'key' | 'star' | 'moon';
type StakingTier = 0 | 1 | 2 | 3; // Free, Bronze, Silver, Gold

interface Speakeasy {
  id: string;
  name: string;
  sigil: SpeakeasySigil;
  members: number;
  online: number;
  tier: StakingTier;
  joined: boolean;
}

// =============================================================================
// Mock Data
// =============================================================================

const MOCK_SPEAKEASIES: Speakeasy[] = [
  { id: '1', name: 'The Backroom', sigil: 'crown', members: 42, online: 12, tier: 2, joined: true },
  { id: '2', name: 'Cipher Guild', sigil: 'key', members: 156, online: 34, tier: 3, joined: false },
  { id: '3', name: 'Night Owls', sigil: 'moon', members: 89, online: 23, tier: 1, joined: true },
  { id: '4', name: 'The Vault', sigil: 'diamond', members: 24, online: 8, tier: 3, joined: false },
  { id: '5', name: 'Wave Riders', sigil: 'wave', members: 312, online: 67, tier: 0, joined: false },
  { id: '6', name: 'Inner Eye', sigil: 'eye', members: 18, online: 5, tier: 2, joined: true },
  { id: '7', name: 'Stargazers', sigil: 'star', members: 203, online: 41, tier: 1, joined: false },
  { id: '8', name: 'Spiral Depths', sigil: 'spiral', members: 67, online: 19, tier: 2, joined: false },
];

// =============================================================================
// Tier Configuration
// =============================================================================

const TIER_CONFIG: Record<StakingTier, { label: string; color: string; bg: string }> = {
  0: { label: 'FREE', color: 'rgba(140, 140, 150, 0.9)', bg: 'rgba(140, 140, 150, 0.12)' },
  1: { label: 'BRONZE', color: 'rgba(205, 127, 50, 0.9)', bg: 'rgba(205, 127, 50, 0.12)' },
  2: { label: 'SILVER', color: 'rgba(192, 192, 200, 0.9)', bg: 'rgba(192, 192, 200, 0.12)' },
  3: { label: 'GOLD', color: 'rgba(212, 168, 75, 0.95)', bg: 'rgba(212, 168, 75, 0.15)' },
};

// =============================================================================
// Animations
// =============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
`;

const glow = keyframes`
  0%, 100% { box-shadow: 0 0 8px rgba(100, 200, 100, 0.2); }
  50% { box-shadow: 0 0 16px rgba(100, 200, 100, 0.4); }
`;

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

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
  flex-direction: column;
  gap: 14px;
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.h1`
  font-family: 'Cormorant Garamond', serif;
  font-size: 18px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.08em;
  margin: 0;
`;

const CreateButton = styled(motion.button)`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: rgba(212, 168, 75, 0.12);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 6px;
  cursor: pointer;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.2);
    border-color: rgba(212, 168, 75, 0.5);
  }

  &:active {
    background: rgba(212, 168, 75, 0.25);
  }
`;

const PlusIcon = styled.span`
  font-size: 14px;
  font-weight: 300;
  line-height: 1;
`;

const SearchContainer = styled.div`
  position: relative;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 12px 16px 12px 40px;
  background: rgba(212, 168, 75, 0.05);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.9);
  outline: none;
  transition: all 0.2s ease;

  &::placeholder {
    color: rgba(212, 168, 75, 0.3);
  }

  &:focus {
    border-color: rgba(212, 168, 75, 0.4);
    background: rgba(212, 168, 75, 0.08);
  }
`;

const SearchIcon = styled.div`
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  color: rgba(212, 168, 75, 0.4);

  svg {
    width: 14px;
    height: 14px;
  }
`;

const ListContainer = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;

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

const SpeakeasyItem = styled(motion.div)<{ $joined: boolean }>`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  margin-bottom: 8px;
  background: ${({ $joined }) =>
    $joined
      ? 'linear-gradient(135deg, rgba(100, 200, 100, 0.06) 0%, rgba(100, 200, 100, 0.02) 100%)'
      : 'rgba(255, 255, 255, 0.02)'};
  border: 1px solid ${({ $joined }) =>
    $joined ? 'rgba(100, 200, 100, 0.2)' : 'rgba(212, 168, 75, 0.1)'};
  border-radius: 10px;
  position: relative;
  transition: all 0.2s ease;

  ${({ $joined }) =>
    $joined &&
    css`
      animation: ${glow} 3s ease-in-out infinite;
    `}

  &:hover {
    background: ${({ $joined }) =>
      $joined
        ? 'linear-gradient(135deg, rgba(100, 200, 100, 0.1) 0%, rgba(100, 200, 100, 0.04) 100%)'
        : 'rgba(212, 168, 75, 0.05)'};
    border-color: ${({ $joined }) =>
      $joined ? 'rgba(100, 200, 100, 0.35)' : 'rgba(212, 168, 75, 0.25)'};
  }
`;

const SigilContainer = styled.div<{ $joined: boolean }>`
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: ${({ $joined }) =>
    $joined ? 'rgba(100, 200, 100, 0.1)' : 'rgba(212, 168, 75, 0.06)'};
  flex-shrink: 0;
  position: relative;

  svg {
    width: 24px;
    height: 24px;
  }
`;

const JoinedCheckmark = styled.div`
  position: absolute;
  top: -4px;
  right: -4px;
  width: 16px;
  height: 16px;
  background: rgba(100, 200, 100, 0.9);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(100, 200, 100, 0.4);

  svg {
    width: 10px;
    height: 10px;
  }
`;

const ItemContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const ItemHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
`;

const ItemName = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 15px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
  letter-spacing: 0.02em;
`;

const TierBadge = styled.span<{ $tier: StakingTier }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 600;
  color: ${({ $tier }) => TIER_CONFIG[$tier].color};
  background: ${({ $tier }) => TIER_CONFIG[$tier].bg};
  padding: 3px 7px;
  border-radius: 3px;
  letter-spacing: 0.06em;

  ${({ $tier }) =>
    $tier === 3 &&
    css`
      background: linear-gradient(
        90deg,
        rgba(212, 168, 75, 0.15) 0%,
        rgba(255, 215, 100, 0.2) 50%,
        rgba(212, 168, 75, 0.15) 100%
      );
      background-size: 200% 100%;
      animation: ${shimmer} 3s ease-in-out infinite;
    `}
`;

const ItemStats = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const StatItem = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.5);
  letter-spacing: 0.02em;
  display: flex;
  align-items: center;
  gap: 5px;
`;

const OnlineDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(100, 200, 100, 0.8);
  animation: ${pulse} 2s ease-in-out infinite;
`;

const JoinButton = styled(motion.button)<{ $joined: boolean }>`
  padding: 8px 16px;
  background: ${({ $joined }) =>
    $joined ? 'rgba(100, 200, 100, 0.1)' : 'rgba(212, 168, 75, 0.1)'};
  border: 1px solid ${({ $joined }) =>
    $joined ? 'rgba(100, 200, 100, 0.3)' : 'rgba(212, 168, 75, 0.25)'};
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 500;
  color: ${({ $joined }) =>
    $joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.9)'};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;

  &:hover {
    background: ${({ $joined }) =>
      $joined ? 'rgba(100, 200, 100, 0.15)' : 'rgba(212, 168, 75, 0.18)'};
    border-color: ${({ $joined }) =>
      $joined ? 'rgba(100, 200, 100, 0.5)' : 'rgba(212, 168, 75, 0.45)'};
  }

  &:active {
    transform: scale(0.97);
  }
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 40px;
  text-align: center;
`;

const EmptyTitle = styled.h3`
  font-family: 'Cormorant Garamond', serif;
  font-size: 18px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.5);
  margin: 0 0 8px;
  letter-spacing: 0.04em;
`;

const EmptyDescription = styled.p`
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.35);
  margin: 0;
  line-height: 1.6;
`;

// =============================================================================
// Sigil Icons (memoized to prevent re-creation on every render)
// =============================================================================

interface SigilProps {
  joined?: boolean;
}

const DiamondSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <path
      d="M5 1L9 5L5 9L1 5Z"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
      fill={joined ? 'rgba(100, 200, 100, 0.2)' : 'rgba(212, 168, 75, 0.15)'}
    />
  </svg>
));
DiamondSigil.displayName = 'DiamondSigil';

const EyeSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <ellipse
      cx="5" cy="5" rx="4" ry="2.5"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
    />
    <circle
      cx="5" cy="5" r="1"
      fill={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
    />
  </svg>
));
EyeSigil.displayName = 'EyeSigil';

const WaveSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <path
      d="M1 5C2 3 3 3 4 5C5 7 6 7 7 5C8 3 9 3 9 5"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="1"
      strokeLinecap="round"
    />
  </svg>
));
WaveSigil.displayName = 'WaveSigil';

const CrownSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <path
      d="M1 7L2 3L5 5L8 3L9 7H1Z"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
      fill={joined ? 'rgba(100, 200, 100, 0.15)' : 'rgba(212, 168, 75, 0.12)'}
    />
  </svg>
));
CrownSigil.displayName = 'CrownSigil';

const SpiralSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <path
      d="M5 5C5 4 6 3 7 4C8 5 7 7 5 7C3 7 2 5 3 3C4 1 7 1 8 3"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
      strokeLinecap="round"
      fill="none"
    />
  </svg>
));
SpiralSigil.displayName = 'SpiralSigil';

const KeySigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <circle
      cx="3.5" cy="3.5" r="2"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
    />
    <path
      d="M5 5L8 8M7 8H8V7"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
      strokeLinecap="round"
    />
  </svg>
));
KeySigil.displayName = 'KeySigil';

const StarSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <path
      d="M5 1L6 4H9L6.5 6L7.5 9L5 7L2.5 9L3.5 6L1 4H4L5 1Z"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.6"
      fill={joined ? 'rgba(100, 200, 100, 0.2)' : 'rgba(212, 168, 75, 0.15)'}
    />
  </svg>
));
StarSigil.displayName = 'StarSigil';

const MoonSigil = React.memo<SigilProps>(({ joined }) => (
  <svg viewBox="0 0 10 10" fill="none">
    <path
      d="M7 2C4.5 2 3 4 3 5.5C3 7.5 5 9 7 8C5.5 8 4 6.5 4 5C4 3.5 5.5 2 7 2Z"
      stroke={joined ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.7)'}
      strokeWidth="0.8"
      fill={joined ? 'rgba(100, 200, 100, 0.15)' : 'rgba(212, 168, 75, 0.12)'}
    />
  </svg>
));
MoonSigil.displayName = 'MoonSigil';

const SpeakeasySigils: Record<SpeakeasySigil, React.FC<SigilProps>> = {
  diamond: DiamondSigil,
  eye: EyeSigil,
  wave: WaveSigil,
  crown: CrownSigil,
  spiral: SpiralSigil,
  key: KeySigil,
  star: StarSigil,
  moon: MoonSigil,
};

// =============================================================================
// Memoized Speakeasy Row Component
// =============================================================================

interface SpeakeasyRowProps {
  speakeasy: Speakeasy;
  index: number;
  onSelect: (id: string) => void;
  onJoinToggle: (speakeasy: Speakeasy) => void;
}

const SpeakeasyRow = React.memo<SpeakeasyRowProps>(
  ({ speakeasy, index, onSelect, onJoinToggle }) => {
    const SigilIcon = SpeakeasySigils[speakeasy.sigil];

    const handleClick = useCallback(() => {
      onSelect(speakeasy.id);
    }, [onSelect, speakeasy.id]);

    const handleJoinClick = useCallback(
      (e: React.MouseEvent) => {
        e.stopPropagation();
        onJoinToggle(speakeasy);
      },
      [onJoinToggle, speakeasy]
    );

    return (
      <SpeakeasyItem
        $joined={speakeasy.joined}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ delay: index * 0.03, duration: 0.2 }}
        onClick={handleClick}
        style={{ cursor: 'pointer' }}
      >
        <SigilContainer $joined={speakeasy.joined}>
          <SigilIcon joined={speakeasy.joined} />
          {speakeasy.joined && (
            <JoinedCheckmark>
              <svg viewBox="0 0 10 10" fill="none">
                <path
                  d="M2 5L4 7L8 3"
                  stroke="#fff"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </JoinedCheckmark>
          )}
        </SigilContainer>

        <ItemContent>
          <ItemHeader>
            <ItemName>{speakeasy.name}</ItemName>
            <TierBadge $tier={speakeasy.tier}>
              {TIER_CONFIG[speakeasy.tier].label}
            </TierBadge>
          </ItemHeader>
          <ItemStats>
            <StatItem>{speakeasy.members} members</StatItem>
            <StatItem>
              <OnlineDot />
              {speakeasy.online} online
            </StatItem>
          </ItemStats>
        </ItemContent>

        <JoinButton
          $joined={speakeasy.joined}
          onClick={handleJoinClick}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
        >
          {speakeasy.joined ? 'Joined' : 'Join'}
        </JoinButton>
      </SpeakeasyItem>
    );
  }
);
SpeakeasyRow.displayName = 'SpeakeasyRow';

// =============================================================================
// Component
// =============================================================================

export interface SpeakeasyListProps {
  onJoin?: (id: string) => void;
  onLeave?: (id: string) => void;
  onCreate?: () => void;
  onSelect?: (id: string) => void;
}

export function SpeakeasyList({
  onJoin,
  onLeave,
  onCreate,
  onSelect,
}: SpeakeasyListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [speakeasies, setSpeakeasies] = useState<Speakeasy[]>(MOCK_SPEAKEASIES);

  const filteredSpeakeasies = useMemo(() => {
    if (!searchQuery.trim()) return speakeasies;

    const query = searchQuery.toLowerCase();
    return speakeasies.filter((s) =>
      s.name.toLowerCase().includes(query)
    );
  }, [speakeasies, searchQuery]);

  // Sort: joined first, then by online count
  const sortedSpeakeasies = useMemo(() => {
    return [...filteredSpeakeasies].sort((a, b) => {
      if (a.joined !== b.joined) return a.joined ? -1 : 1;
      return b.online - a.online;
    });
  }, [filteredSpeakeasies]);

  const handleJoinToggle = useCallback(
    (speakeasy: Speakeasy) => {
      setSpeakeasies((prev) =>
        prev.map((s) =>
          s.id === speakeasy.id ? { ...s, joined: !s.joined } : s
        )
      );

      if (speakeasy.joined) {
        onLeave?.(speakeasy.id);
      } else {
        onJoin?.(speakeasy.id);
      }
    },
    [onJoin, onLeave]
  );

  const handleCreate = useCallback(() => {
    onCreate?.();
  }, [onCreate]);

  const handleSelect = useCallback(
    (id: string) => {
      onSelect?.(id);
    },
    [onSelect]
  );

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchQuery(e.target.value);
    },
    []
  );

  return (
    <Container>
      <Header>
        <HeaderTop>
          <Title>Speakeasies</Title>
          <CreateButton
            onClick={handleCreate}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <PlusIcon>+</PlusIcon>
            Create
          </CreateButton>
        </HeaderTop>
        <SearchContainer>
          <SearchIcon>
            <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="6" cy="6" r="4.5" />
              <path d="M10 10l3 3" />
            </svg>
          </SearchIcon>
          <SearchInput
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search speakeasies..."
            autoComplete="off"
            spellCheck={false}
          />
        </SearchContainer>
      </Header>

      <ListContainer>
        {sortedSpeakeasies.length === 0 ? (
          <EmptyState>
            <EmptyTitle>No speakeasies found</EmptyTitle>
            <EmptyDescription>
              {searchQuery
                ? 'Try a different search term'
                : 'Create one to get started'}
            </EmptyDescription>
          </EmptyState>
        ) : (
          <AnimatePresence>
            {sortedSpeakeasies.map((speakeasy, index) => (
              <SpeakeasyRow
                key={speakeasy.id}
                speakeasy={speakeasy}
                index={index}
                onSelect={handleSelect}
                onJoinToggle={handleJoinToggle}
              />
            ))}
          </AnimatePresence>
        )}
      </ListContainer>
    </Container>
  );
}

export default SpeakeasyList;
