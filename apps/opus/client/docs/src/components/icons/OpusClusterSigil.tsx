'use client';

import type { CSSProperties } from 'react';

interface OpusClusterSigilProps {
  size?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Opus Cluster Sigil - The healthcare cluster icon
 * A stylized caduceus/medical cross fusion with clinical precision
 */
export function OpusClusterSigil({
  size = 18,
  color = 'currentColor',
  className,
  style,
}: OpusClusterSigilProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        width: size,
        height: size,
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
        ...style,
      }}
      focusable="false"
      aria-label="Opus"
    >
      {/* Central vertical axis */}
      <line x1="12" y1="3" x2="12" y2="21" />

      {/* Horizontal bar (medical cross) */}
      <line x1="7" y1="9" x2="17" y2="9" />

      {/* Serpent-inspired curves - left */}
      <path d="M8 6c-2 1.5-2 4 0 5.5" />
      <path d="M8 11.5c-2 1.5-2 4 0 5.5" />

      {/* Serpent-inspired curves - right */}
      <path d="M16 6c2 1.5 2 4 0 5.5" />
      <path d="M16 11.5c2 1.5 2 4 0 5.5" />

      {/* Top finial */}
      <circle cx="12" cy="3" r="1" fill={color} stroke="none" />

      {/* Bottom anchor */}
      <path d="M10 21h4" />
    </svg>
  );
}
