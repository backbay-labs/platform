'use client';

/**
 * CardinalMenu
 *
 * The main menu that appears around the Sentinel orb with items
 * positioned at cardinal directions (N, E, S, W).
 */

import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useState } from 'react';
import styled from 'styled-components';

import type { Cardinal, DocketItem } from './types';
import { useSentinelStore } from './sentinelStore';
import { useSentinelDependencies } from './SentinelProvider';
import { CardinalItem } from './CardinalItem';
import { RadialSubmenu } from './RadialSubmenu';
import { VerticalSubmenu } from './VerticalSubmenu';

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const CARDINAL_DISTANCE = 120;

const CARDINAL_OFFSETS: Record<Cardinal, { x: number; y: number }> = {
  N: { x: 0, y: -CARDINAL_DISTANCE },
  E: { x: CARDINAL_DISTANCE, y: 0 },
  S: { x: 0, y: CARDINAL_DISTANCE },
  W: { x: -CARDINAL_DISTANCE, y: 0 },
};

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const MenuContainer = styled(motion.div)`
  position: fixed;
  width: 0;
  height: 0;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 9600;
  pointer-events: none;
`;

const ItemWrapper = styled(motion.div)`
  position: absolute;
  pointer-events: auto;
  transform-origin: center;
`;

const ItemPositioner = styled.div`
  transform: translate(-50%, -50%);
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

export const CardinalMenu: React.FC = () => {
  const phase = useSentinelStore((s) => s.phase);
  const docket = useSentinelStore((s) => s.docket);
  const dismiss = useSentinelStore((s) => s.dismiss);
  const enterAvatarMode = useSentinelStore((s) => s.enterAvatarMode);
  const expandedCardinal = useSentinelStore((s) => s.expandedCardinal);
  const expandCardinal = useSentinelStore((s) => s.expandCardinal);
  const orbPosition = useSentinelStore((s) => s.orbPosition);

  const { onOpenProcess, processMap } = useSentinelDependencies();

  // Local state for radial hover (for vertical submenu)
  const [hoveredRadialId, setHoveredRadialId] = useState<string | null>(null);
  const [hoveredRadialItem, setHoveredRadialItem] = useState<DocketItem | null>(null);
  const [radialItemPosition, setRadialItemPosition] = useState<{ x: number; y: number } | null>(null);

  const isVisible = phase === 'open';

  // Filter docket items that have a cardinal position
  const cardinalItems = docket.filter(
    (item) => item.position !== undefined
  );

  // Get expanded cardinal item (if any)
  const expandedItem = expandedCardinal
    ? cardinalItems.find((item) => item.position === expandedCardinal)
    : null;

  const handleCardinalClick = useCallback(
    (item: DocketItem) => {
      // If item has children, toggle expansion
      if (item.children && item.children.length > 0) {
        if (expandedCardinal === item.position) {
          expandCardinal(null); // Collapse
        } else {
          expandCardinal(item.position!); // Expand (collapses others)
        }
        return;
      }

      // Leaf action
      if (item.id === 'avatar') {
        enterAvatarMode();
      } else {
        const processId = processMap?.[item.id];
        if (processId && onOpenProcess) {
          onOpenProcess(processId, {});
        }
        dismiss();
      }
    },
    [expandedCardinal, expandCardinal, enterAvatarMode, onOpenProcess, processMap, dismiss]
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
        // Calculate position based on orb center + cardinal offset
        // This is simplified; in practice, you'd need the actual DOM position
        if (item) {
          const cardinalOffset = CARDINAL_OFFSETS[expandedItem.position!];
          setRadialItemPosition({
            x: orbPosition.x + cardinalOffset.x,
            y: orbPosition.y + cardinalOffset.y,
          });
        }
      } else {
        setHoveredRadialItem(null);
        setRadialItemPosition(null);
      }
    },
    [expandedItem, orbPosition]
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
          style={{ left: orbPosition.x, top: orbPosition.y }}
        >
          {cardinalItems.map((item) => {
            const offset = CARDINAL_OFFSETS[item.position!];
            const isExpanded = expandedCardinal === item.position;

            return (
              <ItemWrapper
                key={item.id}
                variants={itemVariants}
                style={{
                  left: offset.x,
                  top: offset.y,
                }}
              >
                <ItemPositioner>
                  <CardinalItem
                    icon={item.icon}
                    label={item.label}
                    position={item.position!}
                    onClick={() => handleCardinalClick(item)}
                  />

                  {/* Radial submenu for expanded cardinal */}
                  {isExpanded && item.children && item.children.length > 0 && (
                    <RadialSubmenu
                      items={item.children}
                      centerOffset={{ x: 0, y: 0 }}
                      onItemClick={handleRadialItemClick}
                      onItemHover={handleRadialItemHover}
                      hoveredItemId={hoveredRadialId}
                    />
                  )}
                </ItemPositioner>
              </ItemWrapper>
            );
          })}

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

export default CardinalMenu;
