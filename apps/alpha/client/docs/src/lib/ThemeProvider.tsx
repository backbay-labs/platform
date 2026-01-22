'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';

const theme = {
  colors: {
    accent: '#E8E8E8',
    accentDim: '#B8B8B8',
    accentGlow: '#E8E8E833',
    bgVoid: '#030303',
    bgBase: '#0a0a0a',
    textBase: '#cccccc',
    textBright: '#ffffff',
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
