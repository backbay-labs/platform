'use client';

import type { JSX } from 'react';
import styled, { keyframes, css } from 'styled-components';

// =============================================================================
// Animation Keyframes
// =============================================================================

const rosetteRotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const dotPulse = keyframes`
  0%, 100% { opacity: 0.35; }
  50% { opacity: 0.65; }
`;

const dotFlash = keyframes`
  0% { opacity: 0.65; }
  50% { opacity: 1; }
  100% { opacity: 0.65; }
`;

// =============================================================================
// Styled Components
// =============================================================================

const SvgContainer = styled.svg<{ $animate: boolean }>`
  display: block;
  flex-shrink: 0;
`;

const RosetteCore = styled.g<{ $animate: boolean }>`
  transform-origin: 50px 50px;

  ${({ $animate }) =>
    $animate &&
    css`
      animation: ${rosetteRotate} 240s linear infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

const SessionDot = styled.circle<{ $animate: boolean; $status: OperatorStatus }>`
  ${({ $animate, $status, theme }) => {
    // Status-based color
    const color =
      $status === 'ALERT'
        ? '#b84040'
        : $status === 'DEGRADED'
          ? theme.colors.goldDim
          : 'currentColor';

    return css`
      fill: ${color};

      ${$animate &&
      css`
        animation: ${dotPulse} 12s ease-in-out infinite;

        @media (prefers-reduced-motion: reduce) {
          animation: none;
          opacity: 0.6;
        }
      `}
    `;
  }}
`;

// =============================================================================
// Types
// =============================================================================

export type OperatorStatus = 'NOMINAL' | 'DEGRADED' | 'ALERT';

export interface OperatorSigilProps {
  /** Clearance level (3, 4, 5) - controls number of ticks */
  level?: number;
  /** System status - affects dot color */
  status?: OperatorStatus;
  /** Enable animations */
  animate?: boolean;
  /** Size in pixels */
  size?: number;
  /** Additional className */
  className?: string;
}

// =============================================================================
// Clearance Ticks Generator
// =============================================================================

function getClearanceTicks(level: number): JSX.Element[] {
  // Tick positions on the top arc (max 5 ticks for level V)
  const tickPositions = [
    { x1: 36, y1: 18, x2: 38, y2: 14 },
    { x1: 44, y1: 14, x2: 46, y2: 10 },
    { x1: 54, y1: 10, x2: 56, y2: 14 },
    { x1: 62, y1: 14, x2: 64, y2: 18 },
    { x1: 50, y1: 6, x2: 50, y2: 2 }, // 5th tick (center top)
  ];

  const count = Math.min(Math.max(level, 0), 5);
  return tickPositions.slice(0, count).map((pos, i) => (
    <path key={i} d={`M${pos.x1} ${pos.y1} L${pos.x2} ${pos.y2}`} />
  ));
}

// =============================================================================
// Component
// =============================================================================

export function OperatorSigil({
  level = 4,
  status = 'NOMINAL',
  animate = true,
  size = 64,
  className,
}: OperatorSigilProps) {
  return (
    <SvgContainer
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-label="Operator Sigil"
      width={size}
      height={size}
      className={className}
      $animate={animate}
    >
      <defs>
        <path id="op-petal" d="M50 28 C56 34 56 44 50 50 C44 44 44 34 50 28 Z" />
      </defs>

      {/* Outer ring */}
      <circle
        cx="50"
        cy="50"
        r="38"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.9"
      />

      {/* Inner ring */}
      <circle
        cx="50"
        cy="50"
        r="26"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.35"
      />

      {/* Cardinal ticks */}
      <g
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.55"
        strokeLinecap="square"
      >
        <path d="M50 8v6" />
        <path d="M50 86v6" />
        <path d="M8 50h6" />
        <path d="M86 50h6" />
      </g>

      {/* Clearance ticks (dynamic based on level) */}
      <g
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.65"
        strokeLinecap="round"
      >
        {getClearanceTicks(level)}
      </g>

      {/* Rosette core (animated rotation) */}
      <RosetteCore $animate={animate} stroke="currentColor" strokeWidth="2" opacity="0.22">
        <use href="#op-petal" />
        <use href="#op-petal" transform="rotate(45 50 50)" />
        <use href="#op-petal" transform="rotate(90 50 50)" />
        <use href="#op-petal" transform="rotate(135 50 50)" />
        <use href="#op-petal" transform="rotate(180 50 50)" />
        <use href="#op-petal" transform="rotate(225 50 50)" />
        <use href="#op-petal" transform="rotate(270 50 50)" />
        <use href="#op-petal" transform="rotate(315 50 50)" />
      </RosetteCore>

      {/* Core circle */}
      <circle
        cx="50"
        cy="50"
        r="6"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.18"
      />

      {/* Session indicator dot (animated pulse) */}
      <SessionDot
        cx="74"
        cy="72"
        r="2.2"
        $animate={animate}
        $status={status}
      />
    </SvgContainer>
  );
}
