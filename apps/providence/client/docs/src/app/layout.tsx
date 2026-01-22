import type { Metadata, Viewport } from 'next';
import StyledComponentsRegistry from '@/lib/registry';
import { ThemeProvider } from '@/lib/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://providence.backbay.io'),
  title: 'Providence | Foresight is defense',
  description: 'The EDR layer for agent economies. Trust-minimized distributed security for autonomous production.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#00D4AA',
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
