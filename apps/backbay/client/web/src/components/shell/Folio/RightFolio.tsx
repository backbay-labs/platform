'use client';

/**
 * Right Folio - "The Margin"
 *
 * Context surface with timeline rail, "why it matters",
 * related drops, action tray, and provenance receipts.
 * Edge-peel animation from right side.
 */

import React, { useCallback, useRef, useEffect, useState } from 'react';
import styled, { css } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useFolio } from './FolioContext';
import { rightFolioPeelVariants, staggerContainerVariants, storyRevealVariants, breathingGlow, scanline, dotPulse } from './animations';
import { calculateGlintPosition, getGlintGradient } from './animations';
import type { TimelineEvent, TimelineEventType, StoryAction } from './types';

// =============================================================================
// Styled Components
// =============================================================================

const FolioPanel = styled(motion.div)`
  position: fixed;
  right: 40px;
  top: 80px;
  bottom: 120px;
  width: 360px;
  z-index: 150;
  display: flex;
  flex-direction: row;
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
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

// =============================================================================
// Header
// =============================================================================

const MarginHeader = styled.div`
  padding: 14px 16px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.06);
`;

const MarginTitle = styled.h2`
  font-family: 'Cormorant Garamond', serif;
  font-size: 11px;
  font-weight: 600;
  font-variant: small-caps;
  letter-spacing: 0.2em;
  margin: 0;
  color: rgba(212, 168, 75, 0.5);
`;

// =============================================================================
// Significance Block
// =============================================================================

const SignificanceBlock = styled(motion.div)`
  padding: 14px 16px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.04);
`;

const SignificanceLabel = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.4);
  display: block;
  margin-bottom: 8px;
`;

const SignificanceText = styled.p`
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.65;
  letter-spacing: 0.01em;
  margin: 0;
  color: rgba(200, 190, 175, 0.55);
  max-width: 48ch;
`;

// =============================================================================
// Related Drops
// =============================================================================

const DropsBlock = styled(motion.div)`
  padding: 14px 16px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.04);
`;

const DropsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const DropItem = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: rgba(160, 120, 180, 0.05);
  border: 1px solid rgba(160, 120, 180, 0.1);
  border-radius: 2px;
  cursor: pointer;
  text-align: left;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(160, 120, 180, 0.1);
    border-color: rgba(160, 120, 180, 0.2);
  }
`;

const DropIcon = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(160, 120, 180, 0.6);
  flex-shrink: 0;
`;

const DropTitle = styled.span`
  font-family: 'Cormorant Garamond', serif;
  font-size: 12px;
  font-weight: 500;
  color: rgba(180, 140, 200, 0.7);
  flex: 1;
`;

const DropType = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 400;
  letter-spacing: 0.08em;
  color: rgba(160, 120, 180, 0.4);
  text-transform: uppercase;
`;

// =============================================================================
// Sources Block
// =============================================================================

const SourcesBlock = styled(motion.div)`
  padding: 14px 16px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.04);
`;

const SourceItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
`;

const SourceCluster = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: rgba(212, 168, 75, 0.6);
`;

const SourceConfidence = styled.span<{ $level: number }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 400;
  color: ${({ $level }) =>
    $level >= 0.8 ? 'rgba(120, 180, 120, 0.6)' :
    $level >= 0.6 ? 'rgba(212, 168, 75, 0.6)' :
    'rgba(180, 100, 100, 0.6)'};
`;

// =============================================================================
// Provenance Receipts
// =============================================================================

const ReceiptsBlock = styled(motion.div)`
  padding: 14px 16px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.04);
`;

const ReceiptItem = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
`;

const ReceiptHash = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.02em;
  color: rgba(212, 168, 75, 0.4);
`;

const ReceiptType = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 400;
  letter-spacing: 0.08em;
  color: rgba(255, 255, 255, 0.25);
  text-transform: uppercase;
`;

// =============================================================================
// Action Tray
// =============================================================================

const ActionTray = styled.div`
  padding: 14px 16px;
  margin-top: auto;
  border-top: 1px solid rgba(212, 168, 75, 0.06);
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const ActionButton = styled.button<{ $variant?: 'primary' | 'secondary' }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 8px 16px;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.2s ease;

  ${({ $variant }) =>
    $variant === 'primary'
      ? css`
          background: rgba(212, 168, 75, 0.12);
          border: 1px solid rgba(212, 168, 75, 0.3);
          color: rgba(212, 168, 75, 0.85);

          &:hover {
            background: rgba(212, 168, 75, 0.2);
            border-color: rgba(212, 168, 75, 0.5);
          }
        `
      : css`
          background: rgba(212, 168, 75, 0.04);
          border: 1px solid rgba(212, 168, 75, 0.15);
          color: rgba(212, 168, 75, 0.6);

          &:hover {
            background: rgba(212, 168, 75, 0.08);
            border-color: rgba(212, 168, 75, 0.25);
          }
        `}
`;

// =============================================================================
// Timeline Rail
// =============================================================================

const TimelineRail = styled.div`
  width: 52px;
  flex-shrink: 0;
  border-left: 1px solid rgba(212, 168, 75, 0.06);
  padding: 16px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  position: relative;
  z-index: 4;
  overflow-y: auto;

  &::-webkit-scrollbar {
    width: 0;
  }
`;

const TimelineLine = styled.div`
  position: absolute;
  left: 50%;
  top: 24px;
  bottom: 24px;
  width: 1px;
  background: linear-gradient(
    180deg,
    rgba(212, 168, 75, 0.15) 0%,
    rgba(212, 168, 75, 0.06) 100%
  );
`;

const TimelineDot = styled.button<{ $type: TimelineEventType; $isActive?: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  position: relative;
  z-index: 1;
  margin: 6px 0;
  transition: all 0.2s ease;

  background: ${({ $type }) => {
    switch ($type) {
      case 'run': return 'rgba(120, 180, 120, 0.5)';
      case 'mission': return 'rgba(100, 140, 180, 0.5)';
      case 'drop': return 'rgba(160, 120, 180, 0.5)';
      case 'alert': return 'rgba(180, 100, 100, 0.5)';
      case 'receipt': return 'rgba(212, 168, 75, 0.5)';
    }
  }};

  box-shadow: ${({ $type }) => {
    switch ($type) {
      case 'run': return '0 0 6px rgba(120, 180, 120, 0.3)';
      case 'mission': return '0 0 6px rgba(100, 140, 180, 0.3)';
      case 'drop': return '0 0 6px rgba(160, 120, 180, 0.3)';
      case 'alert': return '0 0 6px rgba(180, 100, 100, 0.3)';
      case 'receipt': return '0 0 6px rgba(212, 168, 75, 0.3)';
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
// Empty State
// =============================================================================

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  text-align: center;
`;

const EmptyText = styled.p`
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  font-style: italic;
  color: rgba(212, 168, 75, 0.3);
  margin: 0;
`;

// =============================================================================
// Component
// =============================================================================

export function RightFolio() {
  const {
    rightFolioOpen,
    closeRightFolio,
    selectedStory,
    marginContext,
    timeline,
    selectStory,
  } = useFolio();

  const panelRef = useRef<HTMLDivElement>(null);
  const [glintGradient, setGlintGradient] = useState('transparent');
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);

  // Handle click outside
  useEffect(() => {
    if (!rightFolioOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest('[data-folio="left"]') || target.closest('[data-folio="arc"]')) {
          return;
        }
        closeRightFolio();
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [rightFolioOpen, closeRightFolio]);

  // Handle ESC
  useEffect(() => {
    if (!rightFolioOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRightFolio();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [rightFolioOpen, closeRightFolio]);

  // Foil glint effect
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    const { x, y, angle } = calculateGlintPosition(e.clientX, e.clientY, rect);
    setGlintGradient(getGlintGradient(x, y, angle));
  }, []);

  const handleAction = useCallback((action: StoryAction) => {
    console.log('[Folio] Margin action:', action, 'on story:', selectedStory?.id);
  }, [selectedStory]);

  const handleTimelineClick = useCallback((event: TimelineEvent) => {
    if (event.storyId) {
      selectStory(event.storyId);
    }
  }, [selectStory]);

  const hasContext = selectedStory && marginContext;

  return (
    <AnimatePresence>
      {rightFolioOpen && (
        <FolioPanel
          ref={panelRef}
          data-folio="right"
          variants={rightFolioPeelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setGlintGradient('transparent')}
        >
          <GlintOverlay $gradient={glintGradient} />

          <ContentWrapper>
            <MarginHeader>
              <MarginTitle>The Margin</MarginTitle>
            </MarginHeader>

            {hasContext ? (
              <motion.div
                variants={staggerContainerVariants}
                initial="hidden"
                animate="visible"
                style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto' }}
              >
                {/* Significance */}
                {marginContext.significance && (
                  <SignificanceBlock variants={storyRevealVariants}>
                    <SignificanceLabel>Why it matters</SignificanceLabel>
                    <SignificanceText>{marginContext.significance}</SignificanceText>
                  </SignificanceBlock>
                )}

                {/* Related Drops */}
                {marginContext.relatedDrops.length > 0 && (
                  <DropsBlock variants={storyRevealVariants}>
                    <SignificanceLabel>Related</SignificanceLabel>
                    <DropsList>
                      {marginContext.relatedDrops.map((drop) => (
                        <DropItem key={drop.id}>
                          <DropIcon />
                          <DropTitle>{drop.title}</DropTitle>
                          <DropType>{drop.type}</DropType>
                        </DropItem>
                      ))}
                    </DropsList>
                  </DropsBlock>
                )}

                {/* Sources */}
                {marginContext.sources.length > 0 && (
                  <SourcesBlock variants={storyRevealVariants}>
                    <SignificanceLabel>Sources</SignificanceLabel>
                    {marginContext.sources.map((source, i) => (
                      <SourceItem key={i}>
                        <SourceCluster>{source.cluster}</SourceCluster>
                        <SourceConfidence $level={source.confidence}>
                          {Math.round(source.confidence * 100)}% conf
                        </SourceConfidence>
                      </SourceItem>
                    ))}
                  </SourcesBlock>
                )}

                {/* Provenance Receipts */}
                {marginContext.receipts.length > 0 && (
                  <ReceiptsBlock variants={storyRevealVariants}>
                    <SignificanceLabel>Provenance</SignificanceLabel>
                    {marginContext.receipts.map((receipt) => (
                      <ReceiptItem key={receipt.hash}>
                        <ReceiptHash>{receipt.hash}</ReceiptHash>
                        <ReceiptType>{receipt.type}</ReceiptType>
                      </ReceiptItem>
                    ))}
                  </ReceiptsBlock>
                )}

                {/* Action Tray */}
                {selectedStory?.actions && selectedStory.actions.length > 0 && (
                  <ActionTray>
                    {selectedStory.actions.map((action, i) => (
                      <ActionButton
                        key={action}
                        $variant={i === 0 ? 'primary' : 'secondary'}
                        onClick={() => handleAction(action)}
                      >
                        {action}
                      </ActionButton>
                    ))}
                  </ActionTray>
                )}
              </motion.div>
            ) : (
              <EmptyState>
                <EmptyText>Select a story to see its margin</EmptyText>
              </EmptyState>
            )}
          </ContentWrapper>

          {/* Timeline Rail */}
          <TimelineRail>
            <TimelineLine />
            {timeline.map((event, index) => (
              <div
                key={event.id}
                style={{ position: 'relative' }}
                onMouseEnter={() => setHoveredEventId(event.id)}
                onMouseLeave={() => setHoveredEventId(null)}
              >
                <TimelineDot
                  $type={event.type}
                  $isActive={index === 0}
                  onClick={() => handleTimelineClick(event)}
                />
                <AnimatePresence>
                  {hoveredEventId === event.id && (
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
        </FolioPanel>
      )}
    </AnimatePresence>
  );
}

export default RightFolio;
