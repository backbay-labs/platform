import type { Metadata, Viewport } from 'next';
import StyledComponentsRegistry from '@/lib/registry';
import { ThemeProvider } from '@/lib/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://baia.backbay.io'),
  title: 'Baia | Where imagination renders',
  description: 'A social market for generative culture. Artists and builders publish, collaborate, and curate evolving collections.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#D4AF37',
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
