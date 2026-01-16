/**
 * Sigil Animation System Types
 * Types for the animated sigil rendering system
 */

// ─────────────────────────────────────────────────────────────────────────────
// Core Mode Types
// ─────────────────────────────────────────────────────────────────────────────

export type SigilMode =
  | 'idle'
  | 'routing'
  | 'dispatch'
  | 'speculate'
  | 'voting'
  | 'gating'
  | 'error';

export type SigilName = 'cod3x' | 'baia' | 'musicae';

// ─────────────────────────────────────────────────────────────────────────────
// Style Profiles
// ─────────────────────────────────────────────────────────────────────────────

export type StyleProfileName = 'clockwork' | 'ritual' | 'compute' | 'stealth';

export interface StyleProfile {
  name: StyleProfileName;
  duration: number;       // base cycle duration in ms
  easing: string;         // CSS easing function
  glowIntensity: number;  // 0.0 - 1.0
  sparkDensity: number;   // 0.0 - 1.0
  jitterAmount: number;   // px, max displacement
  scanSpeed: number;      // multiplier for scan arc rotation
}

// ─────────────────────────────────────────────────────────────────────────────
// Frame Packs
// ─────────────────────────────────────────────────────────────────────────────

export interface FramePack {
  sigil: SigilName;
  mode: SigilMode;
  frames: string[];        // 8 SVG strings
  defaultDuration: number; // ms for full cycle
  defaultEasing: string;   // CSS easing
}

export type FramePackKey = `${SigilName}:${SigilMode}`;

// ─────────────────────────────────────────────────────────────────────────────
// Transitions
// ─────────────────────────────────────────────────────────────────────────────

export type TransitionType = 'cut' | 'crossfade' | 'glitch';

export interface TransitionConfig {
  type: TransitionType;
  duration: number;  // ms
}

// ─────────────────────────────────────────────────────────────────────────────
// Telemetry
// ─────────────────────────────────────────────────────────────────────────────

export interface SigilTelemetry {
  activeWorkcells?: number;   // → spark count
  voteProgress?: number;      // 0-1 → scan arc fill
  gateIndex?: number;         // 0-2 → gate bar emphasis
  errorCount?: number;        // → jitter intensity
}

// ─────────────────────────────────────────────────────────────────────────────
// Size Presets
// ─────────────────────────────────────────────────────────────────────────────

export type SigilSizePreset = 'sm' | 'md' | 'lg' | 'xl';

export const SIZE_PRESETS: Record<SigilSizePreset, number> = {
  sm: 24,   // Taskbar, inline status
  md: 48,   // Panel headers, buttons
  lg: 96,   // Cards, section headers
  xl: 192,  // Hero, loading states
};

// ─────────────────────────────────────────────────────────────────────────────
// Component Props
// ─────────────────────────────────────────────────────────────────────────────

export interface SigilAnimatorProps {
  /** Which sigil to render */
  sigil: SigilName;

  /** Current animation mode */
  mode?: SigilMode;

  /** Style profile controlling animation feel */
  profile?: StyleProfileName;

  /** Pause animation */
  paused?: boolean;

  /** Speed multiplier (1.0 = normal) */
  speed?: number;

  /** Size in pixels or preset name */
  size?: number | SigilSizePreset;

  /** Use smooth single-SVG animation instead of frame cycling */
  smooth?: boolean;

  /** Stroke/fill color (default: currentColor) */
  color?: string;

  /** Glow color (default: derived from color) */
  glowColor?: string;

  /** Reduced motion handling */
  reducedMotion?: 'auto' | 'force' | 'ignore';

  /** Accessibility label */
  ariaLabel?: string;

  /** Live telemetry data for animation modulation */
  telemetry?: SigilTelemetry;

  /** Called when mode changes */
  onModeChange?: (mode: SigilMode) => void;

  /** Called when a full animation cycle completes */
  onCycleComplete?: () => void;

  /** Called when a mode transition animation completes */
  onTransitionComplete?: () => void;

  /** Additional CSS class */
  className?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Controller Handle (for imperative control)
// ─────────────────────────────────────────────────────────────────────────────

export interface SigilAnimatorHandle {
  play: () => void;
  pause: () => void;
  setMode: (mode: SigilMode) => void;
  setProfile: (profile: StyleProfileName) => void;
  setSpeed: (speed: number) => void;
  getCurrentFrame: () => number;
}
