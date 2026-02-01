'use client';

/**
 * ModeIcons - SVG icons for BAIA mode selection
 * Used with RuneToggle for Generate, Draw, Hybrid, and Upload modes.
 */

import type { SVGProps } from 'react';

// Common SVG props for consistency
type IconProps = SVGProps<SVGSVGElement>;

/**
 * GenerateIcon - Sun/star with radiating lines
 * Represents AI-powered sigil generation
 */
export const GenerateIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    {/* Central sun */}
    <circle cx="12" cy="12" r="4" />
    {/* Cardinal rays */}
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    {/* Diagonal rays */}
    <path d="M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
  </svg>
);

/**
 * DrawIcon - Stylus/pen
 * Represents manual drawing mode
 */
export const DrawIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    {/* Pen body and tip */}
    <path d="M4 20l1.5-4.5L17.5 3.5l3 3L8.5 18.5 4 20z" />
    {/* Pen grip line */}
    <path d="M15 5.5l3 3" />
  </svg>
);

/**
 * HybridIcon - Overlapping shapes
 * Represents combination of drawing + generation
 */
export const HybridIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    {/* Two overlapping circles representing synthesis */}
    <circle cx="9" cy="9" r="6" />
    <circle cx="15" cy="15" r="6" />
  </svg>
);

/**
 * UploadIcon - Arrow entering portal
 * Represents file upload mode
 */
export const UploadIcon = (props: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    {/* Upward arrow */}
    <path d="M12 16V4M12 4l-4 4M12 4l4 4" />
    {/* Portal/container base */}
    <path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4" />
  </svg>
);
