// E6: Gold + Steel Theme

export const theme = {
  colors: {
    // Base
    bgVoid: '#010100',
    bgBase: '#0a0a0a',
    bgSurface: 'linear-gradient(180deg, rgba(8, 8, 12, 0.92) 0%, rgba(4, 4, 8, 0.95) 100%)',
    bgChrome: 'linear-gradient(180deg, rgba(6, 6, 9, 0.96) 0%, rgba(3, 3, 6, 0.98) 100%)',
    bgRaised: '#1a1a1a',
    borderSubtle: '#222222',
    borderMid: '#333333',
    textMuted: '#555555',
    textDim: '#888888',
    textBase: '#cccccc',
    textBright: '#ffffff',

    // Accents
    gold: '#d4a84b',
    goldDim: '#a67c35',
    goldGlow: '#d4a84b33',
    steel: '#4a6fa5',
    steelBright: '#6b8cbe',
    steelGlow: '#4a6fa522',

    // Crimson accent
    crimson: '#dc143c',
    crimsonDim: '#a01030',
    crimsonGlow: '#dc143c33',
  },

  fonts: {
    display: "'Cinzel', serif",
    displayOrnate: "'Cinzel Decorative', 'Cinzel', serif",
    body: "'Rajdhani', sans-serif",
    mono: "'JetBrains Mono', monospace",
  },

  fontSizes: {
    xs: '0.65rem',
    sm: '0.75rem',
    base: '0.875rem',
    md: '1rem',
    lg: '1.25rem',
    xl: '1.5rem',
    '2xl': '2rem',
    '3xl': '2.5rem',
  },

  fontWeights: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },

  spacing: {
    taskbarHeight: '48px',
    windowBorderWidth: '2px',
    borderRadius: '3px',
  },

  shadows: {
    window: '0 8px 32px rgba(0,0,0,0.6)',
    goldGlow: '0 0 20px #d4a84b33',
    steelGlow: '0 0 20px #4a6fa522',
  },

  blur: {
    backdrop: 'blur(12px)',
  },

  transitions: {
    fast: '0.1s ease',
    normal: '0.2s ease',
    slow: '0.3s ease',
  },
} as const;

export type Theme = typeof theme;
