import type { Metadata, Viewport } from 'next';
import StyledComponentsRegistry from '@/lib/registry';
import { ThemeProvider } from '@/lib/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://alpha.backbay.io'),
  title: 'Alpha | The Origin Point',
  description: 'The incubator for new ventures. Launch protocols, raise capital, and bootstrap economies.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#E8E8E8',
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
