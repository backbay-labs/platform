'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';

const theme = {
  colors: {
    accent: '#B87333',
    accentDim: '#8A5627',
    accentGlow: '#B8733333',
    bgVoid: '#030303',
    bgBase: '#0a0a0a',
    textBase: '#cccccc',
    textBright: '#ffffff',
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
