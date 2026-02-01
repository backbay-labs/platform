'use client';

/**
 * TextSigil
 *
 * A text/inscription toggle sigil representing command input.
 * Design: Stylized quill/inscription mark with runic aesthetic.
 * States: active (command line visible), inactive.
 */

import { motion } from 'motion/react';
import React from 'react';
import styled, { css, keyframes } from 'styled-components';

// =============================================================================
// Animation Keyframes
// =============================================================================

const activeGlow = keyframes`
  0%, 100% {
    filter: drop-shadow(0 0 3px rgba(212, 168, 75, 0.5));
  }
  50% {
    filter: drop-shadow(0 0 8px rgba(212, 168, 75, 0.8));
  }
`;

const inscriptionShimmer = keyframes`
  0% {
    stroke-dashoffset: 24;
  }
  100% {
    stroke-dashoffset: 0;
  }
`;

// =============================================================================
// Types
// =============================================================================

export interface TextSigilProps {
  /** Whether the text input is active/visible */
  isActive: boolean;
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
  $isActive: boolean;
  $isClickable: boolean;
}>`
  display: block;
  flex-shrink: 0;
  cursor: ${({ $isClickable }) => ($isClickable ? 'pointer' : 'default')};
  transition: filter 0.3s ease, opacity 0.3s ease;

  ${({ $isActive }) =>
    $isActive &&
    css`
      animation: ${activeGlow} 2.5s ease-in-out infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
        filter: drop-shadow(0 0 5px rgba(212, 168, 75, 0.6));
      }
    `}

  ${({ $isActive }) =>
    !$isActive &&
    css`
      opacity: 0.6;

      &:hover {
        opacity: 1;
      }
    `}
`;

const BorderRing = styled.circle<{ $isActive: boolean }>`
  fill: none;
  stroke: #d4a84b;
  stroke-width: 1;
  transition: stroke-opacity 0.3s ease;
  stroke-opacity: ${({ $isActive }) => ($isActive ? 0.8 : 0.3)};
`;

const QuillBody = styled.path<{ $isActive: boolean }>`
  fill: none;
  stroke: #d4a84b;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke-opacity 0.3s ease;
  stroke-opacity: ${({ $isActive }) => ($isActive ? 1 : 0.6)};
`;

const QuillTip = styled.path<{ $isActive: boolean }>`
  fill: #d4a84b;
  transition: fill-opacity 0.3s ease;
  fill-opacity: ${({ $isActive }) => ($isActive ? 1 : 0.6)};
`;

const InscriptionLine = styled(motion.path)<{ $isActive: boolean }>`
  fill: none;
  stroke: #d4a84b;
  stroke-width: 1;
  stroke-linecap: round;
  stroke-dasharray: 3 2;
  transition: stroke-opacity 0.3s ease;
  stroke-opacity: ${({ $isActive }) => ($isActive ? 0.9 : 0.3)};

  ${({ $isActive }) =>
    $isActive &&
    css`
      animation: ${inscriptionShimmer} 1.5s linear infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

const RunicMark = styled.path<{ $isActive: boolean }>`
  fill: none;
  stroke: #d4a84b;
  stroke-width: 1;
  stroke-linecap: round;
  transition: stroke-opacity 0.3s ease;
  stroke-opacity: ${({ $isActive }) => ($isActive ? 0.7 : 0.25)};
`;

const ActiveDot = styled(motion.circle)`
  fill: #d4a84b;
`;

// =============================================================================
// Component
// =============================================================================

export const TextSigil: React.FC<TextSigilProps> = ({
  isActive,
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
      $isActive={isActive}
      $isClickable={!!onClick}
      onClick={onClick}
      whileHover={onClick ? { scale: 1.1 } : undefined}
      whileTap={onClick ? { scale: 0.95 } : undefined}
      role={onClick ? 'button' : 'img'}
      aria-label={isActive ? 'Text input active' : 'Text input inactive'}
    >
      {/* Outer border ring */}
      <BorderRing cx="24" cy="24" r="21" $isActive={isActive} />

      {/* Inner decorative ring */}
      <circle
        cx="24"
        cy="24"
        r="17"
        fill="none"
        stroke="#d4a84b"
        strokeWidth="0.5"
        strokeDasharray="2 4"
        opacity={isActive ? 0.4 : 0.15}
      />

      {/* Stylized quill / inscription tool */}
      {/* Main quill body - diagonal stroke */}
      <QuillBody
        d="M14 34 L26 22 L30 18"
        $isActive={isActive}
      />

      {/* Quill feather flourishes */}
      <QuillBody
        d="M30 18 Q34 16 36 12"
        $isActive={isActive}
        style={{ strokeWidth: 1 }}
      />
      <QuillBody
        d="M30 18 Q32 14 30 10"
        $isActive={isActive}
        style={{ strokeWidth: 1 }}
      />
      <QuillBody
        d="M30 18 Q36 18 38 14"
        $isActive={isActive}
        style={{ strokeWidth: 1, strokeOpacity: isActive ? 0.7 : 0.4 }}
      />

      {/* Quill nib/tip */}
      <QuillTip
        d="M14 34 L12 36 L14 38 L16 36 Z"
        $isActive={isActive}
      />

      {/* Inscription line being written */}
      <InscriptionLine
        d="M16 38 L32 38"
        $isActive={isActive}
      />

      {/* Runic accent marks */}
      <RunicMark d="M20 32 L22 30" $isActive={isActive} />
      <RunicMark d="M24 28 L26 26" $isActive={isActive} />

      {/* Small decorative dots at cardinal positions */}
      <circle
        cx="24"
        cy="6"
        r="1"
        fill="#d4a84b"
        opacity={isActive ? 0.6 : 0.2}
      />
      <circle
        cx="42"
        cy="24"
        r="1"
        fill="#d4a84b"
        opacity={isActive ? 0.6 : 0.2}
      />
      <circle
        cx="6"
        cy="24"
        r="1"
        fill="#d4a84b"
        opacity={isActive ? 0.6 : 0.2}
      />

      {/* Active state indicator dot */}
      {isActive && (
        <ActiveDot
          cx="38"
          cy="38"
          r="2.5"
          initial={{ scale: 0, opacity: 0 }}
          animate={{
            scale: 1,
            opacity: [0.6, 1, 0.6],
          }}
          transition={{
            scale: { duration: 0.2 },
            opacity: { duration: 1.5, repeat: Infinity, ease: 'easeInOut' },
          }}
        />
      )}
    </SvgContainer>
  );
};

export default TextSigil;
