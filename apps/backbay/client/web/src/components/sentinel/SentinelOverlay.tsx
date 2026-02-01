'use client';

import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect } from 'react';
import styled from 'styled-components';

import { useSentinelStore } from '@/state/sentinelStore';

import { AvatarMode } from './AvatarMode';
import { SentinelTheater } from './SentinelTheater';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Backdrop = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  background: rgba(0, 0, 0, 0.3);
  pointer-events: auto;
  will-change: opacity;
  contain: strict;
`;

const OverlayContainer = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  pointer-events: none;
  will-change: opacity;
  contain: layout style;

  & > * {
    pointer-events: auto;
  }
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SentinelOverlay: React.FC = () => {
  const phase = useSentinelStore((s) => s.phase);
  const setCurrentCaption = useSentinelStore((s) => s.setCurrentCaption);

  const isVisible = phase !== 'docked';
  const isAvatarMode = phase === 'avatar';

  // Trigger ambient greeting when theater opens
  useEffect(() => {
    if (phase === 'theater') {
      const timer = setTimeout(() => {
        const greetings = [
          'What can I help you with?',
          'Ready when you are.',
          'How can I assist?',
        ];
        const greeting = greetings[Math.floor(Math.random() * greetings.length)];
        setCurrentCaption(greeting);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [phase, setCurrentCaption]);

  return (
    <AnimatePresence>
      {isVisible && (
        <>
          {isAvatarMode ? (
            <>
              <Backdrop
                key="avatar-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
              />
              <OverlayContainer
                key="avatar-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <AvatarMode />
              </OverlayContainer>
            </>
          ) : (
            <SentinelTheater />
          )}
        </>
      )}
    </AnimatePresence>
  );
};
