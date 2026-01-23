'use client';

import { motion } from 'motion/react';
import styled from 'styled-components';
import {
  SigilGlyph,
  GridGlyph,
  BriefGlyph,
  AtlasGlyph,
  type GlyphProps,
} from '@/components/icons/BackbayGlyphs';

// =============================================================================
// Types
// =============================================================================

export interface SentinelAction {
  id: string;
  label: string;
  icon: React.ComponentType<GlyphProps>;
  onClick?: () => void;
}

export interface SentinelCardActionsProps {
  onAction?: (actionId: string) => void;
  onInteraction?: () => void;
}

// =============================================================================
// Styled Components
// =============================================================================

const ActionsGrid = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const ActionButton = styled(motion.button)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  min-width: 56px;
  background: rgba(212, 168, 75, 0.06);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.12);
    border-color: rgba(212, 168, 75, 0.3);
  }

  &:active {
    background: rgba(212, 168, 75, 0.18);
  }
`;

const ActionLabel = styled.span`
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: rgba(212, 168, 75, 0.7);
  text-transform: uppercase;
`;

// =============================================================================
// Default Actions
// =============================================================================

const defaultActions: SentinelAction[] = [
  { id: 'ask', label: 'Ask', icon: SigilGlyph },
  { id: 'screenshot', label: 'Snap', icon: GridGlyph },
  { id: 'note', label: 'Note', icon: BriefGlyph },
  { id: 'search', label: 'Search', icon: AtlasGlyph },
];

// =============================================================================
// Component
// =============================================================================

export function SentinelCardActions({
  onAction,
  onInteraction,
}: SentinelCardActionsProps) {
  const handleClick = (actionId: string) => {
    onInteraction?.();
    onAction?.(actionId);
  };

  return (
    <ActionsGrid>
      {defaultActions.map((action, index) => {
        const Icon = action.icon;
        return (
          <ActionButton
            key={action.id}
            onClick={() => handleClick(action.id)}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, duration: 0.2 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <Icon size={18} color="rgba(212, 168, 75, 0.85)" />
            <ActionLabel>{action.label}</ActionLabel>
          </ActionButton>
        );
      })}
    </ActionsGrid>
  );
}

export default SentinelCardActions;
