import React from "react";

interface SigilProps {
  size?: number;
  className?: string;
}

/**
 * Syndicate Sigil - Marketplace Route
 * Archetype: "Exchange Network"
 * Diamond shape with internal lattice pattern,
 * representing value exchange and interconnected creators
 */
export function Syndicate({ size = 24, className }: SigilProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer diamond */}
      <polygon
        points="12,3 21,12 12,21 3,12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Inner diamond (smaller) */}
      <polygon
        points="12,7 17,12 12,17 7,12"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Cross connections - lattice pattern */}
      <line
        x1="12"
        y1="3"
        x2="12"
        y2="7"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <line
        x1="21"
        y1="12"
        x2="17"
        y2="12"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <line
        x1="12"
        y1="21"
        x2="12"
        y2="17"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <line
        x1="3"
        y1="12"
        x2="7"
        y2="12"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Central node */}
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

export default Syndicate;
