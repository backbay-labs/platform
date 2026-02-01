'use client';

/**
 * SentinelTheater - Immersive full-screen agent chat experience
 *
 * Transforms the Angel Sentinel from a cardinal menu system to a unified
 * conversation space where emotion, Epoch mood, and dialogue merge.
 *
 * Layers:
 * 0. Epoch-driven background gradient (CSS)
 * 1. EpochParticles atmosphere (Three.js)
 * 2. Enlarged GlyphObject as agent core (Three.js)
 * 3. 3D conversation text (Three.js)
 * 4. UI overlay - chips, controls (HTML)
 */

import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';

import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import { useSentinelStore } from '@/state/sentinelStore';

import { MicSigil } from './sigils/MicSigil';
import { TextSigil } from './sigils/TextSigil';
import { TheaterAtmosphere } from './TheaterAtmosphere';
import { TheaterChips } from './TheaterChips';
import { TheaterConversation } from './TheaterConversation';
import { useTheaterTransition } from './useTheaterTransition';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const TheaterContainer = styled(motion.div)<{ $backdropBlur: number }>`
  position: fixed;
  inset: 0;
  z-index: 9800;
  overflow: hidden;
  background: linear-gradient(
    180deg,
    rgba(8, 6, 12, 0.98) 0%,
    rgba(15, 10, 25, 0.95) 50%,
    rgba(8, 6, 12, 0.98) 100%
  );
  backdrop-filter: blur(${({ $backdropBlur }) => $backdropBlur}px);
  will-change: opacity, backdrop-filter;
`;

const EpochGradient = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 50% 40%,
    var(--epoch-glow, rgba(123, 44, 191, 0.15)) 0%,
    transparent 60%
  );
  opacity: 0.6;
  pointer-events: none;
`;

const CanvasContainer = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
`;

const ControlsOverlay = styled(motion.div)`
  position: absolute;
  bottom: 120px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 24px;
  pointer-events: auto;
  z-index: 10;
`;

const CloseButton = styled(motion.button)`
  position: absolute;
  top: 24px;
  right: 24px;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(212, 168, 75, 0.3);
  color: rgba(212, 168, 75, 0.8);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  transition: all 0.2s ease;
  pointer-events: auto;
  z-index: 10;

  &:hover {
    background: rgba(0, 0, 0, 0.6);
    border-color: rgba(212, 168, 75, 0.6);
    color: rgba(212, 168, 75, 1);
  }

  &:focus {
    outline: none;
    box-shadow: 0 0 0 2px rgba(212, 168, 75, 0.4);
  }
`;

const TextInputContainer = styled(motion.div)`
  position: absolute;
  bottom: 180px;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 500px;
  padding: 0 24px;
  pointer-events: auto;
  z-index: 10;
`;

const TextInputWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 24px;
  padding: 12px 20px;
`;

const Prompt = styled.span`
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 16px;
  color: rgba(212, 168, 75, 0.7);
`;

const TextInput = styled.input`
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 16px;
  color: rgba(212, 168, 75, 0.95);
  caret-color: rgba(212, 168, 75, 0.95);

  &::placeholder {
    color: rgba(212, 168, 75, 0.3);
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
      duration: 0.4,
      ease: 'easeOut' as const,
      staggerChildren: 0.1,
      delayChildren: 0.2,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.3,
      ease: 'easeIn' as const,
    },
  },
};

const controlsVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      delay: 0.4,
      duration: 0.3,
      ease: 'easeOut' as const,
    },
  },
  exit: {
    opacity: 0,
    y: 20,
    transition: { duration: 0.2 },
  },
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SentinelTheater: React.FC = () => {
  const phase = useSentinelStore((s) => s.phase);
  const theaterMessages = useSentinelStore((s) => s.theaterMessages);
  const pendingMessage = useSentinelStore((s) => s.pendingMessage);
  const suggestedActions = useSentinelStore((s) => s.suggestedActions);
  const conversationState = useSentinelStore((s) => s.conversationState);
  const isTextInputEnabled = useSentinelStore((s) => s.isTextInputEnabled);
  const isMuted = useSentinelStore((s) => s.isMuted);
  const toggleTextInput = useSentinelStore((s) => s.toggleTextInput);
  const toggleMute = useSentinelStore((s) => s.toggleMute);
  const setPhase = useSentinelStore((s) => s.setPhase);
  const collapseTheater = useSentinelStore((s) => s.collapseTheater);
  const addTheaterMessage = useSentinelStore((s) => s.addTheaterMessage);

  const [inputValue, setInputValue] = useState('');
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Theater transition animation
  const {
    scale,
    backdropOpacity,
    backdropBlur,
    layerRevealProgress,
    collapse,
  } = useTheaterTransition({
    onExpansionComplete: () => setPhase('theater'),
    onCollapseComplete: () => setPhase('dismissing'),
  });

  // Theater shows for all non-docked, non-avatar phases
  const isVisible = phase !== 'docked' && phase !== 'avatar' && phase !== 'open';
  const isInteractive = phase === 'theater';
  const isSummoning = phase === 'summoning';
  const isListening = conversationState === 'listening';

  // Computed glyph scale based on theater expansion
  const glyphScale = useMemo(() => {
    // Scale from 0.85 (orb size) to 3.5 (theater size)
    return 0.85 + scale * 2.65;
  }, [scale]);

  // Focus input when text input is enabled
  useEffect(() => {
    if (isTextInputEnabled && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isTextInputEnabled]);

  // Note: Escape key handling is done in useTheaterTransition hook
  // to support both theater and theater_expanding phases

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!inputValue.trim()) return;

      // Add user message
      addTheaterMessage({
        role: 'user',
        content: inputValue.trim(),
      });

      setInputValue('');

      // TODO: Send to agent for processing
      // For now, add a placeholder response
      setTimeout(() => {
        addTheaterMessage({
          role: 'assistant',
          content: 'I hear you. What would you like to explore?',
        });
      }, 1000);
    },
    [inputValue, addTheaterMessage]
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        toggleTextInput();
      }
    },
    [toggleTextInput]
  );

  const handleActionExecuted = useCallback(() => {
    collapse();
  }, [collapse]);

  const handleCloseClick = useCallback(() => {
    collapse();
  }, [collapse]);

  if (!isVisible) return null;

  return (
    <AnimatePresence>
      <TheaterContainer
        key="sentinel-theater"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        $backdropBlur={backdropBlur}
        style={{ opacity: backdropOpacity }}
      >
        {/* Layer 0: Epoch gradient background */}
        <EpochGradient />

        {/* Layers 1-3: Three.js Canvas */}
        <CanvasContainer>
          <Canvas
            camera={{ position: [0, 0, 8], fov: 60 }}
            gl={{ alpha: true, antialias: true }}
            style={{ width: '100%', height: '100%' }}
          >
            <ambientLight intensity={0.3} />
            <directionalLight position={[2, 3, 4]} intensity={0.6} />
            <pointLight position={[0, 0, 3]} intensity={0.4} color="#d4a84b" />

            {/* Layer 1: Atmosphere particles */}
            {layerRevealProgress > 0.2 && (
              <TheaterAtmosphere
                opacity={Math.min(1, (layerRevealProgress - 0.2) * 1.25)}
              />
            )}

            {/* Layer 2: Enlarged GlyphObject */}
            <GlyphObject
              variant="sentinel"
              scale={glyphScale}
              enableParticles={true}
              position={[0, 0.5, 0]}
            />

            {/* Layer 3: 3D conversation text */}
            {layerRevealProgress > 0.5 && (
              <TheaterConversation
                messages={theaterMessages}
                pendingMessage={pendingMessage}
              />
            )}
          </Canvas>
        </CanvasContainer>

        {/* Layer 4: UI Overlay */}
        <AnimatePresence>
          {isInteractive && (
            <>
              {/* Close button */}
              <CloseButton
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ delay: 0.3, duration: 0.2 }}
                onClick={handleCloseClick}
                aria-label="Close theater"
              >
                ×
              </CloseButton>

              {/* Text input (when enabled) */}
              <AnimatePresence>
                {isTextInputEnabled && (
                  <TextInputContainer
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    transition={{ duration: 0.2 }}
                  >
                    <form onSubmit={handleSubmit}>
                      <TextInputWrapper>
                        <Prompt>&gt;</Prompt>
                        <TextInput
                          ref={inputRef}
                          type="text"
                          value={inputValue}
                          onChange={(e) => setInputValue(e.target.value)}
                          onKeyDown={handleInputKeyDown}
                          placeholder=""
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </TextInputWrapper>
                    </form>
                  </TextInputContainer>
                )}
              </AnimatePresence>

              {/* Suggested action chips */}
              {suggestedActions.length > 0 && (
                <TheaterChips
                  actions={suggestedActions}
                  onActionExecuted={handleActionExecuted}
                />
              )}

              {/* Control sigils */}
              <ControlsOverlay
                variants={controlsVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <MicSigil
                  isListening={isListening}
                  isMuted={isMuted}
                  onClick={toggleMute}
                  size={40}
                />
                <TextSigil
                  isActive={isTextInputEnabled}
                  onClick={toggleTextInput}
                  size={40}
                />
              </ControlsOverlay>
            </>
          )}
        </AnimatePresence>
      </TheaterContainer>
    </AnimatePresence>
  );
};
