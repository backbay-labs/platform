'use client';

/**
 * Left Folio - "The Briefing"
 *
 * Primary reading surface with masthead strip and story modules.
 * Edge-peel animation from left side.
 */

import React, { useCallback, useRef, useEffect, useState } from 'react';
import styled, { css } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useFolio } from './FolioContext';
import { StoryModule } from './StoryModule';
import { leftFolioPeelVariants, staggerContainerVariants, breathingGlow, scanline } from './animations';
import { SECTION_LABELS } from './types';
import { calculateGlintPosition, getGlintGradient } from './animations';

// =============================================================================
// Styled Components
// =============================================================================

const FolioPanel = styled(motion.div)`
  position: fixed;
  left: 40px;
  top: 80px;
  bottom: 120px;
  width: 480px;
  z-index: 150;
  display: flex;
  flex-direction: column;
  border-radius: 4px;
  overflow: hidden;
  perspective: 1000px;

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

  /* Inner bevel + brass edge */
  border: 1px solid rgba(212, 168, 75, 0.12);
  box-shadow:
    inset 0 1px 0 rgba(212, 168, 75, 0.06),
    inset 0 -1px 0 rgba(0, 0, 0, 0.5),
    0 0 60px rgba(0, 0, 0, 0.7),
    0 8px 32px rgba(0, 0, 0, 0.5);

  animation: ${breathingGlow} 8s ease-in-out infinite;

  /* Vignette */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse 80% 60% at 50% 30%,
      transparent 0%,
      rgba(0, 0, 0, 0.25) 100%
    );
    pointer-events: none;
    z-index: 1;
  }

  /* Scanline */
  &::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, 0.06) 30%,
      rgba(212, 168, 75, 0.1) 50%,
      rgba(212, 168, 75, 0.06) 70%,
      transparent 100%
    );
    animation: ${scanline} 25s linear infinite;
    pointer-events: none;
    z-index: 2;
  }
`;

const GlintOverlay = styled.div<{ $gradient: string }>`
  position: absolute;
  inset: 0;
  background: ${({ $gradient }) => $gradient};
  pointer-events: none;
  z-index: 3;
  opacity: 0.5;
`;

const ContentWrapper = styled.div`
  position: relative;
  z-index: 4;
  display: flex;
  flex-direction: column;
  height: 100%;
`;

// =============================================================================
// Masthead Strip (Zone A)
// =============================================================================

const MastheadStrip = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 20px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.06);
  flex-shrink: 0;
`;

const StatusIndicator = styled.div<{ $status: 'OPERATIONAL' | 'DEGRADED' | 'WATCHLIST' }>`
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

const Divider = styled.div`
  width: 1px;
  height: 14px;
  background: rgba(212, 168, 75, 0.1);
`;

const MastheadLabel = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: rgba(255, 255, 255, 0.35);
`;

const MastheadValue = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: rgba(212, 168, 75, 0.6);
`;

const TrustMeter = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
`;

const TrustBar = styled.div<{ $filled: boolean }>`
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
// Section Header
// =============================================================================

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.04);
`;

const SectionTitle = styled.h2`
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  font-weight: 600;
  font-variant: small-caps;
  letter-spacing: 0.2em;
  margin: 0;
  color: rgba(212, 168, 75, 0.5);
`;

const StoryCount = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 400;
  letter-spacing: 0.08em;
  color: rgba(212, 168, 75, 0.3);
`;

// =============================================================================
// Story Feed (Zone B)
// =============================================================================

const StoryFeed = styled(motion.div)`
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;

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

// =============================================================================
// Query Aperture
// =============================================================================

const QueryAperture = styled.div<{ $isFocused: boolean }>`
  padding: 14px 20px;
  border-top: 1px solid rgba(212, 168, 75, 0.06);
  transition: all 0.3s ease;

  ${({ $isFocused }) =>
    $isFocused &&
    css`
      background: rgba(212, 168, 75, 0.02);
      border-top-color: rgba(212, 168, 75, 0.12);
    `}
`;

const QueryInput = styled.input`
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

const ChipRow = styled(motion.div)`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
`;

const QueryChip = styled.button`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.02em;
  padding: 4px 10px;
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

const QUERY_CHIPS = [
  'What changed?',
  'Active risks',
  "Where's my edge?",
  'Next actions',
];

// =============================================================================
// Component
// =============================================================================

export function LeftFolio() {
  const {
    issue,
    leftFolioOpen,
    closeLeftFolio,
    currentSection,
    activeSection,
    selectedStoryId,
  } = useFolio();

  const panelRef = useRef<HTMLDivElement>(null);
  const [queryValue, setQueryValue] = useState('');
  const [queryFocused, setQueryFocused] = useState(false);
  const [glintGradient, setGlintGradient] = useState('transparent');

  // Handle click outside
  useEffect(() => {
    if (!leftFolioOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        // Don't close if clicking on right folio or arc dial
        const target = e.target as HTMLElement;
        if (target.closest('[data-folio="right"]') || target.closest('[data-folio="arc"]')) {
          return;
        }
        closeLeftFolio();
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [leftFolioOpen, closeLeftFolio]);

  // Handle ESC
  useEffect(() => {
    if (!leftFolioOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLeftFolio();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [leftFolioOpen, closeLeftFolio]);

  // Foil glint effect
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    const { x, y, angle } = calculateGlintPosition(e.clientX, e.clientY, rect);
    setGlintGradient(getGlintGradient(x, y, angle));
  }, []);

  const handleQuerySubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!queryValue.trim()) return;
    console.log('[Folio] Query:', queryValue);
    setQueryValue('');
  }, [queryValue]);

  const handleChipClick = useCallback((chip: string) => {
    setQueryValue(chip);
  }, []);

  if (!issue) return null;

  const signalBars = Math.round(issue.signalQuality * 5);

  return (
    <AnimatePresence>
      {leftFolioOpen && (
        <FolioPanel
          ref={panelRef}
          data-folio="left"
          variants={leftFolioPeelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setGlintGradient('transparent')}
        >
          <GlintOverlay $gradient={glintGradient} />

          <ContentWrapper>
            {/* Masthead Strip */}
            <MastheadStrip>
              <StatusIndicator $status={issue.status}>{issue.status}</StatusIndicator>
              <Divider />
              <MastheadLabel>Your missions</MastheadLabel>
              <MastheadValue>({issue.activeMissions})</MastheadValue>
              <Divider />
              <MastheadLabel>Issue</MastheadLabel>
              <MastheadValue>{issue.timeWindow}</MastheadValue>
              <TrustMeter>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TrustBar key={n} $filled={n <= signalBars} />
                ))}
                <TrustLabel>{issue.trustTier}</TrustLabel>
              </TrustMeter>
            </MastheadStrip>

            {/* Section Header */}
            <SectionHeader>
              <SectionTitle>{SECTION_LABELS[activeSection]}</SectionTitle>
              <StoryCount>
                {currentSection?.stories.length ?? 0} stories
              </StoryCount>
            </SectionHeader>

            {/* Story Feed */}
            <StoryFeed
              variants={staggerContainerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
            >
              {currentSection?.stories.map((story, index) => (
                <StoryModule
                  key={story.id}
                  story={story}
                  index={index}
                  isSelected={selectedStoryId === story.id}
                />
              ))}
            </StoryFeed>

            {/* Query Aperture */}
            <QueryAperture $isFocused={queryFocused}>
              <form onSubmit={handleQuerySubmit}>
                <QueryInput
                  type="text"
                  value={queryValue}
                  onChange={(e) => setQueryValue(e.target.value)}
                  onFocus={() => setQueryFocused(true)}
                  onBlur={() => setQueryFocused(false)}
                  placeholder="QUERY THE BRIEFING"
                  autoComplete="off"
                  spellCheck={false}
                />
              </form>
              <AnimatePresence>
                {queryFocused && (
                  <ChipRow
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
                  </ChipRow>
                )}
              </AnimatePresence>
            </QueryAperture>
          </ContentWrapper>
        </FolioPanel>
      )}
    </AnimatePresence>
  );
}

export default LeftFolio;
