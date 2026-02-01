'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';

// =============================================================================
// Types
// =============================================================================

type SpeakeasySigil = 'diamond' | 'eye' | 'wave' | 'crown' | 'spiral' | 'key' | 'star' | 'moon';

interface Speakeasy {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  isActive: boolean;
  sigil: SpeakeasySigil;
  tags: string[];
  createdBy: string;
}

// =============================================================================
// Animations
// =============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

// =============================================================================
// Corner accent size
// =============================================================================

const CORNER_SIZE = 14;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  position: relative;

  /* Glass styling matching SentinelCard */
  background: linear-gradient(
    180deg,
    rgba(8, 8, 12, 0.96) 0%,
    rgba(4, 4, 8, 0.98) 100%
  );
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);

  /* Corner accents - architectural blueprint style */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 10;
    background:
      /* Top-left corner */
      linear-gradient(to right, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 0,
      /* Top-right corner */
      linear-gradient(to left, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 0,
      /* Bottom-left corner */
      linear-gradient(to right, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 100%,
      linear-gradient(to top, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 100%,
      /* Bottom-right corner */
      linear-gradient(to left, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 100%,
      linear-gradient(to top, rgba(212, 168, 75, 0.4) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 100%;
    background-repeat: no-repeat;
    background-size: ${CORNER_SIZE}px 1px, 1px ${CORNER_SIZE}px;
  }

  /* Subtle inner glow at top */
  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.08), transparent);
    pointer-events: none;
    z-index: 10;
  }
`;

const Header = styled.header`
  padding: 20px 24px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: relative;

  /* Gradient separator matching SentinelCard style */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 10%;
    right: 10%;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, 0.2) 30%,
      rgba(212, 168, 75, 0.2) 70%,
      transparent 100%
    );
  }
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.h1`
  font-family: 'Cormorant Garamond', serif;
  font-size: 20px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.7);
  letter-spacing: 0.12em;
  margin: 0;
  font-style: italic;
  text-transform: lowercase;
`;

const CreateButton = styled(motion.button)`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: rgba(212, 168, 75, 0.05);
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.6);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  transition: all 0.2s ease;
  position: relative;

  /* Subtle corner accents */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 4px;
    background:
      linear-gradient(to right, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 0 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 0 0,
      linear-gradient(to left, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 100% 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 100% 0,
      linear-gradient(to right, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 0 100%,
      linear-gradient(to top, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 0 100%,
      linear-gradient(to left, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 100% 100%,
      linear-gradient(to top, rgba(212, 168, 75, 0.2) 5px, transparent 5px) 100% 100%;
    background-repeat: no-repeat;
    background-size: 5px 1px, 1px 5px;
    opacity: 0;
    transition: opacity 0.2s ease;
    pointer-events: none;
  }

  &:hover {
    background: rgba(212, 168, 75, 0.1);
    color: rgba(212, 168, 75, 0.95);

    &::before {
      opacity: 1;
    }
  }

  svg {
    width: 12px;
    height: 12px;
  }
`;

const SearchContainer = styled.div`
  position: relative;

  /* Bottom accent line matching SentinelCard input style */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 14px;
    right: 14px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.15), transparent);
    transition: background 0.2s ease;
  }

  &:focus-within::after {
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.4), transparent);
  }
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 12px 16px 12px 40px;
  background: rgba(212, 168, 75, 0.03);
  border: none;
  border-radius: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(212, 168, 75, 0.95);
  outline: none;
  transition: all 0.2s ease;
  caret-color: rgba(212, 168, 75, 0.95);

  &::placeholder {
    color: rgba(212, 168, 75, 0.25);
  }

  &:focus {
    background: rgba(212, 168, 75, 0.05);
  }
`;

const SearchIcon = styled.div`
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  color: rgba(212, 168, 75, 0.35);
  transition: color 0.2s ease;

  ${SearchContainer}:focus-within & {
    color: rgba(212, 168, 75, 0.6);
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

const TabsRow = styled.div`
  display: flex;
  gap: 4px;
  padding: 0 24px;
  position: relative;

  /* Gradient separator */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 10%;
    right: 10%;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, 0.12) 30%,
      rgba(212, 168, 75, 0.12) 70%,
      transparent 100%
    );
  }
`;

const Tab = styled.button<{ $active: boolean }>`
  padding: 12px 18px;
  background: transparent;
  border: none;
  position: relative;
  cursor: pointer;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: ${({ $active }) =>
    $active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  transition: all 0.2s ease;

  /* Active indicator */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 25%;
    right: 25%;
    height: 2px;
    background: ${({ $active }) =>
      $active ? 'rgba(212, 168, 75, 0.6)' : 'transparent'};
    transition: background 0.2s ease;
  }

  &:hover {
    color: rgba(212, 168, 75, 0.7);
  }
`;

const Content = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px;

  &::-webkit-scrollbar {
    width: 3px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.12);
    border-radius: 2px;

    &:hover {
      background: rgba(212, 168, 75, 0.2);
    }
  }
`;

const SpeakeasyGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const SpeakeasyCard = styled(motion.button)<{ $active: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 18px;
  background: ${({ $active }) =>
    $active
      ? 'linear-gradient(135deg, rgba(212, 168, 75, 0.06) 0%, rgba(212, 168, 75, 0.01) 100%)'
      : 'rgba(255, 255, 255, 0.015)'};
  border: none;
  border-radius: 4px;
  cursor: pointer;
  text-align: left;
  transition: all 0.2s ease;
  position: relative;

  /* Subtle inner highlight for active cards */
  ${({ $active }) =>
    $active &&
    `
    box-shadow: inset 0 1px 0 rgba(212, 168, 75, 0.04);
  `}

  /* Bottom accent line */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 18px;
    right: 18px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.08), transparent);
    opacity: 0.5;
    transition: opacity 0.2s ease;
  }

  &:hover {
    background: rgba(212, 168, 75, 0.05);

    &::after {
      opacity: 1;
      background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.15), transparent);
    }
  }
`;

const SigilContainer = styled.div<{ $active: boolean }>`
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: ${({ $active }) =>
    $active ? 'rgba(212, 168, 75, 0.06)' : 'rgba(212, 168, 75, 0.03)'};
  flex-shrink: 0;
  transition: all 0.2s ease;
  position: relative;

  /* Corner accents for active sigils */
  ${({ $active }) =>
    $active &&
    `
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 4px;
      background:
        linear-gradient(to right, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 0 0,
        linear-gradient(to bottom, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 0 0,
        linear-gradient(to left, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 100% 0,
        linear-gradient(to bottom, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 100% 0,
        linear-gradient(to right, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 0 100%,
        linear-gradient(to top, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 0 100%,
        linear-gradient(to left, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 100% 100%,
        linear-gradient(to top, rgba(212, 168, 75, 0.3) 4px, transparent 4px) 100% 100%;
      background-repeat: no-repeat;
      background-size: 4px 1px, 1px 4px;
      pointer-events: none;
    }
  `}

  svg {
    width: 22px;
    height: 22px;
    filter: ${({ $active }) =>
      $active ? 'drop-shadow(0 0 5px rgba(212, 168, 75, 0.4))' : 'none'};
    transition: filter 0.2s ease;
  }

  button:hover & svg {
    filter: drop-shadow(0 0 6px rgba(212, 168, 75, 0.5));
  }
`;

const CardContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const CardHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
`;

const CardName = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 15px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.75);
  letter-spacing: 0.03em;
  transition: color 0.2s ease;

  button:hover & {
    color: rgba(212, 168, 75, 0.95);
  }
`;

const LiveBadge = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  color: rgba(140, 200, 140, 0.85);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 3px 8px;
  background: rgba(140, 200, 140, 0.08);
  border-radius: 2px;
  animation: ${pulse} 2.5s ease-in-out infinite;
`;

const CardDescription = styled.p`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(255, 255, 255, 0.4);
  margin: 0 0 10px 0;
  line-height: 1.5;
  letter-spacing: 0.01em;
`;

const CardMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
`;

const MetaItem = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(212, 168, 75, 0.35);
  letter-spacing: 0.03em;
`;

const TagList = styled.div`
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
`;

const Tag = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  color: rgba(212, 168, 75, 0.45);
  padding: 3px 8px;
  background: rgba(212, 168, 75, 0.04);
  border-radius: 2px;
  letter-spacing: 0.02em;
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 40px;
  text-align: center;
  position: relative;

  /* Subtle decorative corner marks */
  &::before {
    content: '';
    position: absolute;
    top: 40px;
    left: 50%;
    transform: translateX(-50%);
    width: 40px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.15), transparent);
  }

  &::after {
    content: '';
    position: absolute;
    bottom: 40px;
    left: 50%;
    transform: translateX(-50%);
    width: 40px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.15), transparent);
  }
`;

const EmptyTitle = styled.h3`
  font-family: 'Cormorant Garamond', serif;
  font-size: 18px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.45);
  margin: 0 0 10px 0;
  font-style: italic;
  letter-spacing: 0.02em;
`;

const EmptyDescription = styled.p`
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(212, 168, 75, 0.25);
  margin: 0;
  max-width: 280px;
  letter-spacing: 0.02em;
`;

// =============================================================================
// Sigils
// =============================================================================

const SpeakeasySigils: Record<SpeakeasySigil, React.FC<{ active?: boolean }>> = {
  diamond: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M5 1L9 5L5 9L1 5Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
        fill={active ? 'rgba(212, 168, 75, 0.15)' : 'none'}
      />
    </svg>
  ),
  eye: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <ellipse
        cx="5" cy="5" rx="4" ry="2.5"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
      />
      <circle
        cx="5" cy="5" r="1"
        fill={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
      />
    </svg>
  ),
  wave: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M1 5C2 3 3 3 4 5C5 7 6 7 7 5C8 3 9 3 9 5"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  ),
  crown: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M1 7L2 3L5 5L8 3L9 7H1Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
        fill={active ? 'rgba(212, 168, 75, 0.12)' : 'none'}
      />
    </svg>
  ),
  spiral: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M5 5C5 4 6 3 7 4C8 5 7 7 5 7C3 7 2 5 3 3C4 1 7 1 8 3"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  ),
  key: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <circle
        cx="3.5" cy="3.5" r="2"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
      />
      <path
        d="M5 5L8 8M7 8H8V7"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
        strokeLinecap="round"
      />
    </svg>
  ),
  star: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M5 1L6 4H9L6.5 6L7.5 9L5 7L2.5 9L3.5 6L1 4H4L5 1Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.6"
        fill={active ? 'rgba(212, 168, 75, 0.15)' : 'none'}
      />
    </svg>
  ),
  moon: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M7 2C4.5 2 3 4 3 5.5C3 7.5 5 9 7 8C5.5 8 4 6.5 4 5C4 3.5 5.5 2 7 2Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.45)'}
        strokeWidth="0.8"
        fill={active ? 'rgba(212, 168, 75, 0.12)' : 'none'}
      />
    </svg>
  ),
};

// =============================================================================
// Mock Data
// =============================================================================

const mockSpeakeasies: Speakeasy[] = [
  {
    id: 'sp1',
    name: 'The Backroom',
    description: 'Private discussions for inner circle members',
    memberCount: 12,
    isActive: true,
    sigil: 'key',
    tags: ['private', 'vip'],
    createdBy: 'sentinel',
  },
  {
    id: 'sp2',
    name: 'Night Owls',
    description: 'Late night trading talk and market analysis',
    memberCount: 5,
    isActive: true,
    sigil: 'moon',
    tags: ['trading', 'late-night'],
    createdBy: 'trader_x',
  },
  {
    id: 'sp3',
    name: 'Cathedral FM',
    description: 'Live audio broadcasts and ambient sessions',
    memberCount: 34,
    isActive: true,
    sigil: 'wave',
    tags: ['audio', 'live', 'ambient'],
    createdBy: 'dj_cathedral',
  },
  {
    id: 'sp4',
    name: 'Traders Lounge',
    description: 'Alpha sharing and strategy discussions',
    memberCount: 8,
    isActive: false,
    sigil: 'diamond',
    tags: ['trading', 'alpha'],
    createdBy: 'whale_01',
  },
  {
    id: 'sp5',
    name: 'Art Colony',
    description: 'Generative art creation and critique sessions',
    memberCount: 19,
    isActive: false,
    sigil: 'spiral',
    tags: ['art', 'generative', 'critique'],
    createdBy: 'art_anon',
  },
  {
    id: 'sp6',
    name: 'The Vault',
    description: 'Exclusive collector discussions',
    memberCount: 3,
    isActive: false,
    sigil: 'crown',
    tags: ['collectors', 'exclusive'],
    createdBy: 'vault_keeper',
  },
  {
    id: 'sp7',
    name: 'Dev Bunker',
    description: 'Builder discussions and code reviews',
    memberCount: 15,
    isActive: false,
    sigil: 'eye',
    tags: ['dev', 'builders'],
    createdBy: 'anon_dev',
  },
  {
    id: 'sp8',
    name: 'Stargazers',
    description: 'Long-term vision and macro discussions',
    memberCount: 22,
    isActive: true,
    sigil: 'star',
    tags: ['macro', 'vision'],
    createdBy: 'oracle_prime',
  },
];

// =============================================================================
// Component
// =============================================================================

interface SpeakeasyDirectoryProps {
  id: string;
  initialSearch?: string;
  initialTab?: 'all' | 'live' | 'mine';
  createMode?: boolean;
}

export function SpeakeasyDirectory({
  id,
  initialSearch = '',
  initialTab = 'all',
  createMode = false,
}: SpeakeasyDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [activeTab, setActiveTab] = useState<'all' | 'live' | 'mine'>(initialTab);
  const [isCreating, setIsCreating] = useState(createMode);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus search if initialSearch provided
  useEffect(() => {
    if (initialSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [initialSearch]);

  const filteredSpeakeasies = useMemo(() => {
    let filtered = mockSpeakeasies;

    // Filter by tab
    if (activeTab === 'live') {
      filtered = filtered.filter((s) => s.isActive);
    } else if (activeTab === 'mine') {
      // TODO: Filter by user's speakeasies
      filtered = filtered.filter((s) => s.createdBy === 'sentinel');
    }

    // Filter by search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          s.description.toLowerCase().includes(query) ||
          s.tags.some((t) => t.toLowerCase().includes(query))
      );
    }

    // Sort: active first, then by member count
    return filtered.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return b.memberCount - a.memberCount;
    });
  }, [searchQuery, activeTab]);

  const handleSpeakeasyClick = useCallback((speakeasyId: string) => {
    console.log('[SpeakeasyDirectory] Open speakeasy:', speakeasyId);
    // TODO: Open speakeasy room
  }, []);

  const handleCreateClick = useCallback(() => {
    setIsCreating(true);
    // TODO: Open create modal
    console.log('[SpeakeasyDirectory] Create new speakeasy');
  }, []);

  return (
    <Container>
      <Header>
        <HeaderTop>
          <Title>speakeasies</Title>
          <CreateButton
            onClick={handleCreateClick}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M6 2v8M2 6h8" />
            </svg>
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
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search speakeasies..."
            autoComplete="off"
            spellCheck={false}
          />
        </SearchContainer>
      </Header>

      <TabsRow>
        <Tab $active={activeTab === 'all'} onClick={() => setActiveTab('all')}>
          All
        </Tab>
        <Tab $active={activeTab === 'live'} onClick={() => setActiveTab('live')}>
          Live
        </Tab>
        <Tab $active={activeTab === 'mine'} onClick={() => setActiveTab('mine')}>
          Mine
        </Tab>
      </TabsRow>

      <Content>
        {filteredSpeakeasies.length === 0 ? (
          <EmptyState>
            <EmptyTitle>No speakeasies found</EmptyTitle>
            <EmptyDescription>
              {searchQuery
                ? 'Try a different search term'
                : 'Create one to start gathering'}
            </EmptyDescription>
          </EmptyState>
        ) : (
          <SpeakeasyGrid>
            <AnimatePresence>
              {filteredSpeakeasies.map((speakeasy, index) => {
                const SigilIcon = SpeakeasySigils[speakeasy.sigil];
                return (
                  <SpeakeasyCard
                    key={speakeasy.id}
                    $active={speakeasy.isActive}
                    onClick={() => handleSpeakeasyClick(speakeasy.id)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ delay: index * 0.03, duration: 0.2 }}
                    whileHover={{ x: 4 }}
                  >
                    <SigilContainer $active={speakeasy.isActive}>
                      <SigilIcon active={speakeasy.isActive} />
                    </SigilContainer>
                    <CardContent>
                      <CardHeader>
                        <CardName>{speakeasy.name}</CardName>
                        {speakeasy.isActive && <LiveBadge>live</LiveBadge>}
                      </CardHeader>
                      <CardDescription>{speakeasy.description}</CardDescription>
                      <CardMeta>
                        <MetaItem>{speakeasy.memberCount} members</MetaItem>
                        <TagList>
                          {speakeasy.tags.slice(0, 2).map((tag) => (
                            <Tag key={tag}>{tag}</Tag>
                          ))}
                        </TagList>
                      </CardMeta>
                    </CardContent>
                  </SpeakeasyCard>
                );
              })}
            </AnimatePresence>
          </SpeakeasyGrid>
        )}
      </Content>
    </Container>
  );
}

export default SpeakeasyDirectory;
