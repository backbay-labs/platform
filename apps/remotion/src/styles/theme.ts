/**
 * Theme constants for Run Film rendering
 * Matches the swarm component visual style
 */

export const COLORS = {
  // Base palette (Backbay: black glass / charcoal)
  background: "#111114",
  surface: "#1a1918",
  surfaceAlt: "#222120",
  border: "rgba(255, 255, 255, 0.08)",
  borderSubtle: "rgba(255, 255, 255, 0.04)",
  text: "#f0ebe3",
  textMuted: "#8a8278",
  textSubtle: "#5a5650",

  // Accent colors (Backbay gold + crimson)
  accent: "#c9a84c", // Backbay gold
  accentGlow: "rgba(201, 168, 76, 0.4)",

  // Status colors
  success: "#34d399",
  successGlow: "rgba(52, 211, 153, 0.4)",
  warning: "#fbbf24",
  warningGlow: "rgba(251, 191, 36, 0.4)",
  error: "#f87171",
  errorGlow: "rgba(248, 113, 113, 0.4)",
  info: "#60a5fa",
  infoGlow: "rgba(96, 165, 250, 0.4)",

  // Work category colors
  llm: "#a78bfa", // purple
  tools: "#22d3ee", // cyan
  external: "#fb923c", // orange
  gates: "#4ade80", // green

  // Toolchain colors
  claude: "#a78bfa",
  codex: "#2dd4bf",
  opencode: "#fb923c",
  crush: "#f472b6",
  unknown: "#6b7280",

  // Episode kind colors
  cycle: "#8b5cf6",
  dispatch: "#22d3ee",
  speculation: "#f59e0b",
  verification: "#10b981",
} as const;

export const FONTS = {
  mono: "'JetBrains Mono', 'SF Mono', 'Consolas', monospace",
  sans: "'Inter', 'SF Pro Display', system-ui, sans-serif",
} as const;

export const GRADIENTS = {
  // Background gradients
  darkRadial: `radial-gradient(ellipse 80% 80% at 50% -20%, rgba(201, 168, 76, 0.12), transparent)`,
  darkVignette: `radial-gradient(ellipse at center, transparent 0%, ${COLORS.background} 100%)`,
  surfaceGlow: `linear-gradient(135deg, rgba(255,255,255,0.03) 0%, transparent 50%)`,

  // Accent gradients
  accentBeam: `linear-gradient(90deg, transparent, ${COLORS.accent}, transparent)`,
  successBeam: `linear-gradient(90deg, transparent, ${COLORS.success}, transparent)`,
  errorBeam: `linear-gradient(90deg, transparent, ${COLORS.error}, transparent)`,
} as const;

export const SHADOWS = {
  glow: (color: string) => `0 0 20px ${color}`,
  soft: "0 4px 24px rgba(0, 0, 0, 0.4)",
  card: "0 8px 32px rgba(0, 0, 0, 0.5)",
} as const;

// Animation timing constants (in frames at 30fps)
export const TIMING = {
  fadeIn: 15, // 0.5s
  fadeOut: 15,
  stagger: 3, // 0.1s between items
  spring: 20, // 0.67s for spring animations
  pulse: 30, // 1s for pulse cycle
} as const;

// Cinema palette colors for NPC.tv compositions
export const CINEMA_COLORS = {
  news: {
    bg: "#1a0a0a",
    fg: "#ffffff",
    accent1: "#dc2626",
    accent2: "#fbbf24",
    surface: "#2a1010",
  },
  neon: {
    bg: "#000000",
    fg: "#e0e0ff",
    accent1: "#a855f7",
    accent2: "#06b6d4",
    surface: "#0a0a1a",
  },
  corporate: {
    bg: "#f8fafc",
    fg: "#0f172a",
    accent1: "#2563eb",
    accent2: "#0ea5e9",
    surface: "#ffffff",
  },
  cinematic: {
    bg: "#1c1410",
    fg: "#f5e6d3",
    accent1: "#d97706",
    accent2: "#92400e",
    surface: "#2a1f18",
  },
  retro: {
    bg: "#2d2418",
    fg: "#e8d5b7",
    accent1: "#c2410c",
    accent2: "#a16207",
    surface: "#3d3020",
  },
  backbay: {
    bg: "#111114",
    fg: "#f0ebe3",
    accent1: "#c9a84c",
    accent2: "#8b1a1a",
    surface: "#1a1918",
  },
} as const;

// Cinema timing constants (in frames at 30fps)
export const CINEMA_TIMING = {
  newsSegment: 450,
  tutorialStepDefault: 150,
  showIntro: 300,
  productSpotlight: 900,
  podcastClipBase: 30,
  dataReport: 1800,
} as const;

// Layout constants
export const LAYOUT = {
  padding: 60,
  headerHeight: 80,
  footerHeight: 60,
  timelineHeight: 200,
  episodeMinWidth: 4,
  episodeGap: 2,
  cornerRadius: 12,
  borderWidth: 1,
} as const;
