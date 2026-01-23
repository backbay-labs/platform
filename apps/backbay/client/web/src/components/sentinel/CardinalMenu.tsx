'use client';

import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useState, useMemo } from 'react';
import styled from 'styled-components';

import { Cardinal, DocketItem, useSentinelStore } from '@/state/sentinelStore';
import { useProcessStore } from '@/state/processStore';

import { CardinalItem } from './CardinalItem';
import { RadialSubmenu } from './RadialSubmenu';
import { VerticalSubmenu } from './VerticalSubmenu';

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const ARC_RADIUS = 120; // Distance from center for items in the 180° arc
const ARC_START_ANGLE = 180; // Start angle in degrees (left side)
const ARC_END_ANGLE = 0; // End angle in degrees (right side)

/**
 * Calculate the position for an item in the 180-degree top arc.
 * Items are distributed evenly from left (180°) to right (0°).
 */
function calculateArcPosition(
  index: number,
  total: number
): { x: number; y: number } {
  // Single item: place at top center
  if (total === 1) {
    return { x: 0, y: -ARC_RADIUS };
  }

  // Distribute evenly across the 180° arc
  const angleDegrees =
    ARC_START_ANGLE - (ARC_START_ANGLE - ARC_END_ANGLE) * (index / (total - 1));
  const angleRadians = (angleDegrees * Math.PI) / 180;

  return {
    x: Math.cos(angleRadians) * ARC_RADIUS,
    y: -Math.abs(Math.sin(angleRadians)) * ARC_RADIUS, // Always negative (top half)
  };
}

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const MenuContainer = styled(motion.div)`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 9600;
  pointer-events: none;
  will-change: opacity;
`;

const ItemWrapper = styled(motion.div)`
  position: absolute;
  pointer-events: auto;
  will-change: transform, opacity;
`;

const EditLink = styled(motion.button)`
  position: absolute;
  top: 32px;
  left: 50%;
  transform: translateX(-50%);
  background: transparent;
  border: none;
  color: rgba(212, 168, 75, 0.5);
  font-family: 'Cormorant Garamond', serif;
  font-size: 13px;
  letter-spacing: 0.1em;
  cursor: pointer;
  padding: 4px 8px;
  transition: color 0.2s ease;
  pointer-events: auto;

  &:hover {
    color: rgba(212, 168, 75, 1);
  }

  &:focus {
    outline: none;
    color: rgba(212, 168, 75, 0.8);
  }
`;

// -----------------------------------------------------------------------------
// Animation Variants
// -----------------------------------------------------------------------------

const containerVariants = {
  hidden: {
    opacity: 0,
  },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.1,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.04,
      staggerDirection: -1,
    },
  },
};

const itemVariants = {
  hidden: {
    opacity: 0,
    scale: 0.6,
  },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 300,
      damping: 24,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.6,
    transition: {
      duration: 0.15,
    },
  },
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

// Map docket IDs to process IDs
const PROCESS_MAP: Record<string, string> = {
  console: 'cathedral',
  lens: 'graphlens',
  vault: 'vault',
};

export interface CardinalMenuProps {
  /** Dynamic items to display in the 180-degree arc. Falls back to docket if not provided. */
  items?: DocketItem[];
  /** Callback when user clicks the "edit" link */
  onEdit?: () => void;
}

export const CardinalMenu: React.FC<CardinalMenuProps> = ({ items, onEdit }) => {
  const phase = useSentinelStore((s) => s.phase);
  const docket = useSentinelStore((s) => s.docket);
  const dismiss = useSentinelStore((s) => s.dismiss);
  const enterAvatarMode = useSentinelStore((s) => s.enterAvatarMode);
  const expandedCardinal = useSentinelStore((s) => s.expandedCardinal);
  const expandCardinal = useSentinelStore((s) => s.expandCardinal);
  const openProcess = useProcessStore((s) => s.open);

  // Local state for radial hover (for vertical submenu)
  const [hoveredRadialId, setHoveredRadialId] = useState<string | null>(null);
  const [hoveredRadialItem, setHoveredRadialItem] = useState<DocketItem | null>(null);
  const [radialItemPosition, setRadialItemPosition] = useState<{ x: number; y: number } | null>(null);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  const isVisible = phase === 'open';

  // Use provided items or fall back to docket items with position
  const arcItems = items || docket.filter((item) => item.position !== undefined);

  // Memoize arc positions to avoid recalculating trigonometry on every render
  const arcPositions = useMemo(
    () => arcItems.map((_, index) => calculateArcPosition(index, arcItems.length)),
    [arcItems.length]
  );

  // Get expanded item (by index for dynamic items, or by cardinal for legacy)
  const expandedItem = expandedIndex !== null
    ? arcItems[expandedIndex]
    : expandedCardinal
      ? arcItems.find((item) => item.position === expandedCardinal)
      : null;

  const handleItemClick = useCallback(
    (item: DocketItem, index: number) => {
      // If item has children, toggle expansion
      if (item.children && item.children.length > 0) {
        if (expandedIndex === index) {
          setExpandedIndex(null); // Collapse
          expandCardinal(null);
        } else {
          setExpandedIndex(index); // Expand (collapses others)
          if (item.position) {
            expandCardinal(item.position);
          }
        }
        return;
      }

      // Leaf action
      if (item.id === 'avatar') {
        enterAvatarMode();
      } else {
        const processId = PROCESS_MAP[item.id];
        if (processId) {
          openProcess(processId, {});
        }
        dismiss();
      }
    },
    [expandedIndex, expandCardinal, enterAvatarMode, openProcess, dismiss]
  );

  const handleRadialItemClick = useCallback(
    (radialItem: DocketItem) => {
      // If item has children, we show vertical submenu on hover
      // On click, just execute action if leaf
      if (!radialItem.children || radialItem.children.length === 0) {
        if (radialItem.action) {
          radialItem.action();
        }
        dismiss();
      }
    },
    [dismiss]
  );

  const handleRadialItemHover = useCallback(
    (itemId: string | null) => {
      setHoveredRadialId(itemId);
      if (itemId && expandedItem?.children) {
        const item = expandedItem.children.find((c) => c.id === itemId);
        setHoveredRadialItem(item || null);
        // Use memoized arc position
        if (item && expandedIndex !== null) {
          const arcOffset = arcPositions[expandedIndex];
          setRadialItemPosition({
            x: window.innerWidth / 2 + arcOffset.x,
            y: window.innerHeight / 2 + arcOffset.y,
          });
        }
      } else {
        setHoveredRadialItem(null);
        setRadialItemPosition(null);
      }
    },
    [expandedItem, expandedIndex, arcPositions]
  );

  const handleVerticalItemClick = useCallback(
    (verticalItem: DocketItem) => {
      if (verticalItem.action) {
        verticalItem.action();
      }
      dismiss();
    },
    [dismiss]
  );

  return (
    <AnimatePresence>
      {isVisible && (
        <MenuContainer
          key="cardinal-menu"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          {arcItems.map((item, index) => {
            const offset = arcPositions[index];
            const isExpanded =
              expandedIndex === index ||
              (item.position && expandedCardinal === item.position);

            return (
              <ItemWrapper
                key={item.id}
                variants={itemVariants}
                style={{
                  left: offset.x,
                  top: offset.y,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <CardinalItem
                  icon={item.icon}
                  label={item.label}
                  position={item.position || 'N'}
                  onClick={() => handleItemClick(item, index)}
                />

                {/* Radial submenu for expanded item */}
                {isExpanded && item.children && item.children.length > 0 && (
                  <RadialSubmenu
                    items={item.children}
                    centerOffset={{ x: 0, y: 0 }}
                    onItemClick={handleRadialItemClick}
                    onItemHover={handleRadialItemHover}
                    hoveredItemId={hoveredRadialId}
                  />
                )}
              </ItemWrapper>
            );
          })}

          {/* Edit link below arc center */}
          {onEdit && (
            <EditLink
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ delay: 0.3, duration: 0.2 }}
              onClick={(e) => {
                e.preventDefault();
                onEdit();
              }}
            >
              edit
            </EditLink>
          )}

          {/* Vertical submenu for hovered radial item */}
          {hoveredRadialItem?.children && hoveredRadialItem.children.length > 0 && radialItemPosition && (
            <VerticalSubmenu
              items={hoveredRadialItem.children}
              anchorPosition={radialItemPosition}
              onItemClick={handleVerticalItemClick}
            />
          )}
        </MenuContainer>
      )}
    </AnimatePresence>
  );
};
