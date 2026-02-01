/**
 * Folio Animations
 *
 * Premium, ceremonial motion design.
 * Edge peel, spring snap, foil glint, staggered reveals.
 */

import { keyframes } from 'styled-components';
import type { Variants, Transition } from 'motion/react';

// =============================================================================
// Keyframe Animations (CSS)
// =============================================================================

/** Breathing glow on folio surface */
export const breathingGlow = keyframes`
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

/** Slow scanline sweep across folio */
export const scanline = keyframes`
  0% {
    transform: translateY(-100%);
    opacity: 0;
  }
  5% {
    opacity: 0.12;
  }
  95% {
    opacity: 0.12;
  }
  100% {
    transform: translateY(100%);
    opacity: 0;
  }
`;

/** Urgent indicator pulse */
export const urgentPulse = keyframes`
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(180, 60, 60, 0);
  }
  50% {
    box-shadow: 0 0 4px 2px rgba(180, 60, 60, 0.3);
  }
`;

/** Timeline dot pulse for active items */
export const dotPulse = keyframes`
  0%, 100% {
    transform: scale(1);
    opacity: 0.6;
  }
  50% {
    transform: scale(1.2);
    opacity: 1;
  }
`;

/** Arc dial tick glow */
export const tickGlow = keyframes`
  0%, 100% {
    filter: drop-shadow(0 0 2px rgba(212, 168, 75, 0.3));
  }
  50% {
    filter: drop-shadow(0 0 4px rgba(212, 168, 75, 0.5));
  }
`;

// =============================================================================
// Motion Variants (Framer Motion / Motion)
// =============================================================================

/** Spring physics for snappy interactions */
export const springConfig: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 25,
  mass: 1,
};

/** Gentle spring for larger elements */
export const gentleSpring: Transition = {
  type: 'spring',
  stiffness: 200,
  damping: 30,
  mass: 1.2,
};

/** Left folio edge peel animation */
export const leftFolioPeelVariants: Variants = {
  hidden: {
    x: '-100%',
    opacity: 0,
    rotateY: -15,
    transformOrigin: 'left center',
  },
  visible: {
    x: 0,
    opacity: 1,
    rotateY: 0,
    transition: {
      x: { type: 'spring', stiffness: 280, damping: 28 },
      opacity: { duration: 0.2 },
      rotateY: { type: 'spring', stiffness: 200, damping: 25 },
    },
  },
  exit: {
    x: '-100%',
    opacity: 0,
    rotateY: -10,
    transition: {
      x: { type: 'spring', stiffness: 300, damping: 30 },
      opacity: { duration: 0.15 },
    },
  },
};

/** Right folio edge peel animation */
export const rightFolioPeelVariants: Variants = {
  hidden: {
    x: '100%',
    opacity: 0,
    rotateY: 15,
    transformOrigin: 'right center',
  },
  visible: {
    x: 0,
    opacity: 1,
    rotateY: 0,
    transition: {
      x: { type: 'spring', stiffness: 280, damping: 28 },
      opacity: { duration: 0.2 },
      rotateY: { type: 'spring', stiffness: 200, damping: 25 },
    },
  },
  exit: {
    x: '100%',
    opacity: 0,
    rotateY: 10,
    transition: {
      x: { type: 'spring', stiffness: 300, damping: 30 },
      opacity: { duration: 0.15 },
    },
  },
};

/** Story module reveal (staggered) */
export const storyRevealVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 4,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.25,
      ease: 'easeOut',
    },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: {
      duration: 0.15,
    },
  },
};

/** Container variant for staggered children */
export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.1,
    },
  },
  exit: {
    transition: {
      staggerChildren: 0.03,
      staggerDirection: -1,
    },
  },
};

/** Arc dial section snap animation */
export const arcSnapVariants: Variants = {
  idle: {
    scale: 1,
    opacity: 0.15,
  },
  hover: {
    scale: 1,
    opacity: 0.5,
    transition: { duration: 0.2 },
  },
  dragging: {
    scale: 1.02,
    opacity: 0.8,
    transition: { duration: 0.1 },
  },
  snapping: {
    scale: 1,
    opacity: 0.6,
    transition: springConfig,
  },
};

/** Headline strip peek animation */
export const headlineStripVariants: Variants = {
  hidden: {
    y: '-100%',
    opacity: 0,
  },
  peek: {
    y: 0,
    opacity: 1,
    transition: {
      type: 'spring',
      stiffness: 300,
      damping: 30,
    },
  },
  exit: {
    y: '-100%',
    opacity: 0,
    transition: {
      duration: 0.2,
    },
  },
};

/** Tooltip/popover animation */
export const tooltipVariants: Variants = {
  hidden: {
    opacity: 0,
    scale: 0.95,
    y: 4,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.15,
      ease: 'easeOut',
    },
  },
  exit: {
    opacity: 0,
    scale: 0.95,
    transition: {
      duration: 0.1,
    },
  },
};

/** Detail expand animation */
export const expandVariants: Variants = {
  collapsed: {
    height: 0,
    opacity: 0,
  },
  expanded: {
    height: 'auto',
    opacity: 1,
    transition: {
      height: { type: 'spring', stiffness: 400, damping: 40 },
      opacity: { duration: 0.2, delay: 0.05 },
    },
  },
  exit: {
    height: 0,
    opacity: 0,
    transition: {
      height: { duration: 0.15 },
      opacity: { duration: 0.1 },
    },
  },
};

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Calculate foil glint gradient position based on cursor
 */
export function calculateGlintPosition(
  cursorX: number,
  cursorY: number,
  elementRect: DOMRect
): { x: number; y: number; angle: number } {
  const relX = (cursorX - elementRect.left) / elementRect.width;
  const relY = (cursorY - elementRect.top) / elementRect.height;
  const angle = Math.atan2(relY - 0.5, relX - 0.5) * (180 / Math.PI);

  return {
    x: relX * 100,
    y: relY * 100,
    angle: angle + 90,
  };
}

/**
 * Get CSS for foil glint effect
 */
export function getGlintGradient(x: number, y: number, angle: number): string {
  return `
    linear-gradient(
      ${angle}deg,
      transparent 0%,
      rgba(212, 168, 75, 0.03) ${Math.max(0, x - 20)}%,
      rgba(212, 168, 75, 0.08) ${x}%,
      rgba(212, 168, 75, 0.03) ${Math.min(100, x + 20)}%,
      transparent 100%
    )
  `;
}

/**
 * Spring interpolation for arc dial snapping
 */
export function snapToSection(
  currentPosition: number,
  sectionCount: number
): { position: number; sectionIndex: number } {
  const step = 1 / (sectionCount - 1);
  const sectionIndex = Math.round(currentPosition / step);
  const clampedIndex = Math.max(0, Math.min(sectionIndex, sectionCount - 1));

  return {
    position: clampedIndex * step,
    sectionIndex: clampedIndex,
  };
}

/**
 * Stagger delay calculator for lists
 */
export function getStaggerDelay(index: number, baseDelay = 0.05): number {
  return index * baseDelay;
}
