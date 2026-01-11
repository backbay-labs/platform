"use client";

/**
 * PCB Ambient Layer
 *
 * Renders a static gradient background layer.
 * QuantumField shader version is archived - this is a lightweight fallback.
 */

interface PcbAmbientLayerProps {
  /** Disable the layer entirely */
  disabled?: boolean;
  /** Performance level (unused in fallback mode) */
  performance?: "low" | "medium" | "high" | "ultra";
}

export function PcbAmbientLayer({
  disabled = false,
}: PcbAmbientLayerProps) {
  if (disabled) {
    return null;
  }

  // Static gradient fallback matching void/abyss tokens
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        background: `
          radial-gradient(ellipse 120% 80% at 20% 10%, oklch(12% 0.02 260), transparent),
          radial-gradient(ellipse 80% 60% at 80% 90%, oklch(10% 0.02 280), transparent),
          oklch(8% 0.02 260)
        `,
      }}
      aria-hidden="true"
    />
  );
}
