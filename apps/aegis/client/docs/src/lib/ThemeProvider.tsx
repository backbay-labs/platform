'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';

const theme = {
  colors: {
    accent: '#4A7BF7',
    accentDim: '#3A62C5',
    accentGlow: '#4A7BF733',
    bgVoid: '#030303',
    bgBase: '#0a0a0a',
    textBase: '#cccccc',
    textBright: '#ffffff',
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
