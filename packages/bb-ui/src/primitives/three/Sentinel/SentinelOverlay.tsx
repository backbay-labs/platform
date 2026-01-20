'use client';

/**
 * SentinelOverlay
 *
 * The main overlay container for the Sentinel orb and menu system.
 * Handles backdrop, escape key dismissal, and rendering sub-components.
 */

import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useCallback } from 'react';
import styled from 'styled-components';

import { useSentinelStore } from './sentinelStore';
import { AvatarMode } from './AvatarMode';
import { CardinalMenu } from './CardinalMenu';
import { SentinelOrb } from './SentinelOrb';
import { SentinelTether } from './SentinelTether';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Backdrop = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  background: rgba(0, 0, 0, 0.3);
  pointer-events: auto;
`;

const OverlayContainer = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  pointer-events: none;

  & > * {
    pointer-events: auto;
  }
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SentinelOverlay: React.FC = () => {
  const phase = useSentinelStore((s) => s.phase);
  const dismiss = useSentinelStore((s) => s.dismiss);

  const isVisible = phase !== 'docked';
  const isAvatarMode = phase === 'avatar';
  const canDismiss = phase === 'open' || phase === 'avatar';

  // Handle escape key to dismiss
  const handleEscapeKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canDismiss) {
        dismiss();
      }
    },
    [canDismiss, dismiss]
  );

  useEffect(() => {
    if (isVisible && typeof window !== 'undefined') {
      window.addEventListener('keydown', handleEscapeKey);
      return () => window.removeEventListener('keydown', handleEscapeKey);
    }
  }, [isVisible, handleEscapeKey]);


  // Handle click outside (on backdrop) to dismiss
  const handleBackdropClick = useCallback(() => {
    if (canDismiss) {
      dismiss();
    }
  }, [canDismiss, dismiss]);

  return (
    <AnimatePresence>
      {isVisible && (
        <>
          <Backdrop
            key="sentinel-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            onClick={handleBackdropClick}
          />
          <OverlayContainer
            key="sentinel-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {isAvatarMode ? (
              <AvatarMode />
            ) : (
              <>
                <SentinelTether />
                <SentinelOrb />
                <CardinalMenu />
              </>
            )}
          </OverlayContainer>
        </>
      )}
    </AnimatePresence>
  );
};

export default SentinelOverlay;
