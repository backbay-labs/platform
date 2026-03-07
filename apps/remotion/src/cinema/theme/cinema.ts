import { FONTS } from "../../styles/theme";

export const CINEMA_PALETTES = {
  news: {
    bg: "#1a0a0a",
    fg: "#ffffff",
    accent1: "#dc2626",
    accent2: "#fbbf24",
  },
  neon: {
    bg: "#000000",
    fg: "#e0e0ff",
    accent1: "#a855f7",
    accent2: "#06b6d4",
  },
  corporate: {
    bg: "#f8fafc",
    fg: "#0f172a",
    accent1: "#2563eb",
    accent2: "#0ea5e9",
  },
  cinematic: {
    bg: "#1c1410",
    fg: "#f5e6d3",
    accent1: "#d97706",
    accent2: "#92400e",
  },
  retro: {
    bg: "#2d2418",
    fg: "#e8d5b7",
    accent1: "#c2410c",
    accent2: "#a16207",
  },
  backbay: {
    bg: "#111114",
    fg: "#f0ebe3",
    accent1: "#c9a84c",
    accent2: "#8b1a1a",
  },
} as const;

export const CINEMA_FONTS = {
  ...FONTS,
  display: "'Inter', 'SF Pro Display', system-ui, sans-serif",
} as const;

export const CINEMA_DEFAULTS = {
  newsSegment: 450,
  tutorialVideo: 900,
  showIntro: 300,
  productSpotlight: 900,
  podcastClip: 900,
  dataReport: 1800,
} as const;
