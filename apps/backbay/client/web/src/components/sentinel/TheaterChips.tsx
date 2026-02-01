'use client';

import { motion, AnimatePresence } from 'motion/react';
import React from 'react';
import styled from 'styled-components';

import type { ActionChip } from '@/state/sentinelStore';

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

interface TheaterChipsProps {
  actions: ActionChip[];
  onActionExecuted?: () => void;
}

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const ChipsContainer = styled(motion.div)`
  position: fixed;
  bottom: 48px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  z-index: 1000;
  pointer-events: auto;
`;

const Chip = styled(motion.button)`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 20px;
  cursor: pointer;
  outline: none;
  font-family: 'Cormorant Garamond', serif;
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: rgba(212, 168, 75, 0.95);
  white-space: nowrap;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.12);
    border-color: rgba(212, 168, 75, 0.6);
    box-shadow: 0 0 16px rgba(212, 168, 75, 0.25);
  }

  &:active {
    transform: scale(0.97);
  }
`;

const ChipIcon = styled.span`
  font-size: 14px;
  opacity: 0.9;
`;

// -----------------------------------------------------------------------------
// Animation Variants
// -----------------------------------------------------------------------------

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
    },
  },
  exit: {
    transition: {
      staggerChildren: 0.04,
      staggerDirection: -1,
    },
  },
};

const chipVariants = {
  hidden: {
    opacity: 0,
    scale: 0.8,
    y: 20,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: 'spring' as const,
      stiffness: 400,
      damping: 25,
      mass: 0.8,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.8,
    y: 10,
    transition: {
      type: 'spring' as const,
      stiffness: 500,
      damping: 30,
    },
  },
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const TheaterChips: React.FC<TheaterChipsProps> = ({
  actions,
  onActionExecuted,
}) => {
  const handleChipClick = (chip: ActionChip) => {
    chip.action();
    onActionExecuted?.();
  };

  if (actions.length === 0) {
    return null;
  }

  return (
    <AnimatePresence mode="wait">
      <ChipsContainer
        key="theater-chips"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
      >
        {actions.map((chip) => (
          <Chip
            key={chip.id}
            variants={chipVariants}
            onClick={() => handleChipClick(chip)}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {chip.icon && <ChipIcon>{chip.icon}</ChipIcon>}
            {chip.label}
          </Chip>
        ))}
      </ChipsContainer>
    </AnimatePresence>
  );
};

export default TheaterChips;
