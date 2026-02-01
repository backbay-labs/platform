import React from "react";

interface SigilProps {
  size?: number;
  className?: string;
}

/**
 * Shield Sigil - Aegis Security Route
 * Archetype: "Guardian Shield"
 * Classic shield shape with inner lock/keyhole motif
 */
export function Shield({ size = 24, className }: SigilProps) {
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
      {/* Shield outline */}
      <path
        d="M12 3 L4 6 L4 11 C4 15.97 7.31 20.49 12 22 C16.69 20.49 20 15.97 20 11 L20 6 L12 3 Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Inner keyhole circle */}
      <circle
        cx="12"
        cy="10"
        r="2.5"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
      />

      {/* Keyhole stem */}
      <path
        d="M12 12.5 L12 15.5 L10.5 17 L13.5 17 L12 15.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export default Shield;
