'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';

const theme = {
  colors: {
    accent: '#C9A227',
    accentDim: '#9A7A1B',
    accentGlow: '#C9A22733',
    bgVoid: '#030303',
    bgBase: '#0a0a0a',
    textBase: '#cccccc',
    textBright: '#ffffff',
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
