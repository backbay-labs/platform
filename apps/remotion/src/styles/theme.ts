/**
 * Theme constants for Run Film rendering
 * Matches the swarm component visual style
 */

export const COLORS = {
  // Base palette
  background: "#0a0a0f",
  surface: "#12121a",
  surfaceAlt: "#1a1a24",
  border: "rgba(255, 255, 255, 0.08)",
  borderSubtle: "rgba(255, 255, 255, 0.04)",
  text: "#e8e8ed",
  textMuted: "#8b8b9e",
  textSubtle: "#5a5a6e",

  // Accent colors (oklch converted to hex for video rendering)
  accent: "#7c5cff", // purple
  accentGlow: "rgba(124, 92, 255, 0.4)",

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
  darkRadial: `radial-gradient(ellipse 80% 80% at 50% -20%, rgba(124, 92, 255, 0.15), transparent)`,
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
