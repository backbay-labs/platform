/**
 * Theme Definitions
 *
 * Desktop app theme system with industrial dark base and modes.
 */

// =============================================================================
// Types
// =============================================================================

export type ThemeId = "industrial" | "nebula" | "solarpunk";
export type ThemeMode = "default" | "calm" | "focus";

export interface ThemeColors {
  // Backgrounds
  void: string;
  abyss: string;
  obsidian: string;
  slate: string;

  // Text
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;

  // Accents
  accentPrimary: string;
  accentGlow: string;
  accentSubtle: string;

  // Signals
  signalActive: string;
  signalSuccess: string;
  signalWarning: string;
  signalError: string;
  signalInfo: string;
}

export interface ThemeMotion {
  fast: string;
  normal: string;
  slow: string;
  springDamping: number;
  springStiffness: number;
}

export interface ThemeAmbient {
  particleType: "stars" | "motes" | "circuits";
  particleColors: string[];
  particleDensity: number;
  particleSpeed: number;
  ripplePrimary: string;
  rippleSecondary: string;
  glowIntensity: number;
}

export interface Theme {
  id: ThemeId;
  name: string;
  colors: ThemeColors;
  motion: ThemeMotion;
  ambient: ThemeAmbient;
}

// =============================================================================
// Theme Definitions
// =============================================================================

export const industrialTheme: Theme = {
  id: "industrial",
  name: "Industrial Dark",
  colors: {
    void: "oklch(8% 0 0)",
    abyss: "oklch(13% 0 0)",
    obsidian: "oklch(18% 0 0)",
    slate: "oklch(40% 0 0)",
    textPrimary: "oklch(93% 0 0)",
    textSecondary: "oklch(72% 0 0)",
    textTertiary: "oklch(58% 0 0)",
    accentPrimary: "oklch(78% 0.12 65)", // Warm gold
    accentGlow: "oklch(85% 0.15 65)",
    accentSubtle: "oklch(78% 0.06 65)",
    signalActive: "oklch(75% 0.18 160)", // Cyan
    signalSuccess: "oklch(72% 0.16 145)", // Teal
    signalWarning: "oklch(78% 0.16 85)", // Amber
    signalError: "oklch(65% 0.22 25)", // Coral
    signalInfo: "oklch(70% 0.14 250)", // Blue
  },
  motion: {
    fast: "100ms",
    normal: "200ms",
    slow: "300ms",
    springDamping: 25,
    springStiffness: 300,
  },
  ambient: {
    particleType: "circuits",
    particleColors: ["oklch(78% 0.12 65)", "oklch(75% 0.18 160)", "oklch(70% 0.14 250)"],
    particleDensity: 0.4,
    particleSpeed: 0.2,
    ripplePrimary: "oklch(78% 0.12 65 / 0.04)",
    rippleSecondary: "oklch(75% 0.18 160 / 0.025)",
    glowIntensity: 0.6,
  },
};

export const nebulaTheme: Theme = {
  id: "nebula",
  name: "Nebula",
  colors: {
    void: "oklch(6% 0.02 260)",
    abyss: "oklch(10% 0.02 260)",
    obsidian: "oklch(15% 0.02 260)",
    slate: "oklch(38% 0.02 260)",
    textPrimary: "oklch(95% 0 0)",
    textSecondary: "oklch(75% 0.02 260)",
    textTertiary: "oklch(55% 0.02 260)",
    accentPrimary: "oklch(80% 0.18 195)", // Cyan
    accentGlow: "oklch(85% 0.22 195)",
    accentSubtle: "oklch(70% 0.08 195)",
    signalActive: "oklch(80% 0.18 195)",
    signalSuccess: "oklch(75% 0.18 160)",
    signalWarning: "oklch(80% 0.18 85)",
    signalError: "oklch(70% 0.24 15)",
    signalInfo: "oklch(75% 0.16 280)",
  },
  motion: {
    fast: "150ms",
    normal: "250ms",
    slow: "400ms",
    springDamping: 22,
    springStiffness: 280,
  },
  ambient: {
    particleType: "stars",
    particleColors: ["oklch(80% 0.18 195)", "oklch(70% 0.24 330)", "oklch(75% 0.16 280)", "oklch(75% 0.18 160)"],
    particleDensity: 0.6,
    particleSpeed: 0.3,
    ripplePrimary: "oklch(80% 0.18 195 / 0.04)",
    rippleSecondary: "oklch(70% 0.24 330 / 0.025)",
    glowIntensity: 0.8,
  },
};

export const solarpunkTheme: Theme = {
  id: "solarpunk",
  name: "Solarpunk",
  colors: {
    void: "oklch(8% 0.01 80)",
    abyss: "oklch(12% 0.01 80)",
    obsidian: "oklch(17% 0.01 80)",
    slate: "oklch(42% 0.02 80)",
    textPrimary: "oklch(94% 0.01 80)",
    textSecondary: "oklch(70% 0.02 80)",
    textTertiary: "oklch(55% 0.02 80)",
    accentPrimary: "oklch(80% 0.16 75)", // Gold/sun
    accentGlow: "oklch(85% 0.18 75)",
    accentSubtle: "oklch(70% 0.08 75)",
    signalActive: "oklch(80% 0.16 75)",
    signalSuccess: "oklch(75% 0.18 145)", // Leaf green
    signalWarning: "oklch(78% 0.18 60)",
    signalError: "oklch(68% 0.22 25)",
    signalInfo: "oklch(72% 0.12 200)",
  },
  motion: {
    fast: "180ms",
    normal: "280ms",
    slow: "450ms",
    springDamping: 28,
    springStiffness: 240,
  },
  ambient: {
    particleType: "motes",
    particleColors: ["oklch(80% 0.16 75)", "oklch(75% 0.18 145)", "oklch(70% 0.12 200)"],
    particleDensity: 0.4,
    particleSpeed: 0.15,
    ripplePrimary: "oklch(80% 0.16 75 / 0.035)",
    rippleSecondary: "oklch(75% 0.18 145 / 0.025)",
    glowIntensity: 0.5,
  },
};

// =============================================================================
// Theme Registry
// =============================================================================

export const themes: Record<ThemeId, Theme> = {
  industrial: industrialTheme,
  nebula: nebulaTheme,
  solarpunk: solarpunkTheme,
};

export function getTheme(id: ThemeId): Theme {
  return themes[id] || industrialTheme;
}

// =============================================================================
// Mode Modifiers
// =============================================================================

export interface ModeModifiers {
  reducedMotion: boolean;
  reducedSaturation: number; // 0-1
  reducedGlow: number; // 0-1
  disableParticles: boolean;
  disableRipples: boolean;
}

export const modeModifiers: Record<ThemeMode, ModeModifiers> = {
  default: {
    reducedMotion: false,
    reducedSaturation: 1,
    reducedGlow: 1,
    disableParticles: false,
    disableRipples: false,
  },
  calm: {
    reducedMotion: true,
    reducedSaturation: 0.7,
    reducedGlow: 0.4,
    disableParticles: true,
    disableRipples: true,
  },
  focus: {
    reducedMotion: false,
    reducedSaturation: 0.85,
    reducedGlow: 0.6,
    disableParticles: false,
    disableRipples: false,
  },
};

export function getModeModifiers(mode: ThemeMode): ModeModifiers {
  return modeModifiers[mode];
}
