import type { Metadata, Viewport } from 'next';
import StyledComponentsRegistry from '@/lib/registry';
import { ThemeProvider } from '@/lib/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://aegis.backbay.io'),
  title: 'Aegis | Shield of the realm',
  description: 'The EDR layer for agent economies. A trust-minimized distributed security mesh to enable autonomous production at scale.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#4A7BF7',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StyledComponentsRegistry>
          <ThemeProvider>{children}</ThemeProvider>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
