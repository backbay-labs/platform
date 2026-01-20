import type { Metadata, Viewport } from 'next';
import StyledComponentsRegistry from '@/lib/registry';
import { ThemeProvider } from '@/lib/ThemeProvider';
import { WalletProviders } from '@/components/purse/WalletProviders';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://backbay.io'),
  title: 'Backbay Industries',
  description: 'A holding company for digital ventures. Building secure, scalable platforms for healthcare, identity, and enterprise operations.',
  keywords: ['Backbay Industries', 'technology', 'healthcare', 'identity', 'enterprise', 'open source'],
  authors: [{ name: 'Backbay Industries' }],
  creator: 'Backbay Industries',
  publisher: 'Backbay Industries',
  robots: 'index, follow',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://backbay.io',
    siteName: 'Backbay Industries',
    title: 'Backbay Industries',
    description: 'A holding company for digital ventures',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Backbay Industries',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Backbay Industries',
    description: 'A holding company for digital ventures',
    images: ['/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#030303',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <StyledComponentsRegistry>
          <ThemeProvider>
            <WalletProviders>{children}</WalletProviders>
          </ThemeProvider>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
