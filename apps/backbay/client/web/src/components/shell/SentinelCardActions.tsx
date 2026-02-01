'use client';

import { motion } from 'motion/react';
import styled, { keyframes } from 'styled-components';
import {
  AtlasGlyph,
  SigilGlyph,
  CanonGlyph,
  ChatGlyph,
  type GlyphProps,
} from '@/components/icons/BackbayGlyphs';

// =============================================================================
// Types
// =============================================================================

export interface SentinelAction {
  id: string;
  label: string | React.ReactNode;
  icon: React.ComponentType<GlyphProps>;
  processId: string;
}

export interface SentinelCardActionsProps {
  onAction?: (actionId: string, processId: string) => void;
  onInteraction?: () => void;
}

// =============================================================================
// Animations
// =============================================================================

const shimmer = keyframes`
  0% {
    background-position: -100% 0;
  }
  100% {
    background-position: 200% 0;
  }
`;

const glimmer = keyframes`
  0%, 100% {
    opacity: 0.85;
    text-shadow: 0 0 4px rgba(212, 168, 75, 0.3);
  }
  50% {
    opacity: 1;
    text-shadow: 0 0 12px rgba(212, 168, 75, 0.8), 0 0 20px rgba(212, 168, 75, 0.4);
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const ActionsGrid = styled.div`
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  justify-content: center;
  pointer-events: auto;
  position: relative;
  z-index: 5;
`;

const ActionButton = styled(motion.button)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 16px;
  min-width: 68px;
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.25s ease;
  position: relative;
  z-index: 10;
  pointer-events: auto;

  /* Subtle inner glow on hover */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 6px;
    background: radial-gradient(
      ellipse 80% 60% at 50% 100%,
      rgba(212, 168, 75, 0.08) 0%,
      transparent 70%
    );
    opacity: 0;
    transition: opacity 0.25s ease;
    pointer-events: none;
  }

  &:hover {
    &::before {
      opacity: 1;
    }
  }

  &:hover svg {
    filter: drop-shadow(0 0 6px rgba(212, 168, 75, 0.4));
  }

  &:active {
    transform: scale(0.97);
  }
`;

const ActionLabel = styled.span`
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: rgba(212, 168, 75, 0.55);
  text-transform: uppercase;
  transition: color 0.2s ease;

  button:hover & {
    color: rgba(212, 168, 75, 0.85);
  }
`;

const GlimmeringBay = styled.span`
  background: linear-gradient(
    90deg,
    rgba(212, 168, 75, 0.6) 0%,
    rgba(245, 200, 80, 0.95) 25%,
    rgba(212, 168, 75, 0.75) 50%,
    rgba(245, 200, 80, 0.95) 75%,
    rgba(212, 168, 75, 0.6) 100%
  );
  background-size: 200% 100%;
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: ${shimmer} 4s ease-in-out infinite;

  button:hover & {
    animation: ${shimmer} 2.5s ease-in-out infinite, ${glimmer} 1.5s ease-in-out infinite;
  }
`;

const BaytradeLabel = () => (
  <ActionLabel>
    <GlimmeringBay>bay</GlimmeringBay>trade
  </ActionLabel>
);

// =============================================================================
// Default Actions
// =============================================================================

const defaultActions: SentinelAction[] = [
  { id: 'baytrade', label: <BaytradeLabel />, icon: AtlasGlyph, processId: 'atlas' },
  { id: 'baychat', label: 'baychat', icon: ChatGlyph, processId: 'baychat' },
  { id: 'consecrate', label: 'consecrate', icon: SigilGlyph, processId: 'sigilforge' },
  { id: 'canon', label: 'canon', icon: CanonGlyph, processId: 'canon' },
];

// =============================================================================
// Component
// =============================================================================

export function SentinelCardActions({
  onAction,
  onInteraction,
}: SentinelCardActionsProps) {
  const handleClick = (e: React.MouseEvent, actionId: string, processId: string) => {
    e.stopPropagation();
    e.preventDefault();
    onInteraction?.();
    onAction?.(actionId, processId);
  };

  return (
    <ActionsGrid>
      {defaultActions.map((action, index) => {
        const Icon = action.icon;
        return (
          <ActionButton
            key={action.id}
            onClick={(e) => handleClick(e, action.id, action.processId)}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, duration: 0.2 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <Icon size={20} color="rgba(212, 168, 75, 0.85)" />
            {typeof action.label === 'string' ? (
              <ActionLabel>{action.label}</ActionLabel>
            ) : (
              action.label
            )}
          </ActionButton>
        );
      })}
    </ActionsGrid>
  );
}

export default SentinelCardActions;
