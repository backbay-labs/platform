'use client';

/**
 * Whisper Briefing - Intelligence Console
 *
 * A three-zone briefing surface that floats above the wallpaper:
 * - Zone A: "Now" strip with status, focus, time window, confidence
 * - Zone B: Typed module feed (Insight, Signal, Opportunity, Risk, Drop)
 * - Zone C: Timeline rail showing autonomous history
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';

// =============================================================================
// Types
// =============================================================================

interface WhisperBriefingProps {
  isVisible: boolean;
  position: { x: number; y: number };
  onClose: () => void;
}

type ModuleType = 'insight' | 'signal' | 'opportunity' | 'risk' | 'drop';
type ModuleAction = 'OPEN' | 'DEPLOY' | 'SIMULATE' | 'ARCHIVE' | 'DISMISS';
type SystemStatus = 'OPERATIONAL' | 'DEGRADED' | 'WATCHLIST';
type TrustTier = 'BRONZE' | 'SILVER' | 'GOLD';

interface BriefingModule {
  id: string;
  type: ModuleType;
  title: string;
  gist: string;
  detail?: string;
  source?: string;
  action?: ModuleAction;
  timestamp: number;
  isUrgent?: boolean;
  isNew?: boolean;
}

interface TimelineEvent {
  id: string;
  type: 'run' | 'mission' | 'drop' | 'alert';
  label: string;
  moduleId?: string;
  timestamp: number;
}

// =============================================================================
// Mock Data
// =============================================================================

const MOCK_MODULES: BriefingModule[] = [
  {
    id: 'mod-1',
    type: 'insight',
    title: 'Settlement Congestion Window',
    gist: 'Verification backlogs creating 2.3% arbitrage spreads between immediate and batched settlement.',
    detail: 'The spread exists because high-throughput generators are overwhelming settlement layer capacity. Batch your verification requests during off-peak hours. Target 15-20 assets per batch for optimal efficiency. Window typically closes within 72 hours.',
    source: 'Aegis',
    action: 'SIMULATE',
    timestamp: Date.now() - 1000 * 60 * 30,
    isNew: true,
  },
  {
    id: 'mod-2',
    type: 'signal',
    title: 'Render Compute Spot Price',
    gist: 'GPU spot down 12% from weekly high. Favorable generation window.',
    source: 'Alpha',
    action: 'DEPLOY',
    timestamp: Date.now() - 1000 * 60 * 60 * 2,
  },
  {
    id: 'mod-3',
    type: 'opportunity',
    title: 'Fab Pipeline Efficiency',
    gist: 'Speculate-and-vote parallelism showing 3.2x throughput gains on quality gates.',
    detail: 'Multi-critic ensemble outperforming single-pass by significant margin. Consider routing high-value assets through speculative execution.',
    source: 'Opus',
    action: 'OPEN',
    timestamp: Date.now() - 1000 * 60 * 60 * 4,
  },
  {
    id: 'mod-4',
    type: 'risk',
    title: 'Verification Slippage',
    gist: 'Quality gate false-positive rate elevated. Review thresholds.',
    source: 'Aegis',
    action: 'ARCHIVE',
    timestamp: Date.now() - 1000 * 60 * 60 * 6,
    isUrgent: true,
  },
  {
    id: 'mod-5',
    type: 'drop',
    title: 'New Asset Library Update',
    gist: 'Outora library refreshed with 47 new procedural vehicle prefabs.',
    source: 'Alexandria',
    action: 'OPEN',
    timestamp: Date.now() - 1000 * 60 * 60 * 12,
    isNew: true,
  },
];

const MOCK_TIMELINE: TimelineEvent[] = [
  { id: 'tl-1', type: 'run', label: 'Fab gate passed', moduleId: 'mod-3', timestamp: Date.now() - 1000 * 60 * 30 },
  { id: 'tl-2', type: 'alert', label: 'Threshold warning', moduleId: 'mod-4', timestamp: Date.now() - 1000 * 60 * 60 },
  { id: 'tl-3', type: 'mission', label: 'Batch verified', timestamp: Date.now() - 1000 * 60 * 60 * 2 },
  { id: 'tl-4', type: 'drop', label: 'Library synced', moduleId: 'mod-5', timestamp: Date.now() - 1000 * 60 * 60 * 4 },
  { id: 'tl-5', type: 'run', label: 'Pipeline complete', timestamp: Date.now() - 1000 * 60 * 60 * 6 },
  { id: 'tl-6', type: 'mission', label: 'Assets shipped', timestamp: Date.now() - 1000 * 60 * 60 * 8 },
];

const QUERY_CHIPS = [
  'What changed since Monday?',
  'Show my active risks',
  "Where's my edge?",
  'Generate next actions',
];

// =============================================================================
// Animations
// =============================================================================

const breathingGlow = keyframes`
  0%, 100% {
    box-shadow:
      inset 0 1px 0 rgba(212, 168, 75, 0.04),
      inset 0 -1px 0 rgba(0, 0, 0, 0.4),
      0 0 60px rgba(0, 0, 0, 0.6);
  }
  50% {
    box-shadow:
      inset 0 1px 0 rgba(212, 168, 75, 0.08),
      inset 0 -1px 0 rgba(0, 0, 0, 0.4),
      0 0 80px rgba(0, 0, 0, 0.5);
  }
`;

const scanline = keyframes`
  0% {
    transform: translateY(-100%);
    opacity: 0;
  }
  10% {
    opacity: 0.15;
  }
  90% {
    opacity: 0.15;
  }
  100% {
    transform: translateY(100%);
    opacity: 0;
  }
`;

const urgentPulse = keyframes`
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(180, 60, 60, 0);
  }
  50% {
    box-shadow: 0 0 4px 2px rgba(180, 60, 60, 0.3);
  }
`;

const dotPulse = keyframes`
  0%, 100% { transform: scale(1); opacity: 0.6; }
  50% { transform: scale(1.2); opacity: 1; }
`;

// =============================================================================
// Styled Components - Smoked Glass Panel
// =============================================================================

const PanelContainer = styled(motion.div)<{ $isFocused: boolean }>`
  position: fixed;
  width: 600px;
  max-height: 80vh;
  z-index: 100;
  pointer-events: auto;
  display: flex;
  flex-direction: row;
  border-radius: 4px;
  overflow: hidden;

  /* Smoked glass slab with grain */
  background:
    url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E"),
    linear-gradient(
      145deg,
      rgba(18, 16, 14, 0.97) 0%,
      rgba(12, 11, 10, 0.98) 50%,
      rgba(8, 7, 6, 0.99) 100%
    );
  background-blend-mode: overlay, normal;

  /* Inner bevel + brass edge highlight */
  border: 1px solid rgba(212, 168, 75, 0.12);
  box-shadow:
    inset 0 1px 0 rgba(212, 168, 75, 0.06),
    inset 0 -1px 0 rgba(0, 0, 0, 0.5),
    0 0 60px rgba(0, 0, 0, 0.7),
    0 4px 24px rgba(0, 0, 0, 0.5);

  animation: ${breathingGlow} 8s ease-in-out infinite;

  /* Vignette overlay */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse 80% 60% at 50% 30%,
      transparent 0%,
      rgba(0, 0, 0, 0.3) 100%
    );
    pointer-events: none;
    z-index: 1;
  }

  /* Scanline sweep */
  &::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, 0.08) 30%,
      rgba(212, 168, 75, 0.12) 50%,
      rgba(212, 168, 75, 0.08) 70%,
      transparent 100%
    );
    animation: ${scanline} 25s linear infinite;
    pointer-events: none;
    z-index: 2;
  }

  /* Focus state dims wallpaper behind */
  ${({ $isFocused }) =>
    $isFocused &&
    css`
      border-color: rgba(212, 168, 75, 0.2);
      box-shadow:
        inset 0 1px 0 rgba(212, 168, 75, 0.1),
        inset 0 -1px 0 rgba(0, 0, 0, 0.5),
        0 0 100px rgba(0, 0, 0, 0.8),
        0 8px 40px rgba(0, 0, 0, 0.6);
    `}
`;

const MainContent = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  position: relative;
  z-index: 3;
`;

// =============================================================================
// Zone A - Status Strip
// =============================================================================

const StatusStrip = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 20px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.06);
  flex-shrink: 0;
`;

const StatusIndicator = styled.div<{ $status: SystemStatus }>`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;

  color: ${({ $status }) =>
    $status === 'OPERATIONAL' ? 'rgba(120, 180, 120, 0.8)' :
    $status === 'DEGRADED' ? 'rgba(212, 168, 75, 0.8)' :
    'rgba(180, 100, 100, 0.8)'};

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 6px currentColor;
  }
`;

const StatusDivider = styled.div`
  width: 1px;
  height: 16px;
  background: rgba(212, 168, 75, 0.1);
`;

const StatusLabel = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: rgba(255, 255, 255, 0.35);
`;

const StatusValue = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: rgba(212, 168, 75, 0.6);
`;

const ConfidenceMeter = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
`;

const ConfidenceBar = styled.div<{ $filled: boolean }>`
  width: 3px;
  height: 10px;
  border-radius: 1px;
  background: ${({ $filled }) =>
    $filled ? 'rgba(212, 168, 75, 0.5)' : 'rgba(212, 168, 75, 0.1)'};
  transition: background 0.3s ease;
`;

const TrustLabel = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: rgba(212, 168, 75, 0.4);
  margin-left: 6px;
`;

// =============================================================================
// Zone B - Briefing Feed
// =============================================================================

const FeedContainer = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;

  /* Subtle scrollbar */
  &::-webkit-scrollbar {
    width: 3px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.15);
    border-radius: 1px;
  }
`;

const ModuleCard = styled(motion.div)<{ $type: ModuleType; $isUrgent?: boolean }>`
  position: relative;
  padding: 14px 16px;
  border-radius: 2px;
  cursor: pointer;

  /* Near-black with marbling texture */
  background:
    url("data:image/svg+xml,%3Csvg viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='m'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.04' numOctaves='3'/%3E%3CfeColorMatrix values='0 0 0 0 0.05 0 0 0 0 0.04 0 0 0 0 0.03 0 0 0 0.5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23m)'/%3E%3C/svg%3E"),
    linear-gradient(
      135deg,
      rgba(20, 18, 16, 0.95) 0%,
      rgba(16, 14, 12, 0.98) 100%
    );
  background-blend-mode: overlay, normal;

  /* Oxidized brass border */
  border: 1px solid rgba(180, 140, 60, 0.12);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.02),
    0 2px 8px rgba(0, 0, 0, 0.3);

  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(212, 168, 75, 0.25);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.03),
      0 4px 16px rgba(0, 0, 0, 0.4);
  }

  /* Urgent pulse */
  ${({ $isUrgent }) =>
    $isUrgent &&
    css`
      &::before {
        content: '';
        position: absolute;
        top: 8px;
        right: 8px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgba(180, 80, 80, 0.8);
        animation: ${urgentPulse} 2s ease-in-out infinite;
      }
    `}
`;

const ModuleHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
`;

const ModuleTypeBadge = styled.span<{ $type: ModuleType }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 1px;
  flex-shrink: 0;

  background: ${({ $type }) => {
    switch ($type) {
      case 'insight': return 'rgba(100, 140, 180, 0.15)';
      case 'signal': return 'rgba(120, 180, 120, 0.15)';
      case 'opportunity': return 'rgba(212, 168, 75, 0.15)';
      case 'risk': return 'rgba(180, 100, 100, 0.15)';
      case 'drop': return 'rgba(160, 120, 180, 0.15)';
    }
  }};

  color: ${({ $type }) => {
    switch ($type) {
      case 'insight': return 'rgba(140, 170, 200, 0.8)';
      case 'signal': return 'rgba(140, 190, 140, 0.8)';
      case 'opportunity': return 'rgba(212, 168, 75, 0.8)';
      case 'risk': return 'rgba(200, 120, 120, 0.8)';
      case 'drop': return 'rgba(180, 140, 200, 0.8)';
    }
  }};
`;

const ModuleTitle = styled.h3`
  font-family: 'Cormorant Garamond', serif;
  font-size: 14px;
  font-weight: 500;
  font-variant: small-caps;
  letter-spacing: 0.08em;
  margin: 0;
  flex: 1;
  color: rgba(212, 168, 75, 0.75);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.8);
`;

const ModuleGist = styled.p`
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.6;
  letter-spacing: 0.01em;
  margin: 0;
  color: rgba(200, 190, 175, 0.55);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.6);

  /* Cap line length for readability */
  max-width: 52ch;
`;

const ModuleDetail = styled(motion.p)`
  font-family: 'Cormorant Garamond', serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.7;
  letter-spacing: 0.01em;
  margin: 10px 0 0;
  padding-top: 10px;
  border-top: 1px solid rgba(212, 168, 75, 0.06);
  color: rgba(200, 190, 175, 0.45);
  max-width: 52ch;
`;

const ModuleFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  padding-top: 8px;
`;

const ModuleSource = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 400;
  letter-spacing: 0.08em;
  color: rgba(212, 168, 75, 0.3);

  &::before {
    content: 'from: ';
    color: rgba(255, 255, 255, 0.2);
  }
`;

const ModuleActionButton = styled.button<{ $type: ModuleType }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 4px 10px;
  border-radius: 1px;
  border: 1px solid rgba(212, 168, 75, 0.2);
  background: rgba(212, 168, 75, 0.05);
  color: rgba(212, 168, 75, 0.6);
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.12);
    border-color: rgba(212, 168, 75, 0.35);
    color: rgba(212, 168, 75, 0.85);
  }
`;

const NewBadge = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 7px;
  font-weight: 600;
  letter-spacing: 0.1em;
  padding: 2px 5px;
  border-radius: 1px;
  background: rgba(212, 168, 75, 0.15);
  color: rgba(212, 168, 75, 0.7);
  margin-left: 8px;
`;

// =============================================================================
// Zone C - Timeline Rail
// =============================================================================

const TimelineRail = styled.div`
  width: 48px;
  flex-shrink: 0;
  border-left: 1px solid rgba(212, 168, 75, 0.06);
  padding: 48px 0 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  position: relative;
  z-index: 3;
`;

const TimelineLine = styled.div`
  position: absolute;
  left: 50%;
  top: 60px;
  bottom: 80px;
  width: 1px;
  background: linear-gradient(
    180deg,
    rgba(212, 168, 75, 0.15) 0%,
    rgba(212, 168, 75, 0.06) 100%
  );
`;

const TimelineDot = styled.button<{ $type: TimelineEvent['type']; $isActive?: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  position: relative;
  z-index: 1;
  margin: 8px 0;
  transition: all 0.2s ease;

  background: ${({ $type }) => {
    switch ($type) {
      case 'run': return 'rgba(120, 180, 120, 0.5)';
      case 'mission': return 'rgba(100, 140, 180, 0.5)';
      case 'drop': return 'rgba(160, 120, 180, 0.5)';
      case 'alert': return 'rgba(180, 100, 100, 0.5)';
    }
  }};

  box-shadow: ${({ $type }) => {
    switch ($type) {
      case 'run': return '0 0 6px rgba(120, 180, 120, 0.3)';
      case 'mission': return '0 0 6px rgba(100, 140, 180, 0.3)';
      case 'drop': return '0 0 6px rgba(160, 120, 180, 0.3)';
      case 'alert': return '0 0 6px rgba(180, 100, 100, 0.3)';
    }
  }};

  &:hover {
    transform: scale(1.4);
  }

  ${({ $isActive }) =>
    $isActive &&
    css`
      animation: ${dotPulse} 1.5s ease-in-out infinite;
    `}
`;

const TimelineTooltip = styled(motion.div)`
  position: absolute;
  right: 100%;
  margin-right: 8px;
  padding: 6px 10px;
  background: rgba(20, 18, 16, 0.95);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 2px;
  white-space: nowrap;

  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  color: rgba(212, 168, 75, 0.7);
`;

// =============================================================================
// Command Aperture
// =============================================================================

const CommandAperture = styled.div<{ $isFocused: boolean }>`
  padding: 16px 20px;
  border-top: 1px solid rgba(212, 168, 75, 0.06);
  position: relative;
  z-index: 3;
  transition: all 0.3s ease;

  ${({ $isFocused }) =>
    $isFocused &&
    css`
      background: rgba(212, 168, 75, 0.02);
      border-top-color: rgba(212, 168, 75, 0.12);
    `}
`;

const CommandInput = styled.input`
  width: 100%;
  background: transparent;
  border: none;
  padding: 0;
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  font-weight: 400;
  font-variant: small-caps;
  letter-spacing: 0.12em;
  outline: none;
  color: rgba(212, 168, 75, 0.6);
  caret-color: rgba(212, 168, 75, 0.6);

  &::placeholder {
    color: rgba(212, 168, 75, 0.25);
    font-style: normal;
  }

  &:focus {
    color: rgba(212, 168, 75, 0.8);
  }
`;

const ChipContainer = styled(motion.div)`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
`;

const QueryChip = styled.button`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.02em;
  padding: 5px 10px;
  border-radius: 2px;
  border: 1px solid rgba(212, 168, 75, 0.12);
  background: rgba(212, 168, 75, 0.03);
  color: rgba(212, 168, 75, 0.5);
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.08);
    border-color: rgba(212, 168, 75, 0.25);
    color: rgba(212, 168, 75, 0.75);
  }
`;

// =============================================================================
// Module Component
// =============================================================================

interface ModuleCardComponentProps {
  module: BriefingModule;
  index: number;
}

function ModuleCardComponent({ module, index }: ModuleCardComponentProps) {
  const [expanded, setExpanded] = useState(false);

  const handleClick = useCallback(() => {
    if (module.detail) {
      setExpanded((prev) => !prev);
    }
  }, [module.detail]);

  const handleAction = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    console.log('[Briefing] Action:', module.action, 'on module:', module.id);
  }, [module]);

  return (
    <ModuleCard
      $type={module.type}
      $isUrgent={module.isUrgent}
      onClick={handleClick}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      layout
    >
      <ModuleHeader>
        <ModuleTypeBadge $type={module.type}>{module.type}</ModuleTypeBadge>
        <ModuleTitle>
          {module.title}
          {module.isNew && <NewBadge>NEW</NewBadge>}
        </ModuleTitle>
      </ModuleHeader>

      <ModuleGist>{module.gist}</ModuleGist>

      <AnimatePresence>
        {expanded && module.detail && (
          <ModuleDetail
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
          >
            {module.detail}
          </ModuleDetail>
        )}
      </AnimatePresence>

      <ModuleFooter>
        {module.source && <ModuleSource>{module.source}</ModuleSource>}
        {module.action && (
          <ModuleActionButton $type={module.type} onClick={handleAction}>
            {module.action}
          </ModuleActionButton>
        )}
      </ModuleFooter>
    </ModuleCard>
  );
}

// =============================================================================
// Timeline Component
// =============================================================================

interface TimelineComponentProps {
  events: TimelineEvent[];
  onEventClick: (event: TimelineEvent) => void;
}

function TimelineComponent({ events, onEventClick }: TimelineComponentProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <TimelineRail>
      <TimelineLine />
      {events.map((event, index) => (
        <div
          key={event.id}
          style={{ position: 'relative' }}
          onMouseEnter={() => setHoveredId(event.id)}
          onMouseLeave={() => setHoveredId(null)}
        >
          <TimelineDot
            $type={event.type}
            $isActive={index === 0}
            onClick={() => onEventClick(event)}
          />
          <AnimatePresence>
            {hoveredId === event.id && (
              <TimelineTooltip
                initial={{ opacity: 0, x: 4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 4 }}
                transition={{ duration: 0.15 }}
              >
                {event.label}
              </TimelineTooltip>
            )}
          </AnimatePresence>
        </div>
      ))}
    </TimelineRail>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function WhisperBriefing({ isVisible, position, onClose }: WhisperBriefingProps) {
  const [inputValue, setInputValue] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [modules] = useState<BriefingModule[]>(MOCK_MODULES);
  const [timeline] = useState<TimelineEvent[]>(MOCK_TIMELINE);
  const containerRef = useRef<HTMLDivElement>(null);

  // Status data (would come from real system state)
  const status: SystemStatus = 'OPERATIONAL';
  const activeMissions = 3;
  const trustTier: TrustTier = 'SILVER';
  const signalQuality = 4; // out of 5

  // Click outside to close
  useEffect(() => {
    if (!isVisible) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isVisible, onClose]);

  // Escape to close
  useEffect(() => {
    if (!isVisible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, onClose]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!inputValue.trim()) return;
      console.log('[Briefing] Query:', inputValue);
      setInputValue('');
    },
    [inputValue]
  );

  const handleChipClick = useCallback((chip: string) => {
    setInputValue(chip);
    console.log('[Briefing] Chip selected:', chip);
  }, []);

  const handleTimelineClick = useCallback((event: TimelineEvent) => {
    console.log('[Briefing] Timeline event clicked:', event);
    // Could scroll to related module
  }, []);

  const clampedPosition = useMemo(() => {
    const padding = 40;
    const width = 600;
    const height = Math.min(window.innerHeight * 0.8, 700);

    return {
      x: Math.min(Math.max(position.x, padding), window.innerWidth - width - padding),
      y: Math.min(Math.max(position.y, padding), window.innerHeight - height - padding),
    };
  }, [position]);

  const dateRange = useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const format = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${format(weekStart)}\u2013${format(weekEnd)}`;
  }, []);

  if (!isVisible) return null;

  return (
    <AnimatePresence>
      <PanelContainer
        ref={containerRef}
        $isFocused={inputFocused}
        style={{ left: clampedPosition.x, top: clampedPosition.y }}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
      >
        <MainContent>
          {/* Zone A: Status Strip */}
          <StatusStrip>
            <StatusIndicator $status={status}>{status}</StatusIndicator>
            <StatusDivider />
            <StatusLabel>Your missions</StatusLabel>
            <StatusValue>({activeMissions})</StatusValue>
            <StatusDivider />
            <StatusLabel>This week</StatusLabel>
            <StatusValue>{dateRange}</StatusValue>
            <ConfidenceMeter>
              {[1, 2, 3, 4, 5].map((n) => (
                <ConfidenceBar key={n} $filled={n <= signalQuality} />
              ))}
              <TrustLabel>{trustTier}</TrustLabel>
            </ConfidenceMeter>
          </StatusStrip>

          {/* Zone B: Briefing Feed */}
          <FeedContainer>
            {modules.map((module, index) => (
              <ModuleCardComponent key={module.id} module={module} index={index} />
            ))}
          </FeedContainer>

          {/* Command Aperture */}
          <CommandAperture $isFocused={inputFocused}>
            <form onSubmit={handleSubmit}>
              <CommandInput
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder="QUERY THE BRIEFING"
                autoComplete="off"
                spellCheck={false}
              />
            </form>
            <AnimatePresence>
              {inputFocused && (
                <ChipContainer
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                >
                  {QUERY_CHIPS.map((chip) => (
                    <QueryChip
                      key={chip}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleChipClick(chip);
                      }}
                    >
                      {chip}
                    </QueryChip>
                  ))}
                </ChipContainer>
              )}
            </AnimatePresence>
          </CommandAperture>
        </MainContent>

        {/* Zone C: Timeline Rail */}
        <TimelineComponent events={timeline} onEventClick={handleTimelineClick} />
      </PanelContainer>
    </AnimatePresence>
  );
}

export default WhisperBriefing;
