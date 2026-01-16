'use client';

import type { CSSProperties } from 'react';

interface BackbayIconProps {
  /** Icon size in pixels or CSS unit */
  size?: number | string;
  /** Icon color - defaults to currentColor (inherits from parent) */
  color?: string;
  /** Additional CSS class */
  className?: string;
  /** Additional inline styles */
  style?: CSSProperties;
}

/**
 * Backbay Industries rosette icon.
 * Uses currentColor by default, so it inherits the text color from its parent.
 * Pass a `color` prop to override.
 */
export function BackbayIcon({
  size = '1em',
  color,
  className,
  style,
}: BackbayIconProps) {
  const sizeValue = typeof size === 'number' ? `${size}px` : size;

  return (
    <svg
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-label="Backbay Rosette"
      className={className}
      style={{
        width: sizeValue,
        height: sizeValue,
        color: color,
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
        ...style,
      }}
    >
      <defs>
        <path id="bb-petal" d="M50 28 C56 34 56 44 50 50 C44 44 44 34 50 28 Z" />
      </defs>

      {/* Outer ring */}
      <circle cx="50" cy="50" r="38" stroke="currentColor" strokeWidth="2" />

      {/* Inner ring */}
      <circle cx="50" cy="50" r="24" stroke="currentColor" strokeWidth="2" opacity="0.45" />

      {/* Petals (same shape rotated 8x) */}
      <g stroke="currentColor" strokeWidth="2" opacity="0.28">
        <use href="#bb-petal" />
        <use href="#bb-petal" transform="rotate(45 50 50)" />
        <use href="#bb-petal" transform="rotate(90 50 50)" />
        <use href="#bb-petal" transform="rotate(135 50 50)" />
        <use href="#bb-petal" transform="rotate(180 50 50)" />
        <use href="#bb-petal" transform="rotate(225 50 50)" />
        <use href="#bb-petal" transform="rotate(270 50 50)" />
        <use href="#bb-petal" transform="rotate(315 50 50)" />
      </g>

      {/* Core */}
      <circle cx="50" cy="50" r="6" stroke="currentColor" strokeWidth="2" opacity="0.22" />
    </svg>
  );
}
