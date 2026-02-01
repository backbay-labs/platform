'use client';

/**
 * MicSigil
 *
 * A listening/resonance sigil icon with concentric arcs representing sound waves.
 * States: listening (pulses subtly), muted (dimmed).
 */

import { motion } from 'motion/react';
import React from 'react';
import styled, { css, keyframes } from 'styled-components';

// =============================================================================
// Animation Keyframes
// =============================================================================

const resonancePulse = keyframes`
  0%, 100% {
    opacity: 0.7;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.03);
  }
`;

const arcPulse = keyframes`
  0%, 100% {
    opacity: 0.5;
  }
  33% {
    opacity: 0.9;
  }
  66% {
    opacity: 0.6;
  }
`;

const glowPulse = keyframes`
  0%, 100% {
    filter: drop-shadow(0 0 2px rgba(212, 168, 75, 0.4));
  }
  50% {
    filter: drop-shadow(0 0 6px rgba(212, 168, 75, 0.7));
  }
`;

// =============================================================================
// Types
// =============================================================================

export interface MicSigilProps {
  /** Whether the microphone is actively listening */
  isListening: boolean;
  /** Whether the microphone is muted */
  isMuted: boolean;
  /** Size of the sigil in pixels */
  size?: number;
  /** Click handler */
  onClick?: () => void;
  /** Additional className */
  className?: string;
}

// =============================================================================
// Styled Components
// =============================================================================

const SvgContainer = styled(motion.svg)<{
  $isListening: boolean;
  $isMuted: boolean;
  $isClickable: boolean;
}>`
  display: block;
  flex-shrink: 0;
  cursor: ${({ $isClickable }) => ($isClickable ? 'pointer' : 'default')};
  transition: filter 0.3s ease, opacity 0.3s ease;

  ${({ $isMuted }) =>
    $isMuted &&
    css`
      opacity: 0.35;
      filter: grayscale(0.5);
    `}

  ${({ $isListening, $isMuted }) =>
    $isListening &&
    !$isMuted &&
    css`
      animation: ${glowPulse} 2s ease-in-out infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
        filter: drop-shadow(0 0 4px rgba(212, 168, 75, 0.5));
      }
    `}
`;

const CenterDot = styled.circle<{ $isListening: boolean; $isMuted: boolean }>`
  fill: #d4a84b;
  transition: fill 0.3s ease;

  ${({ $isListening, $isMuted }) =>
    $isListening &&
    !$isMuted &&
    css`
      animation: ${resonancePulse} 1.5s ease-in-out infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

const ResonanceArc = styled.path<{
  $isListening: boolean;
  $isMuted: boolean;
  $delay: number;
}>`
  fill: none;
  stroke: #d4a84b;
  stroke-linecap: round;
  transition: opacity 0.3s ease;

  ${({ $isListening, $isMuted, $delay }) =>
    $isListening &&
    !$isMuted &&
    css`
      animation: ${arcPulse} 1.8s ease-in-out infinite;
      animation-delay: ${$delay}ms;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
        opacity: 0.7;
      }
    `}

  ${({ $isMuted }) =>
    $isMuted &&
    css`
      opacity: 0.25;
    `}
`;

const MuteSlash = styled(motion.line)`
  stroke: #d4a84b;
  stroke-width: 2;
  stroke-linecap: round;
`;

// =============================================================================
// Component
// =============================================================================

export const MicSigil: React.FC<MicSigilProps> = ({
  isListening,
  isMuted,
  size = 32,
  onClick,
  className,
}) => {
  return (
    <SvgContainer
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      className={className}
      $isListening={isListening}
      $isMuted={isMuted}
      $isClickable={!!onClick}
      onClick={onClick}
      whileHover={onClick ? { scale: 1.1 } : undefined}
      whileTap={onClick ? { scale: 0.95 } : undefined}
      role={onClick ? 'button' : 'img'}
      aria-label={
        isMuted
          ? 'Microphone muted'
          : isListening
            ? 'Microphone listening'
            : 'Microphone inactive'
      }
    >
      {/* Center resonance point */}
      <CenterDot
        cx="24"
        cy="24"
        r="4"
        $isListening={isListening}
        $isMuted={isMuted}
      />

      {/* Inner ring */}
      <circle
        cx="24"
        cy="24"
        r="8"
        fill="none"
        stroke="#d4a84b"
        strokeWidth="1.5"
        opacity={isMuted ? 0.2 : 0.5}
      />

      {/* Resonance arcs - concentric sound waves */}
      <ResonanceArc
        d="M12 24 A12 12 0 0 1 24 12"
        strokeWidth="1.5"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={0}
        style={{ opacity: isMuted ? 0.2 : undefined }}
      />
      <ResonanceArc
        d="M24 12 A12 12 0 0 1 36 24"
        strokeWidth="1.5"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={150}
        style={{ opacity: isMuted ? 0.2 : undefined }}
      />
      <ResonanceArc
        d="M36 24 A12 12 0 0 1 24 36"
        strokeWidth="1.5"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={300}
        style={{ opacity: isMuted ? 0.2 : undefined }}
      />
      <ResonanceArc
        d="M24 36 A12 12 0 0 1 12 24"
        strokeWidth="1.5"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={450}
        style={{ opacity: isMuted ? 0.2 : undefined }}
      />

      {/* Outer resonance arcs */}
      <ResonanceArc
        d="M6 24 A18 18 0 0 1 24 6"
        strokeWidth="1"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={100}
        style={{ opacity: isMuted ? 0.15 : 0.4 }}
      />
      <ResonanceArc
        d="M24 6 A18 18 0 0 1 42 24"
        strokeWidth="1"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={250}
        style={{ opacity: isMuted ? 0.15 : 0.4 }}
      />
      <ResonanceArc
        d="M42 24 A18 18 0 0 1 24 42"
        strokeWidth="1"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={400}
        style={{ opacity: isMuted ? 0.15 : 0.4 }}
      />
      <ResonanceArc
        d="M24 42 A18 18 0 0 1 6 24"
        strokeWidth="1"
        $isListening={isListening}
        $isMuted={isMuted}
        $delay={550}
        style={{ opacity: isMuted ? 0.15 : 0.4 }}
      />

      {/* Mute indicator slash */}
      {isMuted && (
        <MuteSlash
          x1="10"
          y1="38"
          x2="38"
          y2="10"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.8 }}
          transition={{ duration: 0.2 }}
        />
      )}
    </SvgContainer>
  );
};

export default MicSigil;
