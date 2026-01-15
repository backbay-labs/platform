'use client';

import { ThemeProvider as SCThemeProvider } from 'styled-components';
import { theme } from './theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <SCThemeProvider theme={theme}>{children}</SCThemeProvider>;
}
