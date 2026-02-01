'use client';

/**
 * Story Module - Individual story card
 *
 * Carved plaque aesthetic with type badge, title, dek, byline.
 * Click to select (triggers margin) or expand inline.
 */

import React, { useCallback, useState, useRef } from 'react';
import styled, { css } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import type { Story, StoryType, StoryAction } from './types';
import { storyRevealVariants, expandVariants, urgentPulse } from './animations';
import { useFolio } from './FolioContext';

// =============================================================================
// Props
// =============================================================================

interface StoryModuleProps {
  story: Story;
  index: number;
  isSelected?: boolean;
}

// =============================================================================
// Styled Components
// =============================================================================

const ModuleCard = styled(motion.article)<{ $isSelected: boolean; $isUrgent?: boolean }>`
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
  border: 1px solid ${({ $isSelected }) =>
    $isSelected ? 'rgba(212, 168, 75, 0.35)' : 'rgba(180, 140, 60, 0.12)'};

  box-shadow: ${({ $isSelected }) =>
    $isSelected
      ? `inset 0 1px 0 rgba(255, 255, 255, 0.04),
         0 4px 16px rgba(0, 0, 0, 0.4),
         0 0 0 1px rgba(212, 168, 75, 0.15)`
      : `inset 0 1px 0 rgba(255, 255, 255, 0.02),
         0 2px 8px rgba(0, 0, 0, 0.3)`};

  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(212, 168, 75, 0.25);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.03),
      0 4px 16px rgba(0, 0, 0, 0.4);
  }

  /* Urgent pulse indicator */
  ${({ $isUrgent }) =>
    $isUrgent &&
    css`
      &::before {
        content: '';
        position: absolute;
        top: 10px;
        right: 10px;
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
  gap: 10px;
  margin-bottom: 8px;
`;

const TypeBadge = styled.span<{ $type: StoryType }>`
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

const Title = styled.h3`
  font-family: 'Cormorant Garamond', serif;
  font-size: 14px;
  font-weight: 500;
  font-variant: small-caps;
  letter-spacing: 0.08em;
  margin: 0;
  flex: 1;
  color: rgba(212, 168, 75, 0.75);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.8);
  line-height: 1.3;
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
  flex-shrink: 0;
`;

const Dek = styled.p`
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.6;
  letter-spacing: 0.01em;
  margin: 0;
  color: rgba(200, 190, 175, 0.55);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.6);
  max-width: 52ch;
`;

const Body = styled(motion.div)`
  font-family: 'Cormorant Garamond', serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.7;
  letter-spacing: 0.01em;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(212, 168, 75, 0.06);
  color: rgba(200, 190, 175, 0.45);
  max-width: 52ch;
  overflow: hidden;
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  padding-top: 8px;
`;

const Byline = styled.span`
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

const ConfidenceIndicator = styled.span<{ $confidence: number }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  font-weight: 400;
  letter-spacing: 0.05em;
  color: ${({ $confidence }) =>
    $confidence >= 0.8 ? 'rgba(120, 180, 120, 0.6)' :
    $confidence >= 0.6 ? 'rgba(212, 168, 75, 0.6)' :
    'rgba(180, 100, 100, 0.6)'};
`;

const ActionRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 4px 10px;
  border-radius: 1px;
  border: 1px solid ${({ $primary }) =>
    $primary ? 'rgba(212, 168, 75, 0.3)' : 'rgba(212, 168, 75, 0.15)'};
  background: ${({ $primary }) =>
    $primary ? 'rgba(212, 168, 75, 0.08)' : 'rgba(212, 168, 75, 0.03)'};
  color: ${({ $primary }) =>
    $primary ? 'rgba(212, 168, 75, 0.75)' : 'rgba(212, 168, 75, 0.5)'};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.12);
    border-color: rgba(212, 168, 75, 0.35);
    color: rgba(212, 168, 75, 0.85);
  }
`;

// =============================================================================
// Component
// =============================================================================

export function StoryModule({ story, index, isSelected: _isSelected = false }: StoryModuleProps) {
  const { selectStory, selectedStoryId } = useFolio();
  const [expanded, setExpanded] = useState(false);
  const cardRef = useRef<HTMLElement>(null);

  const handleClick = useCallback(() => {
    // Select story (triggers margin to open)
    selectStory(story.id);
  }, [story.id, selectStory]);

  const handleExpandToggle = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  }, []);

  const handleAction = useCallback((action: StoryAction, e: React.MouseEvent) => {
    e.stopPropagation();
    console.log('[Folio] Action:', action, 'on story:', story.id);
  }, [story.id]);

  const isCurrentlySelected = selectedStoryId === story.id;

  return (
    <ModuleCard
      ref={cardRef}
      $isSelected={isCurrentlySelected}
      $isUrgent={story.isUrgent}
      onClick={handleClick}
      variants={storyRevealVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      layout
      custom={index}
      style={{ transitionDelay: `${index * 50}ms` }}
    >
      <ModuleHeader>
        <TypeBadge $type={story.type}>{story.type}</TypeBadge>
        <Title>
          {story.title}
          {story.isNew && <NewBadge>NEW</NewBadge>}
        </Title>
      </ModuleHeader>

      <Dek>{story.dek}</Dek>

      <AnimatePresence>
        {expanded && story.body && (
          <Body
            variants={expandVariants}
            initial="collapsed"
            animate="expanded"
            exit="exit"
          >
            {story.body}
          </Body>
        )}
      </AnimatePresence>

      <Footer>
        <Byline>{story.byline}</Byline>
        <ConfidenceIndicator $confidence={story.confidence}>
          {Math.round(story.confidence * 100)}% conf
        </ConfidenceIndicator>
      </Footer>

      {story.actions.length > 0 && (
        <ActionRow>
          {story.actions.map((action, i) => (
            <ActionButton
              key={action}
              $primary={i === 0}
              onClick={(e) => handleAction(action, e)}
            >
              {action}
            </ActionButton>
          ))}
          {story.body && (
            <ActionButton onClick={handleExpandToggle}>
              {expanded ? 'LESS' : 'MORE'}
            </ActionButton>
          )}
        </ActionRow>
      )}
    </ModuleCard>
  );
}

export default StoryModule;
