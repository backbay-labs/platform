'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';

const theme = {
  colors: {
    accent: '#00D4AA',
    accentDim: '#00A685',
    accentGlow: '#00D4AA33',
    bgVoid: '#030303',
    bgBase: '#0a0a0a',
    textBase: '#cccccc',
    textBright: '#ffffff',
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
