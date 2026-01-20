'use client';

import { AnimatePresence, motion, Variants } from 'motion/react';
import React from 'react';
import styled from 'styled-components';

import { AppGlyph } from '@/components/icons/AppGlyph';
import type { AppIconName } from '@/types/iconography';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface SubmenuItem {
  id: string;
  icon: string;
  label: string;
  action?: () => void;
  children?: Array<{ id: string; icon: string; label: string; action?: () => void }>;
}

interface RadialSubmenuProps {
  items: SubmenuItem[];
  centerOffset: { x: number; y: number };
  onItemClick: (item: SubmenuItem) => void;
  onItemHover: (itemId: string | null) => void;
  hoveredItemId: string | null;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const ORBIT_RADIUS = 70;
const ITEM_SIZE = 44;
const MAX_ITEMS = 8;

/**
 * Determine the arc range based on the parent cardinal direction.
 * Returns [startAngle, endAngle] in degrees.
 */
function getArcRangeFromOffset(offset: { x: number; y: number }): [number, number] {
  const { x, y } = offset;

  // North: parent is above center (y < 0)
  if (y < 0 && Math.abs(x) < Math.abs(y)) {
    return [-90, 90]; // left to right arc
  }
  // East: parent is to the right (x > 0)
  if (x > 0 && Math.abs(x) >= Math.abs(y)) {
    return [0, 180]; // top to bottom arc
  }
  // South: parent is below center (y > 0)
  if (y > 0 && Math.abs(x) < Math.abs(y)) {
    return [90, 270]; // right to left arc
  }
  // West: parent is to the left (x < 0)
  if (x < 0 && Math.abs(x) >= Math.abs(y)) {
    return [180, 360]; // bottom to top arc
  }

  // Default to North arc
  return [-90, 90];
}

/**
 * Calculate position for item at index i out of n items across the arc.
 */
function calculateItemPosition(
  index: number,
  total: number,
  arcRange: [number, number]
): { x: number; y: number } {
  const [startAngle, endAngle] = arcRange;

  // Distribute items evenly across the arc
  const angle = total === 1
    ? (startAngle + endAngle) / 2
    : startAngle + (endAngle - startAngle) * (index / (total - 1));

  const radians = (angle * Math.PI) / 180;

  return {
    x: Math.cos(radians) * ORBIT_RADIUS,
    y: Math.sin(radians) * ORBIT_RADIUS,
  };
}

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const SubmenuContainer = styled(motion.div)`
  position: absolute;
  pointer-events: none;
`;

const ItemWrapper = styled(motion.div)`
  position: absolute;
  pointer-events: auto;
`;

const SubmenuButton = styled(motion.button)`
  width: ${ITEM_SIZE}px;
  height: ${ITEM_SIZE}px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(212, 168, 75, 0.3);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  outline: none;
  transition:
    background 0.2s ease,
    border-color 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.1);
    border-color: rgba(212, 168, 75, 0.7);
  }
`;

const Label = styled(motion.span)`
  position: absolute;
  bottom: -20px;
  left: 50%;
  transform: translateX(-50%);
  font-family: var(--font-mono);
  font-size: 8px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgba(212, 168, 75, 0.9);
  white-space: nowrap;
  pointer-events: none;
`;

// -----------------------------------------------------------------------------
// Animation Variants
// -----------------------------------------------------------------------------

const containerVariants: Variants = {
  hidden: {
    opacity: 0,
  },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.03,
      staggerDirection: -1,
    },
  },
};

const itemVariants: Variants = {
  hidden: {
    opacity: 0,
    scale: 0.5,
  },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 400,
      damping: 25,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.5,
    transition: {
      duration: 0.12,
    },
  },
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const RadialSubmenu: React.FC<RadialSubmenuProps> = ({
  items,
  centerOffset,
  onItemClick,
  onItemHover,
  hoveredItemId,
}) => {
  const displayItems = items.slice(0, MAX_ITEMS);
  const arcRange = getArcRangeFromOffset(centerOffset);

  return (
    <AnimatePresence>
      <SubmenuContainer
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        style={{
          left: centerOffset.x,
          top: centerOffset.y,
        }}
      >
        {displayItems.map((item, index) => {
          const position = calculateItemPosition(index, displayItems.length, arcRange);
          const isHovered = hoveredItemId === item.id;

          return (
            <ItemWrapper
              key={item.id}
              variants={itemVariants}
              style={{
                left: position.x,
                top: position.y,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <SubmenuButton
                whileHover={{ scale: 1.1 }}
                onClick={() => onItemClick(item)}
                onMouseEnter={() => onItemHover(item.id)}
                onMouseLeave={() => onItemHover(null)}
              >
                <AppGlyph
                  name={item.icon as AppIconName}
                  size={18}
                  color="rgba(212, 168, 75, 1)"
                />
                <Label
                  initial={{ opacity: 0 }}
                  animate={{ opacity: isHovered ? 1 : 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {item.label}
                </Label>
              </SubmenuButton>
            </ItemWrapper>
          );
        })}
      </SubmenuContainer>
    </AnimatePresence>
  );
};
