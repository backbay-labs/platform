'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';

const theme = {
  colors: {
    // Arsenal Theme - Gunmetal & Brass
    accent: '#c9a066',        // Muted brass
    accentDim: '#a8834f',
    accentBright: '#ddb87a',
    accentGlow: '#c9a06625',
    signal: '#c45c5c',        // Warning red
    signalGlow: '#c45c5c20',
    inspection: '#d4d8e0',    // Cold white
    bgVoid: '#08090b',
    bgBase: '#0e1014',
    bgSurface: '#14171c',
    bgRaised: '#1c2026',
    borderSubtle: '#252a32',
    borderMid: '#323840',
    textMuted: '#4a5060',
    textDim: '#6b7280',
    textBase: '#b8bcc8',
    textBright: '#f0ede8',
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
